<?php
function ensureCreditTables($pdo) {
    static $ensuredByConn = [];
    $connKey = spl_object_id($pdo);
    if (!empty($ensuredByConn[$connKey]) || $pdo->inTransaction()) return;
    $pdo->exec("CREATE TABLE IF NOT EXISTS company_credits (
        id INT AUTO_INCREMENT PRIMARY KEY,
        category VARCHAR(50) NOT NULL UNIQUE,
        total_limit DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        used_balance DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        updated_by VARCHAR(100) DEFAULT '',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $defaults = [
        ['SCF', 5000000000.00],
        ['Plafond', 2500000000.00],
        ['Rekening Koran', 1000000000.00]
    ];
    $chk = $pdo->prepare("SELECT COUNT(*) FROM company_credits WHERE category = ?");
    $ins = $pdo->prepare("INSERT INTO company_credits (category, total_limit, used_balance, updated_by) VALUES (?, ?, 0.00, 'System')");
    foreach ($defaults as $def) {
        $chk->execute([$def[0]]);
        if ((int)$chk->fetchColumn() === 0) {
            $ins->execute([$def[0], $def[1]]);
        }
    }

    $pdo->exec("CREATE TABLE IF NOT EXISTS credit_transactions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        category VARCHAR(50) NOT NULL,
        action_type VARCHAR(50) NOT NULL DEFAULT '',
        delta_used DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        po_number VARCHAR(100) DEFAULT '',
        po_item VARCHAR(50) DEFAULT '',
        source_type VARCHAR(50) DEFAULT '',
        source_id INT NULL,
        notes VARCHAR(500) DEFAULT '',
        created_by VARCHAR(100) DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $ensuredByConn[$connKey] = true;
}

function validateCreditLimit($pdo, $category, $amount, $direction = 'deduct') {
    if ($direction !== 'deduct') return;
    $cat = normalizeCreditCategory($category);
    $amt = abs((float)$amount);
    if ($cat === '' || $amt <= 0) return;

    ensureCreditTables($pdo);
    $stmt = $pdo->prepare("SELECT total_limit, used_balance FROM company_credits WHERE category = ? LIMIT 1");
    $stmt->execute([$cat]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) return;

    $limit = (float)$row['total_limit'];
    $used = (float)$row['used_balance'];
    if ($limit > 0 && ($used + $amt) > ($limit + 0.005)) {
        $avail = max(0.0, $limit - $used);
        throw new \RuntimeException(
            "Insufficient available credit on {$cat}. Available: Rp " . number_format($avail, 0, ',', '.') . ", Required: Rp " . number_format($amt, 0, ',', '.') . "."
        );
    }
}

function normalizeCreditCategory($cat) {
    $norm = strtolower(trim((string)$cat));
    if ($norm === 'scf') return 'SCF';
    if ($norm === 'plafond') return 'Plafond';
    if ($norm === 'rekening koran' || $norm === 'rk' || $norm === 'rekening_koran') return 'Rekening Koran';
    return '';
}

function normalizeExpenseOutflowType($type) {
    $norm = strtoupper(trim((string)$type));
    if ($norm === 'BANK_LOAN_USED' || $norm === 'LOAN_USED') return 'BANK_LOAN_USED';
    if ($norm === 'BANK_LOAN_PAID' || $norm === 'LOAN_PAID') return 'BANK_LOAN_PAID';
    return 'REGULAR_EXPENSE';
}

function normalizeInflowType($type) {
    $norm = strtoupper(trim((string)$type));
    if ($norm === 'LOAN_SCF_PLAFOND' || $norm === 'BANK_LOAN' || $norm === 'LOAN') return 'LOAN_SCF_PLAFOND';
    return 'INVESTOR_CASH';
}

function normalizePurchasingFundingSource($source, $creditCategory = '') {
    $norm = strtoupper(trim((string)$source));
    if ($norm === 'DIRECT_LOAN' || $norm === 'BANK_LOAN') return 'DIRECT_LOAN';
    if ($norm === 'CASH_POOL' || $norm === 'CASH') return 'CASH_POOL';
    return normalizeCreditCategory($creditCategory) !== '' ? 'DIRECT_LOAN' : 'CASH_POOL';
}

/**
 * Adjusts used_balance for a facility ('deduct' increases used / reduces available;
 * 'release' decreases used / increases available) and logs the actual applied delta
 * in credit_transactions so later reversals restore the exact prior balance.
 */
function applyCreditAdjustment($pdo, $category, $amount, $direction = 'deduct', $poNumber = '', $poItem = '', $sourceType = '', $sourceId = null, $notes = '') {
    $cat = normalizeCreditCategory($category);
    $amt = abs((float)$amount);
    if ($cat === '' || $amt <= 0) return null;

    ensureCreditTables($pdo);
    validateCreditLimit($pdo, $cat, $amt, $direction);
    $user = $_SESSION['username'] ?? 'Hexille';
    $requestedDelta = ($direction === 'release') ? -$amt : $amt;

    $curStmt = $pdo->prepare("SELECT used_balance FROM company_credits WHERE category = ? LIMIT 1");
    $curStmt->execute([$cat]);
    $beforeUsed = (float)($curStmt->fetchColumn() ?: 0.0);
    $afterUsed = max(0.0, $beforeUsed + $requestedDelta);
    $actualDelta = $afterUsed - $beforeUsed;

    $stmt = $pdo->prepare("UPDATE company_credits SET used_balance = ?, updated_by = ? WHERE category = ?");
    $stmt->execute([$afterUsed, $user, $cat]);

    $actionType = ($direction === 'release') ? 'credit_restore' : 'credit_use';
    if ($sourceType === 'purchasing') $actionType = ($direction === 'release') ? 'purchasing_restore' : 'purchasing_deduct';
    elseif ($sourceType === 'invoice') $actionType = ($direction === 'release') ? 'invoice_paid_restore' : 'invoice_deduct';
    elseif ($sourceType === 'expenses') $actionType = ($direction === 'release') ? 'expense_restore' : 'expense_deduct';
    elseif ($sourceType === 'inflow') $actionType = ($direction === 'release') ? 'inflow_restore' : 'inflow_drawdown';

    $log = $pdo->prepare("INSERT INTO credit_transactions (category, action_type, delta_used, amount, po_number, po_item, source_type, source_id, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    $log->execute([$cat, $actionType, $actualDelta, abs($actualDelta), trim((string)$poNumber), trim((string)$poItem), $sourceType, $sourceId, $notes, $user]);

    return ['category' => $cat, 'amount' => abs($actualDelta), 'requestedAmount' => $amt, 'direction' => $direction];
}

/**
 * Reverses the net credit impact previously recorded for a given (sourceType, sourceId)
 * and logs a credit_reversal row so future checks see zero net active impact.
 */
function reverseSourceCreditTransactions($pdo, $sourceType, $sourceId, $notes = '') {
    $sid = (int)$sourceId;
    if ($sourceType === '' || $sid <= 0) return null;

    ensureCreditTables($pdo);
    $user = $_SESSION['username'] ?? 'Hexille';

    $stmt = $pdo->prepare("SELECT category, COALESCE(SUM(delta_used), 0) AS net_delta, MAX(po_number) AS po_number, MAX(po_item) AS po_item
                           FROM credit_transactions
                           WHERE source_type = ? AND source_id = ?
                           GROUP BY category");
    $stmt->execute([$sourceType, $sid]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $reversed = [];
    foreach ($rows as $row) {
        $netDelta = (float)($row['net_delta'] ?? 0.0);
        if (abs($netDelta) <= 0.005) continue;

        $cat = normalizeCreditCategory($row['category'] ?? '');
        if ($cat === '') continue;

        $reverseDelta = -$netDelta;
        $curStmt = $pdo->prepare("SELECT used_balance FROM company_credits WHERE category = ? LIMIT 1");
        $curStmt->execute([$cat]);
        $beforeUsed = (float)($curStmt->fetchColumn() ?: 0.0);
        $afterUsed = max(0.0, $beforeUsed + $reverseDelta);
        $actualDelta = $afterUsed - $beforeUsed;

        $upd = $pdo->prepare("UPDATE company_credits SET used_balance = ?, updated_by = ? WHERE category = ?");
        $upd->execute([$afterUsed, $user, $cat]);

        $noteTxt = trim((string)$notes) !== '' ? $notes : "Reversed prior credit effect for {$sourceType} #{$sid}";
        $log = $pdo->prepare("INSERT INTO credit_transactions (category, action_type, delta_used, amount, po_number, po_item, source_type, source_id, notes, created_by) VALUES (?, 'credit_reversal', ?, ?, ?, ?, ?, ?, ?, ?)");
        $log->execute([
            $cat,
            $actualDelta,
            abs($actualDelta),
            trim((string)($row['po_number'] ?? '')),
            trim((string)($row['po_item'] ?? '')),
            $sourceType,
            $sid,
            $noteTxt,
            $user
        ]);

        $reversed[] = [
            'category' => $cat,
            'deltaUsed' => $actualDelta,
            'amount' => abs($actualDelta)
        ];
    }

    return !empty($reversed) ? $reversed : null;
}

function helperTableHasColumn($pdo, $table, $column) {
    try {
        $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        if ($driver === 'sqlite') {
            $cols = $pdo->query("PRAGMA table_info({$table})")->fetchAll(PDO::FETCH_COLUMN, 1);
            return in_array($column, $cols, true);
        }
        $cols = $pdo->query("SHOW COLUMNS FROM {$table}")->fetchAll(PDO::FETCH_COLUMN);
        return in_array($column, $cols, true);
    } catch (\Throwable $e) {
        return false;
    }
}

function ensureAutoExpenseSchemaColumns($pdo) {
    static $checkedByConn = [];
    $connKey = spl_object_id($pdo);
    if (!empty($checkedByConn[$connKey]) || $pdo->inTransaction()) return;
    try {
        if (!helperTableHasColumn($pdo, 'expenses', 'source_type')) {
            $pdo->exec("ALTER TABLE expenses ADD COLUMN source_type VARCHAR(50) DEFAULT ''");
        }
        if (!helperTableHasColumn($pdo, 'expenses', 'source_id')) {
            $pdo->exec("ALTER TABLE expenses ADD COLUMN source_id INT NULL");
        }
        if (!helperTableHasColumn($pdo, 'expenses', 'funding_source')) {
            $pdo->exec("ALTER TABLE expenses ADD COLUMN funding_source VARCHAR(30) DEFAULT ''");
        }
    } catch (\Throwable $e) {}
    $checkedByConn[$connKey] = true;
}

function helperEnsureInflowCashTable($pdo) {
    if ($pdo->inTransaction()) return;
    $pdo->exec("CREATE TABLE IF NOT EXISTS inflow_cash (
        id INT AUTO_INCREMENT PRIMARY KEY,
        inflow_date DATE NULL,
        inflow_description VARCHAR(500) NOT NULL DEFAULT '',
        inflow_type VARCHAR(40) NOT NULL DEFAULT 'INVESTOR_CASH',
        credit_category VARCHAR(50) DEFAULT '',
        po_number VARCHAR(255) DEFAULT '',
        po_item VARCHAR(50) DEFAULT '',
        amount DECIMAL(18,2) DEFAULT 0.00,
        payment_method VARCHAR(255) DEFAULT '',
        notes TEXT,
        created_by VARCHAR(100) DEFAULT 'Hexille',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function computeLiveCashRealEndingBalance($pdo) {
    $rawPaid = 0.0;
    $rawInflow = 0.0;
    $rawExpenses = 0.0;
    $adjPaid = 0.0;
    $adjInflow = 0.0;
    $adjExp = 0.0;
    $adjRealNet = 0.0;

    try {
        $rawPaid = (float)$pdo->query("SELECT COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(status, ''))) = 'paid' THEN total ELSE 0 END), 0) FROM invoices")->fetchColumn();
    } catch (\Throwable $e) {}
    try {
        $rawInflow = (float)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM inflow_cash")->fetchColumn();
    } catch (\Throwable $e) {}
    try {
        $rawExpenses = (float)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM expenses")->fetchColumn();
    } catch (\Throwable $e) {}
    try {
        $rows = $pdo->query("SELECT category_key, adjustment_amount FROM ending_balance_adjustments")->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as $r) {
            $k = $r['category_key'] ?? '';
            $v = (float)($r['adjustment_amount'] ?? 0);
            if ($k === 'paid_invoices') $adjPaid = $v;
            elseif ($k === 'inflow_cash') $adjInflow = $v;
            elseif ($k === 'total_expenses') $adjExp = $v;
            elseif ($k === 'real_ending_balance') $adjRealNet = $v;
        }
    } catch (\Throwable $e) {}

    return (($rawPaid + $adjPaid) + ($rawInflow + $adjInflow)) - ($rawExpenses + $adjExp) + $adjRealNet;
}

/**
 * Removes all auto-generated expense rows linked to (sourceType, sourceId) and reverses
 * both their linked 'expenses' credit transactions and any legacy direct source credit transactions.
 */
function removeAutoExpensesForSource($pdo, $sourceType, $sourceId, $reason = '') {
    $sid = (int)$sourceId;
    if ($sourceType === '' || $sid <= 0) return null;

    ensureCreditTables($pdo);
    ensureAutoExpenseSchemaColumns($pdo);

    $reversedList = [];
    $directRev = reverseSourceCreditTransactions($pdo, $sourceType, $sid, $reason);
    if (is_array($directRev)) {
        $reversedList = array_merge($reversedList, $directRev);
    }

    $hasSourceCols = helperTableHasColumn($pdo, 'expenses', 'source_type') && helperTableHasColumn($pdo, 'expenses', 'source_id');
    $removedCount = 0;
    if ($hasSourceCols) {
        $q = $pdo->prepare("SELECT id, payment_description FROM expenses WHERE source_type = ? AND source_id = ?");
        $q->execute([$sourceType, $sid]);
        $linked = $q->fetchAll(PDO::FETCH_ASSOC);
        foreach ($linked as $row) {
            $eid = (int)$row['id'];
            $revNote = $reason ?: ("Reversed auto-generated expense #" . $eid . " (" . ($row['payment_description'] ?? '') . ")");
            $expRev = reverseSourceCreditTransactions($pdo, 'expenses', $eid, $revNote);
            if (is_array($expRev)) {
                $reversedList = array_merge($reversedList, $expRev);
            }
            $del = $pdo->prepare("DELETE FROM expenses WHERE id = ?");
            $del->execute([$eid]);
            $removedCount++;
        }
    }

    return [
        'removed_count' => $removedCount,
        'credit_reversed' => !empty($reversedList) ? $reversedList : null
    ];
}

/**
 * Upserts or removes an auto-generated Expense/Outflow row linked to a Purchasing Data
 * or Invoice record, keeping credit facility balances and Total Deductions in sync without duplicates.
 */
function syncAutoExpenseForSource($pdo, $sourceType, $sourceId, $opts = []) {
    $sid = (int)$sourceId;
    if ($sourceType === '' || $sid <= 0) return null;

    ensureCreditTables($pdo);
    ensureAutoExpenseSchemaColumns($pdo);

    $shouldPost = !empty($opts['shouldPost']);
    $amount = round((float)($opts['amount'] ?? 0), 2);
    $reason = trim((string)($opts['reason'] ?? "Updated {$sourceType} #{$sid}"));

    if (!$shouldPost || $amount <= 0) {
        $rem = removeAutoExpensesForSource($pdo, $sourceType, $sid, $reason);
        return [
            'action' => ($rem && $rem['removed_count'] > 0) ? 'removed' : 'none',
            'expense_id' => null,
            'credit_updated' => null,
            'credit_reversed' => $rem['credit_reversed'] ?? null
        ];
    }

    $outflowType = normalizeExpenseOutflowType($opts['outflowType'] ?? 'REGULAR_EXPENSE');
    $creditCategory = ($outflowType === 'REGULAR_EXPENSE') ? '' : normalizeCreditCategory($opts['creditCategory'] ?? '');
    if ($outflowType !== 'REGULAR_EXPENSE' && $creditCategory === '') {
        throw new \InvalidArgumentException('Please select a Credit Facility (SCF, Plafond, or Rekening Koran) for Bank Loan markings.');
    }

    $reversedList = [];
    $directRev = reverseSourceCreditTransactions($pdo, $sourceType, $sid, $reason);
    if (is_array($directRev)) {
        $reversedList = array_merge($reversedList, $directRev);
    }

    $existingIds = [];
    $q = $pdo->prepare("SELECT id FROM expenses WHERE source_type = ? AND source_id = ? ORDER BY id ASC");
    $q->execute([$sourceType, $sid]);
    $existingIds = array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN));

    foreach ($existingIds as $eid) {
        $expRev = reverseSourceCreditTransactions($pdo, 'expenses', $eid, $reason);
        if (is_array($expRev)) {
            $reversedList = array_merge($reversedList, $expRev);
        }
    }

    if ($outflowType === 'BANK_LOAN_USED') {
        validateCreditLimit($pdo, $creditCategory, $amount, 'deduct');
    }

    $expDate = !empty($opts['expenseDate']) ? $opts['expenseDate'] : date('Y-m-d');
    $payDesc = trim((string)($opts['paymentDescription'] ?? ''));
    $poNum = trim((string)($opts['poNumber'] ?? ''));
    $poItem = trim((string)($opts['poItem'] ?? ''));
    $payMethod = trim((string)($opts['paymentMethod'] ?? 'Transfer bank'));
    $status = trim((string)($opts['status'] ?? ''));
    $notes = trim((string)($opts['notes'] ?? 'Generated automatically'));
    $createdBy = trim((string)($opts['createdBy'] ?? ($_SESSION['username'] ?? 'Hexille')));

    if (!empty($existingIds)) {
        $primaryId = $existingIds[0];
        if (count($existingIds) > 1) {
            $delExtra = $pdo->prepare("DELETE FROM expenses WHERE source_type = ? AND source_id = ? AND id != ?");
            $delExtra->execute([$sourceType, $sid, $primaryId]);
        }
        $upd = $pdo->prepare("UPDATE expenses SET expense_date=?, payment_description=?, po_number=?, po_item=?, amount=?, outflow_type=?, credit_category=?, funding_source=?, payment_method=?, status=?, notes=? WHERE id=?");
        $upd->execute([$expDate, $payDesc, $poNum, $poItem, $amount, $outflowType, $creditCategory, trim((string)($opts['fundingSource'] ?? '')), $payMethod, $status, $notes, $primaryId]);
        $action = 'updated';
    } else {
        $ins = $pdo->prepare("INSERT INTO expenses (expense_date, payment_description, po_number, po_item, amount, outflow_type, credit_category, funding_source, payment_method, status, notes, source_type, source_id, created_by)
                              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $ins->execute([$expDate, $payDesc, $poNum, $poItem, $amount, $outflowType, $creditCategory, trim((string)($opts['fundingSource'] ?? '')), $payMethod, $status, $notes, $sourceType, $sid, $createdBy]);
        $primaryId = (int)$pdo->lastInsertId();
        $action = 'created';
    }

    $creditEffect = null;
    if ($outflowType === 'BANK_LOAN_USED') {
        $creditEffect = applyCreditAdjustment($pdo, $creditCategory, $amount, 'deduct', $poNum, $poItem, 'expenses', $primaryId, $payDesc);
    } elseif ($outflowType === 'BANK_LOAN_PAID') {
        $creditEffect = applyCreditAdjustment($pdo, $creditCategory, $amount, 'release', $poNum, $poItem, 'expenses', $primaryId, $payDesc);
    }

    return [
        'action' => $action,
        'expense_id' => $primaryId,
        'outflow_type' => $outflowType,
        'credit_updated' => $creditEffect,
        'credit_reversed' => !empty($reversedList) ? $reversedList : null
    ];
}

/**
 * Deletes a record by type & id while automatically reversing any company credit
 * transactions and removing any auto-generated expense rows linked to that record
 * inside an atomic database transaction.
 */
function deleteRecordWithCreditReversal($pdo, $type, $id) {
    $idInt = (int)$id;
    $map = [
        'po' => ['table' => 'purchase_orders', 'sourceType' => null],
        'invoice' => ['table' => 'invoices', 'sourceType' => 'invoice'],
        'purchasing' => ['table' => 'purchasing_data', 'sourceType' => 'purchasing'],
        'investor' => ['table' => 'investor', 'sourceType' => null],
        'expenses' => ['table' => 'expenses', 'sourceType' => 'expenses'],
        'inflow' => ['table' => 'inflow_cash', 'sourceType' => 'inflow']
    ];
    if (!isset($map[$type])) {
        throw new \InvalidArgumentException('Invalid record type for delete.');
    }

    $table = $map[$type]['table'];
    $sourceType = $map[$type]['sourceType'];
    ensureCreditTables($pdo);
    ensureAutoExpenseSchemaColumns($pdo);

    $reasonLabel = "Reversed on delete of {$type} #{$idInt}";
    if ($sourceType === 'invoice') {
        $q = $pdo->prepare("SELECT invoice_number, purchase_order_number FROM invoices WHERE id = ? LIMIT 1");
        $q->execute([$idInt]);
        $r = $q->fetch(PDO::FETCH_ASSOC);
        if ($r && !empty($r['invoice_number'])) {
            $reasonLabel = "Reversed credit on deleting Invoice {$r['invoice_number']}";
        }
    } elseif ($sourceType === 'purchasing') {
        $q = $pdo->prepare("SELECT po_number, order_item FROM purchasing_data WHERE id = ? LIMIT 1");
        $q->execute([$idInt]);
        $r = $q->fetch(PDO::FETCH_ASSOC);
        if ($r && !empty($r['po_number'])) {
            $reasonLabel = "Reversed credit on deleting Purchasing PO {$r['po_number']} (Item " . ($r['order_item'] ?? '-') . ")";
        }
    } elseif ($sourceType === 'expenses') {
        $q = $pdo->prepare("SELECT payment_description, po_number, source_type FROM expenses WHERE id = ? LIMIT 1");
        $q->execute([$idInt]);
        $expRow = $q->fetch(PDO::FETCH_ASSOC);
        if ($expRow && strtoupper(trim((string)($expRow['source_type'] ?? ''))) === 'PURCHASING') {
            throw new \RuntimeException(
                "This Outflow Cash record was auto-generated from Purchasing Data (PO " . ($expRow['po_number'] ?: '-') . "). To keep both ledgers in sync, please edit or delete it from Purchasing Data instead."
            );
        }
        if ($expRow && !empty($expRow['payment_description'])) {
            $reasonLabel = "Reversed credit on deleting Expense: {$expRow['payment_description']}";
        }
    } elseif ($sourceType === 'inflow') {
        $q = $pdo->prepare("SELECT inflow_description, amount FROM inflow_cash WHERE id = ? LIMIT 1");
        $q->execute([$idInt]);
        $infRow = $q->fetch(PDO::FETCH_ASSOC);
        if ($infRow) {
            $amt = (float)($infRow['amount'] ?? 0);
            $curRealBal = computeLiveCashRealEndingBalance($pdo);
            if ($amt > 0 && ($curRealBal - $amt) < -0.005) {
                $projectedDeficit = abs($curRealBal - $amt);
                throw new \RuntimeException(
                    "Cannot delete/reverse this Inflow Cash record (Rp " . number_format($amt, 0, ',', '.') . ") because those funds have already been spent. Reversing it would drop Real Ending Balance below Rp 0 (-Rp " . number_format($projectedDeficit, 0, ',', '.') . ")."
                );
            }
            if (!empty($infRow['inflow_description'])) {
                $reasonLabel = "Reversed credit on deleting Inflow Cash: {$infRow['inflow_description']}";
            }
        }
    }

    $startedTx = false;
    if (!$pdo->inTransaction()) {
        $pdo->beginTransaction();
        $startedTx = true;
    }

    try {
        $reversed = null;
        if ($sourceType === 'expenses') {
            $reversed = reverseSourceCreditTransactions($pdo, $sourceType, $idInt, $reasonLabel);
        } elseif ($sourceType !== null) {
            $rem = removeAutoExpensesForSource($pdo, $sourceType, $idInt, $reasonLabel);
            $reversed = $rem['credit_reversed'] ?? null;
        }

        $stmt = $pdo->prepare("DELETE FROM {$table} WHERE id = ?");
        $stmt->execute([$idInt]);

        if ($startedTx) $pdo->commit();
        return $reversed;
    } catch (\Throwable $e) {
        if ($startedTx && $pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

/**
 * Pure Ending Balance calculation using Total Expenses as the single source of truth
 * for Total Deductions (-). Purchasing Data, Investor Profit, and Bank Loan Used remain
 * separate reference metrics so outflows are never double-counted.
 */
function calculateEndingBalanceValues($params) {
    $rawPaid = (float)($params['rawPaid'] ?? 0);
    $rawWin = $params['rawWin'] ?? ['7' => 0.0, '31' => 0.0, '90' => 0.0, '365' => 0.0, 'all' => 0.0];
    $unpaidCounts = $params['unpaidCounts'] ?? ['7' => 0, '31' => 0, '90' => 0, '365' => 0, 'all' => 0];
    $overdueAmount = (float)($params['overdueAmount'] ?? 0);
    $overdueCount = (int)($params['overdueCount'] ?? 0);

    $scfUsed = (float)($params['scfUsed'] ?? 0);
    $plafUsed = (float)($params['plafUsed'] ?? 0);
    $rkUsed = (float)($params['rkUsed'] ?? 0);
    $rawBankLoanUsed = $scfUsed + $plafUsed + $rkUsed;

    $rawPurPay = (float)($params['rawPurPay'] ?? 0);
    $rawPurFee = (float)($params['rawPurFee'] ?? 0);
    $rawInvProfit = (float)($params['rawInvProfit'] ?? 0);
    $rawInflowCash = (float)($params['rawInflowCash'] ?? 0);
    $rawInvestorInflow = (float)($params['rawInvestorInflow'] ?? 0);
    $rawLoanInflow = (float)($params['rawLoanInflow'] ?? 0);
    $rawExpenses = (float)($params['rawExpenses'] ?? 0);
    $expRegular = (float)($params['expRegular'] ?? $rawExpenses);
    $expLoanUsed = (float)($params['expLoanUsed'] ?? 0);
    $expLoanPaid = (float)($params['expLoanPaid'] ?? 0);
    $adjustments = $params['adjustments'] ?? [];

    $getAdj = function($key) use ($adjustments) {
        return isset($adjustments[$key]) ? (float)($adjustments[$key]['amount'] ?? 0) : 0.0;
    };

    $effPaid = $rawPaid + $getAdj('paid_invoices');
    $effInflowCash = $rawInflowCash + $getAdj('inflow_cash');
    $effTotalCashIn = $effPaid + $effInflowCash;
    $adjFc = $getAdj('invoiced_forecast');
    $effWin = [];
    foreach ($rawWin as $k => $v) {
        $effWin[$k] = (float)$v + $adjFc;
    }

    // Single source of truth: Total Deductions (-) = Outflow Cash (Total Expenses) only
    $effExpenses = $rawExpenses + $getAdj('total_expenses');
    $totalDeductions = $effExpenses;

    // Separate reference metrics (excluded from Total Deductions to prevent double-counting)
    $effBankLoanUsed = $rawBankLoanUsed + $getAdj('bank_loan');
    $effPurPay = $rawPurPay + $getAdj('total_payment_amount');
    $effPurFee = $rawPurFee + $getAdj('total_fee');
    $effInvProfit = $rawInvProfit + $getAdj('total_investor_profit');

    $rawTotalCashIn = $rawPaid + $rawInflowCash;
    $rawFormulaRealEnd = $rawTotalCashIn - $rawExpenses;
    $formulaRealEnd = $effTotalCashIn - $totalDeductions;
    $adjRealNet = $getAdj('real_ending_balance');
    $adjFcNet = $getAdj('forecast_ending_balance');
    $finalRealEnd = $formulaRealEnd + $adjRealNet;

    $forecastWinTotals = [];
    foreach ($effWin as $wk => $wIn) {
        $forecastWinTotals[$wk] = $finalRealEnd + $wIn + $adjFcNet;
    }

    return [
        'paid_invoices' => $effPaid,
        'inflow_cash' => $effInflowCash,
        'investor_inflow' => $rawInvestorInflow,
        'loan_inflow' => $rawLoanInflow,
        'total_cash_in' => $effTotalCashIn,
        'invoiced_windows' => $effWin,
        'forecast_windows' => $forecastWinTotals,
        'unpaid_counts' => $unpaidCounts,
        'overdue_amount' => $overdueAmount,
        'overdue_count' => $overdueCount,
        'bank_loan' => [
            'scf_used' => $scfUsed,
            'plafond_used' => $plafUsed,
            'rk_used' => $rkUsed,
            'used_balance' => $rawBankLoanUsed,
            'total_used' => $effBankLoanUsed,
            'raw_total_used' => $rawBankLoanUsed
        ],
        'expense_breakdown' => [
            'regular_expense' => $expRegular,
            'bank_loan_used' => $expLoanUsed,
            'bank_loan_paid' => $expLoanPaid
        ],
        'total_payment_amount' => $effPurPay,
        'total_fee' => $effPurFee,
        'total_investor_profit' => $effInvProfit,
        'total_expenses' => $effExpenses,
        'total_deductions' => $totalDeductions,
        'formula_real_ending_balance' => $formulaRealEnd,
        'real_ending_balance_adjustment' => $adjRealNet,
        'forecast_ending_balance_adjustment' => $adjFcNet,
        'real_ending_balance' => $finalRealEnd,
        'raw' => [
            'paid_invoices' => $rawPaid,
            'inflow_cash' => $rawInflowCash,
            'investor_inflow' => $rawInvestorInflow,
            'loan_inflow' => $rawLoanInflow,
            'total_cash_in' => $rawTotalCashIn,
            'invoiced_windows' => $rawWin,
            'bank_loan' => $rawBankLoanUsed,
            'bank_loan_used' => $rawBankLoanUsed,
            'total_payment_amount' => $rawPurPay,
            'total_fee' => $rawPurFee,
            'total_investor_profit' => $rawInvProfit,
            'total_expenses' => $rawExpenses,
            'real_ending_balance' => $rawFormulaRealEnd
        ],
        'adjustments' => $adjustments
    ];
}
