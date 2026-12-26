<?php
// 1. Prevent PHP HTML error traces from corrupting React JSON responses
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);

// 2. File upload limits
ini_set('upload_max_filesize', '4096M');
ini_set('post_max_size', '4096M');
ini_set('max_execution_time', '600');
ini_set('max_input_time', '600');
ini_set('memory_limit', '512M');

require_once __DIR__ . '/db.php';

if (!isset($_SESSION['user']['id'])) {
    http_response_code(401);
    echo json_encode(["error" => "Unauthorized session."]);
    exit();
}

$userId = $_SESSION['user']['id'];
$action = strtolower($_GET['action'] ?? $_POST['action'] ?? '');
if (empty($action) && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = 'list';
}

$uploadDir = __DIR__ . '/uploads/';
if (!is_dir($uploadDir)) {
    mkdir($uploadDir, 0755, true);
}

try {
    switch ($action) {
        case 'list':
            $search = trim($_GET['search'] ?? '');
            $category = trim($_GET['category'] ?? '');
            $access = trim($_GET['access'] ?? '');

            $sql = "SELECT a.id, 
                           a.original_name AS title, 
                           a.original_name, 
                           a.stored_name, 
                           a.file_size AS fileSize, 
                           a.file_size, 
                           a.duration, 
                           a.mime_type, 
                           a.category, 
                           a.is_pro,
                           a.cover_image,
                           a.uploaded_at,
                           a.user_id AS uploader_id,
                           COALESCE(u.username, 'Unknown') AS uploader_username
                    FROM assets a
                    LEFT JOIN users u ON u.id = a.user_id
                    WHERE 1=1";

            $params = [];

            if (!empty($search)) {
                $sql .= " AND a.original_name LIKE :search";
                $params['search'] = '%' . $search . '%';

                try {
                    $logStmt = $pdo->prepare("INSERT INTO user_searches (user_id, query, searched_at) VALUES (?, ?, NOW())");
                    $logStmt->execute([$userId, $search]);
                } catch (Throwable $ignore) {}
            }

            if (!empty($category) && $category !== 'All Assets') {
                $sql .= " AND LOWER(TRIM(a.category)) = LOWER(TRIM(:cat))";
                $params['cat'] = $category;
            }

            if ($access === 'free') {
                $sql .= " AND a.is_pro = 0";
            } elseif ($access === 'pro') {
                $sql .= " AND a.is_pro = 1";
            }

            $sql .= " ORDER BY a.uploaded_at DESC";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $assets = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            // Format types
            $baseUrl = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'];
            foreach ($assets as &$a) {
                $a['is_pro'] = (int)($a['is_pro'] ?? 0);
                $a['cover_image_url'] = !empty($a['cover_image'])
                    ? $baseUrl . '/cutvault/server/api/uploads/' . $a['cover_image']
                    : null;
            }
            unset($a);

            echo json_encode($assets);
            break;

        case 'recommend':
            // Content-based filtering based on user's recent downloads and searches
            $limit = (int)($_GET['limit'] ?? 10);
            
            // 1. Get recent searches
            $searchStmt = $pdo->prepare("SELECT query FROM user_searches WHERE user_id = :u ORDER BY searched_at DESC LIMIT 5");
            $searchStmt->execute(['u' => $userId]);
            $recentSearches = $searchStmt->fetchAll(PDO::FETCH_COLUMN);

            // 2. Get recent download categories
            $dlStmt = $pdo->prepare("
                SELECT a.category 
                FROM user_downloads ud
                JOIN assets a ON a.id = ud.asset_id
                WHERE ud.user_id = :u
                ORDER BY ud.downloaded_at DESC LIMIT 5
            ");
            $dlStmt->execute(['u' => $userId]);
            $recentCategories = $dlStmt->fetchAll(PDO::FETCH_COLUMN);

            // 3. Build a scoring query
            // Score = +10 for each matching search term
            // Score = +5 for each matching category
            
            $scoreSql = "SELECT id, original_name AS title, original_name, stored_name, file_size AS fileSize, file_size, duration, mime_type, category, is_pro, uploaded_at, 0";
            $params = [];
            
            if (!empty($recentSearches)) {
                foreach ($recentSearches as $i => $q) {
                    $scoreSql .= " + CASE WHEN original_name LIKE :search$i THEN 10 ELSE 0 END";
                    $params["search$i"] = '%' . $q . '%';
                }
            }
            if (!empty($recentCategories)) {
                foreach ($recentCategories as $i => $c) {
                    $scoreSql .= " + CASE WHEN category = :cat$i THEN 5 ELSE 0 END";
                    $params["cat$i"] = $c;
                }
            }
            
            $scoreSql .= " AS score FROM assets WHERE 1=1";
            
            // Exclude assets the user has already downloaded
            $scoreSql .= " AND id NOT IN (SELECT asset_id FROM user_downloads WHERE user_id = :u2)";
            $params['u2'] = $userId;
            
            $scoreSql .= " ORDER BY score DESC, uploaded_at DESC LIMIT :limit";
            
            $stmt = $pdo->prepare($scoreSql);
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            foreach ($params as $k => $v) {
                if ($k !== 'limit') $stmt->bindValue(":$k", $v);
            }
            $stmt->execute();
            $assets = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            foreach ($assets as &$a) {
                $a['is_pro'] = (int)($a['is_pro'] ?? 0);
            }
            unset($a);
            
            echo json_encode($assets);
            break;

        case 'create':
            $rawInput = file_get_contents('php://input');
            $input = json_decode($rawInput, true) ?: $_POST;

            $title = trim($input['title'] ?? $input['original_name'] ?? '');
            $category = trim($input['category'] ?? 'Other');
            $duration = (int)($input['duration'] ?? 0);
            $isPro = (!empty($input['is_pro'])) ? 1 : 0;
            
            // Converts MB input from UI into Bytes for storage
            $fileSizeMB = (float)($input['fileSize'] ?? $input['file_size'] ?? 0);
            $fileSizeBytes = (int)($fileSizeMB * 1024 * 1024);

            if (empty($title)) {
                http_response_code(400);
                echo json_encode(["error" => "Title is required."]);
                exit();
            }

            $stmt = $pdo->prepare("
                INSERT INTO assets (user_id, original_name, stored_name, file_size, duration, mime_type, category, is_pro) 
                VALUES (:u, :o, '', :sz, :d, 'application/octet-stream', :c, :p)
            ");
            $stmt->execute([
                'u'  => $userId,
                'o'  => $title,
                'sz' => $fileSizeBytes,
                'd'  => $duration,
                'c'  => $category,
                'p'  => $isPro
            ]);

            $newId = (int)$pdo->lastInsertId();
            $uploaderUsername = $_SESSION['user']['username'] ?? 'Unknown';
            echo json_encode([
                "data" => [
                    "id"                => $newId,
                    "title"             => $title,
                    "original_name"     => $title,
                    "category"          => $category,
                    "duration"          => $duration,
                    "fileSize"          => $fileSizeBytes,
                    "file_size"         => $fileSizeBytes,
                    "is_pro"            => $isPro,
                    "mime_type"         => "application/octet-stream",
                    "uploader_id"       => $userId,
                    "uploader_username" => $uploaderUsername,
                ]
            ]);
            break;

        case 'update':
            $assetId = (int)($_GET['id'] ?? $_POST['id'] ?? 0);
            $rawInput = file_get_contents('php://input');
            $input = json_decode($rawInput, true) ?: $_POST;

            $title = trim($input['title'] ?? $input['original_name'] ?? '');
            $category = trim($input['category'] ?? '');
            $duration = isset($input['duration']) ? (int)$input['duration'] : null;
            $fileSizeMB = isset($input['fileSize']) ? (float)$input['fileSize'] : (isset($input['file_size']) ? (float)$input['file_size'] : null);
            $isPro = isset($input['is_pro']) ? ($input['is_pro'] ? 1 : 0) : null;

            if (!$assetId) {
                http_response_code(400);
                echo json_encode(["error" => "Asset ID is required for update."]);
                exit();
            }

            $isAdmin = isset($_SESSION['user']['role']) && $_SESSION['user']['role'] === 'admin';
            $whereClause = $isAdmin ? "WHERE id = :id" : "WHERE id = :id AND user_id = :u";

            $stmt = $pdo->prepare("
                UPDATE assets 
                SET original_name = CASE WHEN :o1 != '' THEN :o2 ELSE original_name END, 
                    category = CASE WHEN :c1 != '' THEN :c2 ELSE category END,
                    duration = COALESCE(:d, duration),
                    file_size = CASE WHEN :sz IS NOT NULL THEN :sz2 ELSE file_size END,
                    is_pro = CASE WHEN :p IS NOT NULL THEN :p2 ELSE is_pro END
                $whereClause
            ");
            $params = [
                'o1'  => $title,
                'o2'  => $title,
                'c1'  => $category,
                'c2'  => $category,
                'd'   => $duration,
                'sz'  => $fileSizeMB,
                'sz2' => $fileSizeMB !== null ? (int)($fileSizeMB * 1024 * 1024) : 0,
                'p'   => $isPro,
                'p2'  => $isPro,
                'id'  => $assetId,
            ];
            if (!$isAdmin) {
                $params['u'] = $userId;
            }
            $stmt->execute($params);

            $selectWhere = $isAdmin ? "WHERE id = :id" : "WHERE id = :id AND user_id = :u";
            $stmt = $pdo->prepare("SELECT id, original_name AS title, original_name, stored_name, file_size AS fileSize, file_size, duration, mime_type, category, is_pro, uploaded_at FROM assets $selectWhere");
            $selectParams = ['id' => $assetId];
            if (!$isAdmin) {
                $selectParams['u'] = $userId;
            }
            $stmt->execute($selectParams);
            $updatedAsset = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($updatedAsset) {
                $updatedAsset['is_pro'] = (int)($updatedAsset['is_pro'] ?? 0);
            }

            echo json_encode(["data" => $updatedAsset]);
            break;

        case 'upload':
            if (empty($_FILES['file'])) {
                http_response_code(400);
                echo json_encode(["error" => "No file uploaded."]);
                exit();
            }

            $file = $_FILES['file'];
            $category = trim($_POST['category'] ?? 'Other');
            $isPro = (!empty($_POST['is_pro'])) ? 1 : 0;

            if ($file['error'] !== UPLOAD_ERR_OK) {
                http_response_code(400);
                echo json_encode(["error" => "Upload failed with error code: " . $file['error']]);
                exit();
            }

            $originalName = basename($file['name']);
            $title = trim($_POST['title'] ?? pathinfo($originalName, PATHINFO_FILENAME));
            $duration = (int)($_POST['duration'] ?? 0);
            $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
            $allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'mov', 'avi', 'mkv', 'webm', 'mp3', 'wav'];

            if (!in_array($ext, $allowedExtensions)) {
                http_response_code(400);
                echo json_encode(["error" => "Unsupported file type."]);
                exit();
            }

            $storedName = bin2hex(random_bytes(16)) . '.' . $ext;
            $targetPath = $uploadDir . $storedName;

            if (!move_uploaded_file($file['tmp_name'], $targetPath)) {
                http_response_code(500);
                echo json_encode(["error" => "Failed to save file on server."]);
                exit();
            }

            $mimeType = mime_content_type($targetPath) ?: 'application/octet-stream';

            // Ensure cover_image column exists (auto-migration)
            try {
                $pdo->exec("ALTER TABLE assets ADD COLUMN cover_image VARCHAR(255) DEFAULT NULL");
            } catch (Throwable $ignore) {}

            // Handle optional cover image upload (for audio files)
            $coverImageName = null;
            if (!empty($_FILES['cover_image']) && $_FILES['cover_image']['error'] === UPLOAD_ERR_OK) {
                $coverFile = $_FILES['cover_image'];
                $coverExt = strtolower(pathinfo(basename($coverFile['name']), PATHINFO_EXTENSION));
                $allowedCoverExts = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
                if (in_array($coverExt, $allowedCoverExts)) {
                    $coverImageName = 'cover_' . bin2hex(random_bytes(12)) . '.' . $coverExt;
                    $coverPath = $uploadDir . $coverImageName;
                    if (!move_uploaded_file($coverFile['tmp_name'], $coverPath)) {
                        $coverImageName = null; // silently fail cover upload
                    }
                }
            }

            $stmt = $pdo->prepare("INSERT INTO assets (user_id, original_name, stored_name, file_size, duration, mime_type, category, is_pro, cover_image) VALUES (:u, :o, :s, :sz, :d, :m, :c, :p, :ci)");
            $stmt->execute([
                'u'  => $userId,
                'o'  => $title,
                's'  => $storedName,
                'sz' => $file['size'],
                'd'  => $duration,
                'm'  => $mimeType,
                'c'  => $category,
                'p'  => $isPro,
                'ci' => $coverImageName,
            ]);

            $newId = (int)$pdo->lastInsertId();
            $uploaderUsername = $_SESSION['user']['username'] ?? 'Unknown';
            $baseUrl = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'];
            $coverImageUrl = $coverImageName ? $baseUrl . '/cutvault/server/api/uploads/' . $coverImageName : null;
            echo json_encode([
                "data" => [
                    "id"                => $newId,
                    "title"             => $title,
                    "original_name"     => $title,
                    "category"          => $category,
                    "duration"          => $duration,
                    "fileSize"          => $file['size'],
                    "file_size"         => $file['size'],
                    "is_pro"            => $isPro,
                    "mime_type"         => $mimeType,
                    "cover_image"       => $coverImageName,
                    "cover_image_url"   => $coverImageUrl,
                    "uploader_id"       => $userId,
                    "uploader_username" => $uploaderUsername,
                ]
            ]);
            break;

        case 'stream':
            $assetId = (int)($_GET['id'] ?? 0);

            $stmt = $pdo->prepare("SELECT * FROM assets WHERE id = :id");
            $stmt->execute(['id' => $assetId]);
            $asset = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$asset || !file_exists($uploadDir . $asset['stored_name'])) {
                http_response_code(404);
                echo json_encode(["error" => "File not found."]);
                exit();
            }

            $filePath = $uploadDir . $asset['stored_name'];
            $mimeType = $asset['mime_type'] ?: mime_content_type($filePath) ?: 'application/octet-stream';
            $fileSize = filesize($filePath);

            // Support byte-range requests for video/audio seeking
            header('Accept-Ranges: bytes');
            header('Content-Type: ' . $mimeType);
            header('Content-Disposition: inline; filename="' . addslashes($asset['original_name']) . '"');
            header('Cache-Control: public, max-age=3600');

            if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d+)-(\d*)/', $_SERVER['HTTP_RANGE'], $matches)) {
                $start = (int)$matches[1];
                $end   = isset($matches[2]) && $matches[2] !== '' ? (int)$matches[2] : $fileSize - 1;
                $length = $end - $start + 1;

                http_response_code(206);
                header("Content-Range: bytes $start-$end/$fileSize");
                header("Content-Length: $length");

                $fp = fopen($filePath, 'rb');
                fseek($fp, $start);
                $remaining = $length;
                while ($remaining > 0 && !feof($fp)) {
                    $chunk = min(8192, $remaining);
                    echo fread($fp, $chunk);
                    $remaining -= $chunk;
                }
                fclose($fp);
            } else {
                header('Content-Length: ' . $fileSize);
                readfile($filePath);
            }
            exit();

        case 'download':
            $assetId = (int)($_GET['id'] ?? 0);

            $stmt = $pdo->prepare("SELECT * FROM assets WHERE id = :id");
            $stmt->execute(['id' => $assetId]);
            $asset = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$asset || !file_exists($uploadDir . $asset['stored_name'])) {
                http_response_code(404);
                echo json_encode(["error" => "File not found."]);
                exit();
            }

            // Check access control for Pro / Upgraded assets
            if (!empty($asset['is_pro'])) {
                $userRole = $_SESSION['user']['role'] ?? 'user';
                if ($userRole !== 'admin') {
                    $subStmt = $pdo->prepare("
                        SELECT s.id FROM subscriptions s
                        JOIN plans p ON p.id = s.plan_id
                        WHERE s.user_id = ?
                          AND s.status IN ('active', 'completed')
                          AND p.slug != 'free'
                          AND (s.expires_at IS NULL OR s.expires_at > NOW())
                        LIMIT 1
                    ");
                    $subStmt->execute([$userId]);
                    if (!$subStmt->fetch()) {
                        http_response_code(403);
                        echo json_encode(["error" => "This asset is exclusive to upgraded users. Please upgrade your plan."]);
                        exit();
                    }
                }
            }

            $filePath = $uploadDir . $asset['stored_name'];
            if (!file_exists($filePath)) {
                http_response_code(404);
                echo json_encode(["error" => "File missing on server."]);
                exit();
            }

            // Record download in user_downloads history BEFORE headers,
            // so DB errors can't corrupt the binary output.
            try {
                $dlLog = $pdo->prepare("INSERT INTO user_downloads (user_id, asset_id, downloaded_at) VALUES (?, ?, NOW())");
                $dlLog->execute([$userId, $assetId]);
            } catch (Throwable $ignore) {}

            header('Content-Description: File Transfer');
            header('Content-Type: ' . $asset['mime_type']);
            header('Content-Disposition: attachment; filename="' . addslashes($asset['original_name']) . '"');
            header('Expires: 0');
            header('Cache-Control: must-revalidate');
            header('Pragma: public');
            header('Content-Length: ' . filesize($filePath));

            readfile($filePath);
            exit();

        case 'delete':
            $assetId = (int)($_GET['id'] ?? 0);
            $isAdmin = isset($_SESSION['user']['role']) && $_SESSION['user']['role'] === 'admin';
            $whereClause = $isAdmin ? "WHERE id = :id" : "WHERE id = :id AND user_id = :u";

            $stmt = $pdo->prepare("SELECT stored_name FROM assets $whereClause");
            $params = ['id' => $assetId];
            if (!$isAdmin) {
                $params['u'] = $userId;
            }
            $stmt->execute($params);
            $asset = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($asset) {
                $filePath = $uploadDir . $asset['stored_name'];
                if (!empty($asset['stored_name']) && file_exists($filePath)) {
                    unlink($filePath);
                }
                $delStmt = $pdo->prepare("DELETE FROM assets $whereClause");
                $delStmt->execute($params);
            }

            echo json_encode(["data" => true]);
            break;

        default:
            http_response_code(400);
            echo json_encode(["error" => "Invalid asset action."]);
            break;
    }
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
    exit();
}