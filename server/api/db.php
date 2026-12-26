<?php
// api/db.php
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);

// ---------- Load .env ----------
$envPath = __DIR__ . '/.env';
if (file_exists($envPath)) {
    foreach (file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        if (strpos(trim($line), '#') === 0) continue;
        if (strpos($line, '=') === false) continue;
        [$key, $value] = explode('=', $line, 2);
        $key   = trim($key);
        $value = trim($value, " \t\n\r\0\x0B\"'");
        if (!getenv($key)) {
            putenv("$key=$value");
            $_ENV[$key] = $value;
        }
    }
}

// ---------- CORS (dynamic, any localhost port) ----------
$origin  = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowed = false;

if (!empty($origin)) {
    $parsed = parse_url($origin);
    $host   = $parsed['host'] ?? '';
    if ($host === 'localhost' || $host === '127.0.0.1') {
        $allowed = true;
    }
}

if ($allowed) {
    header("Access-Control-Allow-Origin: {$origin}");
} else {
    header("Access-Control-Allow-Origin: http://localhost:5173");
}
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With, X-Khalti-Signature");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// ---------- Session ----------
if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.cookie_samesite', 'Lax');
    ini_set('session.cookie_httponly', '1');
    ini_set('session.gc_maxlifetime', '86400');
    session_start();
}

// ---------- Database ----------
$db_host = '127.0.0.1';
$db_name = 'cutvault_db';
$db_user = 'root';
$db_pass = '';

try {
    $pdo = new PDO(
        "mysql:host=$db_host;port=3306;dbname=$db_name;charset=utf8mb4",
        $db_user,
        $db_pass,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database connection failed: " . $e->getMessage()]);
    exit();
}

// ---------- Auth helper ----------
if (!function_exists('requireAuth')) {
    /**
     * Returns the current authenticated user, or exits with 401.
     * Reads from $_SESSION['user'] which auth.php sets on login/signup.
     * Re-fetches the user from the DB to catch deleted/renamed accounts.
     */
    function requireAuth(): array {
        if (empty($_SESSION['user']) || empty($_SESSION['user']['id'])) {
            http_response_code(401);
            echo json_encode(['error' => 'Not authenticated.']);
            exit();
        }

        global $pdo;
        $stmt = $pdo->prepare("SELECT id, username, email, role FROM users WHERE id = ? LIMIT 1");
        $stmt->execute([$_SESSION['user']['id']]);
        $user = $stmt->fetch();

        if ($user) {
            $pdo->prepare("UPDATE users SET last_active_at = NOW() WHERE id = ?")->execute([$user['id']]);
        }

        if (!$user) {
            // Session references a user that no longer exists
            $_SESSION = [];
            if (ini_get("session.use_cookies")) {
                $params = session_get_cookie_params();
                setcookie(
                    session_name(),
                    '',
                    time() - 42000,
                    $params["path"],
                    $params["domain"],
                    $params["secure"],
                    $params["httponly"]
                );
            }
            session_destroy();
            http_response_code(401);
            echo json_encode(['error' => 'User not found.']);
            exit();
        }

        return $user;
    }
}