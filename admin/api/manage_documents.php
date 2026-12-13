<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';

$action = $_GET['action'] ?? '';
$username = $_SESSION['username'] ?? 'Hexille';

// --- DELIVERY ORDERS ---
if ($action === 'save_do') {
    $input = json_decode(file_get_contents('php://input'), true);
    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare("INSERT INTO delivery_orders (do_po_num, ship_to, do_date, created_by) VALUES (?, ?, CURDATE(), ?)");
        $stmt->execute([
            $input['do_number'] ?? 'DO-' . time(),
            $input['customer'] ?? '',
            $username
        ]);
        $doId = $pdo->lastInsertId();

        if (!empty($input['items']) && is_array($input['items'])) {
            $itemStmt = $pdo->prepare("INSERT INTO delivery_order_items (delivery_order_id, material_no, description, qty, uom, pn, remark) VALUES (?, ?, ?, ?, ?, ?, ?)");
            foreach ($input['items'] as $it) {
                $itemStmt->execute([
                    $doId,
                    $it['mat'] ?? '',
                    $it['desc'] ?? '',
                    (float)($it['qty'] ?? 0),
                    $it['uom'] ?? '',
                    $it['pn'] ?? '',
                    $it['remark'] ?? ''
                ]);
            }
        }

        $pdo->commit();
        echo json_encode(['success' => true, 'id' => $doId]);
    } catch (\PDOException $e) {
        $pdo->rollBack();
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'get_dos') {
    try {
        $stmt = $pdo->prepare("SELECT * FROM delivery_orders WHERE created_by = ? ORDER BY created_at DESC");
        $stmt->execute([$username]);
        echo json_encode(['success' => true, 'data' => $stmt->fetchAll()]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- PACKING LISTS ---
if ($action === 'save_pl') {
    $input = json_decode(file_get_contents('php://input'), true);
    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare("INSERT INTO packing_lists (slip_number, created_by) VALUES (?, ?)");
        $stmt->execute([
            $input['pl_number'] ?? 'PL-' . time(),
            $username
        ]);
        $plId = $pdo->lastInsertId();

        if (!empty($input['items']) && is_array($input['items'])) {
            $itemStmt = $pdo->prepare("INSERT INTO packing_list_items (packing_list_id, item_name) VALUES (?, ?)");
            foreach ($input['items'] as $it) {
                $itemStmt->execute([$plId, $it['text'] ?? $it['desc'] ?? '']);
            }
        }

        if (!empty($input['boxes']) && is_array($input['boxes'])) {
            $boxStmt = $pdo->prepare("INSERT INTO packing_list_boxes (packing_list_id, packing_detail) VALUES (?, ?)");
            foreach ($input['boxes'] as $bx) {
                $boxStmt->execute([$plId, $bx['text'] ?? $bx['packDetail'] ?? '']);
            }
        }

        $pdo->commit();
        echo json_encode(['success' => true, 'id' => $plId]);
    } catch (\PDOException $e) {
        $pdo->rollBack();
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'get_pls') {
    try {
        $stmt = $pdo->prepare("SELECT * FROM packing_lists WHERE created_by = ? ORDER BY created_at DESC");
        $stmt->execute([$username]);
        echo json_encode(['success' => true, 'data' => $stmt->fetchAll()]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}
?>