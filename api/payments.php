<?php
// api/payments.php
// NOTE: Content-Type: application/json is already set by db.php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/mailer.php';

$action = $_GET['action'] ?? '';

// ---------- Plans list (public) ----------
if ($action === 'plans') {
    $stmt = $pdo->query("SELECT id, name, slug, price_np, storage_gb, duration_days, is_active, features FROM plans ORDER BY price_np ASC");
    $plans = $stmt->fetchAll(PDO::FETCH_ASSOC);
    foreach ($plans as &$p) {
        $decoded = json_decode($p['features'] ?? '', true);
        $p['features'] = is_array($decoded) ? $decoded : [];
    }
    unset($p);
    echo json_encode(['plans' => $plans]);
    exit;
}

// Everything below requires auth
$user = requireAuth();

// ---------- Current user's active subscription ----------
if ($action === 'my_subscription') {
    $stmt = $pdo->prepare("
        SELECT s.*, p.name AS plan_name, p.slug, p.storage_gb
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        WHERE s.user_id = ?
          AND s.status IN ('active', 'completed')
          AND (s.expires_at IS NULL OR s.expires_at > NOW())
        ORDER BY s.created_at DESC
        LIMIT 1
    ");
    $stmt->execute([$user['id']]);
    $sub = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$sub) {
        echo json_encode(['subscription' => null]);
        exit;
    }

    echo json_encode([
        'subscription' => [
            'plan_name'  => $sub['plan_name'],
            'slug'       => $sub['slug'],
            'storage_gb' => (int) $sub['storage_gb'],
            'expires_at' => $sub['expires_at'],
            'status'     => $sub['status'],
        ],
    ]);
    exit;
}

// ---------- Initiate payment ----------
if ($action === 'initiate') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['error' => 'Method not allowed. Use POST.']);
        exit;
    }
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $planId = (int) ($input['plan_id'] ?? 0);

    $stmt = $pdo->prepare("SELECT * FROM plans WHERE id = ?");
    $stmt->execute([$planId]);
    $plan = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$plan) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid plan.']);
        exit;
    }

    $khaltiKey = getenv('KHALTI_SECRET_KEY') ?: ($_ENV['KHALTI_SECRET_KEY'] ?? '');
    if (!$khaltiKey) {
        http_response_code(503);
        echo json_encode(['error' => 'Payment gateway is not configured. Please contact support.']);
        exit;
    }

    $txnUuid = bin2hex(random_bytes(16));
    $stmt = $pdo->prepare("
        INSERT INTO subscriptions
          (user_id, plan_id, plan_type, gateway, amount, status, transaction_uuid, created_at)
        VALUES (?, ?, ?, 'khalti', ?, 'pending', ?, NOW())
    ");
    $stmt->execute([
        $user['id'],
        $plan['id'],
        $plan['slug'],
        $plan['price_np'],
        $txnUuid,
    ]);
    $subId = (int) $pdo->lastInsertId();

    // Amount must be in Paisa (1 NPR = 100 Paisa)
    $amountPaisa = (int) ($plan['price_np'] * 100);

    $customerInfo = [
        'name' => $user['username'] ?? 'User',
    ];
    if (!empty($user['email'])) {
        $customerInfo['email'] = $user['email'];
    }

    $payload = [
        'return_url'          => rtrim(getenv('APP_URL'), '/') . '/payment/verify',
        'website_url'         => rtrim(getenv('APP_URL'), '/'),
        'amount'              => $amountPaisa,
        'purchase_order_id'   => (string) $subId,
        'purchase_order_name' => $plan['name'],
        'customer_info'       => $customerInfo,
    ];

    // Use Khalti sandbox (dev) endpoint
    $khaltiBase = rtrim(getenv('KHALTI_BASE_URL') ?: ($_ENV['KHALTI_BASE_URL'] ?? 'https://dev.khalti.com/api/v2'), '/');
    $result = khaltiPostJson($khaltiBase . '/epayment/initiate/', $khaltiKey, $payload, 'initiate');
    if (!$result['ok']) {
        http_response_code($result['http_status']);
        echo json_encode(['error' => $result['error']]);
        exit;
    }

    $data = $result['data'];
    if (empty($data['pidx']) || empty($data['payment_url'])) {
        error_log('Khalti initiate invalid response (HTTP ' . $result['upstream_code'] . '): ' . $result['raw']);
        http_response_code(502);
        echo json_encode(['error' => 'Invalid response from payment provider. Please try again.']);
        exit;
    }

    $stmt = $pdo->prepare("UPDATE subscriptions SET pidx = ? WHERE id = ?");
    $stmt->execute([$data['pidx'], $subId]);

    echo json_encode([
        'pidx'        => $data['pidx'],
        'payment_url' => $data['payment_url'],
    ]);
    exit;
}

// ---------- Verify (idempotent, authoritative) ----------
// Accepts pidx from GET query string (Khalti return_url redirect)
// or from POST JSON body (frontend AJAX call).
if ($action === 'verify') {
    $input = [];
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true) ?: [];
    }
    $pidx = $_GET['pidx'] ?? $input['pidx'] ?? '';
    if (!$pidx) {
        http_response_code(400);
        echo json_encode(['error' => 'Missing pidx.']);
        exit;
    }

    $stmt = $pdo->prepare("
        SELECT s.*, p.name AS plan_name, p.storage_gb, p.duration_days
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        WHERE s.pidx = ? AND s.user_id = ?
        LIMIT 1
    ");
    $stmt->execute([$pidx, $user['id']]);
    $sub = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$sub) {
        http_response_code(404);
        echo json_encode(['error' => 'Subscription not found.']);
        exit;
    }

    // Already activated — return idempotently without re-calling Khalti
    if (in_array($sub['status'], ['active', 'completed'], true)) {
        echo json_encode(buildStatusResponse($sub));
        exit;
    }

    $khaltiKey = getenv('KHALTI_SECRET_KEY') ?: ($_ENV['KHALTI_SECRET_KEY'] ?? '');
    if (!$khaltiKey) {
        http_response_code(503);
        echo json_encode(['error' => 'Payment gateway is not configured.']);
        exit;
    }

    // Use Khalti sandbox (dev) lookup endpoint
    $khaltiBase = rtrim(getenv('KHALTI_BASE_URL') ?: ($_ENV['KHALTI_BASE_URL'] ?? 'https://dev.khalti.com/api/v2'), '/');
    $result = khaltiPostJson($khaltiBase . '/epayment/lookup/', $khaltiKey, ['pidx' => $pidx], 'lookup');
    if (!$result['ok']) {
        http_response_code($result['http_status']);
        echo json_encode(['error' => $result['error']]);
        exit;
    }

    $lookup = $result['data'];

    // Khalti returns status as a string with mixed casing; normalise to lowercase
    $khaltiStatus = strtolower($lookup['status'] ?? '');

    if ($khaltiStatus === 'completed') {
        activateSubscription($pdo, $sub, $lookup['transaction_id'] ?? null);
        $sub['status'] = 'active';
        $sub['expires_at'] = fetchFreshExpiry($pdo, $sub['id']);
        echo json_encode(buildStatusResponse($sub));
        exit;
    }

    if (in_array($khaltiStatus, ['failed', 'canceled', 'expired'], true)) {
        $stmt = $pdo->prepare("UPDATE subscriptions SET status = 'failed' WHERE id = ?");
        $stmt->execute([$sub['id']]);
        echo json_encode(['status' => 'failed']);
        exit;
    }

    // Khalti status is still 'Pending' or 'Initiated'
    echo json_encode(['status' => 'pending']);
    exit;
}

// ---------- Status (pure read) ----------
if ($action === 'status') {
    $pidx = $_GET['pidx'] ?? '';
    if (!$pidx) {
        http_response_code(400);
        echo json_encode(['error' => 'Missing pidx.']);
        exit;
    }

    $stmt = $pdo->prepare("
        SELECT s.*, p.name AS plan_name, p.storage_gb, p.duration_days
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        WHERE s.pidx = ? AND s.user_id = ?
        LIMIT 1
    ");
    $stmt->execute([$pidx, $user['id']]);
    $sub = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$sub) {
        http_response_code(404);
        echo json_encode(['status' => 'not_found']);
        exit;
    }

    echo json_encode(buildStatusResponse($sub));
    exit;
}

http_response_code(400);
echo json_encode(['error' => 'Unknown action.']);

// ---------- Helpers ----------
function khaltiPostJson(string $url, string $khaltiKey, array $payload, string $context): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER     => [
            'Authorization: Key ' . $khaltiKey,
            'Content-Type: application/json',
        ],
        CURLOPT_POSTFIELDS     => json_encode($payload),
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT        => 15,
    ]);
    $resp  = curl_exec($ch);
    $errno = curl_errno($ch);
    $err   = curl_error($ch);
    $code  = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($errno !== 0) {
        error_log("Khalti {$context} cURL error (errno {$errno}): {$err}");
        $isTimeout = ($errno === CURLE_OPERATION_TIMEDOUT);
        return [
            'ok'          => false,
            'http_status' => $isTimeout ? 504 : 502,
            'error'       => $isTimeout
                ? 'Payment provider timed out. Please check your network or try again.'
                : 'Could not connect to payment provider. Please try again.',
        ];
    }

    $raw  = is_string($resp) ? $resp : '';
    $data = json_decode($raw, true);

    if ($code !== 200) {
        error_log("Khalti {$context} HTTP {$code}: {$raw}");
        $detail = is_array($data) ? ($data['detail'] ?? $data['error_key'] ?? null) : null;
        return [
            'ok'          => false,
            'http_status' => 502,
            'error'       => is_string($detail) && $detail !== ''
                ? "Payment provider error: {$detail}"
                : 'Payment provider rejected the request. Please try again.',
        ];
    }

    if (!is_array($data)) {
        error_log("Khalti {$context} invalid JSON (HTTP {$code}): {$raw}");
        return [
            'ok'          => false,
            'http_status' => 502,
            'error'       => 'Invalid response from payment provider. Please try again.',
        ];
    }

    return [
        'ok'            => true,
        'upstream_code' => $code,
        'raw'           => $raw,
        'data'          => $data,
    ];
}

function fetchFreshExpiry(PDO $pdo, int $subId): ?string
{
    $stmt = $pdo->prepare("SELECT expires_at FROM subscriptions WHERE id = ?");
    $stmt->execute([$subId]);
    return $stmt->fetchColumn() ?: null;
}

function activateSubscription(PDO $pdo, array $sub, ?string $txnId = null): void
{
    $expiresAt = null;
    if (!empty($sub['duration_days'])) {
        $expiresAt = (new DateTime())
            ->add(new DateInterval('P' . (int) $sub['duration_days'] . 'D'))
            ->format('Y-m-d H:i:s');
    }

    $sql = "UPDATE subscriptions
            SET status = 'active',
                started_at = NOW(),
                expires_at = :expires_at";
    $params = [':expires_at' => $expiresAt, ':id' => $sub['id']];

    if ($txnId !== null) {
        $sql .= ", khalti_txn_id = :txn";
        $params[':txn'] = $txnId;
    }

    $sql .= " WHERE id = :id";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    // Send order confirmation email
    $stmtUser = $pdo->prepare("SELECT email FROM users WHERE id = ?");
    $stmtUser->execute([$sub['user_id']]);
    $u = $stmtUser->fetch(PDO::FETCH_ASSOC);
    if ($u && !empty($u['email'])) {
        $planName = $sub['plan_name'] ?? 'Your Plan';
        $amount = $sub['amount'] ?? 0;
        sendOrderConfirmationEmail($u['email'], $planName, $amount);
    }
}

function buildStatusResponse(array $sub): array
{
    return [
        'status'     => $sub['status'],
        'plan_name'  => $sub['plan_name'] ?? null,
        'storage_gb' => isset($sub['storage_gb']) ? (int) $sub['storage_gb'] : null,
        'expires_at' => $sub['expires_at'] ?? null,
        'txn_id'     => $sub['khalti_txn_id'] ?? null,
    ];
}