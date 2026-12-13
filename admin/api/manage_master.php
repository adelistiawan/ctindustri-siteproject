<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';

// Ensure the user is logged in
if (!isset($_SESSION['username'])) {
    echo json_encode(['success' => false, 'message' => 'Not logged in']);
    exit;
}

$action = $_GET['action'] ?? 'get_all';
$entity = $_GET['entity'] ?? '';
$userRole = $_SESSION['role'] ?? 'User';

// ========================================================
// 1. GET ALL MASTER DATA (Allowed for ALL users so dropdowns work)
// ========================================================
if ($action === 'get_all') {
    try {
        $operations = $pdo->query("SELECT * FROM master_operations ORDER BY company_code ASC, purchase_group ASC")->fetchAll(PDO::FETCH_ASSOC);
        $categories = $pdo->query("SELECT id, name FROM master_categories ORDER BY name ASC")->fetchAll(PDO::FETCH_ASSOC);
        $manufactures = $pdo->query("SELECT id, name FROM master_manufactures ORDER BY name ASC")->fetchAll(PDO::FETCH_ASSOC);
        $uom = $pdo->query("SELECT id, code, description FROM master_uom ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $poStatuses = $pdo->query("SELECT id, name FROM master_statuses WHERE LOWER(type) = 'po' ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $invStatuses = $pdo->query("SELECT id, name FROM master_statuses WHERE LOWER(type) IN ('invoice', 'inv') ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            'success' => true,
            'operations' => $operations ?: [],
            'categories' => $categories ?: [],
            'manufactures' => $manufactures ?: [],
            'uom' => $uom ?: [],
            'poStatuses' => $poStatuses ?: [],
            'invStatuses' => $invStatuses ?: []
        ]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'DB Error: ' . $e->getMessage()]);
    }
    exit;
}

// ========================================================
// ROLE-BASED ACCESS CONTROL (RBAC) FOR MODIFICATIONS
// Only Administrators can Add, Edit, or Delete Master Data
// ========================================================
if ($userRole !== 'Administrator') {
    echo json_encode(['success' => false, 'message' => 'Unauthorized access. Administrators only.']);
    exit;
}

// 2. ADD MASTER RECORD
if ($action === 'add') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!$input) { echo json_encode(['success' => false, 'message' => 'No data received']); exit; }
    
    try {
        if ($entity === 'category') {
            $stmt = $pdo->prepare("INSERT INTO master_categories (name) VALUES (?)");
            $stmt->execute([trim($input['name'])]);
        } elseif ($entity === 'manufacture') {
            $stmt = $pdo->prepare("INSERT INTO master_manufactures (name) VALUES (?)");
            $stmt->execute([trim($input['name'])]);
        } elseif ($entity === 'uom') {
            $stmt = $pdo->prepare("INSERT INTO master_uom (code, description) VALUES (?, ?)");
            $stmt->execute([strtoupper(trim($input['code'])), trim($input['description'] ?? '')]);
        } elseif ($entity === 'status') {
            $stmt = $pdo->prepare("INSERT INTO master_statuses (type, name) VALUES (?, ?)");
            $stmt->execute([$input['type'], trim($input['name'])]);
        } elseif ($entity === 'operation') {
            $stmt = $pdo->prepare("INSERT INTO master_operations (company_code, customer, purchase_org, purchase_group, requisitioner_address, delivery_term, transport_term, transport_term_desc, transport_location) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $input['company_code'], $input['customer'], $input['purchase_org'],
                $input['purchase_group'], $input['requisitioner_address'],
                $input['delivery_term'] ?? 'Transport Condition',
                $input['transport_term'], $input['transport_term_desc'], $input['transport_location']
            ]);
        }
        echo json_encode(['success' => true]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'DB Error: ' . $e->getMessage()]);
    }
    exit;
}

// 3. EDIT MASTER RECORD
if ($action === 'edit') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = (int)($input['id'] ?? 0);
    if (!$id) { echo json_encode(['success' => false, 'message' => 'No ID provided']); exit; }

    try {
        if ($entity === 'category') {
            $stmt = $pdo->prepare("UPDATE master_categories SET name=? WHERE id=?");
            $stmt->execute([trim($input['name']), $id]);
        } elseif ($entity === 'manufacture') {
            $stmt = $pdo->prepare("UPDATE master_manufactures SET name=? WHERE id=?");
            $stmt->execute([trim($input['name']), $id]);
        } elseif ($entity === 'uom') {
            $stmt = $pdo->prepare("UPDATE master_uom SET code=?, description=? WHERE id=?");
            $stmt->execute([strtoupper(trim($input['code'])), trim($input['description'] ?? ''), $id]);
        } elseif ($entity === 'status') {
            $stmt = $pdo->prepare("UPDATE master_statuses SET type=?, name=? WHERE id=?");
            $stmt->execute([$input['type'], trim($input['name']), $id]);
        } elseif ($entity === 'operation') {
            $stmt = $pdo->prepare("UPDATE master_operations SET company_code=?, customer=?, purchase_org=?, purchase_group=?, requisitioner_address=?, delivery_term=?, transport_term=?, transport_term_desc=?, transport_location=? WHERE id=?");
            $stmt->execute([
                $input['company_code'], $input['customer'], $input['purchase_org'],
                $input['purchase_group'], $input['requisitioner_address'],
                $input['delivery_term'] ?? 'Transport Condition',
                $input['transport_term'], $input['transport_term_desc'], $input['transport_location'], $id
            ]);
        }
        echo json_encode(['success' => true]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'DB Error: ' . $e->getMessage()]);
    }
    exit;
}

// 4. DELETE MASTER RECORD
if ($action === 'delete') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = (int)($input['id'] ?? 0);
    $tables = [
        'category' => 'master_categories',
        'manufacture' => 'master_manufactures',
        'uom' => 'master_uom',
        'status' => 'master_statuses',
        'operation' => 'master_operations'
    ];

    if (!isset($tables[$entity]) || !$id) {
        echo json_encode(['success' => false, 'message' => 'Invalid parameters']);
        exit;
    }

    try {
        $table = $tables[$entity];
        $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ?");
        $stmt->execute([$id]);
        echo json_encode(['success' => true]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'DB Error: ' . $e->getMessage()]);
    }
    exit;
}
?>