<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';
require_once __DIR__ . '/credit_helper.php';

$data = json_decode(file_get_contents('php://input'), true);
$type = $data['type'] ?? 'po';
$id = $data['id'] ?? null;

if (!$id) {
    echo json_encode(['success' => false, 'message' => 'Missing ID']);
    exit;
}

try {
    $creditReversed = deleteRecordWithCreditReversal($pdo, $type, (int)$id);
    echo json_encode(['success' => true, 'credit_reversed' => $creditReversed]);
} catch (\Throwable $e) {
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
?>