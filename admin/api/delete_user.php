<?php
session_start();
require 'db_connect.php';

$data = json_decode(file_get_contents('php://input'), true);
$username = $data['username'] ?? '';

if ($username === 'Hexille' || $username === 'user') {
    echo json_encode(['success' => false, 'message' => 'Protected system users cannot be deleted.']);
    exit;
}

try {
    $stmt = $pdo->prepare("DELETE FROM users WHERE username = ?");
    $stmt->execute([$username]);

    echo json_encode(['success' => true, 'message' => 'User deleted successfully.']);
} catch (\PDOException $e) {
    echo json_encode(['success' => false, 'message' => 'Error deleting user: ' . $e->getMessage()]);
}
?>