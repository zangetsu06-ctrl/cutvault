<?php
// api/admin.php
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);

require_once __DIR__ . '/db.php';

header('Content-Type: application/json');

// Ensure user is authenticated and is an admin
$currentUser = requireAuth();
if (($currentUser['role'] ?? '') !== 'admin') {
    http_response_code(403);
    echo json_encode(['error' => 'Forbidden. Admin privileges required.']);
    exit();
}

$rawInput = json_decode(file_get_contents('php://input'), true);
if (is_array($rawInput)) {
    $_POST = array_merge($_POST, $rawInput);
}
$action = strtolower($_GET['action'] ?? $_POST['action'] ?? '');

try {
    switch ($action) {
        // ==================== STATS ====================
        case 'stats':
            // Total users
            $totalUsers = (int)$pdo->query("SELECT COUNT(*) FROM users")->fetchColumn();

            // Currently online (active in last 15 minutes)
            $onlineUsers = (int)$pdo->query("
                SELECT COUNT(*) FROM users 
                WHERE last_active_at IS NOT NULL 
                  AND last_active_at >= (NOW() - INTERVAL 15 MINUTE)
            ")->fetchColumn();

            // Users with active Pro plan
            $proUsers = (int)$pdo->query("
                SELECT COUNT(DISTINCT s.user_id)
                FROM subscriptions s
                JOIN plans p ON p.id = s.plan_id
                WHERE s.status IN ('active', 'completed')
                  AND (s.expires_at IS NULL OR s.expires_at > NOW())
                  AND p.slug != 'free'
            ")->fetchColumn();

            // Total downloads
            $totalDownloads = (int)$pdo->query("SELECT COUNT(*) FROM user_downloads")->fetchColumn();

            // Total assets
            $totalAssets = (int)$pdo->query("SELECT COUNT(*) FROM assets")->fetchColumn();

            echo json_encode([
                'total_users'     => $totalUsers,
                'online_users'    => $onlineUsers,
                'pro_users'       => $proUsers,
                'total_downloads' => $totalDownloads,
                'total_assets'    => $totalAssets,
            ]);
            break;

        // ==================== USERS LIST ====================
        case 'users':
            $stmt = $pdo->query("
                SELECT id, username, email, role, last_login_at, last_active_at, created_at 
                FROM users 
                ORDER BY id ASC
            ");
            $users = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Fetch active subscription for each user
            $subStmt = $pdo->prepare("
                SELECT s.id AS subscription_id, s.status, s.started_at, s.expires_at, s.gateway,
                       p.id AS plan_id, p.name AS plan_name, p.slug AS plan_slug, p.storage_gb
                FROM subscriptions s
                JOIN plans p ON p.id = s.plan_id
                WHERE s.user_id = ?
                  AND s.status IN ('active', 'completed')
                  AND (s.expires_at IS NULL OR s.expires_at > NOW())
                ORDER BY s.created_at DESC
                LIMIT 1
            ");

            // Count downloads per user
            $dlCountStmt = $pdo->prepare("SELECT COUNT(*) FROM user_downloads WHERE user_id = ?");

            // Recent downloads per user
            $recentDlStmt = $pdo->prepare("
                SELECT ud.id, ud.downloaded_at, a.original_name AS asset_title, a.category, a.is_pro
                FROM user_downloads ud
                JOIN assets a ON a.id = ud.asset_id
                WHERE ud.user_id = ?
                ORDER BY ud.downloaded_at DESC
                LIMIT 3
            ");

            $now = time();
            foreach ($users as &$u) {
                // Online status: active in last 15 mins (900s)
                $lastActiveTime = $u['last_active_at'] ? strtotime($u['last_active_at']) : 0;
                $u['is_online'] = ($lastActiveTime > 0 && ($now - $lastActiveTime) <= 900);

                // Subscription
                $subStmt->execute([$u['id']]);
                $sub = $subStmt->fetch(PDO::FETCH_ASSOC);
                if ($sub) {
                    $u['plan'] = [
                        'plan_id'         => (int)$sub['plan_id'],
                        'plan_name'       => $sub['plan_name'],
                        'slug'            => $sub['plan_slug'],
                        'storage_gb'      => (int)$sub['storage_gb'],
                        'status'          => $sub['status'],
                        'expires_at'      => $sub['expires_at'],
                        'started_at'      => $sub['started_at'],
                        'subscription_id' => (int)$sub['subscription_id'],
                    ];
                } else {
                    $u['plan'] = [
                        'plan_id'         => 1,
                        'plan_name'       => 'Free',
                        'slug'            => 'free',
                        'storage_gb'      => 2,
                        'status'          => 'active',
                        'expires_at'      => null,
                        'started_at'      => null,
                        'subscription_id' => null,
                    ];
                }

                // Download counts and recent activity
                $dlCountStmt->execute([$u['id']]);
                $u['downloads_count'] = (int)$dlCountStmt->fetchColumn();

                $recentDlStmt->execute([$u['id']]);
                $u['recent_downloads'] = $recentDlStmt->fetchAll(PDO::FETCH_ASSOC);
            }
            unset($u);

            echo json_encode(['users' => $users]);
            break;

        // ==================== DOWNLOAD HISTORY ====================
        case 'downloads':
            $filterUserId = (int)($_GET['user_id'] ?? 0);

            $sql = "
                SELECT ud.id, ud.downloaded_at, 
                       u.id AS user_id, u.username, u.email,
                       a.id AS asset_id, a.original_name, a.stored_name, a.file_size, a.category, a.is_pro, a.mime_type
                FROM user_downloads ud
                JOIN users u ON u.id = ud.user_id
                JOIN assets a ON a.id = ud.asset_id
            ";
            $params = [];

            if ($filterUserId > 0) {
                $sql .= " WHERE ud.user_id = ?";
                $params[] = $filterUserId;
            }

            $sql .= " ORDER BY ud.downloaded_at DESC LIMIT 150";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $downloads = $stmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($downloads as &$d) {
                $d['is_pro'] = (int)($d['is_pro'] ?? 0);
                $d['file_size'] = (int)($d['file_size'] ?? 0);
            }
            unset($d);

            echo json_encode(['downloads' => $downloads]);
            break;

        // ==================== UPDATE USER PLAN (UPGRADE / REMOVE) ====================
        case 'update_plan':
            if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
                http_response_code(405);
                echo json_encode(['error' => 'Method Not Allowed']);
                exit();
            }

            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $targetUserId = (int)($input['user_id'] ?? 0);
            $planSlug = trim($input['plan_slug'] ?? 'free');

            if (!$targetUserId) {
                http_response_code(400);
                echo json_encode(['error' => 'user_id is required.']);
                exit();
            }

            // Verify target user exists
            $stmtCheck = $pdo->prepare("SELECT id, username, email FROM users WHERE id = ?");
            $stmtCheck->execute([$targetUserId]);
            $targetUser = $stmtCheck->fetch(PDO::FETCH_ASSOC);

            if (!$targetUser) {
                http_response_code(404);
                echo json_encode(['error' => 'User not found.']);
                exit();
            }

            // 1. If removing from plan or setting to Free:
            if ($planSlug === 'free') {
                $stmtExpire = $pdo->prepare("
                    UPDATE subscriptions 
                    SET status = 'expired' 
                    WHERE user_id = ? AND status IN ('active', 'completed')
                ");
                $stmtExpire->execute([$targetUserId]);

                echo json_encode([
                    'success' => true,
                    'message' => "Successfully removed {$targetUser['username']} from paid plan (switched to Free).",
                    'plan'    => [
                        'plan_name'  => 'Free',
                        'slug'       => 'free',
                        'storage_gb' => 2,
                        'status'     => 'active',
                        'expires_at' => null,
                    ]
                ]);
                exit();
            }

            // 2. If upgrading or changing to a Pro plan:
            $stmtPlan = $pdo->prepare("SELECT * FROM plans WHERE slug = ? LIMIT 1");
            $stmtPlan->execute([$planSlug]);
            $plan = $stmtPlan->fetch(PDO::FETCH_ASSOC);

            if (!$plan) {
                http_response_code(400);
                echo json_encode(['error' => "Invalid plan selected: {$planSlug}"]);
                exit();
            }

            // Deactivate any existing active subscriptions
            $stmtExpire = $pdo->prepare("
                UPDATE subscriptions 
                SET status = 'expired' 
                WHERE user_id = ? AND status IN ('active', 'completed')
            ");
            $stmtExpire->execute([$targetUserId]);

            // Calculate expiration
            $days = (int)($plan['duration_days'] ?: 30);
            $expiresAt = (new DateTime())->add(new DateInterval('P' . $days . 'D'))->format('Y-m-d H:i:s');
            $txnUuid = 'ADMIN-GRANT-' . bin2hex(random_bytes(8));

            // Insert new subscription
            $stmtInsert = $pdo->prepare("
                INSERT INTO subscriptions
                  (user_id, plan_id, plan_type, gateway, amount, status, started_at, expires_at, transaction_uuid, created_at)
                VALUES (?, ?, ?, 'admin_grant', ?, 'active', NOW(), ?, ?, NOW())
            ");
            $stmtInsert->execute([
                $targetUserId,
                $plan['id'],
                $plan['slug'],
                $plan['price_np'],
                $expiresAt,
                $txnUuid,
            ]);

            echo json_encode([
                'success' => true,
                'message' => "Successfully upgraded {$targetUser['username']} to {$plan['name']}.",
                'plan'    => [
                    'plan_name'  => $plan['name'],
                    'slug'       => $plan['slug'],
                    'storage_gb' => (int)$plan['storage_gb'],
                    'status'     => 'active',
                    'expires_at' => $expiresAt,
                ]
            ]);
            break;

        // ==================== PLANS LIST FOR ADMIN ====================
        case 'plans':
            $stmt = $pdo->query("SELECT id, name, slug, price_np, storage_gb, duration_days, features FROM plans ORDER BY price_np ASC");
            $plans = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['plans' => $plans]);
            break;

        // ==================== UPDATE PLAN PRICE ====================
        case 'update_plan_price':
            if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
                http_response_code(405);
                echo json_encode(['error' => 'Method Not Allowed']);
                exit();
            }

            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $planId = (int)($input['plan_id'] ?? 0);
            $newPrice = (int)($input['price_np'] ?? -1);

            if (!$planId || $newPrice < 0) {
                http_response_code(400);
                echo json_encode(['error' => 'Valid plan_id and price_np are required.']);
                exit();
            }

            $stmt = $pdo->prepare("UPDATE plans SET price_np = ? WHERE id = ?");
            $stmt->execute([$newPrice, $planId]);

            echo json_encode(['success' => true, 'message' => 'Plan price updated successfully.']);
            break;

        // ==================== UPLOAD HISTORY ====================
        case 'uploads':
            $filterUserId = (int)($_GET['user_id'] ?? 0);

            $sql = "
                SELECT a.id AS asset_id, a.original_name, a.file_size, a.category, a.is_pro,
                       a.mime_type, a.uploaded_at,
                       u.id AS user_id, u.username, u.email
                FROM assets a
                JOIN users u ON u.id = a.user_id
            ";
            $params = [];

            if ($filterUserId > 0) {
                $sql .= " WHERE a.user_id = ?";
                $params[] = $filterUserId;
            }

            $sql .= " ORDER BY a.uploaded_at DESC LIMIT 150";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $uploads = $stmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($uploads as &$u) {
                $u['is_pro']    = (int)($u['is_pro'] ?? 0);
                $u['file_size'] = (int)($u['file_size'] ?? 0);
            }
            unset($u);

            echo json_encode(['uploads' => $uploads]);
            break;

        default:
            http_response_code(400);
            echo json_encode(['error' => 'Invalid admin action.']);
            break;
    }
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Server error: ' . $e->getMessage()]);
    exit();
}
