<?php
session_start();
header('Content-Type: application/json');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
require 'db_connect.php';

$action = $_GET['action'] ?? '';
$username = $_SESSION['username'] ?? 'Hexille';

/**
 * Ensures delivery_orders and packing_lists schema supports full JSON payload persistence.
 * Must run OUTSIDE any transaction because DDL causes implicit commit in MySQL.
 */
function ensureDocumentStorage(PDO $pdo): void {
    $pdo->exec("CREATE TABLE IF NOT EXISTS delivery_orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        do_po_num VARCHAR(100) DEFAULT '',
        preset_name VARCHAR(255) DEFAULT '',
        ship_to TEXT NULL,
        do_date DATE NULL,
        payload_json LONGTEXT NULL,
        created_by VARCHAR(100) DEFAULT 'Hexille',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS delivery_order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        delivery_order_id INT NOT NULL,
        material_no VARCHAR(255) DEFAULT '',
        description TEXT NULL,
        qty VARCHAR(100) DEFAULT '',
        uom VARCHAR(50) DEFAULT '',
        pn VARCHAR(255) DEFAULT '',
        remark VARCHAR(255) DEFAULT '',
        INDEX idx_do_items_parent (delivery_order_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS packing_lists (
        id INT AUTO_INCREMENT PRIMARY KEY,
        slip_number VARCHAR(150) DEFAULT '',
        preset_name VARCHAR(255) DEFAULT '',
        payload_json LONGTEXT NULL,
        created_by VARCHAR(100) DEFAULT 'Hexille',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS packing_list_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        packing_list_id INT NOT NULL,
        item_name TEXT NULL,
        INDEX idx_pl_items_parent (packing_list_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS packing_list_boxes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        packing_list_id INT NOT NULL,
        packing_detail TEXT NULL,
        INDEX idx_pl_boxes_parent (packing_list_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $doCol = $pdo->query("SHOW COLUMNS FROM delivery_orders LIKE 'payload_json'")->fetch();
    if (!$doCol) {
        $pdo->exec("ALTER TABLE delivery_orders ADD COLUMN payload_json LONGTEXT NULL");
    }

    $plCol = $pdo->query("SHOW COLUMNS FROM packing_lists LIKE 'payload_json'")->fetch();
    if (!$plCol) {
        $pdo->exec("ALTER TABLE packing_lists ADD COLUMN payload_json LONGTEXT NULL");
    }

    $doPresetCol = $pdo->query("SHOW COLUMNS FROM delivery_orders LIKE 'preset_name'")->fetch();
    if (!$doPresetCol) {
        $pdo->exec("ALTER TABLE delivery_orders ADD COLUMN preset_name VARCHAR(255) DEFAULT '' AFTER do_po_num");
    }

    $plPresetCol = $pdo->query("SHOW COLUMNS FROM packing_lists LIKE 'preset_name'")->fetch();
    if (!$plPresetCol) {
        $pdo->exec("ALTER TABLE packing_lists ADD COLUMN preset_name VARCHAR(255) DEFAULT '' AFTER slip_number");
    }
}

try {
    ensureDocumentStorage($pdo);
} catch (\PDOException $e) {
    echo json_encode(['success' => false, 'message' => 'Failed to initialize document tables: ' . $e->getMessage()]);
    exit;
}

// --- DELIVERY ORDERS ---
if ($action === 'save_do') {
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $doc = is_array($input['doc'] ?? null) ? $input['doc'] : $input;
    $poNum = trim((string)($doc['poNum'] ?? $input['do_number'] ?? ''));
    $presetName = trim((string)($doc['presetName'] ?? $input['preset_name'] ?? ''));
    if ($presetName === '') {
        $presetName = $poNum !== '' ? $poNum : ('DO-' . date('YmdHis'));
    }
    $doc['presetName'] = $presetName;
    $shipTo = (string)($doc['shipTo'] ?? $input['customer'] ?? '');
    $items = is_array($doc['items'] ?? null) ? $doc['items'] : (is_array($input['items'] ?? null) ? $input['items'] : []);
    $payloadJson = json_encode($doc, JSON_UNESCAPED_UNICODE);
    $existingId = !empty($input['id']) ? (int)$input['id'] : 0;
    $overwrite = !empty($input['overwrite']);

    try {
        $pdo->beginTransaction();

        $doId = 0;
        if ($overwrite && $existingId > 0) {
            $upd = $pdo->prepare("UPDATE delivery_orders SET do_po_num = ?, preset_name = ?, ship_to = ?, payload_json = ?, created_by = ? WHERE id = ?");
            $upd->execute([$poNum !== '' ? $poNum : ('DO-' . time()), $presetName, $shipTo, $payloadJson, $username, $existingId]);
            $chk = $pdo->prepare("SELECT id FROM delivery_orders WHERE id = ?");
            $chk->execute([$existingId]);
            if ($chk->fetchColumn()) {
                $doId = $existingId;
                $pdo->prepare("DELETE FROM delivery_order_items WHERE delivery_order_id = ?")->execute([$doId]);
            }
        }

        if ($doId === 0) {
            $stmt = $pdo->prepare("INSERT INTO delivery_orders (do_po_num, preset_name, ship_to, do_date, payload_json, created_by) VALUES (?, ?, ?, CURDATE(), ?, ?)");
            $stmt->execute([
                $poNum !== '' ? $poNum : ('DO-' . time()),
                $presetName,
                $shipTo,
                $payloadJson,
                $username
            ]);
            $doId = (int)$pdo->lastInsertId();
        }

        if (!empty($items)) {
            $itemStmt = $pdo->prepare("INSERT INTO delivery_order_items (delivery_order_id, material_no, description, qty, uom, pn, remark) VALUES (?, ?, ?, ?, ?, ?, ?)");
            foreach ($items as $it) {
                $itemStmt->execute([
                    $doId,
                    $it['mat'] ?? '',
                    $it['desc'] ?? '',
                    (float)str_replace([',', '.'], ['', '.'], preg_replace('/[^0-9.,]/', '', (string)($it['qty'] ?? '0'))),
                    $it['uom'] ?? '',
                    $it['pn'] ?? '',
                    $it['remark'] ?? ''
                ]);
            }
        }

        if ($pdo->inTransaction()) {
            $pdo->commit();
        }
        echo json_encode(['success' => true, 'id' => $doId]);
    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'get_dos') {
    try {
        $rows = $pdo->query("SELECT * FROM delivery_orders ORDER BY id DESC")->fetchAll();
        $itemStmt = $pdo->prepare("SELECT material_no, description, qty, uom, pn, remark FROM delivery_order_items WHERE delivery_order_id = ? ORDER BY id ASC");

        $result = [];
        foreach ($rows as $row) {
            $doc = null;
            if (!empty($row['payload_json'])) {
                $decoded = json_decode($row['payload_json'], true);
                if (is_array($decoded)) {
                    $doc = $decoded;
                }
            }
            if (!$doc) {
                $itemStmt->execute([$row['id']]);
                $dbItems = $itemStmt->fetchAll();
                $items = array_map(function($it) {
                    return [
                        'mat' => $it['material_no'] ?? '',
                        'desc' => $it['description'] ?? '',
                        'qty' => (string)($it['qty'] ?? ''),
                        'uom' => $it['uom'] ?? '',
                        'pn' => $it['pn'] ?? '',
                        'remark' => $it['remark'] ?? ''
                    ];
                }, $dbItems);
                $doc = [
                    'poNum' => $row['do_po_num'] ?? '',
                    'shipTo' => $row['ship_to'] ?? '',
                    'date' => $row['do_date'] ?? '',
                    'items' => $items
                ];
            }
            $doc['id'] = (int)$row['id'];
            $doc['presetName'] = trim((string)($doc['presetName'] ?? $row['preset_name'] ?? ''));
            $doc['createdAt'] = $doc['createdAt'] ?? ($row['created_at'] ?? '');
            $result[] = $doc;
        }
        echo json_encode(['success' => true, 'data' => $result]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- PACKING LISTS ---
if ($action === 'save_pl') {
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $doc = is_array($input['doc'] ?? null) ? $input['doc'] : $input;
    $plNum = trim((string)($doc['plNum'] ?? $input['pl_number'] ?? ''));
    $presetName = trim((string)($doc['presetName'] ?? $input['preset_name'] ?? ''));
    if ($presetName === '') {
        $poRef = trim((string)($doc['poNum'] ?? ''));
        $presetName = $poRef !== '' ? $poRef : ($plNum !== '' ? $plNum : ('PL-' . date('YmdHis')));
    }
    $doc['presetName'] = $presetName;
    $items = is_array($doc['items'] ?? null) ? $doc['items'] : (is_array($input['items'] ?? null) ? $input['items'] : []);
    $boxes = is_array($doc['packing'] ?? null) ? $doc['packing'] : (is_array($input['boxes'] ?? null) ? $input['boxes'] : []);
    $payloadJson = json_encode($doc, JSON_UNESCAPED_UNICODE);
    $existingId = !empty($input['id']) ? (int)$input['id'] : 0;
    $overwrite = !empty($input['overwrite']);

    try {
        $pdo->beginTransaction();

        $plId = 0;
        if ($overwrite && $existingId > 0) {
            $upd = $pdo->prepare("UPDATE packing_lists SET slip_number = ?, preset_name = ?, payload_json = ?, created_by = ? WHERE id = ?");
            $upd->execute([$plNum !== '' ? $plNum : ('PL-' . time()), $presetName, $payloadJson, $username, $existingId]);
            $chk = $pdo->prepare("SELECT id FROM packing_lists WHERE id = ?");
            $chk->execute([$existingId]);
            if ($chk->fetchColumn()) {
                $plId = $existingId;
                $pdo->prepare("DELETE FROM packing_list_items WHERE packing_list_id = ?")->execute([$plId]);
                $pdo->prepare("DELETE FROM packing_list_boxes WHERE packing_list_id = ?")->execute([$plId]);
            }
        }

        if ($plId === 0) {
            $stmt = $pdo->prepare("INSERT INTO packing_lists (slip_number, preset_name, payload_json, created_by) VALUES (?, ?, ?, ?)");
            $stmt->execute([
                $plNum !== '' ? $plNum : ('PL-' . time()),
                $presetName,
                $payloadJson,
                $username
            ]);
            $plId = (int)$pdo->lastInsertId();
        }

        if (!empty($items)) {
            $itemStmt = $pdo->prepare("INSERT INTO packing_list_items (packing_list_id, item_name) VALUES (?, ?)");
            foreach ($items as $it) {
                $itemStmt->execute([$plId, $it['text'] ?? $it['desc'] ?? '']);
            }
        }

        if (!empty($boxes)) {
            $boxStmt = $pdo->prepare("INSERT INTO packing_list_boxes (packing_list_id, packing_detail) VALUES (?, ?)");
            foreach ($boxes as $bx) {
                $boxStmt->execute([$plId, $bx['text'] ?? $bx['packDetail'] ?? '']);
            }
        }

        if ($pdo->inTransaction()) {
            $pdo->commit();
        }
        echo json_encode(['success' => true, 'id' => $plId]);
    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'get_pls') {
    try {
        $rows = $pdo->query("SELECT * FROM packing_lists ORDER BY id DESC")->fetchAll();
        $itemStmt = $pdo->prepare("SELECT item_name FROM packing_list_items WHERE packing_list_id = ? ORDER BY id ASC");
        $boxStmt = $pdo->prepare("SELECT packing_detail FROM packing_list_boxes WHERE packing_list_id = ? ORDER BY id ASC");

        $result = [];
        foreach ($rows as $row) {
            $doc = null;
            if (!empty($row['payload_json'])) {
                $decoded = json_decode($row['payload_json'], true);
                if (is_array($decoded)) {
                    $doc = $decoded;
                }
            }
            if (!$doc) {
                $itemStmt->execute([$row['id']]);
                $dbItems = $itemStmt->fetchAll();
                $boxStmt->execute([$row['id']]);
                $dbBoxes = $boxStmt->fetchAll();
                $doc = [
                    'plNum' => $row['slip_number'] ?? '',
                    'poNum' => '',
                    'poItem' => '',
                    'cityDate' => '',
                    'shipTo' => '',
                    'images' => [],
                    'items' => array_map(fn($it) => ['desc' => $it['item_name'] ?? ''], $dbItems),
                    'packing' => array_map(fn($bx) => ['packDetail' => $bx['packing_detail'] ?? ''], $dbBoxes)
                ];
            }
            $doc['id'] = (int)$row['id'];
            $doc['presetName'] = trim((string)($doc['presetName'] ?? $row['preset_name'] ?? ''));
            $doc['createdAt'] = $doc['createdAt'] ?? ($row['created_at'] ?? '');
            $result[] = $doc;
        }
        echo json_encode(['success' => true, 'data' => $result]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

echo json_encode(['success' => false, 'message' => 'Unknown action']);
?>