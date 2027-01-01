<?php
session_start();
require 'db_connect.php';
require_once 'onedrive_helper.php';

ensureOneDriveTables($pdo);

$action = $_GET['action'] ?? 'status';

function buildOneDriveRedirectUri(): string {
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/admin/api/onedrive_auth.php'), '/');
    return "{$scheme}://{$host}{$scriptDir}/onedrive_auth.php?action=callback";
}

if ($action === 'status') {
    header('Content-Type: application/json');
    $cfg = getOneDriveSettings($pdo);
    $hasCreds = $cfg && !empty($cfg['client_id']) && !empty($cfg['client_secret']);
    $isConnected = $cfg && !empty($cfg['refresh_token']);
    echo json_encode([
        'success' => true,
        'configured' => (bool)$hasCreds,
        'connected' => (bool)$isConnected,
        'enabled' => $cfg ? (bool)$cfg['enabled'] : true,
        'tenantId' => $cfg['tenant_id'] ?? 'common',
        'clientId' => $cfg['client_id'] ?? '',
        'folderPath' => $cfg['folder_path'] ?? 'CTI Transaction Receipts',
        'accountEmail' => $cfg['account_email'] ?? '',
        'accountName' => $cfg['account_name'] ?? '',
        'redirectUri' => buildOneDriveRedirectUri()
    ]);
    exit;
}

if ($action === 'save_config') {
    header('Content-Type: application/json');
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $tenantId = trim((string)($input['tenantId'] ?? 'common')) ?: 'common';
    $clientId = trim((string)($input['clientId'] ?? ''));
    $clientSecret = trim((string)($input['clientSecret'] ?? ''));
    $folderPath = trim((string)($input['folderPath'] ?? 'CTI Transaction Receipts'), '/');
    $enabled = isset($input['enabled']) ? (!empty($input['enabled']) ? 1 : 0) : 1;

    $existing = getOneDriveSettings($pdo);
    if ($clientSecret === '' && $existing) {
        $clientSecret = (string)($existing['client_secret'] ?? '');
    }

    if ($existing) {
        $stmt = $pdo->prepare("UPDATE onedrive_settings SET tenant_id = ?, client_id = ?, client_secret = ?, folder_path = ?, enabled = ? WHERE id = 1");
        $stmt->execute([$tenantId, $clientId, $clientSecret, $folderPath ?: 'CTI Transaction Receipts', $enabled]);
    } else {
        $stmt = $pdo->prepare("INSERT INTO onedrive_settings (id, tenant_id, client_id, client_secret, folder_path, enabled) VALUES (1, ?, ?, ?, ?, ?)");
        $stmt->execute([$tenantId, $clientId, $clientSecret, $folderPath ?: 'CTI Transaction Receipts', $enabled]);
    }

    echo json_encode(['success' => true, 'message' => 'OneDrive Azure App configuration saved. Click "Connect My Microsoft Account" to authorize uploads.']);
    exit;
}

if ($action === 'connect') {
    $cfg = getOneDriveSettings($pdo);
    if (!$cfg || empty($cfg['client_id']) || empty($cfg['client_secret'])) {
        header('Location: /admin/build/data-tables.html?tab=master&sub=onedrive&onedrive=missing_config');
        exit;
    }
    $state = bin2hex(random_bytes(16));
    $_SESSION['onedrive_oauth_state'] = $state;
    $tenant = trim((string)($cfg['tenant_id'] ?? 'common')) ?: 'common';
    $params = http_build_query([
        'client_id' => $cfg['client_id'],
        'response_type' => 'code',
        'redirect_uri' => buildOneDriveRedirectUri(),
        'response_mode' => 'query',
        'scope' => 'offline_access User.Read Files.ReadWrite',
        'state' => $state,
        'prompt' => 'select_account'
    ]);
    header("Location: https://login.microsoftonline.com/{$tenant}/oauth2/v2.0/authorize?{$params}");
    exit;
}

if ($action === 'callback') {
    $code = trim((string)($_GET['code'] ?? ''));
    $state = trim((string)($_GET['state'] ?? ''));
    $errDesc = trim((string)($_GET['error_description'] ?? $_GET['error'] ?? ''));

    if ($errDesc !== '' || $code === '' || empty($_SESSION['onedrive_oauth_state']) || !hash_equals($_SESSION['onedrive_oauth_state'], $state)) {
        unset($_SESSION['onedrive_oauth_state']);
        header('Location: /admin/build/data-tables.html?tab=master&sub=onedrive&onedrive=error&msg=' . urlencode($errDesc ?: 'OAuth authorization cancelled or state mismatch.'));
        exit;
    }
    unset($_SESSION['onedrive_oauth_state']);

    $cfg = getOneDriveSettings($pdo);
    if (!$cfg || empty($cfg['client_id']) || empty($cfg['client_secret'])) {
        header('Location: /admin/build/data-tables.html?tab=master&sub=onedrive&onedrive=missing_config');
        exit;
    }

    $tenant = trim((string)($cfg['tenant_id'] ?? 'common')) ?: 'common';
    $ch = curl_init("https://login.microsoftonline.com/{$tenant}/oauth2/v2.0/token");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'client_id' => $cfg['client_id'],
            'client_secret' => $cfg['client_secret'],
            'code' => $code,
            'redirect_uri' => buildOneDriveRedirectUri(),
            'grant_type' => 'authorization_code',
            'scope' => 'offline_access User.Read Files.ReadWrite'
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded']
    ]);
    $raw = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $tok = json_decode((string)$raw, true);

    if ($httpCode < 200 || $httpCode >= 300 || empty($tok['access_token'])) {
        $msg = $tok['error_description'] ?? 'Failed to obtain Microsoft OAuth token.';
        header('Location: /admin/build/data-tables.html?tab=master&sub=onedrive&onedrive=error&msg=' . urlencode($msg));
        exit;
    }

    $access = (string)$tok['access_token'];
    $refresh = (string)($tok['refresh_token'] ?? '');
    $expAt = date('Y-m-d H:i:s', time() + max(300, (int)($tok['expires_in'] ?? 3600)));

    $meEmail = '';
    $meName = '';
    $chMe = curl_init('https://graph.microsoft.com/v1.0/me');
    curl_setopt_array($chMe, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $access]
    ]);
    $meRaw = curl_exec($chMe);
    curl_close($chMe);
    $me = json_decode((string)$meRaw, true);
    if (is_array($me)) {
        $meEmail = (string)($me['mail'] ?? $me['userPrincipalName'] ?? '');
        $meName = (string)($me['displayName'] ?? '');
    }

    $upd = $pdo->prepare("UPDATE onedrive_settings SET access_token = ?, refresh_token = ?, token_expires_at = ?, account_email = ?, account_name = ?, enabled = 1 WHERE id = 1");
    $upd->execute([$access, $refresh, $expAt, $meEmail, $meName]);

    header('Location: /admin/build/data-tables.html?tab=master&sub=onedrive&onedrive=connected');
    exit;
}

if ($action === 'disconnect') {
    header('Content-Type: application/json');
    $pdo->exec("UPDATE onedrive_settings SET access_token = NULL, refresh_token = NULL, token_expires_at = NULL, account_email = '', account_name = '' WHERE id = 1");
    echo json_encode(['success' => true, 'message' => 'Disconnected Microsoft OneDrive account.']);
    exit;
}

header('Content-Type: application/json');
echo json_encode(['success' => false, 'message' => 'Unknown OneDrive action.']);
