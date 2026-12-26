<?php
// api/webhook.php
require_once __DIR__ . '/db.php';

header('Content-Type: application/json');

// Health check
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $count = $pdo->query("SELECT COUNT(*) FROM webhook_logs")->fetchColumn();
        echo json_encode([
            'status'      => 'ok',
            'events_seen' => (int) $count,
            'time'        => date('c'),
        ]);
    } catch (Throwable $e) {
        echo json_encode(['status' => 'ok', 'events_seen' => 0]);
    }
    exit;
}

// Only POST
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed.']);
    exit;
}

$raw = file_get_contents('php://input');
$payload = json_decode($raw, true) ?: [];

// Log raw payload first (before any validation, so we never lose it)
try {
    $stmt = $pdo->prepare("
        INSERT INTO webhook_logs (raw_payload, received_at)
        VALUES (?, NOW())
    ");
    $stmt->execute([$raw]);
    $logId = (int) $pdo->lastInsertId();
} catch (Throwable $e) {
    $logId = null;
}

// Verify HMAC signature
$secret = getenv('KHALTI_WEBHOOK_SECRET') ?: ($_ENV['KHALTI_WEBHOOK_SECRET'] ?? '');
$signature = $_SERVER['HTTP_X_KHALTI_SIGNATURE'] ?? '';

if ($secret) {
    $expected = hash_hmac('sha256', $raw, $secret);
    if (!hash_equals($expected, $signature)) {
        if ($logId) {
            $pdo->prepare("UPDATE webhook_logs SET status_code = 401, note = 'Invalid signature' WHERE id = ?")
                ->execute([$logId]);
        }
        http_response_code(401);
        echo json_encode(['error' => 'Invalid signature.']);
        exit;
    }
}

$pidx = $payload['pidx'] ?? '';
if (!$pidx) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing pidx.']);
    exit;
}

// Look up the subscription
$stmt = $pdo->prepare("
    SELECT s.*, p.duration_days, p.name AS plan_name
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
    WHERE s.pidx = ?
    LIMIT 1
");
$stmt->execute([$pidx]);
$sub = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$sub) {
    http_response_code(404);
    echo json_encode(['error' => 'Subscription not found.']);
    exit;
}

// Idempotency: already settled? Return 200.
if (in_array($sub['status'], ['active', 'completed'], true)) {
    if ($logId) {
        $pdo->prepare("UPDATE webhook_logs SET status_code = 200, subscription_id = ?, note = 'Already active' WHERE id = ?")
            ->execute([$sub['id'], $logId]);
    }
    echo json_encode(['status' => 'already_active']);
    exit;
}

// Authoritative lookup with Khalti
$khaltiKey = getenv('KHALTI_SECRET_KEY') ?: ($_ENV['KHALTI_SECRET_KEY'] ?? '');
if (!$khaltiKey) {
    http_response_code(500);
    echo json_encode(['error' => 'Server misconfigured.']);
    exit;
}

$khaltiBase = rtrim(getenv('KHALTI_BASE_URL') ?: ($_ENV['KHALTI_BASE_URL'] ?? 'https://dev.khalti.com/api/v2'), '/');
$ch = curl_init($khaltiBase . '/epayment/lookup/');
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => [
        'Authorization: Key ' . $khaltiKey,
        'Content-Type: application/json',
    ],
    CURLOPT_POSTFIELDS     => json_encode(['pidx' => $pidx]),
    CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_TIMEOUT        => 15,
]);
$resp = curl_exec($ch);
$code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$lookup = json_decode($resp, true);
$khaltiStatus = strtolower($lookup['status'] ?? '');

if ($khaltiStatus !== 'completed') {
    if ($logId) {
        $pdo->prepare("UPDATE webhook_logs SET status_code = 200, subscription_id = ?, note = ? WHERE id = ?")
            ->execute([$sub['id'], 'Khalti says: ' . $khaltiStatus, $logId]);
    }
    echo json_encode(['status' => $khaltiStatus ?: 'pending']);
    exit;
}

// Activate
$expiresAt = null;
if (!empty($sub['duration_days'])) {
    $expiresAt = (new DateTime())
        ->add(new DateInterval('P' . (int) $sub['duration_days'] . 'D'))
        ->format('Y-m-d H:i:s');
}

$stmt = $pdo->prepare("
    UPDATE subscriptions
    SET status = 'active',
        started_at = NOW(),
        expires_at = ?,
        khalti_txn_id = ?
    WHERE id = ?
");
$stmt->execute([$expiresAt, $lookup['transaction_id'] ?? null, $sub['id']]);

if ($logId) {
    $pdo->prepare("UPDATE webhook_logs SET status_code = 200, subscription_id = ?, note = 'Activated' WHERE id = ?")
        ->execute([$sub['id'], $logId]);
}

echo json_encode(['status' => 'activated']);