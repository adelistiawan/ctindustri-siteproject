<?php
/**
 * Shared authentication helper for users table schema upgrades.
 */
function ensureUsersAuthColumns(PDO $pdo): void {
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;
    try {
        $stmt = $pdo->query("SHOW COLUMNS FROM users LIKE 'must_change_password'");
        $col = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : false;
        if (!$col) {
            $pdo->exec("ALTER TABLE users ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0");
        }
    } catch (Throwable $e) {
        // Ignore if table does not exist or column already exists
    }
}
