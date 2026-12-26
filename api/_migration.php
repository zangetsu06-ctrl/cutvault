<?php
// Add missing reset columns to users table + run price migration
require_once __DIR__ . '/db.php';

echo "--- Adding reset_token and reset_expires columns ---\n";
try {
    $pdo->exec("ALTER TABLE users ADD COLUMN reset_token VARCHAR(255) DEFAULT NULL, ADD COLUMN reset_expires DATETIME DEFAULT NULL");
    echo "OK: Columns added.\n";
} catch (PDOException $e) {
    if (strpos($e->getMessage(), 'Duplicate column') !== false) {
        echo "SKIP: Columns already exist.\n";
    } else {
        echo "ERROR: " . $e->getMessage() . "\n";
    }
}

echo "\n--- Updating plan prices ---\n";
$plans = ['pro_monthly' => 5000, 'pro_annual' => 45000];
foreach ($plans as $slug => $price) {
    $s = $pdo->prepare("UPDATE plans SET price_np = ? WHERE slug = ?");
    $s->execute([$price, $slug]);
    echo ($s->rowCount() > 0 ? "Updated" : "No change") . ": $slug => NPR $price\n";
}

$rows = $pdo->query("SELECT slug, price_np FROM plans WHERE slug IN ('pro_monthly','pro_annual')")->fetchAll();
foreach ($rows as $r) {
    $paisa = $r['price_np'] * 100;
    echo "  VERIFY: " . $r['slug'] . " = NPR " . $r['price_np'] . " (" . $paisa . " Paisa)\n";
}

echo "\nDone!\n";
