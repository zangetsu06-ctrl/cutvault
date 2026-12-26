<?php
require_once __DIR__ . '/db.php';

try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS user_searches (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        query VARCHAR(255) NOT NULL,
        searched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX (user_id)
    )");
    echo "OK: user_searches table created or exists.\n";
} catch (PDOException $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
}

try {
    // Just in case user_downloads isn't created properly
    $pdo->exec("CREATE TABLE IF NOT EXISTS user_downloads (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        asset_id INT NOT NULL,
        downloaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX (user_id)
    )");
    echo "OK: user_downloads table created or exists.\n";
} catch (PDOException $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
}
