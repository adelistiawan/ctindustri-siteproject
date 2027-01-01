<?php
session_start();
header('Content-Type: application/json');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
require 'db_connect.php';
require_once 'onedrive_helper.php';

$action = $_GET['action'] ?? '';
$username = $_SESSION['username'] ?? 'Hexille';

function ensureProofTable(PDO $pdo): void {
    if ($pdo->inTransaction()) return;
    $pdo->exec("CREATE TABLE IF NOT EXISTS proof_of_transfers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        record_type VARCHAR(30) NOT NULL,
        record_id INT NOT NULL DEFAULT 0,
        reference_key VARCHAR(255) NOT NULL DEFAULT '',
        file_name VARCHAR(255) NOT NULL DEFAULT '',
        file_path VARCHAR(500) NOT NULL DEFAULT '',
        mime_type VARCHAR(120) DEFAULT '',
        file_size INT NOT NULL DEFAULT 0,
        notes VARCHAR(500) DEFAULT '',
        uploaded_by VARCHAR(100) DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_proof_lookup (record_type, record_id, reference_key(100))
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function normProofType($t) {
    $norm = strtolower(trim((string)$t));
    if ($norm === 'expenses' || $norm === 'outflow') return 'expenses';
    if ($norm === 'inflow' || $norm === 'inflow_cash') return 'inflow';
    if ($norm === 'purchasing' || $norm === 'purchasing_data') return 'purchasing';
    if ($norm === 'investor') return 'investor';
    if ($norm === 'po' || $norm === 'purchase_order') return 'po';
    if ($norm === 'invoice' || $norm === 'invoices') return 'invoice';
    return '';
}

try {
    ensureProofTable($pdo);
    ensureOneDriveTables($pdo);
} catch (\Throwable $e) {
    echo json_encode(['success' => false, 'message' => 'Failed to initialize proof storage: ' . $e->getMessage()]);
    exit;
}

if ($action === 'list') {
    $type = normProofType($_GET['record_type'] ?? $_GET['type'] ?? '');
    $recId = (int)($_GET['record_id'] ?? $_GET['id'] ?? 0);
    $refKey = trim((string)($_GET['reference_key'] ?? $_GET['ref'] ?? ''));
    if ($type === '') {
        echo json_encode(['success' => false, 'message' => 'Invalid record_type.']);
        exit;
    }

    try {
        if ($type === 'investor' && $refKey !== '') {
            $stmt = $pdo->prepare("SELECT * FROM proof_of_transfers WHERE record_type = 'investor' AND (LOWER(TRIM(reference_key)) = LOWER(?) OR (record_id > 0 AND record_id = ?)) ORDER BY created_at DESC, id DESC");
            $stmt->execute([$refKey, $recId]);
        } elseif ($type === 'purchasing' && $refKey !== '') {
            $stmt = $pdo->prepare("SELECT * FROM proof_of_transfers WHERE record_type = 'purchasing' AND (LOWER(TRIM(reference_key)) = LOWER(?) OR (record_id > 0 AND record_id = ?)) ORDER BY created_at DESC, id DESC");
            $stmt->execute([$refKey, $recId]);
        } else {
            $stmt = $pdo->prepare("SELECT * FROM proof_of_transfers WHERE record_type = ? AND record_id = ? ORDER BY created_at DESC, id DESC");
            $stmt->execute([$type, $recId]);
        }
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(['success' => true, 'data' => $rows]);
    } catch (\Throwable $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'upload') {
    $type = normProofType($_POST['record_type'] ?? '');
    $recId = (int)($_POST['record_id'] ?? 0);
    $refKey = trim((string)($_POST['reference_key'] ?? ''));
    $notes = trim((string)($_POST['notes'] ?? ''));

    if ($type === '' || ($recId <= 0 && $refKey === '')) {
        echo json_encode(['success' => false, 'message' => 'Missing record_type or record reference.']);
        exit;
    }

    // Resolve authoritative reference key if omitted
    if ($refKey === '' && $recId > 0) {
        if ($type === 'investor') {
            $q = $pdo->prepare("SELECT no_saham_register FROM investor WHERE id = ? LIMIT 1");
            $q->execute([$recId]);
            $refKey = trim((string)($q->fetchColumn() ?: ''));
        } elseif ($type === 'purchasing') {
            $q = $pdo->prepare("SELECT po_number, order_item FROM purchasing_data WHERE id = ? LIMIT 1");
            $q->execute([$recId]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if ($r) {
                $po = trim((string)($r['po_number'] ?? ''));
                $it = trim((string)($r['order_item'] ?? ''));
                $refKey = $po . ($it !== '' ? '-' . $it : '');
            }
        } elseif ($type === 'expenses') {
            $refKey = 'EXP-' . $recId;
        } elseif ($type === 'inflow') {
            $refKey = 'INF-' . $recId;
        }
    }

    if (empty($_FILES['file']) && empty($_FILES['files'])) {
        echo json_encode(['success' => false, 'message' => 'No file uploaded.']);
        exit;
    }

    $uploadDir = realpath(__DIR__ . '/..') . '/uploads/proofs';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0755, true);
    }

    $allowedExts = ['pdf', 'png', 'jpg', 'jpeg', 'webp'];
    $maxBytes = 10 * 1024 * 1024;
    $uploadedFiles = [];

    $normalizeFiles = [];
    if (!empty($_FILES['files']) && is_array($_FILES['files']['name'])) {
        $cnt = count($_FILES['files']['name']);
        for ($i = 0; $i < $cnt; $i++) {
            $normalizeFiles[] = [
                'name' => $_FILES['files']['name'][$i],
                'type' => $_FILES['files']['type'][$i],
                'tmp_name' => $_FILES['files']['tmp_name'][$i],
                'error' => $_FILES['files']['error'][$i],
                'size' => $_FILES['files']['size'][$i]
            ];
        }
    } elseif (!empty($_FILES['file'])) {
        $normalizeFiles[] = $_FILES['file'];
    }

    $ins = $pdo->prepare("INSERT INTO proof_of_transfers (record_type, record_id, reference_key, file_name, file_path, mime_type, file_size, notes, onedrive_item_id, onedrive_web_url, onedrive_status, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");

    $batchIdx = 0;
    foreach ($normalizeFiles as $f) {
        if (($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            continue;
        }
        $origName = basename((string)($f['name'] ?? 'file'));
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (!in_array($ext, $allowedExts, true)) {
            echo json_encode(['success' => false, 'message' => "Unsupported file type '.{$ext}'. Allowed: PDF, PNG, JPG, JPEG, WEBP."]);
            exit;
        }
        if ((int)($f['size'] ?? 0) > $maxBytes) {
            echo json_encode(['success' => false, 'message' => "File '{$origName}' exceeds 10MB limit."]);
            exit;
        }

        $storedName = generateStandardReceiptFilename($pdo, $type, $recId, $ext, date('Y-m-d'), $batchIdx, $uploadDir);
        $batchIdx++;
        $destAbs = $uploadDir . '/' . $storedName;
        $destRel = '/admin/uploads/proofs/' . $storedName;

        if (!move_uploaded_file($f['tmp_name'], $destAbs)) {
            echo json_encode(['success' => false, 'message' => "Failed to save uploaded file '{$origName}'."]);
            exit;
        }

        $mime = mime_content_type($destAbs) ?: ($f['type'] ?? 'application/octet-stream');
        $odRes = uploadFileToOneDrive($pdo, $destAbs, $storedName, $mime);
        $odItemId = (string)($odRes['item_id'] ?? '');
        $odWebUrl = (string)($odRes['web_url'] ?? '');
        $odStatus = (string)($odRes['status'] ?? 'not_connected');

        $ins->execute([$type, $recId, $refKey, $storedName, $destRel, $mime, (int)$f['size'], $notes, $odItemId, $odWebUrl, $odStatus, $username]);
        $uploadedFiles[] = [
            'id' => (int)$pdo->lastInsertId(),
            'file_name' => $storedName,
            'original_name' => $origName,
            'file_path' => $destRel,
            'mime_type' => $mime,
            'file_size' => (int)$f['size'],
            'onedrive_synced' => !empty($odRes['synced']),
            'onedrive_web_url' => $odWebUrl,
            'onedrive_status' => $odStatus,
            'onedrive_message' => (string)($odRes['message'] ?? '')
        ];
    }

    if (empty($uploadedFiles)) {
        echo json_encode(['success' => false, 'message' => 'No valid files were uploaded.']);
        exit;
    }

    $odSyncedCount = count(array_filter($uploadedFiles, fn($u) => !empty($u['onedrive_synced'])));
    $odNote = $odSyncedCount > 0 ? " & synced to OneDrive ({$odSyncedCount}/" . count($uploadedFiles) . ').' : (!empty($uploadedFiles[0]['onedrive_message']) ? ' (' . $uploadedFiles[0]['onedrive_message'] . ')' : '.');
    echo json_encode([
        'success' => true,
        'uploaded' => $uploadedFiles,
        'onedrive_synced' => $odSyncedCount > 0,
        'message' => 'Uploaded ' . count($uploadedFiles) . ' transfer receipt(s) as ' . $uploadedFiles[0]['file_name'] . $odNote
    ]);
    exit;
}

if ($action === 'update') {
    $id = (int)($_POST['id'] ?? 0);
    $notes = trim((string)($_POST['notes'] ?? ''));
    if ($id <= 0) {
        $json = json_decode(file_get_contents('php://input'), true) ?: [];
        $id = (int)($json['id'] ?? 0);
        $notes = trim((string)($json['notes'] ?? ''));
    }
    if ($id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Missing receipt ID.']);
        exit;
    }
    try {
        $q = $pdo->prepare("SELECT * FROM proof_of_transfers WHERE id = ? LIMIT 1");
        $q->execute([$id]);
        $existing = $q->fetch(PDO::FETCH_ASSOC);
        if (!$existing) {
            echo json_encode(['success' => false, 'message' => 'Transfer receipt not found.']);
            exit;
        }

        $newFileName = $existing['file_name'];
        $newFilePath = $existing['file_path'];
        $newMime = $existing['mime_type'];
        $newSize = (int)$existing['file_size'];
        $newOdId = (string)($existing['onedrive_item_id'] ?? '');
        $newOdUrl = (string)($existing['onedrive_web_url'] ?? '');
        $newOdStatus = (string)($existing['onedrive_status'] ?? '');

        if (!empty($_FILES['file']) && ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK) {
            $f = $_FILES['file'];
            $origName = basename((string)($f['name'] ?? 'receipt'));
            $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
            $allowedExts = ['pdf', 'png', 'jpg', 'jpeg', 'webp'];
            if (!in_array($ext, $allowedExts, true)) {
                echo json_encode(['success' => false, 'message' => "Unsupported file type '.{$ext}'. Only PDF, PNG, JPG, JPEG, and WEBP are allowed."]);
                exit;
            }
            if ((int)($f['size'] ?? 0) > 10 * 1024 * 1024) {
                echo json_encode(['success' => false, 'message' => "Replacement file exceeds 10MB limit."]);
                exit;
            }
            $uploadDir = __DIR__ . '/../uploads/proofs';
            if (!is_dir($uploadDir)) @mkdir($uploadDir, 0775, true);
            $storedName = generateStandardReceiptFilename($pdo, (string)($existing['record_type'] ?? ''), (int)($existing['record_id'] ?? 0), $ext, date('Y-m-d'), 0, $uploadDir);
            $destAbs = $uploadDir . '/' . $storedName;
            $destRel = '/admin/uploads/proofs/' . $storedName;
            if (!move_uploaded_file($f['tmp_name'], $destAbs)) {
                echo json_encode(['success' => false, 'message' => "Failed to save replacement file."]);
                exit;
            }
            // Remove old file cleanly if within proofs root
            $oldRel = (string)($existing['file_path'] ?? '');
            if ($oldRel !== '') {
                $proofsRoot = realpath(__DIR__ . '/../uploads/proofs');
                $oldAbs = realpath(__DIR__ . '/../..' . $oldRel);
                if ($proofsRoot && $oldAbs && strpos($oldAbs, $proofsRoot) === 0 && is_file($oldAbs)) {
                    @unlink($oldAbs);
                }
            }
            $newFileName = $storedName;
            $newFilePath = $destRel;
            $newMime = mime_content_type($destAbs) ?: ($f['type'] ?? 'application/octet-stream');
            $newSize = (int)$f['size'];
            $odRes = uploadFileToOneDrive($pdo, $destAbs, $storedName, $newMime);
            $newOdId = (string)($odRes['item_id'] ?? '');
            $newOdUrl = (string)($odRes['web_url'] ?? '');
            $newOdStatus = (string)($odRes['status'] ?? '');
        }

        $upd = $pdo->prepare("UPDATE proof_of_transfers SET file_name = ?, file_path = ?, mime_type = ?, file_size = ?, notes = ?, onedrive_item_id = ?, onedrive_web_url = ?, onedrive_status = ? WHERE id = ?");
        $upd->execute([$newFileName, $newFilePath, $newMime, $newSize, $notes, $newOdId, $newOdUrl, $newOdStatus, $id]);
        echo json_encode(['success' => true, 'message' => 'Transfer receipt updated.', 'file_name' => $newFileName, 'onedrive_web_url' => $newOdUrl]);
    } catch (\Throwable $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'delete') {
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $id = (int)($input['id'] ?? 0);
    if ($id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Missing proof ID.']);
        exit;
    }
    try {
        $q = $pdo->prepare("SELECT file_name, file_path FROM proof_of_transfers WHERE id = ? LIMIT 1");
        $q->execute([$id]);
        $row = $q->fetch(PDO::FETCH_ASSOC);
        $fileName = (string)($row['file_name'] ?? '');
        $filePath = (string)($row['file_path'] ?? '');
        if ($filePath !== '') {
            $proofsRoot = realpath(__DIR__ . '/../uploads/proofs');
            $targetFile = realpath(__DIR__ . '/../..' . $filePath);
            if ($proofsRoot && $targetFile && strpos($targetFile, $proofsRoot) === 0 && is_file($targetFile)) {
                @unlink($targetFile);
            }
        }
        $cloudDelete = null;
        if ($fileName !== '' && function_exists('deleteFileFromOneDrive')) {
            $cloudDelete = deleteFileFromOneDrive($pdo, $fileName);
        }
        $pdo->prepare("DELETE FROM proof_of_transfers WHERE id = ?")->execute([$id]);
        echo json_encode(['success' => true, 'onedrive' => $cloudDelete]);
    } catch (\Throwable $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

echo json_encode(['success' => false, 'message' => 'Invalid proof action.']);
