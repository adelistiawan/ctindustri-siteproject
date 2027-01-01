<?php
require_once '/home/n1607132/db_config.php';

$charset = 'utf8mb4';
$dsn = "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=$charset";

$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    require_once __DIR__ . '/remember_helper.php';
    if (!defined('SKIP_REMEMBER_RESTORE') && session_status() === PHP_SESSION_ACTIVE && !isset($_SESSION['username'])) {
        restoreSessionFromRememberCookie($pdo);
    }
} catch (\PDOException $e) {
    echo json_encode(['success' => false, 'message' => 'Database connection failed']);
    exit;
}
?>