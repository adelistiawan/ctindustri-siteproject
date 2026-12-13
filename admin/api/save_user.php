<?php
// public_html/admin/api/save_user.php
session_start();
require 'db_connect.php';

// Read incoming JSON data from frontend
$data = json_decode(file_get_contents('php://input'), true);

$username = $data['username'] ?? '';
$password = $data['password'] ?? '';
$role = $data['role'] ?? 'User';
$validityDate = $data['validity_date'] ?? null;

if (empty($username)) {
    echo json_encode(['success' => false, 'message' => 'Username is required']);
    exit;
}

try {
    // If a password was provided, hash it securely. Otherwise, check if user exists for editing.
    if (!empty($password)) {
        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
        
        // Insert or update with new password
        $stmt = $pdo->prepare("INSERT INTO users (username, password_hash, role, validity_date) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role), validity_date = VALUES(validity_date)");
        $stmt->execute([$username, $hashedPassword, $role, $validityDate]);
    } else {
        // Update user details without overwriting their existing password
        $stmt = $pdo->prepare("UPDATE users SET role = ?, validity_date = ? WHERE username = ?");
        $stmt->execute([$role, $validityDate, $username]);
    }

    echo json_encode(['success' => true, 'message' => 'User saved successfully!']);
} catch (\PDOException $e) {
    echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
}
?>