<?php
/**
 * Shared OneDrive (Microsoft Graph) & Standardized Receipt Filename Helpers
 */

function ensureOneDriveTables(PDO $pdo): void {
    if ($pdo->inTransaction()) return;
    $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);

    $pdo->exec("CREATE TABLE IF NOT EXISTS onedrive_settings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        tenant_id VARCHAR(120) DEFAULT 'common',
        client_id VARCHAR(200) DEFAULT '',
        client_secret VARCHAR(500) DEFAULT '',
        folder_path VARCHAR(300) DEFAULT 'CTI Transaction Receipts',
        access_token TEXT NULL,
        refresh_token TEXT NULL,
        token_expires_at DATETIME NULL,
        account_email VARCHAR(200) DEFAULT '',
        account_name VARCHAR(200) DEFAULT '',
        enabled TINYINT(1) DEFAULT 1,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )" . ($driver === 'mysql' ? " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4" : ""));

    if ($driver === 'mysql') {
        try {
            $cols = $pdo->query("SHOW COLUMNS FROM proof_of_transfers")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('onedrive_item_id', $cols, true)) {
                $pdo->exec("ALTER TABLE proof_of_transfers ADD COLUMN onedrive_item_id VARCHAR(255) DEFAULT '' AFTER notes");
            }
            if (!in_array('onedrive_web_url', $cols, true)) {
                $pdo->exec("ALTER TABLE proof_of_transfers ADD COLUMN onedrive_web_url VARCHAR(500) DEFAULT '' AFTER onedrive_item_id");
            }
            if (!in_array('onedrive_status', $cols, true)) {
                $pdo->exec("ALTER TABLE proof_of_transfers ADD COLUMN onedrive_status VARCHAR(50) DEFAULT '' AFTER onedrive_web_url");
            }
        } catch (\Throwable $e) {}
    }
}

/**
 * Generates standardized receipt filename:
 * - inflow: YYYY-MM-DD_INFLOW_INF-<ID_INFLOW>_receipt.<ext>
 * - expenses (outflow): YYYY-MM-DD_OUTFLOW_EXP-<ID_OUTFLOW>_receipt.<ext>
 * - purchasing / investor / po / invoice: YYYY-MM-DD_<TYPE>_<TAG>-<DAILY_SEQ>_receipt.<ext>
 */
function generateStandardReceiptFilename(PDO $pdo, string $recordType, int $recordId, string $ext, ?string $dateOverride = null, int $batchOffset = 0, ?string $destDir = null): string {
    $date = $dateOverride ?: date('Y-m-d');
    $cleanExt = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $ext) ?: 'pdf');
    $typeNorm = strtolower(trim($recordType));

    $moduleTag = 'DOC';
    $codeTag = 'REC';
    $useRecordId = false;

    if ($typeNorm === 'inflow') {
        $moduleTag = 'INFLOW';
        $codeTag = 'INF';
        $useRecordId = ($recordId > 0);
    } elseif ($typeNorm === 'expenses' || $typeNorm === 'outflow') {
        $moduleTag = 'OUTFLOW';
        $codeTag = 'EXP';
        $useRecordId = ($recordId > 0);
    } elseif ($typeNorm === 'purchasing' || $typeNorm === 'purchasing_data') {
        $moduleTag = 'PURCHASING';
        $codeTag = 'PUR';
    } elseif ($typeNorm === 'investor') {
        $moduleTag = 'INVESTOR';
        $codeTag = 'INV';
    } elseif ($typeNorm === 'po') {
        $moduleTag = 'PO';
        $codeTag = 'PO';
    } elseif ($typeNorm === 'invoice') {
        $moduleTag = 'INVOICE';
        $codeTag = 'INV';
    }

    if ($useRecordId) {
        $idPad = str_pad((string)$recordId, 3, '0', STR_PAD_LEFT);
        $baseName = "{$date}_{$moduleTag}_{$codeTag}-{$idPad}_receipt";
        // Avoid overwriting if multiple receipts are uploaded for the same Inflow/Outflow ID on the same date
        $suffixIdx = $batchOffset + 1;
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM proof_of_transfers WHERE file_name = ?");
        while (true) {
            $candidate = ($suffixIdx <= 1 ? $baseName : "{$baseName}-{$suffixIdx}") . '.' . $cleanExt;
            $stmt->execute([$candidate]);
            $existsInDb = ((int)$stmt->fetchColumn()) > 0;
            $existsOnDisk = ($destDir !== null && is_file($destDir . '/' . $candidate));
            if (!$existsInDb && !$existsOnDisk) {
                return $candidate;
            }
            $suffixIdx++;
        }
    }

    // All other types auto-increment sequentially on the same date
    $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    if ($driver === 'mysql') {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM proof_of_transfers WHERE record_type = ? AND DATE(created_at) = ?");
    } else {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM proof_of_transfers WHERE record_type = ? AND substr(created_at, 1, 10) = ?");
    }
    $stmt->execute([$typeNorm, $date]);
    $existingCount = (int)$stmt->fetchColumn();
    $seq = $existingCount + 1 + $batchOffset;

    $stmtDup = $pdo->prepare("SELECT COUNT(*) FROM proof_of_transfers WHERE file_name = ?");
    while (true) {
        $seqPad = str_pad((string)$seq, 3, '0', STR_PAD_LEFT);
        $candidate = "{$date}_{$moduleTag}_{$codeTag}-{$seqPad}_receipt.{$cleanExt}";
        $stmtDup->execute([$candidate]);
        $existsInDb = ((int)$stmtDup->fetchColumn()) > 0;
        $existsOnDisk = ($destDir !== null && is_file($destDir . '/' . $candidate));
        if (!$existsInDb && !$existsOnDisk) {
            return $candidate;
        }
        $seq++;
    }
}

function getOneDriveSettings(PDO $pdo): ?array {
    ensureOneDriveTables($pdo);
    $row = $pdo->query("SELECT * FROM onedrive_settings WHERE id = 1 LIMIT 1")->fetch(PDO::FETCH_ASSOC);
    return $row ?: null;
}

function getValidOneDriveAccessToken(PDO $pdo, array $cfg): ?string {
    $access = trim((string)($cfg['access_token'] ?? ''));
    $refresh = trim((string)($cfg['refresh_token'] ?? ''));
    $expStr = trim((string)($cfg['token_expires_at'] ?? ''));
    $expTs = $expStr !== '' ? strtotime($expStr) : 0;

    if ($access !== '' && $expTs > (time() + 120)) {
        return $access;
    }
    if ($refresh === '' || empty($cfg['client_id']) || empty($cfg['client_secret'])) {
        return $access !== '' ? $access : null;
    }
    if (!function_exists('curl_init')) {
        return null;
    }

    $tenant = trim((string)($cfg['tenant_id'] ?? 'common')) ?: 'common';
    $tokenUrl = "https://login.microsoftonline.com/{$tenant}/oauth2/v2.0/token";
    $postFields = http_build_query([
        'client_id' => $cfg['client_id'],
        'client_secret' => $cfg['client_secret'],
        'grant_type' => 'refresh_token',
        'refresh_token' => $refresh,
        'scope' => 'offline_access User.Read Files.ReadWrite'
    ]);

    $ch = curl_init($tokenUrl);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $postFields,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded']
    ]);
    $raw = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($httpCode < 200 || $httpCode >= 300 || !$raw) {
        return null;
    }
    $tok = json_decode($raw, true);
    if (empty($tok['access_token'])) {
        return null;
    }

    $newAccess = (string)$tok['access_token'];
    $newRefresh = !empty($tok['refresh_token']) ? (string)$tok['refresh_token'] : $refresh;
    $expiresIn = max(300, (int)($tok['expires_in'] ?? 3600));
    $newExp = date('Y-m-d H:i:s', time() + $expiresIn);

    $upd = $pdo->prepare("UPDATE onedrive_settings SET access_token = ?, refresh_token = ?, token_expires_at = ? WHERE id = 1");
    $upd->execute([$newAccess, $newRefresh, $newExp]);
    return $newAccess;
}

function resolveOneDriveMonthFolder(?string $targetFilename = null, ?string $dateOverride = null): string {
    $dateStr = '';
    if ($dateOverride && preg_match('/^(\d{4})-(\d{2})/', trim($dateOverride), $m)) {
        $dateStr = $m[1] . '-' . $m[2];
    } elseif ($targetFilename && preg_match('/^(\d{4})-(\d{2})-\d{2}_/', $targetFilename, $m)) {
        $dateStr = $m[1] . '-' . $m[2];
    } else {
        $dateStr = date('Y-m');
    }
    return $dateStr;
}

function uploadFileToOneDrive(PDO $pdo, string $localFilePath, string $targetFilename, string $mimeType = 'application/octet-stream', ?string $dateOverride = null): array {
    if (!is_file($localFilePath)) {
        return ['synced' => false, 'status' => 'skipped', 'message' => 'Local file missing.'];
    }
    $cfg = getOneDriveSettings($pdo);
    if (!$cfg || empty($cfg['enabled']) || empty($cfg['refresh_token'])) {
        return ['synced' => false, 'status' => 'not_connected', 'message' => 'OneDrive account not connected yet (saved on server).'];
    }
    if (!function_exists('curl_init')) {
        return ['synced' => false, 'status' => 'error', 'message' => 'PHP cURL extension is required for OneDrive upload.'];
    }

    $token = getValidOneDriveAccessToken($pdo, $cfg);
    if (!$token) {
        return ['synced' => false, 'status' => 'auth_error', 'message' => 'OneDrive session expired — please reconnect your Microsoft account.'];
    }

    $baseFolder = trim((string)($cfg['folder_path'] ?? 'CTI Transaction Receipts'), '/');
    $monthFolder = resolveOneDriveMonthFolder($targetFilename, $dateOverride);
    $folder = ($baseFolder !== '' ? $baseFolder . '/' : '') . $monthFolder;
    $segments = array_filter(array_map('rawurlencode', explode('/', $folder)));
    $encodedFolder = implode('/', $segments);
    $encodedFile = rawurlencode($targetFilename);
    $graphPath = ($encodedFolder !== '' ? $encodedFolder . '/' : '') . $encodedFile;
    $fileBytes = file_get_contents($localFilePath);
    if ($fileBytes === false) {
        return ['synced' => false, 'status' => 'error', 'message' => 'Could not read file bytes.'];
    }

    if (strlen($fileBytes) <= 4 * 1024 * 1024) {
        $url = "https://graph.microsoft.com/v1.0/me/drive/root:/{$graphPath}:/content";
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => 'PUT',
            CURLOPT_POSTFIELDS => $fileBytes,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $token,
                'Content-Type: ' . ($mimeType ?: 'application/octet-stream')
            ]
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($code >= 200 && $code < 300 && $resp) {
            $json = json_decode($resp, true);
            return [
                'synced' => true,
                'status' => 'uploaded',
                'item_id' => (string)($json['id'] ?? ''),
                'web_url' => (string)($json['webUrl'] ?? ''),
                'message' => 'Uploaded to OneDrive.'
            ];
        }
        $errJson = json_decode((string)$resp, true);
        $errMsg = $errJson['error']['message'] ?? ($err ?: "HTTP {$code}");
        return ['synced' => false, 'status' => 'error', 'message' => 'OneDrive upload failed: ' . $errMsg];
    }

    // Large file (>4MB) via Microsoft Graph upload session
    $sessionUrl = "https://graph.microsoft.com/v1.0/me/drive/root:/{$graphPath}:/createUploadSession";
    $chSess = curl_init($sessionUrl);
    curl_setopt_array($chSess, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode(['item' => ['@microsoft.graph.conflictBehavior' => 'rename']]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $token,
            'Content-Type: application/json'
        ]
    ]);
    $sessRaw = curl_exec($chSess);
    $sessCode = (int)curl_getinfo($chSess, CURLINFO_HTTP_CODE);
    curl_close($chSess);
    $sessJson = json_decode((string)$sessRaw, true);
    if ($sessCode < 200 || $sessCode >= 300 || empty($sessJson['uploadUrl'])) {
        return ['synced' => false, 'status' => 'error', 'message' => 'OneDrive upload session failed.'];
    }

    $totalLen = strlen($fileBytes);
    $chUp = curl_init($sessJson['uploadUrl']);
    curl_setopt_array($chUp, [
        CURLOPT_CUSTOMREQUEST => 'PUT',
        CURLOPT_POSTFIELDS => $fileBytes,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 60,
        CURLOPT_HTTPHEADER => [
            'Content-Length: ' . $totalLen,
            'Content-Range: bytes 0-' . ($totalLen - 1) . '/' . $totalLen
        ]
    ]);
    $upRaw = curl_exec($chUp);
    $upCode = (int)curl_getinfo($chUp, CURLINFO_HTTP_CODE);
    curl_close($chUp);
    $upJson = json_decode((string)$upRaw, true);
    if ($upCode >= 200 && $upCode < 300) {
        return [
            'synced' => true,
            'status' => 'uploaded',
            'item_id' => (string)($upJson['id'] ?? ''),
            'web_url' => (string)($upJson['webUrl'] ?? ''),
            'message' => 'Uploaded to OneDrive.'
        ];
    }
    return ['synced' => false, 'status' => 'error', 'message' => "OneDrive chunk upload failed (HTTP {$upCode})."];
}

function deleteFileFromOneDrive(PDO $pdo, string $targetFilename, ?string $dateOverride = null): array {
    $targetFilename = trim($targetFilename);
    if ($targetFilename === '') {
        return ['deleted' => false, 'status' => 'skipped', 'message' => 'Empty filename.'];
    }
    $cfg = getOneDriveSettings($pdo);
    if (!$cfg || empty($cfg['enabled']) || empty($cfg['refresh_token'])) {
        return ['deleted' => false, 'status' => 'not_connected', 'message' => 'OneDrive not connected.'];
    }
    if (!function_exists('curl_init')) {
        return ['deleted' => false, 'status' => 'error', 'message' => 'PHP cURL extension is required.'];
    }
    $token = getValidOneDriveAccessToken($pdo, $cfg);
    if (!$token) {
        return ['deleted' => false, 'status' => 'auth_error', 'message' => 'OneDrive session expired.'];
    }

    $baseFolder = trim((string)($cfg['folder_path'] ?? 'CTI Transaction Receipts'), '/');
    $monthFolder = resolveOneDriveMonthFolder($targetFilename, $dateOverride);
    $candidateFolders = [
        ($baseFolder !== '' ? $baseFolder . '/' : '') . $monthFolder,
        $baseFolder
    ];

    foreach ($candidateFolders as $folder) {
        $segments = array_filter(array_map('rawurlencode', explode('/', $folder)));
        $encodedFolder = implode('/', $segments);
        $encodedFile = rawurlencode($targetFilename);
        $graphPath = ($encodedFolder !== '' ? $encodedFolder . '/' : '') . $encodedFile;
        $url = "https://graph.microsoft.com/v1.0/me/drive/root:/{$graphPath}";

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => 'DELETE',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token]
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($code === 204 || ($code >= 200 && $code < 300)) {
            return ['deleted' => true, 'status' => 'deleted', 'message' => 'Deleted from OneDrive.'];
        }
    }

    return ['deleted' => false, 'status' => 'not_found', 'message' => 'File not found in OneDrive (or already deleted).'];
}

function deleteProofRowsAndFiles(PDO $pdo, array $rows): void {
    $proofsRoot = realpath(__DIR__ . '/../uploads/proofs');
    foreach ($rows as $row) {
        $fileName = (string)($row['file_name'] ?? '');
        $filePath = (string)($row['file_path'] ?? '');
        if ($filePath !== '') {
            $targetFile = realpath(__DIR__ . '/../..' . $filePath);
            if ($proofsRoot && $targetFile && strpos($targetFile, $proofsRoot) === 0 && is_file($targetFile)) {
                @unlink($targetFile);
            }
        }
        if ($fileName !== '') {
            deleteFileFromOneDrive($pdo, $fileName);
        }
    }
}

function deleteProofsForRecord(PDO $pdo, string $recordType, int $recordId, string $referenceKey = ''): void {
    try {
        if ($referenceKey !== '' && in_array($recordType, ['investor', 'purchasing'], true)) {
            $stmt = $pdo->prepare("SELECT id, file_name, file_path FROM proof_of_transfers WHERE record_type = ? AND (record_id = ? OR LOWER(TRIM(reference_key)) = LOWER(?))");
            $stmt->execute([$recordType, $recordId, $referenceKey]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            if ($rows) {
                deleteProofRowsAndFiles($pdo, $rows);
                $del = $pdo->prepare("DELETE FROM proof_of_transfers WHERE record_type = ? AND (record_id = ? OR LOWER(TRIM(reference_key)) = LOWER(?))");
                $del->execute([$recordType, $recordId, $referenceKey]);
            }
        } else {
            $stmt = $pdo->prepare("SELECT id, file_name, file_path FROM proof_of_transfers WHERE record_type = ? AND record_id = ?");
            $stmt->execute([$recordType, $recordId]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            if ($rows) {
                deleteProofRowsAndFiles($pdo, $rows);
                $del = $pdo->prepare("DELETE FROM proof_of_transfers WHERE record_type = ? AND record_id = ?");
                $del->execute([$recordType, $recordId]);
            }
        }
    } catch (\Throwable $e) {
        // Non-fatal: do not block transaction delete if proof table doesn't exist
    }
}

function deleteAllProofsForType(PDO $pdo, string $recordType): void {
    try {
        $stmt = $pdo->prepare("SELECT id, file_name, file_path FROM proof_of_transfers WHERE record_type = ?");
        $stmt->execute([$recordType]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        if ($rows) {
            deleteProofRowsAndFiles($pdo, $rows);
        }
        $pdo->prepare("DELETE FROM proof_of_transfers WHERE record_type = ?")->execute([$recordType]);
    } catch (\Throwable $e) {
        // Non-fatal
    }
}
