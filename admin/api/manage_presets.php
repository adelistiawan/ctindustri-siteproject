<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';

$action = $_GET['action'] ?? '';
$username = $_SESSION['username'] ?? 'Hexille';

if ($action === 'get') {
    try {
        $stmt = $pdo->prepare("SELECT table_type, preset_name, columns_json FROM user_presets WHERE username = ?");
        $stmt->execute([$username]);
        $rows = $stmt->fetchAll();

        $presets = ['po' => [], 'invoice' => [], 'purchasing' => [], 'investor' => [], 'expenses' => []];
        foreach ($rows as $r) {
            $presets[$r['table_type']][$r['preset_name']] = json_decode($r['columns_json'], true);
        }
        echo json_encode(['success' => true, 'presets' => $presets]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'save') {
    $data = json_decode(file_get_contents('php://input'), true);
    try {
        $stmt = $pdo->prepare("INSERT INTO user_presets (username, table_type, preset_name, columns_json)
                               VALUES (?, ?, ?, ?)
                               ON DUPLICATE KEY UPDATE columns_json = VALUES(columns_json)");
        $stmt->execute([
            $username,
            $data['table_type'],
            $data['preset_name'],
            json_encode($data['columns'])
        ]);
        echo json_encode(['success' => true]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}
?>