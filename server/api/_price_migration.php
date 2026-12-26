<?php
require_once __DIR__ . "/db.php";
$plans = ["pro_monthly" => 5000, "pro_annual" => 45000];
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

