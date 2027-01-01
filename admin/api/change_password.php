<?php
require_once __DIR__ . '/db_connect.php';
require_once __DIR__ . '/user_auth_helper.php';
require_once __DIR__ . '/remember_helper.php';

header('Content-Type: application/json');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if (empty($_SESSION['user_id']) || empty($_SESSION['username'])) {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => 'Authentication required.']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input)) {
    $input = $_POST;
}

$newPassword = (string)($input['newPassword'] ?? '');
$confirmPassword = (string)($input['confirmPassword'] ?? '');

if (strlen($newPassword) < 4) {
    echo json_encode(['success' => false, 'message' => 'Password must be at least 4 characters.']);
    exit;
}

if ($newPassword !== $confirmPassword) {
    echo json_encode(['success' => false, 'message' => 'Passwords do not match.']);
    exit;
}

try {
    ensureUsersAuthColumns($pdo);
    $userId = (int)$_SESSION['user_id'];
    $hash = password_hash($newPassword, PASSWORD_DEFAULT);

    $stmt = $pdo->prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?");
    $stmt->execute([$hash, $userId]);

    $_SESSION['must_change_password'] = false;

    if (function_exists('revokeUserRememberTokens')) {
        revokeUserRememberTokens($pdo, $userId);
    }

    echo json_encode(['success' => true, 'message' => 'Password updated successfully.']);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Failed to update password.']);
}
