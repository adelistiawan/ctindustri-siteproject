<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';

try {
    $operations = $pdo->query("SELECT * FROM master_operations ORDER BY company_code ASC, purchase_group ASC")->fetchAll();
    $categories = $pdo->query("SELECT name FROM master_categories ORDER BY name ASC")->fetchAll(PDO::FETCH_COLUMN);
    $manufactures = $pdo->query("SELECT name FROM master_manufactures ORDER BY name ASC")->fetchAll(PDO::FETCH_COLUMN);
    $statuses = $pdo->query("SELECT type, name FROM master_statuses")->fetchAll();

    $poStatuses = [];
    $invStatuses = [];
    foreach ($statuses as $st) {
        if ($st['type'] === 'po') $poStatuses[] = $st['name'];
        else $invStatuses[] = $st['name'];
    }

    echo json_encode([
        'success' => true,
        'operations' => $operations,
        'categories' => $categories,
        'manufactures' => $manufactures,
        'poStatuses' => $poStatuses,
        'invStatuses' => $invStatuses
    ]);
} catch (\PDOException $e) {
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
?>