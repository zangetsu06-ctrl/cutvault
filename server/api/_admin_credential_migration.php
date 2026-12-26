<?php
/**
 * _admin_credential_migration.php
 *
 * Run this ONCE via browser: http://localhost/cutvault/server/api/_admin_credential_migration.php
 *
 * What it does:
 *  1. Demotes all existing 'admin' users to 'user' role.
 *  2. Creates (or upserts) the new admin account:
 *       Email:    adim@123.com
 *       Password: Admin@ishere
 *       Role:     admin
 */

require_once __DIR__ . '/db.php';

header('Content-Type: text/html; charset=utf-8');

$log = [];

try {
    // 1. Demote all current admins to regular users
    $stmt = $pdo->prepare("UPDATE users SET role = 'user' WHERE role = 'admin'");
    $stmt->execute();
    $demoted = $stmt->rowCount();
    $log[] = "✅ Demoted {$demoted} existing admin account(s) to 'user'.";

    // 2. Check if the new admin email already exists
    $newEmail    = 'adim@123.com';
    $newPassword = 'Admin@ishere';
    $newUsername = 'admin_main';

    $check = $pdo->prepare("SELECT id FROM users WHERE email = ?");
    $check->execute([$newEmail]);
    $existing = $check->fetch(PDO::FETCH_ASSOC);

    $hashed = password_hash($newPassword, PASSWORD_BCRYPT);

    if ($existing) {
        // Update existing record → make it admin
        $upd = $pdo->prepare("UPDATE users SET role = 'admin', password = ?, username = ? WHERE email = ?");
        $upd->execute([$hashed, $newUsername, $newEmail]);
        $log[] = "✅ Existing account '{$newEmail}' updated → role set to 'admin', password reset.";
    } else {
        // Insert brand-new admin
        $ins = $pdo->prepare(
            "INSERT INTO users (username, email, password, role, last_login_at, last_active_at)
             VALUES (?, ?, ?, 'admin', NOW(), NOW())"
        );
        $ins->execute([$newUsername, $newEmail, $hashed]);
        $log[] = "✅ New admin account created: email='{$newEmail}', username='{$newUsername}'.";
    }

    $log[] = "<strong>Migration complete.</strong> You can now log in as:<br>"
           . "&nbsp;&nbsp;Email: <code>{$newEmail}</code><br>"
           . "&nbsp;&nbsp;Password: <code>{$newPassword}</code>";

} catch (Throwable $e) {
    $log[] = "❌ Error: " . htmlspecialchars($e->getMessage());
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Admin Credential Migration</title>
  <style>
    body { font-family: monospace; padding: 2rem; background: #0f0f12; color: #e4e4e7; }
    .ok  { color: #4ade80; }
    .err { color: #f87171; }
    pre  { background: #18181b; padding: 1rem; border-radius: 8px; line-height: 1.8; }
  </style>
</head>
<body>
  <h2>CutVault — Admin Credential Migration</h2>
  <pre><?php foreach ($log as $line) echo "<span class='ok'>{$line}</span>\n"; ?></pre>
  <p style="color:#71717a">You can safely delete this file after running it.</p>
</body>
</html>
