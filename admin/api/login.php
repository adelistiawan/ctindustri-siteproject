<?php
session_start();
header('Content-Type: application/json');

if (($_GET['action'] ?? '') === 'logout') {
    define('SKIP_REMEMBER_RESTORE', true);
    require 'db_connect.php';
    if (function_exists('clearRememberCookie')) {
        clearRememberCookie($pdo);
    }
    session_unset();
    session_destroy();
    echo json_encode(['success' => true]);
    exit;
}

require 'db_connect.php';

$data = json_decode(file_get_contents('php://input'), true);
$username = $data['username'] ?? '';
$password = $data['password'] ?? '';
$rememberMe = !empty($data['rememberMe']);

$stmt = $pdo->prepare("SELECT * FROM users WHERE username = ?");
$stmt->execute([$username]);
$user = $stmt->fetch();

if ($user && password_verify($password, $user['password_hash'])) {
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_regenerate_id(true);
    }
    $_SESSION['user_id'] = $user['id'];
    $_SESSION['username'] = $user['username'];
    $_SESSION['role'] = $user['role'];

    if ($rememberMe) {
        issueRememberCookie($pdo, $user['id'], 30);
    } else {
        clearRememberCookie($pdo);
    }
    
    echo json_encode(['success' => true, 'role' => $user['role'], 'remembered' => $rememberMe]);
} else {
    echo json_encode(['success' => false, 'message' => 'Invalid username or password']);
}
?>