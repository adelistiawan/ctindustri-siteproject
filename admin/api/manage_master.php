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

/**
 * Ensure master_statuses.type supports custom types ('investor', 'expenses')
 * and seeds default statuses when missing.
 */
function ensureExtraStatusSupport($pdo) {
    try {
        $col = $pdo->query("SHOW COLUMNS FROM master_statuses LIKE 'type'")->fetch(PDO::FETCH_ASSOC);
        if ($col && isset($col['Type']) && stripos($col['Type'], 'enum(') === 0) {
            $pdo->exec("ALTER TABLE master_statuses MODIFY COLUMN `type` VARCHAR(50) NOT NULL");
        }
        // Repair rows where non-strict ENUM truncated 'investor' to ''
        $pdo->exec("UPDATE master_statuses SET `type` = 'investor' WHERE `type` = '' AND `name` IN ('Lunas', 'Belum Lunas', 'Diperpanjang')");
        $invCount = (int)$pdo->query("SELECT COUNT(*) FROM master_statuses WHERE LOWER(`type`) = 'investor'")->fetchColumn();
        if ($invCount === 0) {
            $ins = $pdo->prepare("INSERT INTO master_statuses (`type`, `name`) VALUES ('investor', ?)");
            foreach (['Lunas', 'Belum Lunas', 'Diperpanjang'] as $defaultStatus) {
                $ins->execute([$defaultStatus]);
            }
        }
        $expCount = (int)$pdo->query("SELECT COUNT(*) FROM master_statuses WHERE LOWER(`type`) IN ('expenses', 'expense')")->fetchColumn();
        if ($expCount === 0) {
            $ins = $pdo->prepare("INSERT INTO master_statuses (`type`, `name`) VALUES ('expenses', ?)");
            foreach (['Operasional', 'Hutang', 'Investasi', 'Pembelian Material'] as $defaultStatus) {
                $ins->execute([$defaultStatus]);
            }
        }
    } catch (\Throwable $e) {
        // Non-fatal: proceed even if ALTER/UPDATE permissions are restricted
    }
}

// ========================================================
// 1. GET ALL MASTER DATA (Allowed for ALL users so dropdowns work)
// ========================================================
if ($action === 'get_all') {
    ensureExtraStatusSupport($pdo);
    try {
        $operations = $pdo->query("SELECT * FROM master_operations ORDER BY company_code ASC, purchase_group ASC")->fetchAll(PDO::FETCH_ASSOC);
        $categories = $pdo->query("SELECT id, name FROM master_categories ORDER BY name ASC")->fetchAll(PDO::FETCH_ASSOC);
        $manufactures = $pdo->query("SELECT id, name FROM master_manufactures ORDER BY name ASC")->fetchAll(PDO::FETCH_ASSOC);
        $uom = $pdo->query("SELECT id, code, description FROM master_uom ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $poStatuses = $pdo->query("SELECT id, name FROM master_statuses WHERE LOWER(type) = 'po' ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $invStatuses = $pdo->query("SELECT id, name FROM master_statuses WHERE LOWER(type) IN ('invoice', 'inv') ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $investorStatuses = $pdo->query("SELECT id, name FROM master_statuses WHERE LOWER(type) = 'investor' ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $expenseStatuses = $pdo->query("SELECT id, name FROM master_statuses WHERE LOWER(type) IN ('expenses', 'expense') ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            'success' => true,
            'operations' => $operations ?: [],
            'categories' => $categories ?: [],
            'manufactures' => $manufactures ?: [],
            'uom' => $uom ?: [],
            'poStatuses' => $poStatuses ?: [],
            'invStatuses' => $invStatuses ?: [],
            'investorStatuses' => $investorStatuses ?: [],
            'expenseStatuses' => $expenseStatuses ?: []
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

// 5. DELETE ALL MASTER RECORDS (Typed phrase required)
if ($action === 'delete_all') {
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $confirmation = trim((string)($input['confirmation'] ?? ''));
    if ($confirmation !== "i'm sure want to reset this data") {
        echo json_encode([
            'success' => false,
            'message' => "Confirmation text did not match. Please type exactly: i'm sure want to reset this data"
        ]);
        exit;
    }

    $target = trim((string)($input['entity'] ?? $entity));
    $tables = [
        'category' => 'master_categories',
        'manufacture' => 'master_manufactures',
        'uom' => 'master_uom',
        'status' => 'master_statuses',
        'operation' => 'master_operations'
    ];

    try {
        $toClear = [];
        if ($target === '' || $target === 'all') {
            $toClear = array_values($tables);
            $msg = 'All Master Data records (UoM, Categories, Manufacturers, Statuses, Logistics Matrix) have been deleted.';
        } elseif (isset($tables[$target])) {
            $toClear = [$tables[$target]];
            $msg = "All Master Data records in \"{$target}\" have been deleted.";
        } else {
            echo json_encode(['success' => false, 'message' => 'Invalid Master Data entity.']);
            exit;
        }

        foreach ($toClear as $tbl) {
            $pdo->exec("DELETE FROM {$tbl}");
            try {
                $pdo->exec("ALTER TABLE {$tbl} AUTO_INCREMENT = 1");
            } catch (\Throwable $ddlErr) {}
        }
        echo json_encode(['success' => true, 'message' => $msg]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'DB Error: ' . $e->getMessage()]);
    }
    exit;
}
?>