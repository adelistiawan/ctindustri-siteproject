<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';

$action = $_GET['action'] ?? '';

// 1. SECURE SESSION ENDPOINT FOR FRONTEND
if ($action === 'current') {
    if (isset($_SESSION['username'])) {
        echo json_encode([
            'success' => true,
            'username' => $_SESSION['username'],
            'role' => $_SESSION['role'] ?? 'User'
        ]);
    } else {
        echo json_encode(['success' => false, 'message' => 'Not logged in']);
    }
    exit;
}

// 2. ROLE-BASED ACCESS CONTROL (RBAC)
if (($_SESSION['role'] ?? '') !== 'Administrator') {
    echo json_encode(['success' => false, 'message' => 'Unauthorized access. Administrators only.']);
    exit;
}

// 3. FETCH USERS
try {
    $stmt = $pdo->query("SELECT id, username, role, validity_date FROM users ORDER BY created_at DESC");
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(['success' => true, 'users' => $users]);
    
} catch (\PDOException $e) {
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
?>