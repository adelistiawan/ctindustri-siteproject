<?php
function ensureRememberTokensTable($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS user_remember_tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        selector VARCHAR(64) NOT NULL UNIQUE,
        token_hash VARCHAR(255) NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_remember_user (user_id),
        INDEX idx_remember_exp (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function getRememberCookieOptions($expires) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || ((int)($_SERVER['SERVER_PORT'] ?? 80) === 443);
    return [
        'expires' => $expires,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax'
    ];
}

function issueRememberCookie($pdo, $userId, $days = 30) {
    ensureRememberTokensTable($pdo);
    $pdo->exec("DELETE FROM user_remember_tokens WHERE expires_at < NOW()");

    $selector = bin2hex(random_bytes(12));
    $validator = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $validator);
    $expiresAt = date('Y-m-d H:i:s', time() + (86400 * $days));

    $stmt = $pdo->prepare("INSERT INTO user_remember_tokens (user_id, selector, token_hash, expires_at) VALUES (?, ?, ?, ?)");
    $stmt->execute([(int)$userId, $selector, $tokenHash, $expiresAt]);

    if (!headers_sent()) {
        setcookie('cti_remember', $selector . ':' . $validator, getRememberCookieOptions(time() + (86400 * $days)));
    }
}

function clearRememberCookie($pdo = null) {
    if (!empty($_COOKIE['cti_remember']) && $pdo) {
        $parts = explode(':', (string)$_COOKIE['cti_remember'], 2);
        $selector = trim($parts[0] ?? '');
        if ($selector !== '') {
            try {
                ensureRememberTokensTable($pdo);
                $del = $pdo->prepare("DELETE FROM user_remember_tokens WHERE selector = ?");
                $del->execute([$selector]);
            } catch (\Throwable $e) {}
        }
    }
    if (!headers_sent()) {
        setcookie('cti_remember', '', getRememberCookieOptions(time() - 3600));
    }
    unset($_COOKIE['cti_remember']);
}

function restoreSessionFromRememberCookie($pdo) {
    if (session_status() !== PHP_SESSION_ACTIVE) return false;
    if (isset($_SESSION['username']) && $_SESSION['username'] !== '') return true;
    if (empty($_COOKIE['cti_remember'])) return false;

    $parts = explode(':', (string)$_COOKIE['cti_remember'], 2);
    if (count($parts) !== 2) {
        clearRememberCookie($pdo);
        return false;
    }
    $selector = trim($parts[0]);
    $validator = trim($parts[1]);
    if ($selector === '' || $validator === '') {
        clearRememberCookie($pdo);
        return false;
    }

    try {
        ensureRememberTokensTable($pdo);
        $stmt = $pdo->prepare("SELECT t.id, t.user_id, t.token_hash, t.expires_at, u.username, u.role
                               FROM user_remember_tokens t
                               INNER JOIN users u ON u.id = t.user_id
                               WHERE t.selector = ? AND t.expires_at > NOW()
                               LIMIT 1");
        $stmt->execute([$selector]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row || !hash_equals($row['token_hash'], hash('sha256', $validator))) {
            clearRememberCookie($pdo);
            return false;
        }

        $_SESSION['user_id'] = $row['user_id'];
        $_SESSION['username'] = $row['username'];
        $_SESSION['role'] = $row['role'];

        // Rotate validator while preserving user session
        $newValidator = bin2hex(random_bytes(32));
        $newHash = hash('sha256', $newValidator);
        $newExpires = date('Y-m-d H:i:s', time() + (86400 * 30));
        $upd = $pdo->prepare("UPDATE user_remember_tokens SET token_hash = ?, expires_at = ? WHERE id = ?");
        $upd->execute([$newHash, $newExpires, (int)$row['id']]);
        if (!headers_sent()) {
            setcookie('cti_remember', $selector . ':' . $newValidator, getRememberCookieOptions(time() + (86400 * 30)));
        }
        return true;
    } catch (\Throwable $e) {
        return false;
    }
}
