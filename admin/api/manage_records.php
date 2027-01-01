<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';
require_once __DIR__ . '/credit_helper.php';

$action = $_GET['action'] ?? '';
$type = $_GET['type'] ?? 'po';

function mapInvoiceStatusToPoStatus($pdo, $invStatus) {
    $norm = strtolower(trim((string)$invStatus));
    if ($norm === '') return null;

    if ($norm === 'paid') {
        $stmt = $pdo->query("SELECT name FROM master_statuses WHERE LOWER(type) = 'po'");
        $poNames = $stmt ? $stmt->fetchAll(PDO::FETCH_COLUMN) : [];
        foreach ($poNames as $name) {
            if (strtolower(trim($name)) === 'paid') return $name;
        }
        foreach ($poNames as $name) {
            if (strtolower(trim($name)) === 'completed') return $name;
        }
        return 'Completed';
    }
    if (in_array($norm, ['invoiced', 'unpaid', 'overdue', 'pending approval'], true)) {
        return 'Invoiced';
    }
    if ($norm === 'partial') {
        return 'Partial';
    }
    return null;
}

function syncPoStatusFromInvoice($pdo, $poNumber, $orderItem, $invStatus) {
    $poNum = trim((string)$poNumber);
    $itemNum = trim((string)$orderItem);
    if ($poNum === '') return null;

    if ($itemNum !== '' && strpos($poNum, '-') !== false) {
        $suffix = '-' . $itemNum;
        if (substr($poNum, -strlen($suffix)) === $suffix) {
            $poNum = trim(substr($poNum, 0, -strlen($suffix)));
        }
    }

    $targetPoStatus = mapInvoiceStatusToPoStatus($pdo, $invStatus);
    if ($targetPoStatus === null) return null;

    if ($itemNum !== '') {
        $check = $pdo->prepare("SELECT id FROM purchase_orders WHERE po_number = ? AND po_item_number = ? LIMIT 1");
        $check->execute([$poNum, $itemNum]);
        if ($check->fetch()) {
            $upd = $pdo->prepare("UPDATE purchase_orders SET status = ? WHERE po_number = ? AND po_item_number = ?");
            $upd->execute([$targetPoStatus, $poNum, $itemNum]);
            return $targetPoStatus;
        }
        return null;
    }

    $check = $pdo->prepare("SELECT id FROM purchase_orders WHERE po_number = ? LIMIT 1");
    $check->execute([$poNum]);
    if ($check->fetch()) {
        $upd = $pdo->prepare("UPDATE purchase_orders SET status = ? WHERE po_number = ?");
        $upd->execute([$targetPoStatus, $poNum]);
        return $targetPoStatus;
    }
    return null;
}

function ensurePurchasingTable($pdo) {
    static $checked = false;
    if (!$pdo->inTransaction()) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS purchasing_data (
            id INT AUTO_INCREMENT PRIMARY KEY,
            po_number VARCHAR(100) DEFAULT '',
            order_item VARCHAR(50) DEFAULT '',
            material_number VARCHAR(150) DEFAULT '',
            part_number VARCHAR(150) DEFAULT '',
            description TEXT,
            qty DECIMAL(15,2) DEFAULT 0,
            uom VARCHAR(50) DEFAULT '',
            lead_time VARCHAR(50) DEFAULT '',
            uot VARCHAR(50) DEFAULT '',
            purchase_price DECIMAL(18,2) DEFAULT 0,
            total_price DECIMAL(18,2) DEFAULT 0,
            tax_mode VARCHAR(20) DEFAULT 'NON_WAPU',
            ppn_pct DECIMAL(8,4) DEFAULT 0,
            ppn_idr DECIMAL(18,2) DEFAULT 0,
            payment_amount DECIMAL(18,2) DEFAULT 0,
            payment_date DATE NULL,
            manufacture VARCHAR(150) DEFAULT '',
            account VARCHAR(150) DEFAULT '',
            delivered_to VARCHAR(255) DEFAULT '',
            date_finished DATE NULL,
            actual_finished DATE NULL,
            aging_delivery INT NULL,
            fee_per_ea DECIMAL(18,2) DEFAULT 0,
            total_fee_user1 DECIMAL(18,2) DEFAULT 0,
            paid_fee_to_user1 VARCHAR(255) DEFAULT '',
            payment_fee_date DATE NULL,
            fee_per_unit_user2 DECIMAL(18,2) DEFAULT 0,
            total_fee_user2 DECIMAL(18,2) DEFAULT 0,
            paid_fee_to_user2 VARCHAR(255) DEFAULT '',
            date_fee_payment_user2 DATE NULL,
            subtotal_fee DECIMAL(18,2) DEFAULT 0,
            packing_fee DECIMAL(18,2) DEFAULT 0,
            packing_fee_to VARCHAR(255) DEFAULT '',
            delivery_fee DECIMAL(18,2) DEFAULT 0,
            delivery_fee_to VARCHAR(255) DEFAULT '',
            official_meeting_fee DECIMAL(18,2) DEFAULT 0,
            total_fee DECIMAL(18,2) DEFAULT 0,
            total_cogs DECIMAL(18,2) DEFAULT 0,
            already_transferred TINYINT(1) DEFAULT 0,
            credit_category VARCHAR(50) DEFAULT '',
            funding_source VARCHAR(30) DEFAULT '',
            created_by VARCHAR(100) DEFAULT 'Hexille',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        if (!$checked) {
            $checked = true;
            try {
                $cols = $pdo->query("SHOW COLUMNS FROM purchasing_data")->fetchAll(PDO::FETCH_COLUMN);
                $alters = [
                    'uom' => "ALTER TABLE purchasing_data ADD COLUMN uom VARCHAR(50) DEFAULT '' AFTER qty",
                    'total_price' => "ALTER TABLE purchasing_data ADD COLUMN total_price DECIMAL(18,2) DEFAULT 0 AFTER purchase_price",
                    'tax_mode' => "ALTER TABLE purchasing_data ADD COLUMN tax_mode VARCHAR(20) DEFAULT 'NON_WAPU' AFTER total_price",
                    'ppn_pct' => "ALTER TABLE purchasing_data ADD COLUMN ppn_pct DECIMAL(8,4) DEFAULT 0 AFTER tax_mode",
                    'ppn_idr' => "ALTER TABLE purchasing_data ADD COLUMN ppn_idr DECIMAL(18,2) DEFAULT 0 AFTER ppn_pct",
                    'total_fee_user1' => "ALTER TABLE purchasing_data ADD COLUMN total_fee_user1 DECIMAL(18,2) DEFAULT 0 AFTER fee_per_ea",
                    'paid_fee_to_user1' => "ALTER TABLE purchasing_data ADD COLUMN paid_fee_to_user1 VARCHAR(255) DEFAULT '' AFTER total_fee_user1",
                    'fee_per_unit_user2' => "ALTER TABLE purchasing_data ADD COLUMN fee_per_unit_user2 DECIMAL(18,2) DEFAULT 0 AFTER paid_fee_to_user1",
                    'total_fee_user2' => "ALTER TABLE purchasing_data ADD COLUMN total_fee_user2 DECIMAL(18,2) DEFAULT 0 AFTER fee_per_unit_user2",
                    'paid_fee_to_user2' => "ALTER TABLE purchasing_data ADD COLUMN paid_fee_to_user2 VARCHAR(255) DEFAULT '' AFTER total_fee_user2",
                    'date_fee_payment_user2' => "ALTER TABLE purchasing_data ADD COLUMN date_fee_payment_user2 DATE NULL AFTER paid_fee_to_user2",
                    'packing_fee_to' => "ALTER TABLE purchasing_data ADD COLUMN packing_fee_to VARCHAR(255) DEFAULT '' AFTER packing_fee",
                    'delivery_fee_to' => "ALTER TABLE purchasing_data ADD COLUMN delivery_fee_to VARCHAR(255) DEFAULT '' AFTER delivery_fee",
                    'official_meeting_fee' => "ALTER TABLE purchasing_data ADD COLUMN official_meeting_fee DECIMAL(18,2) DEFAULT 0 AFTER delivery_fee_to",
                    'total_cogs' => "ALTER TABLE purchasing_data ADD COLUMN total_cogs DECIMAL(18,2) DEFAULT 0 AFTER total_fee",
                    'payment_date' => "ALTER TABLE purchasing_data ADD COLUMN payment_date DATE NULL AFTER payment_amount",
                    'already_transferred' => "ALTER TABLE purchasing_data ADD COLUMN already_transferred TINYINT(1) DEFAULT 0 AFTER total_cogs",
                    'credit_category' => "ALTER TABLE purchasing_data ADD COLUMN credit_category VARCHAR(50) DEFAULT '' AFTER already_transferred",
                    'funding_source' => "ALTER TABLE purchasing_data ADD COLUMN funding_source VARCHAR(30) DEFAULT '' AFTER credit_category"
                ];
                foreach ($alters as $colName => $ddl) {
                    if (!in_array($colName, $cols, true)) {
                        $pdo->exec($ddl);
                    }
                }
            } catch (\Throwable $e) {
                // Non-MySQL / compatibility fallback
            }
        }
    }
}

function ensureInvestorTable($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS investor (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama_investor VARCHAR(150) NOT NULL DEFAULT '',
        no_saham_register VARCHAR(255) DEFAULT '',
        invest_tanggal DATE NULL,
        nominal DECIMAL(18,2) DEFAULT 0.00,
        share_profit DECIMAL(10,4) DEFAULT 0.0000,
        profit DECIMAL(18,2) DEFAULT 0.00,
        total DECIMAL(18,2) DEFAULT 0.00,
        untuk_modal VARCHAR(255) DEFAULT '',
        tanggal_pelunasan DATE NULL,
        tanggal_transfer DATE NULL,
        status_pengembalian VARCHAR(255) DEFAULT '',
        created_by VARCHAR(100) DEFAULT 'Hexille',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function ensureExpensesTable($pdo) {
    if (!$pdo->inTransaction()) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS expenses (
            id INT AUTO_INCREMENT PRIMARY KEY,
            expense_date DATE NULL,
            payment_description VARCHAR(500) NOT NULL DEFAULT '',
            po_number VARCHAR(255) DEFAULT '',
            po_item VARCHAR(50) DEFAULT '',
            amount DECIMAL(18,2) DEFAULT 0.00,
            outflow_type VARCHAR(40) NOT NULL DEFAULT 'REGULAR_EXPENSE',
            credit_category VARCHAR(50) DEFAULT '',
            payment_method VARCHAR(255) DEFAULT '',
            status VARCHAR(100) DEFAULT '',
            notes TEXT,
            source_type VARCHAR(50) DEFAULT '',
            source_id INT NULL,
            created_by VARCHAR(100) DEFAULT 'Hexille',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        try {
            $cols = $pdo->query("SHOW COLUMNS FROM expenses")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('outflow_type', $cols, true)) {
                $pdo->exec("ALTER TABLE expenses ADD COLUMN outflow_type VARCHAR(40) NOT NULL DEFAULT 'REGULAR_EXPENSE' AFTER amount");
            }
            if (!in_array('credit_category', $cols, true)) {
                $pdo->exec("ALTER TABLE expenses ADD COLUMN credit_category VARCHAR(50) DEFAULT '' AFTER outflow_type");
            }
            if (!in_array('source_type', $cols, true)) {
                $pdo->exec("ALTER TABLE expenses ADD COLUMN source_type VARCHAR(50) DEFAULT '' AFTER notes");
            }
            if (!in_array('source_id', $cols, true)) {
                $pdo->exec("ALTER TABLE expenses ADD COLUMN source_id INT NULL AFTER source_type");
            }
        } catch (\Throwable $e) {
            // Non-MySQL / compatibility fallback
        }
    }
}

function ensureInvoicesCreditColumns($pdo) {
    static $checked = false;
    if ($checked || $pdo->inTransaction()) return;
    $checked = true;
    try {
        $cols = $pdo->query("SHOW COLUMNS FROM invoices")->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array('auto_update_credit', $cols, true)) {
            $pdo->exec("ALTER TABLE invoices ADD COLUMN auto_update_credit VARCHAR(10) DEFAULT 'no' AFTER status");
        }
        if (!in_array('credit_category', $cols, true)) {
            $pdo->exec("ALTER TABLE invoices ADD COLUMN credit_category VARCHAR(50) DEFAULT '' AFTER auto_update_credit");
        }
        if (!in_array('tax_mode', $cols, true)) {
            $pdo->exec("ALTER TABLE invoices ADD COLUMN tax_mode VARCHAR(20) DEFAULT 'NON_WAPU' AFTER credit_category");
        }
        if (!in_array('deduct_ppn', $cols, true)) {
            $pdo->exec("ALTER TABLE invoices ADD COLUMN deduct_ppn TINYINT(1) DEFAULT 0 AFTER tax_mode");
        }
        if (!in_array('custom_paid_amount', $cols, true)) {
            $pdo->exec("ALTER TABLE invoices ADD COLUMN custom_paid_amount DECIMAL(18,2) NULL AFTER deduct_ppn");
        }
    } catch (\Throwable $e) {
        // Non-fatal fallback
    }
}

function ensureInflowCashTable($pdo) {
    helperEnsureInflowCashTable($pdo);
}

function ensurePoReportTable($pdo) {
    if ($pdo->inTransaction()) return;
    $pdo->exec("CREATE TABLE IF NOT EXISTS po_report_adjustments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        po_number VARCHAR(100) NOT NULL,
        order_item VARCHAR(50) NOT NULL DEFAULT '',
        raw_material_manual DECIMAL(18,2) NULL,
        bank_interest_pct DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
        notes VARCHAR(500) DEFAULT '',
        updated_by VARCHAR(100) DEFAULT '',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_po_report_item (po_number, order_item)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function ensureProofTableForRecords($pdo) {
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

function ensurePurchaseOrdersAribaColumn($pdo) {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        $col = $pdo->query("SHOW COLUMNS FROM purchase_orders LIKE 'confirmed_date_ariba'")->fetch();
        if (!$col) {
            $pdo->exec("ALTER TABLE purchase_orders ADD COLUMN confirmed_date_ariba DATE NULL AFTER need_by");
        }
    } catch (\Throwable $e) {
        // Non-fatal if purchase_orders is temporarily unavailable
    }
}

function ensureEndingBalanceAdjustmentsTable($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS ending_balance_adjustments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        category_key VARCHAR(50) NOT NULL UNIQUE,
        adjustment_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        notes VARCHAR(500) DEFAULT '',
        updated_by VARCHAR(100) DEFAULT '',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $keys = [
        'paid_invoices',
        'inflow_cash',
        'invoiced_forecast',
        'bank_loan',
        'total_payment_amount',
        'total_fee',
        'total_investor_profit',
        'total_expenses',
        'real_ending_balance',
        'forecast_ending_balance'
    ];
    $chk = $pdo->prepare("SELECT COUNT(*) FROM ending_balance_adjustments WHERE category_key = ?");
    $ins = $pdo->prepare("INSERT INTO ending_balance_adjustments (category_key, adjustment_amount, notes, updated_by) VALUES (?, 0.00, 'Default baseline', 'System')");
    foreach ($keys as $k) {
        $chk->execute([$k]);
        if ((int)$chk->fetchColumn() === 0) {
            $ins->execute([$k]);
        }
    }
}

function getEndingBalanceSnapshot($pdo, $creditsData = null) {
    if (!$creditsData) {
        $creditsData = getCreditsSnapshot($pdo, 12);
    }
    ensureEndingBalanceAdjustmentsTable($pdo);

    $adjRows = $pdo->query("SELECT category_key, adjustment_amount, notes, updated_by, updated_at FROM ending_balance_adjustments")->fetchAll(PDO::FETCH_ASSOC);
    $adjustments = [];
    foreach ($adjRows as $ar) {
        $adjustments[$ar['category_key']] = [
            'amount' => (float)$ar['adjustment_amount'],
            'notes' => $ar['notes'] ?? '',
            'updatedBy' => $ar['updated_by'] ?? '',
            'updatedAt' => $ar['updated_at'] ?? ''
        ];
    }
    $getAdj = function($key) use ($adjustments) {
        return isset($adjustments[$key]) ? (float)$adjustments[$key]['amount'] : 0.0;
    };

    $rawPaid = 0.0;
    $rawWin = ['7' => 0.0, '31' => 0.0, '90' => 0.0, '365' => 0.0, 'all' => 0.0];
    $unpaidCounts = ['7' => 0, '31' => 0, '90' => 0, '365' => 0, 'all' => 0];
    $overdueAmount = 0.0;
    $overdueCount = 0;

    try {
        $invTotalExpr = "CASE
            WHEN COALESCE(total, 0) > 0 AND NOT (COALESCE(subtotal, 0) > 0 AND (COALESCE(tax_amount, 0) > 0 OR COALESCE(tax_rate, 0) > 0) AND ABS(total - subtotal) < 0.01) THEN total
            WHEN COALESCE(subtotal, 0) > 0 THEN COALESCE(subtotal, 0) + COALESCE(NULLIF(tax_amount, 0), COALESCE(NULLIF(taxable_amount, 0), COALESCE(subtotal, 0)) * (COALESCE(tax_rate, 0) / 100), 0)
            ELSE COALESCE(total, 0)
        END";
        $expPayExpr = "COALESCE(due_date, schedule_payment_45, DATE_ADD(invoice_date, INTERVAL COALESCE(NULLIF(CAST(payment_terms AS UNSIGNED), 0), 45) DAY), DATE(created_at))";
        $isUnpaidSql = "LOWER(TRIM(COALESCE(status, ''))) NOT IN ('paid', 'canceled', 'cancelled', 'rejected', 'failed')";
        $invBalRow = $pdo->query("SELECT
            COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(status, ''))) = 'paid' THEN ({$invTotalExpr}) ELSE 0 END), 0) AS paid_total,
            COALESCE(SUM(CASE WHEN $isUnpaidSql THEN ({$invTotalExpr}) ELSE 0 END), 0) AS inv_all,
            COUNT(CASE WHEN $isUnpaidSql THEN 1 END) AS cnt_all,
            COALESCE(SUM(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) < 0 THEN ({$invTotalExpr}) ELSE 0 END), 0) AS ov_amt,
            COUNT(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) < 0 THEN 1 END) AS ov_cnt,
            COALESCE(SUM(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 7 THEN ({$invTotalExpr}) ELSE 0 END), 0) AS inv_7,
            COUNT(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 7 THEN 1 END) AS cnt_7,
            COALESCE(SUM(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 31 THEN ({$invTotalExpr}) ELSE 0 END), 0) AS inv_31,
            COUNT(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 31 THEN 1 END) AS cnt_31,
            COALESCE(SUM(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 90 THEN ({$invTotalExpr}) ELSE 0 END), 0) AS inv_90,
            COUNT(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 90 THEN 1 END) AS cnt_90,
            COALESCE(SUM(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 365 THEN ({$invTotalExpr}) ELSE 0 END), 0) AS inv_365,
            COUNT(CASE WHEN $isUnpaidSql AND $expPayExpr IS NOT NULL AND DATEDIFF($expPayExpr, CURDATE()) <= 365 THEN 1 END) AS cnt_365
            FROM invoices")->fetch(PDO::FETCH_ASSOC);

        if ($invBalRow) {
            $rawPaid = (float)$invBalRow['paid_total'];
            $overdueAmount = (float)$invBalRow['ov_amt'];
            $overdueCount = (int)$invBalRow['ov_cnt'];
            $rawWin = [
                '7' => (float)$invBalRow['inv_7'],
                '31' => (float)$invBalRow['inv_31'],
                '90' => (float)$invBalRow['inv_90'],
                '365' => (float)$invBalRow['inv_365'],
                'all' => (float)$invBalRow['inv_all']
            ];
            $unpaidCounts = [
                '7' => (int)$invBalRow['cnt_7'],
                '31' => (int)$invBalRow['cnt_31'],
                '90' => (int)$invBalRow['cnt_90'],
                '365' => (int)$invBalRow['cnt_365'],
                'all' => (int)$invBalRow['cnt_all']
            ];
        }
    } catch (\Throwable $e) {}

    $scfUsed = 0.0; $plafUsed = 0.0; $rkUsed = 0.0;
    foreach (($creditsData['categories'] ?? []) as $catRow) {
        $cName = $catRow['category'] ?? '';
        $cUsed = (float)($catRow['usedBalance'] ?? 0);
        if ($cName === 'SCF') $scfUsed = $cUsed;
        elseif ($cName === 'Plafond') $plafUsed = $cUsed;
        elseif ($cName === 'Rekening Koran') $rkUsed = $cUsed;
    }
    $rawBankLoan = $scfUsed + $plafUsed + $rkUsed;

    $rawPurPay = 0.0; $rawPurFee = 0.0;
    try {
        $purTotals = $pdo->query("SELECT COALESCE(SUM(payment_amount), 0) AS pay_amt, COALESCE(SUM(total_fee), 0) AS fee_amt FROM purchasing_data")->fetch(PDO::FETCH_ASSOC);
        if ($purTotals) {
            $rawPurPay = (float)$purTotals['pay_amt'];
            $rawPurFee = (float)$purTotals['fee_amt'];
        }
    } catch (\Throwable $e) {}

    $rawInvProfit = 0.0;
    try {
        $rawInvProfit = (float)$pdo->query("SELECT COALESCE(SUM(profit), 0) FROM investor")->fetchColumn();
    } catch (\Throwable $e) {}

    $rawExpenses = 0.0;
    $expRegular = 0.0;
    $expLoanUsed = 0.0;
    $expLoanPaid = 0.0;
    try {
        ensureExpensesTable($pdo);
        $expRow = $pdo->query("SELECT
            COALESCE(SUM(amount), 0) AS total_exp,
            COALESCE(SUM(CASE WHEN outflow_type = 'BANK_LOAN_USED' THEN amount ELSE 0 END), 0) AS loan_used_exp,
            COALESCE(SUM(CASE WHEN outflow_type = 'BANK_LOAN_PAID' THEN amount ELSE 0 END), 0) AS loan_paid_exp,
            COALESCE(SUM(CASE WHEN outflow_type IS NULL OR outflow_type = '' OR outflow_type NOT IN ('BANK_LOAN_USED', 'BANK_LOAN_PAID') THEN amount ELSE 0 END), 0) AS regular_exp
            FROM expenses")->fetch(PDO::FETCH_ASSOC);
        if ($expRow) {
            $rawExpenses = (float)($expRow['total_exp'] ?? 0);
            $expRegular = (float)($expRow['regular_exp'] ?? 0);
            $expLoanUsed = (float)($expRow['loan_used_exp'] ?? 0);
            $expLoanPaid = (float)($expRow['loan_paid_exp'] ?? 0);
        }
    } catch (\Throwable $e) {}

    $rawInflowCash = 0.0;
    $rawInvestorInflow = 0.0;
    $rawLoanInflow = 0.0;
    try {
        ensureInflowCashTable($pdo);
        $infRow = $pdo->query("SELECT
            COALESCE(SUM(amount), 0) AS total_inflow,
            COALESCE(SUM(CASE WHEN inflow_type = 'INVESTOR_CASH' OR inflow_type IS NULL OR inflow_type = '' THEN amount ELSE 0 END), 0) AS inv_inflow,
            COALESCE(SUM(CASE WHEN inflow_type = 'LOAN_SCF_PLAFOND' THEN amount ELSE 0 END), 0) AS loan_inflow
            FROM inflow_cash")->fetch(PDO::FETCH_ASSOC);
        if ($infRow) {
            $rawInflowCash = (float)($infRow['total_inflow'] ?? 0);
            $rawInvestorInflow = (float)($infRow['inv_inflow'] ?? 0);
            $rawLoanInflow = (float)($infRow['loan_inflow'] ?? 0);
        }
    } catch (\Throwable $e) {}

    return calculateEndingBalanceValues([
        'rawPaid' => $rawPaid,
        'rawInflowCash' => $rawInflowCash,
        'rawInvestorInflow' => $rawInvestorInflow,
        'rawLoanInflow' => $rawLoanInflow,
        'rawWin' => $rawWin,
        'unpaidCounts' => $unpaidCounts,
        'overdueAmount' => $overdueAmount,
        'overdueCount' => $overdueCount,
        'scfUsed' => $scfUsed,
        'plafUsed' => $plafUsed,
        'rkUsed' => $rkUsed,
        'rawPurPay' => $rawPurPay,
        'rawPurFee' => $rawPurFee,
        'rawInvProfit' => $rawInvProfit,
        'rawExpenses' => $rawExpenses,
        'expRegular' => $expRegular,
        'expLoanUsed' => $expLoanUsed,
        'expLoanPaid' => $expLoanPaid,
        'adjustments' => $adjustments
    ]);
}

function getCreditsSnapshot($pdo, $logLimit = 12) {
    ensureCreditTables($pdo);
    $limRows = max(1, min(500, (int)$logLimit));
    $rows = $pdo->query("SELECT id, category, total_limit AS totalLimit, used_balance AS usedBalance, updated_by AS updatedBy, updated_at AS updatedAt FROM company_credits ORDER BY FIELD(category, 'SCF', 'Plafond', 'Rekening Koran'), id ASC")->fetchAll(PDO::FETCH_ASSOC);
    $totalLimit = 0.0;
    $totalUsed = 0.0;
    $categories = [];
    foreach ($rows as $r) {
        $lim = (float)$r['totalLimit'];
        $used = (float)$r['usedBalance'];
        $avail = $lim - $used;
        $totalLimit += $lim;
        $totalUsed += $used;
        $categories[] = [
            'id' => (int)$r['id'],
            'category' => $r['category'],
            'totalLimit' => $lim,
            'usedBalance' => $used,
            'availableBalance' => $avail,
            'updatedBy' => $r['updatedBy'],
            'updatedAt' => $r['updatedAt']
        ];
    }
    $logs = $pdo->query("SELECT id, category, action_type AS actionType, delta_used AS deltaUsed, amount, po_number AS poNumber, po_item AS poItem, source_type AS sourceType, notes, created_by AS createdBy, created_at AS createdAt FROM credit_transactions ORDER BY id DESC LIMIT " . $limRows)->fetchAll(PDO::FETCH_ASSOC);

    return [
        'categories' => $categories,
        'totals' => [
            'totalLimit' => $totalLimit,
            'usedBalance' => $totalUsed,
            'availableBalance' => $totalLimit - $totalUsed
        ],
        'recent_logs' => $logs ?: []
    ];
}

function normalizeSqlDate($val) {
    if (!$val) return null;
    if (is_numeric($val)) {
        $unixTime = ($val - 25569) * 86400;
        return gmdate("Y-m-d", $unixTime);
    }
    $clean = trim(str_replace('*', '', (string)$val));
    if ($clean === '' || $clean === '-') return null;
    if (preg_match('/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/', $clean, $m)) {
        $year = (strlen($m[3]) === 2) ? ("20" . $m[3]) : $m[3];
        return "{$year}-" . str_pad($m[2], 2, '0', STR_PAD_LEFT) . "-" . str_pad($m[1], 2, '0', STR_PAD_LEFT);
    }
    if (preg_match('/^(\d{1,2})[\s\-\.]([A-Za-z]{3,9})[\s\-\.](\d{2,4})$/', $clean, $m)) {
        $year = (strlen($m[3]) === 2) ? ("20" . $m[3]) : $m[3];
        $ts = strtotime("{$m[1]} {$m[2]} {$year}");
        if ($ts !== false) return gmdate("Y-m-d", $ts);
    }
    if (preg_match('/^\d{4}-\d{2}-\d{2}/', $clean)) return substr($clean, 0, 10);
    return null;
}

function computeAgingDelivery($dateFinished, $actualFinished) {
    if (!$dateFinished || !$actualFinished) return null;
    $t1 = strtotime($dateFinished);
    $t2 = strtotime($actualFinished);
    if ($t1 === false || $t2 === false) return null;
    return (int)round(($t1 - $t2) / 86400);
}

/**
 * Translates low-level SQL/PDO error messages into plain-English guidance for users.
 */
function translateDbErrorToFriendly($rawErr) {
    $msg = 'The data could not be saved because some values did not match what the database expects.';
    $reasons = [];
    $tip = 'Double-check the highlighted fields and try again.';

    if (preg_match("/Data too long for column '([^']+)'/i", $rawErr, $m)) {
        $colLabel = ucwords(str_replace('_', ' ', $m[1]));
        $msg = "The text in \"{$colLabel}\" is too long to fit.";
        $reasons[] = "Please shorten the text inside \"{$colLabel}\" and try again.";
        $tip = "Keep \"{$colLabel}\" concise or move extra details into Description / Notes.";
    } elseif (preg_match("/Incorrect date value:\s*'([^']*)'\s*for column '([^']+)'/i", $rawErr, $m)) {
        $colLabel = ucwords(str_replace('_', ' ', $m[2]));
        $msg = "The date value \"{$m[1]}\" in \"{$colLabel}\" is not a valid date.";
        $reasons[] = "\"{$colLabel}\" needs a valid date such as DD/MM/YYYY or YYYY-MM-DD.";
    } elseif (preg_match("/Incorrect (?:decimal|double|integer) value:\s*'([^']*)'\s*for column '([^']+)'/i", $rawErr, $m)) {
        $colLabel = ucwords(str_replace('_', ' ', $m[2]));
        $msg = "The value \"{$m[1]}\" in \"{$colLabel}\" must be a number.";
        $reasons[] = "Remove letters or extra symbols from \"{$colLabel}\".";
    } elseif (preg_match("/Column '([^']+)' cannot be null/i", $rawErr, $m)) {
        $colLabel = ucwords(str_replace('_', ' ', $m[1]));
        $msg = "\"{$colLabel}\" cannot be left empty.";
        $reasons[] = "Please fill in \"{$colLabel}\" before saving.";
    } elseif (stripos($rawErr, 'Duplicate entry') !== false) {
        $msg = 'A record with this same ID or document number already exists.';
        $reasons[] = 'Saving was blocked to avoid creating a duplicate entry.';
        $tip = 'Check Database Records to see if this document is already saved, and edit it there instead.';
    } elseif (stripos($rawErr, 'Insufficient available credit') !== false) {
        $msg = $rawErr;
        $reasons[] = 'The selected Bank Loan / Credit facility does not have enough Available Balance for this payment.';
        $tip = 'Increase the credit limit in Credit Status, choose another facility, or choose Regular Expense.';
    } elseif (stripos($rawErr, 'Credit Facility') !== false) {
        $msg = $rawErr;
        $reasons[] = $rawErr;
        $tip = 'Choose SCF, Plafond, or Rekening Koran when using Bank Loan Used or Bank Loan Paid.';
    } else {
        $reasons[] = $rawErr;
    }

    return [
        'message' => $msg,
        'reasons' => $reasons,
        'tip' => $tip
    ];
}

// --- 1. DASHBOARD ANALYTICS ---
if ($action === 'analytics') {
    try {
        $poTotals = $pdo->query("SELECT 
            COALESCE(SUM(subtotal), 0) AS total_value,
            COUNT(CASE WHEN status IN ('New', 'Received', 'Confirmed', 'Draft', 'Pending Approval') THEN 1 END) AS pending_count
            FROM purchase_orders")->fetch();

        $invTotalExprAnalytics = "CASE
            WHEN COALESCE(total, 0) > 0 AND NOT (COALESCE(subtotal, 0) > 0 AND (COALESCE(tax_amount, 0) > 0 OR COALESCE(tax_rate, 0) > 0) AND ABS(total - subtotal) < 0.01) THEN total
            WHEN COALESCE(subtotal, 0) > 0 THEN COALESCE(subtotal, 0) + COALESCE(NULLIF(tax_amount, 0), COALESCE(NULLIF(taxable_amount, 0), COALESCE(subtotal, 0)) * (COALESCE(tax_rate, 0) / 100), 0)
            ELSE COALESCE(total, 0)
        END";
        $invTotals = $pdo->query("SELECT 
            COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(status, ''))) IN ('paid', 'invoiced') THEN ({$invTotalExprAnalytics}) ELSE 0 END), 0) AS total_value,
            COUNT(CASE WHEN LOWER(TRIM(COALESCE(status, ''))) IN ('invoiced', 'unpaid', 'overdue') THEN 1 END) AS unpaid_count
            FROM invoices")->fetch();

        $recentSql = "(SELECT 'Purchase Order' AS type, po_number AS docNum, po_date AS date, status, subtotal AS amount, created_at FROM purchase_orders)
                      UNION ALL
                      (SELECT 'Invoice' AS type, invoice_number AS docNum, invoice_date AS date, status, total AS amount, created_at FROM invoices)
                      ORDER BY created_at DESC LIMIT 5";
        $recent = $pdo->query($recentSql)->fetchAll();

        $purSummary = ['due_soon_count' => 0, 'overdue_count' => 0, 'total_count' => 0];
        $purAlerts = [];
        $delSummary = ['due_7d_count' => 0, 'overdue_count' => 0];
        $delAlerts = [];
        $purPeriodStats = [
            'this_week' => ['count' => 0, 'purchase_value' => 0, 'paid_amount' => 0, 'remaining_due' => 0, 'total_fee' => 0],
            'last_week' => ['count' => 0, 'purchase_value' => 0, 'paid_amount' => 0, 'remaining_due' => 0, 'total_fee' => 0],
            'this_month' => ['count' => 0, 'purchase_value' => 0, 'paid_amount' => 0, 'remaining_due' => 0, 'total_fee' => 0],
            'last_month' => ['count' => 0, 'purchase_value' => 0, 'paid_amount' => 0, 'remaining_due' => 0, 'total_fee' => 0],
            'weekly' => [],
            'monthly' => []
        ];
        try {
            ensurePurchasingTable($pdo);

            // 1. Payment Monitor: unpaid/partial purchasing items (Total Need to be Paid - Payment Settled)
            $effTotalExpr = "COALESCE(NULLIF(total_price, 0), CASE WHEN COALESCE(qty, 0) > 0 AND COALESCE(purchase_price, 0) > 0 THEN ROUND(purchase_price * qty, 2) ELSE COALESCE(purchase_price, 0) END)";
            $effNeedPayExpr = "COALESCE(NULLIF(total_cogs, 0), ($effTotalExpr + COALESCE(ppn_idr, 0) + COALESCE(total_fee, 0)))";
            $purSummary = $pdo->query("SELECT
                COUNT(CASE WHEN (($effNeedPayExpr > 0 AND COALESCE(payment_amount, 0) < $effNeedPayExpr) OR ($effNeedPayExpr = 0 AND actual_finished IS NULL)) AND date_finished IS NOT NULL AND DATEDIFF(date_finished, CURDATE()) BETWEEN 0 AND 3 THEN 1 END) AS due_soon_count,
                COUNT(CASE WHEN (($effNeedPayExpr > 0 AND COALESCE(payment_amount, 0) < $effNeedPayExpr) OR ($effNeedPayExpr = 0 AND actual_finished IS NULL)) AND date_finished IS NOT NULL AND DATEDIFF(date_finished, CURDATE()) < 0 THEN 1 END) AS overdue_count,
                COUNT(*) AS total_count
                FROM purchasing_data")->fetch() ?: $purSummary;

            $purAlerts = $pdo->query("SELECT
                id,
                po_number AS poNumber,
                order_item AS orderItem,
                material_number AS materialNumber,
                part_number AS partNumber,
                description,
                purchase_price AS purchasePrice,
                $effTotalExpr AS totalPrice,
                COALESCE(total_fee, 0) AS totalFee,
                $effNeedPayExpr AS totalCogs,
                payment_amount AS paymentAmount,
                GREATEST(0, $effNeedPayExpr - COALESCE(payment_amount, 0)) AS remainingBalance,
                date_finished AS dateFinished,
                actual_finished AS actualFinished,
                DATEDIFF(date_finished, CURDATE()) AS daysRemaining
                FROM purchasing_data
                WHERE date_finished IS NOT NULL
                  AND (
                    ($effNeedPayExpr > 0 AND COALESCE(payment_amount, 0) < $effNeedPayExpr)
                    OR ($effNeedPayExpr = 0 AND actual_finished IS NULL)
                  )
                ORDER BY
                  DATEDIFF(date_finished, CURDATE()) ASC,
                  created_at DESC
                LIMIT 300")->fetchAll();

            // 2. Delivery Monitor: undelivered purchasing orders (all open dates so dashboard filters work across overdue, due xx days, 31/90/365 days ago)
            $delSummary = $pdo->query("SELECT
                COUNT(CASE WHEN actual_finished IS NULL AND date_finished IS NOT NULL AND DATEDIFF(date_finished, CURDATE()) BETWEEN 0 AND 7 THEN 1 END) AS due_7d_count,
                COUNT(CASE WHEN actual_finished IS NULL AND date_finished IS NOT NULL AND DATEDIFF(date_finished, CURDATE()) < 0 THEN 1 END) AS overdue_count
                FROM purchasing_data")->fetch() ?: $delSummary;

            $delAlerts = $pdo->query("SELECT
                id,
                po_number AS poNumber,
                order_item AS orderItem,
                material_number AS materialNumber,
                part_number AS partNumber,
                description,
                qty,
                uot,
                manufacture,
                delivered_to AS deliveredTo,
                date_finished AS dateFinished,
                actual_finished AS actualFinished,
                DATEDIFF(date_finished, CURDATE()) AS daysRemaining
                FROM purchasing_data
                WHERE actual_finished IS NULL
                  AND date_finished IS NOT NULL
                ORDER BY
                  DATEDIFF(date_finished, CURDATE()) ASC,
                  created_at DESC
                LIMIT 300")->fetchAll();

            // 3. Weekly & Monthly Purchasing Overview (based on Payment Date)
            $pExpr = "payment_date";
            $kpiRow = $pdo->query("SELECT
                COUNT(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(CURDATE(), 1) THEN 1 END) AS tw_cnt,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(CURDATE(), 1) THEN $effNeedPayExpr ELSE 0 END), 0) AS tw_pur,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(CURDATE(), 1) THEN payment_amount ELSE 0 END), 0) AS tw_paid,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(CURDATE(), 1) THEN total_fee ELSE 0 END), 0) AS tw_fee,

                COUNT(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(DATE_SUB(CURDATE(), INTERVAL 1 WEEK), 1) THEN 1 END) AS lw_cnt,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(DATE_SUB(CURDATE(), INTERVAL 1 WEEK), 1) THEN $effNeedPayExpr ELSE 0 END), 0) AS lw_pur,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(DATE_SUB(CURDATE(), INTERVAL 1 WEEK), 1) THEN payment_amount ELSE 0 END), 0) AS lw_paid,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND YEARWEEK($pExpr, 1) = YEARWEEK(DATE_SUB(CURDATE(), INTERVAL 1 WEEK), 1) THEN total_fee ELSE 0 END), 0) AS lw_fee,

                COUNT(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN 1 END) AS tm_cnt,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN $effNeedPayExpr ELSE 0 END), 0) AS tm_pur,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN payment_amount ELSE 0 END), 0) AS tm_paid,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN total_fee ELSE 0 END), 0) AS tm_fee,

                COUNT(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m') THEN 1 END) AS lm_cnt,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m') THEN $effNeedPayExpr ELSE 0 END), 0) AS lm_pur,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m') THEN payment_amount ELSE 0 END), 0) AS lm_paid,
                COALESCE(SUM(CASE WHEN $pExpr IS NOT NULL AND DATE_FORMAT($pExpr, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m') THEN total_fee ELSE 0 END), 0) AS lm_fee
                FROM purchasing_data")->fetch(PDO::FETCH_ASSOC);

            if ($kpiRow) {
                $buildKpi = function($prefix) use ($kpiRow) {
                    $pur = (float)$kpiRow["{$prefix}_pur"];
                    $paid = (float)$kpiRow["{$prefix}_paid"];
                    return [
                        'count' => (int)$kpiRow["{$prefix}_cnt"],
                        'purchase_value' => $pur,
                        'paid_amount' => $paid,
                        'remaining_due' => max(0.0, $pur - $paid),
                        'total_fee' => (float)$kpiRow["{$prefix}_fee"]
                    ];
                };
                $purPeriodStats['this_week'] = $buildKpi('tw');
                $purPeriodStats['last_week'] = $buildKpi('lw');
                $purPeriodStats['this_month'] = $buildKpi('tm');
                $purPeriodStats['last_month'] = $buildKpi('lm');
            }

            $purPeriodStats['weekly'] = $pdo->query("SELECT
                id,
                payment_date AS paymentDate,
                po_number AS poNumber,
                order_item AS orderItem,
                material_number AS materialNumber,
                description,
                purchase_price AS purchasePrice,
                $effTotalExpr AS totalPrice,
                payment_amount AS paymentAmount,
                total_fee AS totalFee,
                $effNeedPayExpr AS totalCogs,
                GREATEST(0, $effNeedPayExpr - COALESCE(payment_amount, 0)) AS remainingDue
                FROM purchasing_data
                WHERE payment_date IS NOT NULL
                  AND YEARWEEK(payment_date, 1) >= YEARWEEK(DATE_SUB(CURDATE(), INTERVAL 8 WEEK), 1)
                ORDER BY payment_date DESC, id DESC
                LIMIT 200")->fetchAll(PDO::FETCH_ASSOC);

            $purPeriodStats['monthly'] = $pdo->query("SELECT
                id,
                payment_date AS paymentDate,
                po_number AS poNumber,
                order_item AS orderItem,
                material_number AS materialNumber,
                description,
                purchase_price AS purchasePrice,
                $effTotalExpr AS totalPrice,
                payment_amount AS paymentAmount,
                total_fee AS totalFee,
                $effNeedPayExpr AS totalCogs,
                GREATEST(0, $effNeedPayExpr - COALESCE(payment_amount, 0)) AS remainingDue
                FROM purchasing_data
                WHERE payment_date IS NOT NULL
                  AND payment_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
                ORDER BY payment_date DESC, id DESC
                LIMIT 300")->fetchAll(PDO::FETCH_ASSOC);

            $purchasingFees = $pdo->query("SELECT
                id,
                po_number AS poNumber,
                order_item AS orderItem,
                material_number AS materialNumber,
                part_number AS partNumber,
                description,
                qty,
                COALESCE(uom, '') AS uom,
                manufacture,
                fee_per_ea AS feePerEa,
                COALESCE(total_fee_user1, 0) AS totalFeeUser1,
                COALESCE(paid_fee_to_user1, '') AS paidFeeToUser1,
                payment_fee_date AS paymentFeeDate,
                COALESCE(fee_per_unit_user2, 0) AS feePerUnitUser2,
                COALESCE(total_fee_user2, 0) AS totalFeeUser2,
                COALESCE(paid_fee_to_user2, '') AS paidFeeToUser2,
                date_fee_payment_user2 AS dateFeePaymentUser2,
                packing_fee AS packingFee,
                COALESCE(packing_fee_to, '') AS packingFeeTo,
                delivery_fee AS deliveryFee,
                COALESCE(delivery_fee_to, '') AS deliveryFeeTo,
                COALESCE(official_meeting_fee, 0) AS officialMeetingFee,
                total_fee AS totalFee
                FROM purchasing_data
                WHERE COALESCE(total_fee, 0) > 0
                   OR COALESCE(fee_per_ea, 0) > 0
                   OR COALESCE(fee_per_unit_user2, 0) > 0
                   OR COALESCE(packing_fee, 0) > 0
                   OR COALESCE(delivery_fee, 0) > 0
                   OR COALESCE(official_meeting_fee, 0) > 0
                ORDER BY COALESCE(payment_fee_date, date_fee_payment_user2, DATE(created_at)) DESC, id DESC
                LIMIT 300")->fetchAll(PDO::FETCH_ASSOC);
        } catch (\Throwable $purErr) {
            // Do not block core PO/Invoice dashboard metrics if purchasing_data table is missing or restricted
        }

        $invSummary = ['overdue' => 0, 'due_this_month' => 0, 'unpaid_total' => 0];
        $invAlerts = [];
        try {
            ensureInvestorTable($pdo);
            $invSumRow = $pdo->query("SELECT
                COUNT(CASE WHEN LOWER(TRIM(COALESCE(status_pengembalian, ''))) NOT LIKE 'lunas%' AND tanggal_pelunasan IS NOT NULL AND DATEDIFF(tanggal_pelunasan, CURDATE()) < 0 THEN 1 END) AS overdue_count,
                COUNT(CASE WHEN LOWER(TRIM(COALESCE(status_pengembalian, ''))) NOT LIKE 'lunas%' AND tanggal_pelunasan IS NOT NULL AND YEAR(tanggal_pelunasan) = YEAR(CURDATE()) AND MONTH(tanggal_pelunasan) = MONTH(CURDATE()) AND DATEDIFF(tanggal_pelunasan, CURDATE()) >= 0 THEN 1 END) AS due_month_count,
                COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(status_pengembalian, ''))) NOT LIKE 'lunas%' THEN total ELSE 0 END), 0) AS unpaid_total
                FROM investor")->fetch();
            if ($invSumRow) {
                $invSummary = [
                    'overdue' => (int)($invSumRow['overdue_count'] ?? 0),
                    'due_this_month' => (int)($invSumRow['due_month_count'] ?? 0),
                    'unpaid_total' => (float)($invSumRow['unpaid_total'] ?? 0)
                ];
            }
            $invAlerts = $pdo->query("SELECT
                id,
                nama_investor AS namaInvestor,
                no_saham_register AS noSahamRegister,
                invest_tanggal AS investTanggal,
                tanggal_pelunasan AS tanggalPelunasan,
                total,
                untuk_modal AS untukModal,
                status_pengembalian AS statusPengembalian,
                DATEDIFF(tanggal_pelunasan, CURDATE()) AS daysRemaining
                FROM investor
                WHERE LOWER(TRIM(COALESCE(status_pengembalian, ''))) NOT LIKE 'lunas%'
                  AND tanggal_pelunasan IS NOT NULL
                ORDER BY tanggal_pelunasan ASC
                LIMIT 300")->fetchAll();
        } catch (\Throwable $invErr) {
            // Non-fatal if investor table is empty/unavailable
        }

        $creditsData = ['categories' => [], 'totals' => ['totalLimit' => 0, 'usedBalance' => 0, 'availableBalance' => 0], 'recent_logs' => []];
        try {
            $creditsData = getCreditsSnapshot($pdo);
        } catch (\Throwable $credErr) {
            // Non-fatal
        }

        $aribaSummary = ['total' => 0, 'on_time' => 0, 'delayed' => 0, 'no_plan' => 0];
        $aribaComparisons = [];
        try {
            ensurePurchaseOrdersAribaColumn($pdo);
            ensurePurchasingTable($pdo);

            $aribaRows = $pdo->query("SELECT
                po.id,
                po.po_number AS poNumber,
                po.po_item_number AS poItemNumber,
                po.customer_part_number AS materialNumber,
                po.part_number AS partNumber,
                po.description,
                po.need_by AS needBy,
                po.confirmed_date_ariba AS confirmedDateAriba,
                po.status AS poStatus,
                pd.date_finished AS dateFinished,
                pd.actual_finished AS actualFinished,
                pd.manufacture,
                pd.delivered_to AS deliveredTo,
                DATEDIFF(pd.date_finished, po.confirmed_date_ariba) AS planVsAribaDays,
                DATEDIFF(pd.actual_finished, pd.date_finished) AS actualVsPlanDays,
                DATEDIFF(pd.actual_finished, po.confirmed_date_ariba) AS actualVsAribaDays,
                DATEDIFF(po.confirmed_date_ariba, CURDATE()) AS aribaRemainingDays
                FROM purchase_orders po
                LEFT JOIN (
                    SELECT
                        LOWER(TRIM(po_number)) AS norm_po,
                        LOWER(TRIM(order_item)) AS norm_item,
                        MAX(date_finished) AS date_finished,
                        MAX(actual_finished) AS actual_finished,
                        MAX(manufacture) AS manufacture,
                        MAX(delivered_to) AS delivered_to
                    FROM purchasing_data
                    WHERE TRIM(COALESCE(po_number, '')) <> ''
                    GROUP BY LOWER(TRIM(po_number)), LOWER(TRIM(order_item))
                ) pd
                  ON LOWER(TRIM(po.po_number)) = pd.norm_po
                 AND LOWER(TRIM(po.po_item_number)) = pd.norm_item
                WHERE po.confirmed_date_ariba IS NOT NULL
                ORDER BY po.confirmed_date_ariba ASC, po.id DESC
                LIMIT 300")->fetchAll(PDO::FETCH_ASSOC);

            foreach ($aribaRows as $row) {
                $aribaSummary['total']++;
                $hasPlan = !empty($row['dateFinished']);
                $hasActual = !empty($row['actualFinished']);
                $planVsAriba = $hasPlan ? (int)$row['planVsAribaDays'] : null;
                $actualVsPlan = ($hasPlan && $hasActual) ? (int)$row['actualVsPlanDays'] : null;
                $actualVsAriba = $hasActual ? (int)$row['actualVsAribaDays'] : null;
                $remAriba = (int)$row['aribaRemainingDays'];

                if (!$hasPlan && !$hasActual) {
                    $aribaSummary['no_plan']++;
                } elseif (
                    ($actualVsPlan !== null && $actualVsPlan > 0) ||
                    ($actualVsAriba !== null && $actualVsAriba > 0) ||
                    ($planVsAriba !== null && $planVsAriba > 0) ||
                    (!$hasActual && $remAriba < 0)
                ) {
                    $aribaSummary['delayed']++;
                } else {
                    $aribaSummary['on_time']++;
                }
                $aribaComparisons[] = $row;
            }
        } catch (\Throwable $aribaErr) {
            // Non-fatal if column/table is missing
        }

        $salesYear = (int)date('Y');
        $monthlySales = array_fill(0, 12, 0.0);
        try {
            $salesYear = (int)($pdo->query("SELECT YEAR(CURDATE())")->fetchColumn() ?: date('Y'));
            $mSalesRows = $pdo->query("SELECT
                MONTH(COALESCE(invoice_date, DATE(created_at))) AS m,
                COALESCE(SUM(total), 0) AS salesTotal
                FROM invoices
                WHERE COALESCE(invoice_date, DATE(created_at)) IS NOT NULL
                  AND YEAR(COALESCE(invoice_date, DATE(created_at))) = YEAR(CURDATE())
                  AND LOWER(TRIM(COALESCE(status, ''))) IN ('invoiced', 'paid')
                GROUP BY m
                ORDER BY m ASC")->fetchAll(PDO::FETCH_ASSOC);
            foreach ($mSalesRows as $sr) {
                $mIdx = (int)($sr['m'] ?? 0) - 1;
                if ($mIdx >= 0 && $mIdx < 12) {
                    $monthlySales[$mIdx] = (float)$sr['salesTotal'];
                }
            }
        } catch (\Throwable $mInvErr) {
            // Non-fatal
        }

        $endingBalanceData = getEndingBalanceSnapshot($pdo, $creditsData);

        echo json_encode([
            'success' => true,
            'po_value' => (float)$poTotals['total_value'],
            'po_pending' => (int)$poTotals['pending_count'],
            'inv_value' => (float)$invTotals['total_value'],
            'inv_unpaid' => (int)$invTotals['unpaid_count'],
            'recent' => $recent,
            'sales_year' => $salesYear,
            'monthly_sales' => $monthlySales,
            'ending_balance' => $endingBalanceData,
            'purchasing_summary' => [
                'due_soon' => (int)($purSummary['due_soon_count'] ?? 0),
                'overdue' => (int)($purSummary['overdue_count'] ?? 0),
                'total' => (int)($purSummary['total_count'] ?? 0)
            ],
            'purchasing_period' => $purPeriodStats,
            'purchasing_fees' => $purchasingFees ?? [],
            'purchasing_alerts' => $purAlerts,
            'delivery_summary' => [
                'due_7d' => (int)($delSummary['due_7d_count'] ?? 0),
                'overdue' => (int)($delSummary['overdue_count'] ?? 0)
            ],
            'delivery_alerts' => $delAlerts,
            'ariba_summary' => $aribaSummary,
            'ariba_comparisons' => $aribaComparisons,
            'investor_summary' => $invSummary,
            'investor_alerts' => $invAlerts ?: [],
            'credits' => $creditsData
        ]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- 1B. CREDIT STATUS & ENDING BALANCE ADJUSTMENTS ---
if ($action === 'credits_list') {
    try {
        $logLimit = isset($_GET['limit']) ? (int)$_GET['limit'] : 50;
        $creditsSnap = getCreditsSnapshot($pdo, $logLimit);
        echo json_encode([
            'success' => true,
            'credits' => $creditsSnap,
            'ending_balance' => getEndingBalanceSnapshot($pdo, $creditsSnap)
        ]);
    } catch (\Throwable $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'ending_balance_adjust') {
    $input = json_decode(file_get_contents('php://input'), true);
    $key = trim((string)($input['categoryKey'] ?? ''));
    $labelMap = [
        'paid_invoices' => "Total Invoices ('Paid')",
        'inflow_cash' => 'Total Inflow Cash',
        'invoiced_forecast' => 'Unpaid Receivables (Forecast)',
        'bank_loan' => 'Bank Loan Used',
        'total_payment_amount' => 'Total Payment Amount',
        'total_fee' => 'Total Fee',
        'total_investor_profit' => 'Total Profit Investor',
        'total_expenses' => 'Total Expenses',
        'real_ending_balance' => 'Real Ending Balance',
        'forecast_ending_balance' => 'Forecasting Ending Balance'
    ];
    if (!isset($labelMap[$key])) {
        echo json_encode(['success' => false, 'message' => 'Invalid Ending Balance category selected.']);
        exit;
    }
    try {
        ensureCreditTables($pdo);
        ensureEndingBalanceAdjustmentsTable($pdo);
        $adjAmt = isset($input['adjustmentAmount']) ? (float)$input['adjustmentAmount'] : 0.0;
        $user = $_SESSION['username'] ?? 'Hexille';
        $notes = trim((string)($input['notes'] ?? ''));
        if ($notes === '') $notes = 'Manual Ending Balance category adjustment';

        $curStmt = $pdo->prepare("SELECT adjustment_amount FROM ending_balance_adjustments WHERE category_key = ? LIMIT 1");
        $curStmt->execute([$key]);
        $prevAdj = (float)($curStmt->fetchColumn() ?: 0.0);

        $upd = $pdo->prepare("INSERT INTO ending_balance_adjustments (category_key, adjustment_amount, notes, updated_by)
                              VALUES (?, ?, ?, ?)
                              ON DUPLICATE KEY UPDATE adjustment_amount = VALUES(adjustment_amount), notes = VALUES(notes), updated_by = VALUES(updated_by)");
        $upd->execute([$key, $adjAmt, $notes, $user]);

        $delta = $adjAmt - $prevAdj;
        $log = $pdo->prepare("INSERT INTO credit_transactions (category, action_type, delta_used, amount, source_type, notes, created_by) VALUES (?, 'balance_adjust', ?, ?, 'adjustment', ?, ?)");
        $log->execute([$labelMap[$key], $delta, abs($adjAmt), $notes, $user]);

        $creditsSnap = getCreditsSnapshot($pdo, 200);
        echo json_encode([
            'success' => true,
            'credits' => $creditsSnap,
            'ending_balance' => getEndingBalanceSnapshot($pdo, $creditsSnap)
        ]);
    } catch (\Throwable $e) {
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode(['success' => false, 'message' => $friendly['message'], 'reasons' => $friendly['reasons']]);
    }
    exit;
}

if ($action === 'credit_update') {
    $input = json_decode(file_get_contents('php://input'), true);
    $cat = normalizeCreditCategory($input['category'] ?? '');
    if ($cat === '') {
        echo json_encode(['success' => false, 'message' => 'Please select a valid Credit Category (SCF, Plafond, or Rekening Koran).']);
        exit;
    }
    try {
        ensureCreditTables($pdo);
        $totalLimit = isset($input['totalLimit']) && $input['totalLimit'] !== '' ? (float)$input['totalLimit'] : null;
        $usedBalance = isset($input['usedBalance']) && $input['usedBalance'] !== '' ? max(0.0, (float)$input['usedBalance']) : null;
        $availBalance = isset($input['availableBalance']) && $input['availableBalance'] !== '' ? (float)$input['availableBalance'] : null;
        $user = $_SESSION['username'] ?? 'Hexille';
        $notes = trim((string)($input['notes'] ?? ''));
        if ($notes === '') $notes = 'Manual credit balance update';

        $curStmt = $pdo->prepare("SELECT total_limit, used_balance FROM company_credits WHERE category = ? LIMIT 1");
        $curStmt->execute([$cat]);
        $cur = $curStmt->fetch(PDO::FETCH_ASSOC);
        $prevUsed = $cur ? (float)$cur['used_balance'] : 0.0;
        $newLim = ($totalLimit !== null) ? $totalLimit : ($cur ? (float)$cur['total_limit'] : 0.0);
        if ($usedBalance !== null) {
            $newUsed = $usedBalance;
        } elseif ($availBalance !== null) {
            $newUsed = max(0.0, $newLim - $availBalance);
        } else {
            $newUsed = $prevUsed;
        }

        $upd = $pdo->prepare("UPDATE company_credits SET total_limit = ?, used_balance = ?, updated_by = ? WHERE category = ?");
        $upd->execute([$newLim, $newUsed, $user, $cat]);

        $deltaUsed = $newUsed - $prevUsed;
        $log = $pdo->prepare("INSERT INTO credit_transactions (category, action_type, delta_used, amount, source_type, notes, created_by) VALUES (?, 'manual_update', ?, ?, 'manual', ?, ?)");
        $log->execute([$cat, $deltaUsed, abs($deltaUsed), $notes, $user]);

        $logLimit = isset($_GET['limit']) ? (int)$_GET['limit'] : 50;
        $creditsSnap = getCreditsSnapshot($pdo, $logLimit);
        echo json_encode([
            'success' => true,
            'credits' => $creditsSnap,
            'ending_balance' => getEndingBalanceSnapshot($pdo, $creditsSnap)
        ]);
    } catch (\Throwable $e) {
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode(['success' => false, 'message' => $friendly['message'], 'reasons' => $friendly['reasons']]);
    }
    exit;
}

// --- 2. FETCH LIST ---
function fetchProofMetaByRecord($pdo, $recordType, $rows, $refKeyExtractor = null) {
    $meta = [];
    if (empty($rows)) return $meta;
    try {
        ensureProofTableForRecords($pdo);
        $pStmt = $pdo->prepare("SELECT id, record_id, LOWER(TRIM(reference_key)) AS rkey, file_name AS fileName, file_path AS filePath, COALESCE(onedrive_web_url, '') AS onedriveWebUrl, notes, created_at AS createdAt FROM proof_of_transfers WHERE record_type = ? ORDER BY created_at DESC, id DESC");
        $pStmt->execute([$recordType]);
        $proofs = $pStmt->fetchAll(PDO::FETCH_ASSOC);
        if (empty($proofs)) return $meta;

        foreach ($rows as $row) {
            $rid = (int)($row['id'] ?? 0);
            $rkey = $refKeyExtractor ? strtolower(trim((string)$refKeyExtractor($row))) : '';
            $matched = [];
            foreach ($proofs as $p) {
                $pid = (int)$p['id'];
                if ($rid > 0 && (int)$p['record_id'] === $rid) {
                    $matched[$pid] = $p;
                } elseif ($rkey !== '' && ($p['rkey'] ?? '') === $rkey) {
                    $matched[$pid] = $p;
                }
            }
            $meta[$rid] = array_values($matched);
        }
    } catch (\Throwable $e) {}
    return $meta;
}

if ($action === 'list') {
    try {
        $rows = [];
        if ($type === 'po') {
            ensurePurchaseOrdersAribaColumn($pdo);
            $stmt = $pdo->query("SELECT id, po_number AS poNumber, po_item_number AS poItemNumber, po_date AS poDate, customer, company_code AS companyCode, purchase_organization AS purchaseOrganization, purchase_group AS purchaseGroup, requisitioner_address AS requisitionerAddress, part_number AS partNumber, customer_part_number AS customerPartNumber, description, category, manufactures, cti_quotation AS ctiQuotation, delivery_term AS deliveryTerm, transport_term AS transportTerm, transport_term_description AS transportTermDescription, transport_location AS transportLocation, need_by AS needBy, confirmed_date_ariba AS confirmedDateAriba, payment_term AS paymentTerm, quantity, unit, unit_price AS unitPrice, subtotal, status, created_at AS createdAt FROM purchase_orders ORDER BY created_at DESC");
            $rows = $stmt->fetchAll();
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
            $stmt = $pdo->query("SELECT id, po_number AS poNumber, order_item AS orderItem, material_number AS materialNumber, part_number AS partNumber, description, qty, COALESCE(uom, '') AS uom, lead_time AS leadTime, uot, purchase_price AS purchasePrice, COALESCE(NULLIF(total_price, 0), CASE WHEN COALESCE(qty, 0) > 0 AND COALESCE(purchase_price, 0) > 0 THEN ROUND(purchase_price * qty, 2) ELSE COALESCE(purchase_price, 0) END) AS totalPrice, COALESCE(NULLIF(tax_mode, ''), 'NON_WAPU') AS taxMode, COALESCE(ppn_pct, 0) AS ppnPct, COALESCE(ppn_idr, 0) AS ppnIdr, payment_amount AS paymentAmount, payment_date AS paymentDate, manufacture, account, delivered_to AS deliveredTo, date_finished AS dateFinished, actual_finished AS actualFinished, aging_delivery AS agingDelivery, fee_per_ea AS feePerEa, COALESCE(total_fee_user1, subtotal_fee, 0) AS totalFeeUser1, COALESCE(paid_fee_to_user1, '') AS paidFeeToUser1, payment_fee_date AS paymentFeeDate, COALESCE(fee_per_unit_user2, 0) AS feePerUnitUser2, COALESCE(total_fee_user2, 0) AS totalFeeUser2, COALESCE(paid_fee_to_user2, '') AS paidFeeToUser2, date_fee_payment_user2 AS dateFeePaymentUser2, subtotal_fee AS subtotalFee, packing_fee AS packingFee, COALESCE(packing_fee_to, '') AS packingFeeTo, delivery_fee AS deliveryFee, COALESCE(delivery_fee_to, '') AS deliveryFeeTo, COALESCE(official_meeting_fee, 0) AS officialMeetingFee, total_fee AS totalFee, COALESCE(NULLIF(total_cogs, 0), COALESCE(NULLIF(total_price, 0), CASE WHEN COALESCE(qty, 0) > 0 AND COALESCE(purchase_price, 0) > 0 THEN ROUND(purchase_price * qty, 2) ELSE COALESCE(purchase_price, 0) END) + COALESCE(ppn_idr, 0) + COALESCE(total_fee, 0)) AS totalCogs, COALESCE(already_transferred, 0) AS alreadyTransferred, COALESCE(credit_category, '') AS creditCategory, COALESCE(funding_source, '') AS fundingSource, created_at AS createdAt FROM purchasing_data ORDER BY created_at DESC");
            $rows = $stmt->fetchAll();
            $pMeta = fetchProofMetaByRecord($pdo, 'purchasing', $rows, function($r) {
                $po = trim((string)($r['poNumber'] ?? ''));
                $it = trim((string)($r['orderItem'] ?? ''));
                return ($po !== '') ? ($po . ($it !== '' ? '-' . $it : '')) : '';
            });
            foreach ($rows as &$r) {
                $files = $pMeta[(int)$r['id']] ?? [];
                $r['proofFiles'] = $files;
                $r['proofCount'] = count($files);
            }
            unset($r);
        } elseif ($type === 'investor') {
            ensureInvestorTable($pdo);
            $stmt = $pdo->query("SELECT id, nama_investor AS namaInvestor, no_saham_register AS noSahamRegister, invest_tanggal AS investTanggal, nominal, share_profit AS shareProfit, profit, total, untuk_modal AS untukModal, tanggal_pelunasan AS tanggalPelunasan, tanggal_transfer AS tanggalTransfer, status_pengembalian AS statusPengembalian, created_at AS createdAt FROM investor ORDER BY id ASC");
            $rows = $stmt->fetchAll();
            $pMeta = fetchProofMetaByRecord($pdo, 'investor', $rows, function($r) {
                return trim((string)($r['noSahamRegister'] ?? ''));
            });
            foreach ($rows as &$r) {
                $files = $pMeta[(int)$r['id']] ?? [];
                $r['proofFiles'] = $files;
                $r['proofCount'] = count($files);
            }
            unset($r);
        } elseif ($type === 'expenses') {
            ensureExpensesTable($pdo);
            $stmt = $pdo->query("SELECT id, expense_date AS expenseDate, payment_description AS paymentDescription, po_number AS poNumber, po_item AS poItem, amount, COALESCE(NULLIF(outflow_type, ''), 'REGULAR_EXPENSE') AS outflowType, COALESCE(credit_category, '') AS creditCategory, COALESCE(funding_source, '') AS fundingSource, payment_method AS paymentMethod, status, notes, COALESCE(source_type, '') AS sourceType, source_id AS sourceId, created_at AS createdAt FROM expenses ORDER BY expense_date DESC, id DESC");
            $rows = $stmt->fetchAll();
            $pMeta = fetchProofMetaByRecord($pdo, 'expenses', $rows, null);
            foreach ($rows as &$r) {
                $files = $pMeta[(int)$r['id']] ?? [];
                $r['proofFiles'] = $files;
                $r['proofCount'] = count($files);
            }
            unset($r);
        } elseif ($type === 'inflow') {
            ensureInflowCashTable($pdo);
            $stmt = $pdo->query("SELECT id, inflow_date AS inflowDate, inflow_description AS inflowDescription, COALESCE(NULLIF(inflow_type, ''), 'INVESTOR_CASH') AS inflowType, COALESCE(credit_category, '') AS creditCategory, po_number AS poNumber, po_item AS poItem, amount, payment_method AS paymentMethod, notes, created_at AS createdAt FROM inflow_cash ORDER BY inflow_date DESC, id DESC");
            $rows = $stmt->fetchAll();
            $pMeta = fetchProofMetaByRecord($pdo, 'inflow', $rows, null);
            foreach ($rows as &$r) {
                $files = $pMeta[(int)$r['id']] ?? [];
                $r['proofFiles'] = $files;
                $r['proofCount'] = count($files);
            }
            unset($r);
        } else {
            ensureInvoicesCreditColumns($pdo);
            $stmt = $pdo->query("SELECT id, invoice_number AS invoiceNumber, purchase_order_number AS purchaseOrderNumber, item_number AS itemNumber, order_item AS orderItem, invoice_date AS invoiceDate, due_date AS dueDate, bill_to AS billTo, payment_terms AS paymentTerms, schedule_payment_45 AS schedulePayment45, schedule_payment_60 AS schedulePayment60, days_past_due AS daysPastDue, part_no AS partNo, material_number AS materialNumber, description, qty, unit, unit_price AS unitPrice, subtotal, tax_category AS taxCategory, tax_description AS taxDescription, tax_rate AS taxRate, tax_amount AS taxAmount, taxable_amount AS taxableAmount, total, status, COALESCE(auto_update_credit, 'no') AS autoUpdateCredit, COALESCE(credit_category, '') AS creditCategory, COALESCE(NULLIF(tax_mode, ''), 'NON_WAPU') AS taxMode, COALESCE(deduct_ppn, 0) AS deductPpn, custom_paid_amount AS customPaidAmount, created_at AS createdAt FROM invoices ORDER BY created_at DESC");
            $rows = $stmt->fetchAll();
        }
        echo json_encode(['success' => true, 'data' => $rows]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- 3. SAVE / UPDATE SINGLE RECORD ---
if ($action === 'save') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!$input) { echo json_encode(['success' => false, 'message' => 'No data received']); exit; }

    $overwritten = false;
    $savedRecordId = !empty($input['id']) ? (int)$input['id'] : 0;
    $creditEffect = null;
    try {
        if ($type === 'po') {
            ensurePurchaseOrdersAribaColumn($pdo);
            $poNumber = trim((string)($input['poNumber'] ?? ''));
            $poItemNumber = trim((string)($input['poItemNumber'] ?? '10'));
            $params = [
                ':poNumber' => $poNumber,
                ':poItemNumber' => $poItemNumber,
                ':poDate' => !empty($input['poDate']) ? $input['poDate'] : null,
                ':customer' => $input['customer'] ?? '',
                ':companyCode' => $input['companyCode'] ?? '',
                ':purchaseOrganization' => $input['purchaseOrganization'] ?? '',
                ':purchaseGroup' => $input['purchaseGroup'] ?? '',
                ':requisitionerAddress' => $input['requisitionerAddress'] ?? '',
                ':partNumber' => $input['partNumber'] ?? 'tbd',
                ':customerPartNumber' => $input['customerPartNumber'] ?? 'tbd',
                ':description' => $input['description'] ?? '',
                ':category' => $input['category'] ?? '',
                ':manufactures' => $input['manufactures'] ?? '',
                ':ctiQuotation' => $input['ctiQuotation'] ?? '',
                ':deliveryTerm' => $input['deliveryTerm'] ?? 'Transport Condition',
                ':transportTerm' => $input['transportTerm'] ?? '',
                ':transportTermDescription' => $input['transportTermDescription'] ?? '',
                ':transportLocation' => $input['transportLocation'] ?? '',
                ':needBy' => !empty($input['needBy']) ? $input['needBy'] : null,
                ':confirmedDateAriba' => !empty($input['confirmedDateAriba']) ? normalizeSqlDate($input['confirmedDateAriba']) : null,
                ':paymentTerm' => $input['paymentTerm'] ?? '',
                ':quantity' => (float)($input['quantity'] ?? 0),
                ':unit' => $input['unit'] ?? 'EA',
                ':unitPrice' => (float)($input['unitPrice'] ?? 0),
                ':subtotal' => (float)($input['subtotal'] ?? 0),
                ':status' => $input['status'] ?? 'New'
            ];
            $targetId = !empty($input['id']) ? (int)$input['id'] : 0;
            if (!$targetId && $poNumber !== '' && $poItemNumber !== '') {
                $find = $pdo->prepare("SELECT id FROM purchase_orders WHERE LOWER(TRIM(po_number)) = LOWER(?) AND LOWER(TRIM(po_item_number)) = LOWER(?) LIMIT 1");
                $find->execute([$poNumber, $poItemNumber]);
                $existingId = $find->fetchColumn();
                if ($existingId) {
                    $targetId = (int)$existingId;
                    $overwritten = true;
                }
            }
            if ($targetId > 0) {
                $sql = "UPDATE purchase_orders SET po_number=:poNumber, po_item_number=:poItemNumber, po_date=:poDate, customer=:customer, company_code=:companyCode, purchase_organization=:purchaseOrganization, purchase_group=:purchaseGroup, requisitioner_address=:requisitionerAddress, part_number=:partNumber, customer_part_number=:customerPartNumber, description=:description, category=:category, manufactures=:manufactures, cti_quotation=:ctiQuotation, delivery_term=:deliveryTerm, transport_term=:transportTerm, transport_term_description=:transportTermDescription, transport_location=:transportLocation, need_by=:needBy, confirmed_date_ariba=:confirmedDateAriba, payment_term=:paymentTerm, quantity=:quantity, unit=:unit, unit_price=:unitPrice, subtotal=:subtotal, status=:status WHERE id=:id";
                $params[':id'] = $targetId;
            } else {
                $sql = "INSERT INTO purchase_orders (po_number, po_item_number, po_date, customer, company_code, purchase_organization, purchase_group, requisitioner_address, part_number, customer_part_number, description, category, manufactures, cti_quotation, delivery_term, transport_term, transport_term_description, transport_location, need_by, confirmed_date_ariba, payment_term, quantity, unit, unit_price, subtotal, status, created_by)
                        VALUES (:poNumber, :poItemNumber, :poDate, :customer, :companyCode, :purchaseOrganization, :purchaseGroup, :requisitionerAddress, :partNumber, :customerPartNumber, :description, :category, :manufactures, :ctiQuotation, :deliveryTerm, :transportTerm, :transportTermDescription, :transportLocation, :needBy, :confirmedDateAriba, :paymentTerm, :quantity, :unit, :unitPrice, :subtotal, :status, :createdBy)";
                $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
            }
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $savedRecordId = $targetId > 0 ? $targetId : (int)$pdo->lastInsertId();
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
            ensureExpensesTable($pdo);
            ensureCreditTables($pdo);
            ensureAutoExpenseSchemaColumns($pdo);

            $qty = (float)($input['qty'] ?? 0);
            $feePerEa = (float)($input['feePerEa'] ?? 0);
            $feePerUnitUser2 = (float)($input['feePerUnitUser2'] ?? 0);
            $packingFee = (float)($input['packingFee'] ?? 0);
            $deliveryFee = (float)($input['deliveryFee'] ?? 0);
            $officialMeetingFee = (float)($input['officialMeetingFee'] ?? 0);
            $payAmountPur = (float)($input['paymentAmount'] ?? 0);

            $totalFeeUser1 = ($feePerEa > 0 && $qty > 0)
                ? ($feePerEa * $qty)
                : ((isset($input['totalFeeUser1']) && $input['totalFeeUser1'] !== '') ? (float)$input['totalFeeUser1'] : ($feePerEa * $qty));
            $totalFeeUser2 = ($feePerUnitUser2 > 0 && $qty > 0)
                ? ($feePerUnitUser2 * $qty)
                : ((isset($input['totalFeeUser2']) && $input['totalFeeUser2'] !== '') ? (float)$input['totalFeeUser2'] : ($feePerUnitUser2 * $qty));

            $purUnitPrice = (float)($input['purchasePrice'] ?? 0);
            $totPricePur = ($purUnitPrice > 0 && $qty > 0)
                ? round($purUnitPrice * $qty, 2)
                : ((isset($input['totalPrice']) && $input['totalPrice'] !== '') ? (float)$input['totalPrice'] : $purUnitPrice);
            $purTaxModeRaw = strtoupper(trim((string)($input['taxMode'] ?? 'NON_WAPU')));
            $purTaxMode = ($purTaxModeRaw === 'WAPU') ? 'WAPU' : 'NON_WAPU';
            $purPpnPct = ($purTaxMode === 'WAPU') ? max(0.0, (float)($input['ppnPct'] ?? 0)) : 0.0;
            $purPpnIdr = ($purTaxMode === 'WAPU')
                ? ($purPpnPct > 0 ? round($totPricePur * ($purPpnPct / 100), 2) : max(0.0, (float)($input['ppnIdr'] ?? 0)))
                : 0.0;
            $subtotalFee = $totalFeeUser1 + $totalFeeUser2;
            $totalFee = $totalFeeUser1 + $totalFeeUser2 + $packingFee + $deliveryFee + $officialMeetingFee;
            $needPayBase = ($totPricePur > 0) ? $totPricePur : $payAmountPur;
            $totalCogs = round($needPayBase + $purPpnIdr + $totalFee, 2);

            $dateFin = normalizeSqlDate($input['dateFinished'] ?? null);
            $actualFin = normalizeSqlDate($input['actualFinished'] ?? null);
            $payDate = normalizeSqlDate($input['paymentDate'] ?? null);
            $payFeeDate = normalizeSqlDate($input['paymentFeeDate'] ?? null);
            $dateFeePaymentUser2 = normalizeSqlDate($input['dateFeePaymentUser2'] ?? null);
            $aging = computeAgingDelivery($dateFin, $actualFin);

            $poNumPur = trim((string)($input['poNumber'] ?? ''));
            $orderItemPur = trim((string)($input['orderItem'] ?? ''));
            $matNumPur = trim((string)($input['materialNumber'] ?? ''));
            $descPur = trim((string)($input['description'] ?? ''));

            $rawTransferred = $input['alreadyTransferred'] ?? false;
            $alreadyTransferred = ($rawTransferred === true || $rawTransferred === 1 || in_array(strtolower(trim((string)$rawTransferred)), ['1', 'true', 'yes', 'on'], true));
            $fundingSource = $alreadyTransferred
                ? normalizePurchasingFundingSource($input['fundingSource'] ?? '', $input['creditCategory'] ?? '')
                : '';
            $purCreditCat = ($alreadyTransferred && $fundingSource === 'DIRECT_LOAN')
                ? normalizeCreditCategory($input['creditCategory'] ?? '')
                : '';
            if ($alreadyTransferred && $fundingSource === 'DIRECT_LOAN' && $totalCogs > 0 && $purCreditCat === '') {
                throw new \InvalidArgumentException('Please select a Credit Facility (Plafond, SCF, or Rekening Koran) when Direct Loan funding is selected.');
            }

            $params = [
                ':poNumber' => $poNumPur,
                ':orderItem' => $orderItemPur,
                ':materialNumber' => $matNumPur,
                ':partNumber' => $input['partNumber'] ?? '',
                ':description' => $descPur,
                ':qty' => $qty,
                ':uom' => trim((string)($input['uom'] ?? '')),
                ':leadTime' => $input['leadTime'] ?? '',
                ':uot' => $input['uot'] ?? '',
                ':purchasePrice' => $purUnitPrice,
                ':totalPrice' => $totPricePur,
                ':taxMode' => $purTaxMode,
                ':ppnPct' => $purPpnPct,
                ':ppnIdr' => $purPpnIdr,
                ':paymentAmount' => $payAmountPur,
                ':paymentDate' => $payDate,
                ':manufacture' => $input['manufacture'] ?? '',
                ':account' => $input['account'] ?? '',
                ':deliveredTo' => $input['deliveredTo'] ?? '',
                ':dateFinished' => $dateFin,
                ':actualFinished' => $actualFin,
                ':agingDelivery' => $aging,
                ':feePerEa' => $feePerEa,
                ':totalFeeUser1' => $totalFeeUser1,
                ':paidFeeToUser1' => trim((string)($input['paidFeeToUser1'] ?? '')),
                ':paymentFeeDate' => $payFeeDate,
                ':feePerUnitUser2' => $feePerUnitUser2,
                ':totalFeeUser2' => $totalFeeUser2,
                ':paidFeeToUser2' => trim((string)($input['paidFeeToUser2'] ?? '')),
                ':dateFeePaymentUser2' => $dateFeePaymentUser2,
                ':subtotalFee' => $subtotalFee,
                ':packingFee' => $packingFee,
                ':packingFeeTo' => trim((string)($input['packingFeeTo'] ?? '')),
                ':deliveryFee' => $deliveryFee,
                ':deliveryFeeTo' => trim((string)($input['deliveryFeeTo'] ?? '')),
                ':officialMeetingFee' => $officialMeetingFee,
                ':totalFee' => $totalFee,
                ':totalCogs' => $totalCogs,
                ':alreadyTransferred' => $alreadyTransferred ? 1 : 0,
                ':creditCategory' => $purCreditCat,
                ':fundingSource' => $fundingSource
            ];

            $targetId = !empty($input['id']) ? (int)$input['id'] : 0;
            if (!$targetId && $poNumPur !== '' && $matNumPur !== '') {
                $find = $pdo->prepare("SELECT id FROM purchasing_data WHERE LOWER(TRIM(po_number)) = LOWER(?) AND LOWER(TRIM(order_item)) = LOWER(?) AND LOWER(TRIM(material_number)) = LOWER(?) LIMIT 1");
                $find->execute([$poNumPur, $orderItemPur, $matNumPur]);
                $existingRow = $find->fetch(PDO::FETCH_ASSOC);
                if ($existingRow) {
                    $targetId = (int)$existingRow['id'];
                    $overwritten = true;
                }
            }

            $pdo->beginTransaction();
            try {
                if ($targetId > 0) {
                    $sql = "UPDATE purchasing_data SET po_number=:poNumber, order_item=:orderItem, material_number=:materialNumber, part_number=:partNumber, description=:description, qty=:qty, uom=:uom, lead_time=:leadTime, uot=:uot, purchase_price=:purchasePrice, total_price=:totalPrice, tax_mode=:taxMode, ppn_pct=:ppnPct, ppn_idr=:ppnIdr, payment_amount=:paymentAmount, payment_date=:paymentDate, manufacture=:manufacture, account=:account, delivered_to=:deliveredTo, date_finished=:dateFinished, actual_finished=:actualFinished, aging_delivery=:agingDelivery, fee_per_ea=:feePerEa, total_fee_user1=:totalFeeUser1, paid_fee_to_user1=:paidFeeToUser1, payment_fee_date=:paymentFeeDate, fee_per_unit_user2=:feePerUnitUser2, total_fee_user2=:totalFeeUser2, paid_fee_to_user2=:paidFeeToUser2, date_fee_payment_user2=:dateFeePaymentUser2, subtotal_fee=:subtotalFee, packing_fee=:packingFee, packing_fee_to=:packingFeeTo, delivery_fee=:deliveryFee, delivery_fee_to=:deliveryFeeTo, official_meeting_fee=:officialMeetingFee, total_fee=:totalFee, total_cogs=:totalCogs, already_transferred=:alreadyTransferred, credit_category=:creditCategory, funding_source=:fundingSource WHERE id=:id";
                    $params[':id'] = $targetId;
                } else {
                    $sql = "INSERT INTO purchasing_data (po_number, order_item, material_number, part_number, description, qty, uom, lead_time, uot, purchase_price, total_price, tax_mode, ppn_pct, ppn_idr, payment_amount, payment_date, manufacture, account, delivered_to, date_finished, actual_finished, aging_delivery, fee_per_ea, total_fee_user1, paid_fee_to_user1, payment_fee_date, fee_per_unit_user2, total_fee_user2, paid_fee_to_user2, date_fee_payment_user2, subtotal_fee, packing_fee, packing_fee_to, delivery_fee, delivery_fee_to, official_meeting_fee, total_fee, total_cogs, already_transferred, credit_category, funding_source, created_by)
                            VALUES (:poNumber, :orderItem, :materialNumber, :partNumber, :description, :qty, :uom, :leadTime, :uot, :purchasePrice, :totalPrice, :taxMode, :ppnPct, :ppnIdr, :paymentAmount, :paymentDate, :manufacture, :account, :deliveredTo, :dateFinished, :actualFinished, :agingDelivery, :feePerEa, :totalFeeUser1, :paidFeeToUser1, :paymentFeeDate, :feePerUnitUser2, :totalFeeUser2, :paidFeeToUser2, :dateFeePaymentUser2, :subtotalFee, :packingFee, :packingFeeTo, :deliveryFee, :deliveryFeeTo, :officialMeetingFee, :totalFee, :totalCogs, :alreadyTransferred, :creditCategory, :fundingSource, :createdBy)";
                    $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
                }
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                $savedPurId = $targetId > 0 ? $targetId : (int)$pdo->lastInsertId();

                $purOutflowType = ($fundingSource === 'DIRECT_LOAN' && $purCreditCat !== '') ? 'BANK_LOAN_USED' : 'REGULAR_EXPENSE';
                $purExpDesc = ($purOutflowType === 'BANK_LOAN_USED')
                    ? ('Memakai credit bank ke ' . $purCreditCat)
                    : ($descPur !== '' ? ('Pembelian Material (Cash Pool): ' . $descPur) : ('Pembelian Material (Cash Pool)' . ($poNumPur !== '' ? ' PO ' . $poNumPur : '')));
                $purExpDate = !empty($input['expenseDate'])
                    ? normalizeSqlDate($input['expenseDate'])
                    : ($payDate ?: date('Y-m-d'));

                $autoExpRes = syncAutoExpenseForSource($pdo, 'purchasing', $savedPurId, [
                    'shouldPost' => ($alreadyTransferred && $totalCogs > 0),
                    'expenseDate' => $purExpDate,
                    'paymentDescription' => $purExpDesc,
                    'poNumber' => $poNumPur,
                    'poItem' => $orderItemPur,
                    'amount' => $totalCogs,
                    'outflowType' => $purOutflowType,
                    'creditCategory' => $purCreditCat,
                    'fundingSource' => $fundingSource,
                    'paymentMethod' => 'Transfer bank',
                    'status' => 'Pelunasan PO Supplier',
                    'notes' => 'Generated automatically',
                    'reason' => "Updated Purchasing PO {$poNumPur} (Item {$orderItemPur})"
                ]);
                $creditEffect = $autoExpRes['credit_updated'] ?? null;
                $creditReversed = $autoExpRes['credit_reversed'] ?? null;

                $pdo->commit();
                echo json_encode([
                    'success' => true,
                    'id' => $savedPurId,
                    'overwritten' => $overwritten,
                    'auto_expense' => $autoExpRes,
                    'credit_updated' => $creditEffect,
                    'credit_reversed' => $creditReversed
                ]);
                exit;
            } catch (\Throwable $purTxErr) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $purTxErr;
            }
        } elseif ($type === 'investor') {
            ensureInvestorTable($pdo);
            $nominal = (float)($input['nominal'] ?? 0);
            $shareProfit = (float)($input['shareProfit'] ?? 0);
            $profit = isset($input['profit']) && $input['profit'] !== '' ? (float)$input['profit'] : ($nominal * ($shareProfit / 100));
            $total = isset($input['total']) && $input['total'] !== '' ? (float)$input['total'] : ($nominal + $profit);

            $namaInv = trim((string)($input['namaInvestor'] ?? ''));
            $noSahamInv = trim((string)($input['noSahamRegister'] ?? ''));
            $investTgl = normalizeSqlDate($input['investTanggal'] ?? null);

            $params = [
                ':namaInvestor' => $namaInv,
                ':noSahamRegister' => $noSahamInv,
                ':investTanggal' => $investTgl,
                ':nominal' => $nominal,
                ':shareProfit' => $shareProfit,
                ':profit' => $profit,
                ':total' => $total,
                ':untukModal' => trim((string)($input['untukModal'] ?? '')),
                ':tanggalPelunasan' => normalizeSqlDate($input['tanggalPelunasan'] ?? null),
                ':tanggalTransfer' => normalizeSqlDate($input['tanggalTransfer'] ?? null),
                ':statusPengembalian' => trim((string)($input['statusPengembalian'] ?? ''))
            ];

            $targetId = !empty($input['id']) ? (int)$input['id'] : 0;
            if (!$targetId && $namaInv !== '' && $noSahamInv !== '' && $investTgl !== null) {
                $find = $pdo->prepare("SELECT id FROM investor WHERE LOWER(TRIM(nama_investor)) = LOWER(?) AND LOWER(TRIM(no_saham_register)) = LOWER(?) AND COALESCE(invest_tanggal, '') = ? LIMIT 1");
                $find->execute([$namaInv, $noSahamInv, $investTgl]);
                $existingId = $find->fetchColumn();
                if ($existingId) {
                    $targetId = (int)$existingId;
                    $overwritten = true;
                }
            }

            if ($targetId > 0) {
                $sql = "UPDATE investor SET nama_investor=:namaInvestor, no_saham_register=:noSahamRegister, invest_tanggal=:investTanggal, nominal=:nominal, share_profit=:shareProfit, profit=:profit, total=:total, untuk_modal=:untukModal, tanggal_pelunasan=:tanggalPelunasan, tanggal_transfer=:tanggalTransfer, status_pengembalian=:statusPengembalian WHERE id=:id";
                $params[':id'] = $targetId;
            } else {
                $sql = "INSERT INTO investor (nama_investor, no_saham_register, invest_tanggal, nominal, share_profit, profit, total, untuk_modal, tanggal_pelunasan, tanggal_transfer, status_pengembalian, created_by)
                        VALUES (:namaInvestor, :noSahamRegister, :investTanggal, :nominal, :shareProfit, :profit, :total, :untukModal, :tanggalPelunasan, :tanggalTransfer, :statusPengembalian, :createdBy)";
                $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
            }
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $savedRecordId = $targetId > 0 ? $targetId : (int)$pdo->lastInsertId();
        } elseif ($type === 'expenses') {
            ensureExpensesTable($pdo);
            ensureCreditTables($pdo);

            $expPoNum = trim((string)($input['poNumber'] ?? ''));
            $expPoItm = trim((string)($input['poItem'] ?? ''));
            $expAmt = (float)($input['amount'] ?? 0);

            $rawOutflowType = trim((string)($input['outflowType'] ?? ''));
            if ($rawOutflowType === '' && !empty($input['autoUpdateCredit']) && $input['autoUpdateCredit'] !== 'no' && !empty($input['creditCategory'])) {
                $rawOutflowType = 'BANK_LOAN_USED';
            }
            $outflowType = normalizeExpenseOutflowType($rawOutflowType);
            $expCreditCat = ($outflowType === 'REGULAR_EXPENSE') ? '' : normalizeCreditCategory($input['creditCategory'] ?? '');

            if ($outflowType !== 'REGULAR_EXPENSE' && $expAmt > 0 && $expCreditCat === '') {
                throw new \InvalidArgumentException('Please select a Credit Facility (SCF, Plafond, or Rekening Koran) for Bank Loan markings.');
            }

            $params = [
                ':expenseDate' => normalizeSqlDate($input['expenseDate'] ?? null),
                ':paymentDescription' => trim((string)($input['paymentDescription'] ?? '')),
                ':poNumber' => $expPoNum,
                ':poItem' => $expPoItm,
                ':amount' => $expAmt,
                ':outflowType' => $outflowType,
                ':creditCategory' => $expCreditCat,
                ':paymentMethod' => trim((string)($input['paymentMethod'] ?? '')),
                ':status' => trim((string)($input['status'] ?? '')),
                ':notes' => trim((string)($input['notes'] ?? ''))
            ];

            $editExpId = !empty($input['id']) ? (int)$input['id'] : 0;
            $pdo->beginTransaction();
            try {
                if ($editExpId > 0) {
                    $creditReversed = reverseSourceCreditTransactions($pdo, 'expenses', $editExpId, 'Reversed prior bank loan effect before editing Expense #' . $editExpId);
                    $sql = "UPDATE expenses SET expense_date=:expenseDate, payment_description=:paymentDescription, po_number=:poNumber, po_item=:poItem, amount=:amount, outflow_type=:outflowType, credit_category=:creditCategory, payment_method=:paymentMethod, status=:status, notes=:notes WHERE id=:id";
                    $params[':id'] = $editExpId;
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute($params);
                    $savedExpId = $editExpId;
                } else {
                    if ($outflowType === 'BANK_LOAN_USED' && $expAmt > 0) {
                        validateCreditLimit($pdo, $expCreditCat, $expAmt, 'deduct');
                    }
                    $sql = "INSERT INTO expenses (expense_date, payment_description, po_number, po_item, amount, outflow_type, credit_category, payment_method, status, notes, created_by)
                            VALUES (:expenseDate, :paymentDescription, :poNumber, :poItem, :amount, :outflowType, :creditCategory, :paymentMethod, :status, :notes, :createdBy)";
                    $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute($params);
                    $savedExpId = (int)$pdo->lastInsertId();
                }

                if ($outflowType === 'BANK_LOAN_USED' && $expAmt > 0) {
                    if ($editExpId > 0) {
                        validateCreditLimit($pdo, $expCreditCat, $expAmt, 'deduct');
                    }
                    $creditEffect = applyCreditAdjustment($pdo, $expCreditCat, $expAmt, 'deduct', $expPoNum, $expPoItm, 'expenses', $savedExpId, 'Bank Loan Used via Expense: ' . trim((string)($input['paymentDescription'] ?? '')));
                } elseif ($outflowType === 'BANK_LOAN_PAID' && $expAmt > 0) {
                    $creditEffect = applyCreditAdjustment($pdo, $expCreditCat, $expAmt, 'release', $expPoNum, $expPoItm, 'expenses', $savedExpId, 'Bank Loan Paid via Expense: ' . trim((string)($input['paymentDescription'] ?? '')));
                }

                $savedRecordId = $savedExpId;
                $pdo->commit();
            } catch (\Throwable $expTxErr) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $expTxErr;
            }
        } elseif ($type === 'inflow') {
            ensureInflowCashTable($pdo);
            ensureCreditTables($pdo);

            $infDate = normalizeSqlDate($input['inflowDate'] ?? null);
            $infDesc = trim((string)($input['inflowDescription'] ?? ''));
            $infPoNum = trim((string)($input['poNumber'] ?? ''));
            $infPoItem = trim((string)($input['poItem'] ?? ''));
            $infAmt = (float)($input['amount'] ?? 0);
            $infType = normalizeInflowType($input['inflowType'] ?? '');
            $infCreditCat = ($infType === 'LOAN_SCF_PLAFOND') ? normalizeCreditCategory($input['creditCategory'] ?? '') : '';

            if ($infType === 'LOAN_SCF_PLAFOND' && $infAmt > 0 && $infCreditCat === '') {
                throw new \InvalidArgumentException('Please select a Credit Facility (SCF, Plafond, or Rekening Koran) for Loan / SCF / Plafond Inflow.');
            }

            $params = [
                ':inflowDate' => $infDate,
                ':inflowDescription' => $infDesc,
                ':inflowType' => $infType,
                ':creditCategory' => $infCreditCat,
                ':poNumber' => $infPoNum,
                ':poItem' => $infPoItem,
                ':amount' => $infAmt,
                ':paymentMethod' => trim((string)($input['paymentMethod'] ?? '')),
                ':notes' => trim((string)($input['notes'] ?? ''))
            ];

            $editInfId = !empty($input['id']) ? (int)$input['id'] : 0;
            $pdo->beginTransaction();
            try {
                $creditReversed = null;
                if ($editInfId > 0) {
                    $prevRowStmt = $pdo->prepare("SELECT amount FROM inflow_cash WHERE id = ? LIMIT 1");
                    $prevRowStmt->execute([$editInfId]);
                    $prevAmt = (float)($prevRowStmt->fetchColumn() ?: 0);
                    $netDrop = $prevAmt - $infAmt;
                    if ($netDrop > 0) {
                        $curRealBal = computeLiveCashRealEndingBalance($pdo);
                        if (($curRealBal - $netDrop) < -0.005) {
                            throw new \RuntimeException('Cannot reduce this Inflow Cash amount because those funds have already been spent and Real Ending Balance would drop below Rp 0.');
                        }
                    }
                    $creditReversed = reverseSourceCreditTransactions($pdo, 'inflow', $editInfId, 'Reversed prior credit before editing Inflow #' . $editInfId);
                    $sql = "UPDATE inflow_cash SET inflow_date=:inflowDate, inflow_description=:inflowDescription, inflow_type=:inflowType, credit_category=:creditCategory, po_number=:poNumber, po_item=:poItem, amount=:amount, payment_method=:paymentMethod, notes=:notes WHERE id=:id";
                    $params[':id'] = $editInfId;
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute($params);
                    $savedInfId = $editInfId;
                } else {
                    if ($infType === 'LOAN_SCF_PLAFOND' && $infAmt > 0) {
                        validateCreditLimit($pdo, $infCreditCat, $infAmt, 'deduct');
                    }
                    $sql = "INSERT INTO inflow_cash (inflow_date, inflow_description, inflow_type, credit_category, po_number, po_item, amount, payment_method, notes, created_by)
                            VALUES (:inflowDate, :inflowDescription, :inflowType, :creditCategory, :poNumber, :poItem, :amount, :paymentMethod, :notes, :createdBy)";
                    $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute($params);
                    $savedInfId = (int)$pdo->lastInsertId();
                }

                if ($infType === 'LOAN_SCF_PLAFOND' && $infAmt > 0) {
                    if ($editInfId > 0) {
                        validateCreditLimit($pdo, $infCreditCat, $infAmt, 'deduct');
                    }
                    $creditEffect = applyCreditAdjustment($pdo, $infCreditCat, $infAmt, 'deduct', $infPoNum, $infPoItem, 'inflow', $savedInfId, 'Loan / SCF / Plafond Inflow: ' . $infDesc);
                }

                $pdo->commit();
                echo json_encode([
                    'success' => true,
                    'id' => $savedInfId,
                    'overwritten' => false,
                    'credit_updated' => $creditEffect,
                    'credit_reversed' => $creditReversed
                ]);
                exit;
            } catch (\Throwable $infTxErr) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $infTxErr;
            }
        } else {
            ensureExpensesTable($pdo);
            ensureCreditTables($pdo);
            ensureAutoExpenseSchemaColumns($pdo);
            ensureInvoicesCreditColumns($pdo);

            $invNumSave = trim((string)($input['invoiceNumber'] ?? ''));
            $invPoNumSave = trim((string)($input['purchaseOrderNumber'] ?? $input['poNumber'] ?? ''));
            $invItemNumSave = trim((string)($input['itemNumber'] ?? '10'));
            $invOrderItemSave = trim((string)($input['orderItem'] ?? '10'));
            $invDateSave = !empty($input['invoiceDate']) ? $input['invoiceDate'] : null;
            $invQtySave = (float)($input['qty'] ?? 0);
            $invUnitPriceSave = (float)($input['unitPrice'] ?? 0);
            $invSubSave = (float)($input['subtotal'] ?? 0);
            if ($invSubSave == 0.0 && $invQtySave > 0 && $invUnitPriceSave > 0) {
                $invSubSave = round($invQtySave * $invUnitPriceSave, 2);
            }
            $invTaxRateSave = (float)($input['taxRate'] ?? 0);
            $invTaxableSave = (float)($input['taxableAmount'] ?? 0);
            if ($invTaxableSave == 0.0 && $invSubSave > 0) {
                $invTaxableSave = $invSubSave;
            }
            $invTaxAmtSave = (float)($input['taxAmount'] ?? 0);
            if ($invTaxAmtSave == 0.0 && $invTaxableSave > 0 && $invTaxRateSave > 0) {
                $invTaxAmtSave = round($invTaxableSave * ($invTaxRateSave / 100), 2);
            }
            $invTotalSave = (float)($input['total'] ?? 0);
            if ($invTotalSave == 0.0 && $invSubSave > 0) {
                $invTotalSave = round($invSubSave + $invTaxAmtSave, 2);
            } elseif ($invSubSave > 0 && $invTaxAmtSave > 0 && abs($invTotalSave - $invSubSave) < 0.01) {
                $invTotalSave = round($invSubSave + $invTaxAmtSave, 2);
            }
            $invStatusSave = trim((string)(!empty($input['status']) ? $input['status'] : 'Invoiced'));
            $invAutoUpdateCredit = (!empty($input['autoUpdateCredit']) && strtolower(trim((string)$input['autoUpdateCredit'])) === 'yes') ? 'yes' : 'no';
            $invCreditCat = ($invAutoUpdateCredit === 'yes') ? normalizeCreditCategory($input['creditCategory'] ?? '') : '';
            $invTaxModeRaw = strtoupper(trim((string)($input['taxMode'] ?? 'NON_WAPU')));
            $invTaxMode = ($invTaxModeRaw === 'WAPU') ? 'WAPU' : 'NON_WAPU';
            $rawDeduct = $input['deductPpn'] ?? false;
            $invDeductPpn = ($invTaxMode === 'WAPU' && ($rawDeduct === true || $rawDeduct === 1 || in_array(strtolower(trim((string)$rawDeduct)), ['1', 'true', 'yes', 'on'], true))) ? 1 : 0;
            $rawCustomPaid = $input['customPaidAmount'] ?? null;
            $invCustomPaidAmt = ($rawCustomPaid !== null && $rawCustomPaid !== '') ? round((float)$rawCustomPaid, 2) : null;
            if ($invAutoUpdateCredit === 'yes') {
                if ($invCustomPaidAmt !== null && $invCustomPaidAmt > 0) {
                    $invEffectiveCreditAmt = $invCustomPaidAmt;
                } elseif ($invTaxMode === 'WAPU' && $invDeductPpn === 1 && $invSubSave > 0) {
                    $invEffectiveCreditAmt = $invSubSave;
                    $invCustomPaidAmt = $invSubSave;
                } else {
                    $invEffectiveCreditAmt = $invTotalSave;
                    if ($invCustomPaidAmt === null && $invTotalSave > 0) {
                        $invCustomPaidAmt = $invTotalSave;
                    }
                }
            } else {
                $invEffectiveCreditAmt = 0.0;
            }

            $params = [
                ':invoiceNumber' => $invNumSave,
                ':purchaseOrderNumber' => $invPoNumSave,
                ':itemNumber' => $invItemNumSave,
                ':orderItem' => $invOrderItemSave,
                ':invoiceDate' => $invDateSave,
                ':dueDate' => !empty($input['dueDate']) ? $input['dueDate'] : null,
                ':billTo' => $input['billTo'] ?? '',
                ':paymentTerms' => $input['paymentTerms'] ?? '',
                ':schedulePayment45' => !empty($input['schedulePayment45']) ? $input['schedulePayment45'] : null,
                ':schedulePayment60' => !empty($input['schedulePayment60']) ? $input['schedulePayment60'] : null,
                ':daysPastDue' => (int)($input['daysPastDue'] ?? 0),
                ':partNo' => $input['partNo'] ?? '',
                ':materialNumber' => $input['materialNumber'] ?? '',
                ':description' => $input['description'] ?? '',
                ':qty' => $invQtySave,
                ':unit' => $input['unit'] ?? 'EA',
                ':unitPrice' => $invUnitPriceSave,
                ':subtotal' => $invSubSave,
                ':taxCategory' => $input['taxCategory'] ?? '',
                ':taxDescription' => $input['taxDescription'] ?? '',
                ':taxRate' => $invTaxRateSave,
                ':taxAmount' => $invTaxAmtSave,
                ':taxableAmount' => $invTaxableSave,
                ':total' => $invTotalSave,
                ':status' => $invStatusSave,
                ':autoUpdateCredit' => $invAutoUpdateCredit,
                ':creditCategory' => $invCreditCat,
                ':taxMode' => $invTaxMode,
                ':deductPpn' => $invDeductPpn,
                ':customPaidAmount' => $invCustomPaidAmt
            ];
            $targetId = !empty($input['id']) ? (int)$input['id'] : 0;
            $prevInvStatus = '';
            if (!$targetId && $invNumSave !== '') {
                $find = $pdo->prepare("SELECT id, status FROM invoices WHERE LOWER(TRIM(purchase_order_number)) = LOWER(?) AND LOWER(TRIM(order_item)) = LOWER(?) AND LOWER(TRIM(invoice_number)) = LOWER(?) AND LOWER(TRIM(item_number)) = LOWER(?) AND COALESCE(invoice_date, '') = COALESCE(?, '') LIMIT 1");
                $find->execute([$invPoNumSave, $invOrderItemSave, $invNumSave, $invItemNumSave, $invDateSave ?: '']);
                $existingRow = $find->fetch(PDO::FETCH_ASSOC);
                if ($existingRow) {
                    $targetId = (int)$existingRow['id'];
                    $prevInvStatus = strtolower(trim((string)($existingRow['status'] ?? '')));
                    $overwritten = true;
                }
            } elseif ($targetId > 0) {
                $curInvStmt = $pdo->prepare("SELECT status FROM invoices WHERE id = ? LIMIT 1");
                $curInvStmt->execute([$targetId]);
                $prevInvStatus = strtolower(trim((string)($curInvStmt->fetchColumn() ?: '')));
            }

            $pdo->beginTransaction();
            try {
                if ($targetId > 0) {
                    $sql = "UPDATE invoices SET invoice_number=:invoiceNumber, purchase_order_number=:purchaseOrderNumber, item_number=:itemNumber, order_item=:orderItem, invoice_date=:invoiceDate, due_date=:dueDate, bill_to=:billTo, payment_terms=:paymentTerms, schedule_payment_45=:schedulePayment45, schedule_payment_60=:schedulePayment60, days_past_due=:daysPastDue, part_no=:partNo, material_number=:materialNumber, description=:description, qty=:qty, unit=:unit, unit_price=:unitPrice, subtotal=:subtotal, tax_category=:taxCategory, tax_description=:taxDescription, tax_rate=:taxRate, tax_amount=:taxAmount, taxable_amount=:taxableAmount, total=:total, status=:status, auto_update_credit=:autoUpdateCredit, credit_category=:creditCategory, tax_mode=:taxMode, deduct_ppn=:deductPpn, custom_paid_amount=:customPaidAmount WHERE id=:id";
                    $params[':id'] = $targetId;
                } else {
                    $sql = "INSERT INTO invoices (invoice_number, purchase_order_number, item_number, order_item, invoice_date, due_date, bill_to, payment_terms, schedule_payment_45, schedule_payment_60, days_past_due, part_no, material_number, description, qty, unit, unit_price, subtotal, tax_category, tax_description, tax_rate, tax_amount, taxable_amount, total, status, auto_update_credit, credit_category, tax_mode, deduct_ppn, custom_paid_amount, created_by)
                            VALUES (:invoiceNumber, :purchaseOrderNumber, :itemNumber, :orderItem, :invoiceDate, :dueDate, :billTo, :paymentTerms, :schedulePayment45, :schedulePayment60, :daysPastDue, :partNo, :materialNumber, :description, :qty, :unit, :unitPrice, :subtotal, :taxCategory, :taxDescription, :taxRate, :taxAmount, :taxableAmount, :total, :status, :autoUpdateCredit, :creditCategory, :taxMode, :deductPpn, :customPaidAmount, :createdBy)";
                    $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
                }
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                $savedInvId = $targetId > 0 ? $targetId : (int)$pdo->lastInsertId();

                $shouldAutoPostInv = (strtolower($invStatusSave) === 'paid' && $invAutoUpdateCredit === 'yes' && $invCreditCat !== '' && $invEffectiveCreditAmt > 0);
                $invExpDate = !empty($input['expenseDate']) ? normalizeSqlDate($input['expenseDate']) : date('Y-m-d');
                $autoExpRes = syncAutoExpenseForSource($pdo, 'invoice', $savedInvId, [
                    'shouldPost' => $shouldAutoPostInv,
                    'expenseDate' => $invExpDate,
                    'paymentDescription' => 'Membayar hutang bank ke ' . $invCreditCat . ($invTaxMode === 'WAPU' ? ' (WAPU)' : ''),
                    'poNumber' => $invPoNumSave,
                    'poItem' => $invOrderItemSave,
                    'amount' => $invEffectiveCreditAmt,
                    'outflowType' => 'BANK_LOAN_PAID',
                    'creditCategory' => $invCreditCat,
                    'paymentMethod' => 'Transfer bank',
                    'status' => 'Hutang',
                    'notes' => 'Generated automatically',
                    'reason' => "Invoice {$invNumSave} status is {$invStatusSave}"
                ]);
                $creditEffect = $autoExpRes['credit_updated'] ?? null;
                $creditReversed = $autoExpRes['credit_reversed'] ?? null;

                $syncedPoStatus = syncPoStatusFromInvoice(
                    $pdo,
                    $params[':purchaseOrderNumber'],
                    $params[':orderItem'],
                    $params[':status']
                );
                $pdo->commit();
                echo json_encode([
                    'success' => true,
                    'id' => $savedInvId,
                    'overwritten' => $overwritten,
                    'auto_expense' => $autoExpRes,
                    'credit_updated' => $creditEffect,
                    'credit_reversed' => $creditReversed,
                    'po_synced' => $syncedPoStatus !== null,
                    'synced_po_status' => $syncedPoStatus
                ]);
                exit;
            } catch (\Throwable $invTxErr) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $invTxErr;
            }
        }
        echo json_encode(['success' => true, 'id' => $savedRecordId, 'overwritten' => $overwritten, 'credit_updated' => $creditEffect, 'credit_reversed' => $creditReversed ?? null]);
    } catch (\Throwable $e) {
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode([
            'success' => false,
            'message' => $friendly['message'],
            'reasons' => $friendly['reasons'],
            'tip' => $friendly['tip']
        ]);
    }
    exit;
}

// --- 4. BULK IMPORT FROM EXCEL TEMPLATE ---
if ($action === 'import') {
    $rows = json_decode(file_get_contents('php://input'), true);
    if (!is_array($rows) || empty($rows)) {
        echo json_encode(['success' => false, 'message' => 'No rows provided for import']);
        exit;
    }

    try {
        if ($type === 'po') {
            ensurePurchaseOrdersAribaColumn($pdo);
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
        } elseif ($type === 'investor') {
            ensureInvestorTable($pdo);
        } elseif ($type === 'expenses') {
            ensureExpensesTable($pdo);
            ensureCreditTables($pdo);
        } elseif ($type === 'inflow') {
            ensureInflowCashTable($pdo);
            ensureCreditTables($pdo);
        } elseif ($type === 'invoice') {
            ensureCreditTables($pdo);
        }

        $pdo->beginTransaction();
        $importedCount = 0;
        $skippedCount = 0;
        $skipReasons = [];
        $addSkipReason = function($rowIdx, $r, $reason) use (&$skippedCount, &$skipReasons) {
            $skippedCount++;
            if (count($skipReasons) < 6) {
                $excelRow = $r['_excelRow'] ?? ($rowIdx + 2);
                $skipReasons[] = "Row {$excelRow}: {$reason}";
            }
        };

        $formatDate = function($val) {
            return normalizeSqlDate($val);
        };

        $parseImportNum = function($val) {
            if ($val === null || $val === '') return 0.0;
            if (is_int($val) || is_float($val)) return (float)$val;
            $s = str_replace(['%', 'Rp', 'IDR', '*', ' '], '', trim((string)$val));
            if ($s === '' || $s === '-') return 0.0;
            if (preg_match('/^-?\d{1,3}(,\d{3})+(\.\d+)?$/', $s)) {
                return (float)str_replace(',', '', $s);
            }
            if (strpos($s, ',') !== false) {
                return (float)str_replace(',', '.', str_replace('.', '', $s));
            }
            $parts = explode('.', $s);
            if (count($parts) > 2 || (count($parts) === 2 && strlen($parts[1]) === 3)) {
                return (float)str_replace('.', '', $s);
            }
            return (float)$s;
        };

        if ($type === 'po') {
            $sql = "INSERT INTO purchase_orders (po_number, po_item_number, po_date, cti_quotation, customer_part_number, part_number, description, category, customer, requisitioner_address, payment_term, purchase_group, purchase_organization, company_code, delivery_term, transport_term, transport_term_description, transport_location, need_by, confirmed_date_ariba, quantity, unit, unit_price, subtotal, manufactures, status, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE customer=VALUES(customer), description=VALUES(description), quantity=VALUES(quantity), unit_price=VALUES(unit_price), subtotal=VALUES(subtotal), status=VALUES(status), confirmed_date_ariba=COALESCE(VALUES(confirmed_date_ariba), confirmed_date_ariba)";
            $stmt = $pdo->prepare($sql);

            foreach ($rows as $idx => $r) {
                $poNum = trim($r['PO Number'] ?? $r['poNumber'] ?? '');
                if (!$poNum) {
                    $addSkipReason($idx, $r, 'PO Number is empty.');
                    continue;
                }

                $stmt->execute([
                    $poNum,
                    trim($r['PO Item Number'] ?? $r['poItemNumber'] ?? '10'),
                    $formatDate($r['PO Date'] ?? $r['poDate'] ?? null),
                    trim($r['CTI Quotation'] ?? $r['ctiQuotation'] ?? ''),
                    trim($r['Customer Part Number'] ?? $r['customerPartNumber'] ?? 'tbd'),
                    trim($r['Part Number'] ?? $r['partNumber'] ?? 'tbd'),
                    trim($r['Description'] ?? $r['description'] ?? ''),
                    trim($r['Category'] ?? $r['category'] ?? ''),
                    trim($r['Customer'] ?? $r['customer'] ?? ''),
                    trim($r['Requisitioner Address'] ?? $r['requisitionerAddress'] ?? ''),
                    trim($r['Payment Term'] ?? $r['paymentTerm'] ?? ''),
                    trim($r['Purchase Group'] ?? $r['purchaseGroup'] ?? ''),
                    trim($r['Purchase Organization'] ?? $r['purchaseOrganization'] ?? ''),
                    trim($r['Company Code'] ?? $r['companyCode'] ?? ''),
                    trim($r['Delivery Term'] ?? $r['deliveryTerm'] ?? 'Transport Condition'),
                    trim($r['Transport Term'] ?? $r['transportTerm'] ?? ''),
                    trim($r['Transport Term Description'] ?? $r['transportTermDescription'] ?? ''),
                    trim($r['Transport Location'] ?? $r['transportLocation'] ?? ''),
                    $formatDate($r['Need By'] ?? $r['needBy'] ?? null),
                    $formatDate($r['Confirmed Date in ARIBA'] ?? $r['Confirmed Date ARIBA'] ?? $r['confirmedDateAriba'] ?? null),
                    $parseImportNum($r['Quantity'] ?? $r['quantity'] ?? 0),
                    trim($r['Unit of Measure'] ?? $r['Unit'] ?? $r['UoM'] ?? $r['unit'] ?? 'EA'),
                    $parseImportNum($r['Unit Price'] ?? $r['unitPrice'] ?? 0),
                    $parseImportNum($r['Subtotal'] ?? $r['subtotal'] ?? 0),
                    trim($r['Manufactures'] ?? $r['manufactures'] ?? ''),
                    trim($r['Status'] ?? $r['status'] ?? 'New'),
                    $_SESSION['username'] ?? 'Import'
                ]);
                $importedCount++;
            }
        } elseif ($type === 'purchasing') {
            $findPurStmt = $pdo->prepare("SELECT id FROM purchasing_data WHERE LOWER(TRIM(po_number)) = LOWER(?) AND LOWER(TRIM(order_item)) = LOWER(?) AND LOWER(TRIM(material_number)) = LOWER(?) LIMIT 1");
            $updPurStmt = $pdo->prepare("UPDATE purchasing_data SET part_number=?, description=?, qty=?, uom=?, lead_time=?, uot=?, purchase_price=?, total_price=?, tax_mode=?, ppn_pct=?, ppn_idr=?, payment_amount=?, payment_date=?, manufacture=?, account=?, delivered_to=?, date_finished=?, actual_finished=?, aging_delivery=?, fee_per_ea=?, total_fee_user1=?, paid_fee_to_user1=?, payment_fee_date=?, fee_per_unit_user2=?, total_fee_user2=?, paid_fee_to_user2=?, date_fee_payment_user2=?, subtotal_fee=?, packing_fee=?, packing_fee_to=?, delivery_fee=?, delivery_fee_to=?, official_meeting_fee=?, total_fee=?, total_cogs=? WHERE id=?");
            $insPurStmt = $pdo->prepare("INSERT INTO purchasing_data (po_number, order_item, material_number, part_number, description, qty, uom, lead_time, uot, purchase_price, total_price, tax_mode, ppn_pct, ppn_idr, payment_amount, payment_date, manufacture, account, delivered_to, date_finished, actual_finished, aging_delivery, fee_per_ea, total_fee_user1, paid_fee_to_user1, payment_fee_date, fee_per_unit_user2, total_fee_user2, paid_fee_to_user2, date_fee_payment_user2, subtotal_fee, packing_fee, packing_fee_to, delivery_fee, delivery_fee_to, official_meeting_fee, total_fee, total_cogs, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");

            foreach ($rows as $idx => $r) {
                $matNo = trim((string)($r['Material Number'] ?? $r['materialNumber'] ?? ''));
                $descMat = trim((string)($r['Material Description'] ?? $r['Description Items'] ?? $r['Description Material'] ?? $r['Description'] ?? $r['description'] ?? ''));
                $poNo = trim((string)($r['PO Number'] ?? $r['poNumber'] ?? ''));
                $ordItem = trim((string)($r['Order Item'] ?? $r['Item Number'] ?? $r['orderItem'] ?? ''));
                if (!$matNo && !$descMat && !$poNo) {
                    $addSkipReason($idx, $r, 'PO Number, Material Number, and Description are all empty.');
                    continue;
                }

                $qty = $parseImportNum($r['Qty'] ?? $r['qty'] ?? 0);
                $uomVal = trim((string)($r['UoM'] ?? $r['OeM'] ?? $r['uom'] ?? ''));
                $purPrice = $parseImportNum($r['Unit Price'] ?? $r['Purchase Price'] ?? $r['purchasePrice'] ?? 0);
                $rawTotPrice = $r['Total Price'] ?? $r['totalPrice'] ?? null;
                $totPrice = ($rawTotPrice !== null && $rawTotPrice !== '') ? $parseImportNum($rawTotPrice) : ($qty > 0 ? round($purPrice * $qty, 2) : $purPrice);
                $taxModeImpRaw = strtoupper(trim((string)($r['Tax Status'] ?? $r['Tax Mode'] ?? $r['taxMode'] ?? 'NON_WAPU')));
                $taxModeImp = (strpos($taxModeImpRaw, 'WAPU') !== false && strpos($taxModeImpRaw, 'NON') === false) ? 'WAPU' : 'NON_WAPU';
                $ppnPctImp = ($taxModeImp === 'WAPU') ? $parseImportNum($r['PPN (%)'] ?? $r['ppnPct'] ?? 0) : 0.0;
                $rawPpnIdrImp = $r['PPN (IDR)'] ?? $r['ppnIdr'] ?? null;
                $ppnIdrImp = ($taxModeImp === 'WAPU')
                    ? ($ppnPctImp > 0 ? round($totPrice * ($ppnPctImp / 100), 2) : (($rawPpnIdrImp !== null && $rawPpnIdrImp !== '') ? $parseImportNum($rawPpnIdrImp) : 0.0))
                    : 0.0;
                $payAmt = $parseImportNum($r['Payment Settled'] ?? $r['Payment Amount'] ?? $r['paymentSettled'] ?? $r['paymentAmount'] ?? 0);
                $payDateImp = $formatDate($r['Payment Date'] ?? $r['Pembelian tgl'] ?? $r['paymentDate'] ?? null);
                $feeEa = $parseImportNum($r['Fee/Unit (User 1)'] ?? $r['Fee per EA'] ?? $r['feePerEa'] ?? 0);
                $rawTotFee1 = $r['Total Fee (User 1)'] ?? $r['totalFeeUser1'] ?? null;
                $totFeeUser1 = ($rawTotFee1 !== null && $rawTotFee1 !== '') ? $parseImportNum($rawTotFee1) : ($feeEa * $qty);
                $paidToUser1 = trim((string)($r['Paid Fee to (User 1)'] ?? $r['paidFeeToUser1'] ?? ''));
                $payFeeDate = $formatDate($r['Date Fee Payment (User 1)'] ?? $r['Payment Fee Date'] ?? $r['paymentFeeDate'] ?? null);

                $feeEaUser2 = $parseImportNum($r['Fee/Unit (User 2)'] ?? $r['feePerUnitUser2'] ?? 0);
                $rawTotFee2 = $r['Total Fee (User 2)'] ?? $r['totalFeeUser2'] ?? null;
                $totFeeUser2 = ($rawTotFee2 !== null && $rawTotFee2 !== '') ? $parseImportNum($rawTotFee2) : ($feeEaUser2 * $qty);
                $paidToUser2 = trim((string)($r['Paid Fee to (User 2)'] ?? $r['paidFeeToUser2'] ?? ''));
                $payFeeDateUser2 = $formatDate($r['Date Fee Payment (User 2)'] ?? $r['dateFeePaymentUser2'] ?? null);

                $rawSubFee = $r['Subtotal Fee'] ?? $r['subtotalFee'] ?? null;
                $subFee = ($totFeeUser1 > 0 || $totFeeUser2 > 0)
                    ? ($totFeeUser1 + $totFeeUser2)
                    : (($rawSubFee !== null && $rawSubFee !== '') ? $parseImportNum($rawSubFee) : ($feeEa * $qty));

                $packFee = $parseImportNum($r['Packing Fee'] ?? $r['packingFee'] ?? 0);
                $packFeeTo = trim((string)($r['Packing Fee to'] ?? $r['packingFeeTo'] ?? ''));
                $delivFee = $parseImportNum($r['Delivery Fee'] ?? $r['deliveryFee'] ?? 0);
                $delivFeeTo = trim((string)($r['Delivery Fee to'] ?? $r['deliveryFeeTo'] ?? ''));
                $officialMeetFee = $parseImportNum($r['Official Meeting Fee'] ?? $r['officialMeetingFee'] ?? 0);

                $rawTotFee = $r['Total Fee'] ?? $r['totalFee'] ?? null;
                $totFee = ($rawTotFee !== null && $rawTotFee !== '') ? $parseImportNum($rawTotFee) : ($totFeeUser1 + $totFeeUser2 + $packFee + $delivFee + $officialMeetFee);

                $rawTotCogs = $r['Total Need to be Paid'] ?? $r['Total Payment Amount'] ?? $r['Total COGS'] ?? $r['totalCogs'] ?? null;
                $totCogs = ($rawTotCogs !== null && $rawTotCogs !== '') ? $parseImportNum($rawTotCogs) : (($totPrice > 0 ? $totPrice : $payAmt) + $ppnIdrImp + $totFee);

                $dateFin = $formatDate($r['Date Finished'] ?? $r['dateFinished'] ?? null);
                $actFin = $formatDate($r['Actual Finished'] ?? $r['actualFinished'] ?? null);
                $aging = computeAgingDelivery($dateFin, $actFin);

                $partNo = trim((string)($r['Part Number'] ?? $r['partNumber'] ?? ''));
                $leadTime = trim((string)($r['Lead time'] ?? $r['Lead Time'] ?? $r['leadTime'] ?? ''));
                $uot = trim((string)($r['UoT'] ?? $r['uot'] ?? ''));
                $manufacture = trim((string)($r['Manufacture'] ?? $r['manufacture'] ?? ''));
                $account = trim((string)($r['Account'] ?? $r['account'] ?? ''));
                $deliveredTo = trim((string)($r['Delivered To'] ?? $r['deliveredTo'] ?? ''));

                $existingId = 0;
                if ($poNo !== '' && $matNo !== '') {
                    $findPurStmt->execute([$poNo, $ordItem, $matNo]);
                    $existingId = (int)($findPurStmt->fetchColumn() ?: 0);
                }

                if ($existingId > 0) {
                    $updPurStmt->execute([
                        $partNo, $descMat, $qty, $uomVal, $leadTime, $uot, $purPrice, $totPrice, $taxModeImp, $ppnPctImp, $ppnIdrImp, $payAmt, $payDateImp, $manufacture, $account, $deliveredTo,
                        $dateFin, $actFin, $aging, $feeEa, $totFeeUser1, $paidToUser1, $payFeeDate,
                        $feeEaUser2, $totFeeUser2, $paidToUser2, $payFeeDateUser2,
                        $subFee, $packFee, $packFeeTo, $delivFee, $delivFeeTo, $officialMeetFee, $totFee, $totCogs,
                        $existingId
                    ]);
                } else {
                    $insPurStmt->execute([
                        $poNo, $ordItem, $matNo, $partNo, $descMat, $qty, $uomVal, $leadTime, $uot, $purPrice, $totPrice, $taxModeImp, $ppnPctImp, $ppnIdrImp, $payAmt, $payDateImp,
                        $manufacture, $account, $deliveredTo, $dateFin, $actFin, $aging, $feeEa, $totFeeUser1,
                        $paidToUser1, $payFeeDate, $feeEaUser2, $totFeeUser2, $paidToUser2, $payFeeDateUser2,
                        $subFee, $packFee, $packFeeTo, $delivFee, $delivFeeTo, $officialMeetFee, $totFee, $totCogs,
                        $_SESSION['username'] ?? 'Import'
                    ]);
                }
                $importedCount++;
            }
        } elseif ($type === 'investor') {
            $sql = "INSERT INTO investor (nama_investor, no_saham_register, invest_tanggal, nominal, share_profit, profit, total, untuk_modal, tanggal_pelunasan, tanggal_transfer, status_pengembalian, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            $stmt = $pdo->prepare($sql);

            foreach ($rows as $idx => $r) {
                $nama = trim((string)($r['Nama Investor'] ?? $r['namaInvestor'] ?? ''));
                $nominal = $parseImportNum($r['Nominal'] ?? $r['nominal'] ?? 0);
                if ($nama === '' && $nominal == 0.0) {
                    $addSkipReason($idx, $r, 'Nama Investor and Nominal are both empty.');
                    continue;
                }

                $shareProfit = $parseImportNum($r['Share Pofit'] ?? $r['Share Profit'] ?? $r['shareProfit'] ?? 0);
                $profit = $parseImportNum($r['Profit'] ?? $r['profit'] ?? 0);
                if ($profit == 0.0 && $nominal > 0 && $shareProfit > 0) {
                    $profit = $nominal * ($shareProfit / 100);
                }
                $total = $parseImportNum($r['Total'] ?? $r['total'] ?? 0);
                if ($total == 0.0 && ($nominal > 0 || $profit > 0)) {
                    $total = $nominal + $profit;
                }

                $stmt->execute([
                    $nama,
                    trim((string)($r['No Saham/Register'] ?? $r['noSahamRegister'] ?? '')),
                    $formatDate($r['Invest Tanggal'] ?? $r['investTanggal'] ?? null),
                    $nominal,
                    $shareProfit,
                    $profit,
                    $total,
                    trim((string)($r['Untuk Modal'] ?? $r['untukModal'] ?? '')),
                    $formatDate($r['Tanggal Pelunasan'] ?? $r['tanggalPelunasan'] ?? null),
                    $formatDate($r['Tanggal Transfer'] ?? $r['tanggalTransfer'] ?? null),
                    trim((string)($r['Status pengembalian'] ?? $r['Status Pengembalian'] ?? $r['statusPengembalian'] ?? '')),
                    $_SESSION['username'] ?? 'Import'
                ]);
                $importedCount++;
            }
        } elseif ($type === 'expenses') {
            $sql = "INSERT INTO expenses (expense_date, payment_description, po_number, po_item, amount, outflow_type, credit_category, payment_method, status, notes, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            $stmt = $pdo->prepare($sql);

            foreach ($rows as $idx => $r) {
                $expDate = $formatDate($r['Date'] ?? $r['Expense Date'] ?? $r['expenseDate'] ?? null);
                $payDesc = trim((string)($r['Payment'] ?? $r['Payment Description'] ?? $r['paymentDescription'] ?? ''));
                $amount = $parseImportNum($r['Amount'] ?? $r['amount'] ?? 0);
                if ($payDesc === '' && $amount == 0.0 && $expDate === null) {
                    $addSkipReason($idx, $r, 'Date, Payment Description, and Amount are all empty.');
                    continue;
                }

                $expPo = trim((string)($r['PO'] ?? $r['PO Number'] ?? $r['poNumber'] ?? ''));
                $expPoItm = trim((string)($r['PO Item'] ?? $r['PO Item Number'] ?? $r['Order Item'] ?? $r['poItem'] ?? ''));
                $outflowType = normalizeExpenseOutflowType($r['Outflow Marking'] ?? $r['Outflow Type'] ?? $r['Marking'] ?? $r['outflowType'] ?? '');
                $creditCat = ($outflowType === 'REGULAR_EXPENSE') ? '' : normalizeCreditCategory($r['Credit Facility'] ?? $r['Credit Category'] ?? $r['creditCategory'] ?? '');

                if ($outflowType !== 'REGULAR_EXPENSE' && $amount > 0 && $creditCat === '') {
                    $addSkipReason($idx, $r, "Outflow Marking '{$outflowType}' requires a Credit Facility (SCF, Plafond, or Rekening Koran).");
                    continue;
                }
                if ($outflowType === 'BANK_LOAN_USED' && $amount > 0) {
                    try {
                        validateCreditLimit($pdo, $creditCat, $amount, 'deduct');
                    } catch (\Throwable $limErr) {
                        $addSkipReason($idx, $r, $limErr->getMessage());
                        continue;
                    }
                }

                $stmt->execute([
                    $expDate,
                    $payDesc,
                    $expPo,
                    $expPoItm,
                    $amount,
                    $outflowType,
                    $creditCat,
                    trim((string)($r['Payment Method'] ?? $r['paymentMethod'] ?? '')),
                    trim((string)($r['Status'] ?? $r['status'] ?? '')),
                    trim((string)($r['Notes'] ?? $r['notes'] ?? '')),
                    $_SESSION['username'] ?? 'Import'
                ]);
                $newExpId = (int)$pdo->lastInsertId();
                if ($outflowType === 'BANK_LOAN_USED' && $amount > 0) {
                    applyCreditAdjustment($pdo, $creditCat, $amount, 'deduct', $expPo, $expPoItm, 'expenses', $newExpId, 'Bank Loan Used via Expense Import: ' . $payDesc);
                } elseif ($outflowType === 'BANK_LOAN_PAID' && $amount > 0) {
                    applyCreditAdjustment($pdo, $creditCat, $amount, 'release', $expPo, $expPoItm, 'expenses', $newExpId, 'Bank Loan Paid via Expense Import: ' . $payDesc);
                }
                $importedCount++;
            }
        } elseif ($type === 'inflow') {
            $sql = "INSERT INTO inflow_cash (inflow_date, inflow_description, inflow_type, credit_category, po_number, po_item, amount, payment_method, notes, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            $stmt = $pdo->prepare($sql);

            foreach ($rows as $idx => $r) {
                $infDate = $formatDate($r['Date'] ?? $r['Inflow Date'] ?? $r['inflowDate'] ?? null);
                $infDesc = trim((string)($r['Description'] ?? $r['Inflow Description'] ?? $r['inflowDescription'] ?? ''));
                $amount = $parseImportNum($r['Amount'] ?? $r['amount'] ?? 0);
                if ($infDesc === '' && $amount == 0.0 && $infDate === null) {
                    $addSkipReason($idx, $r, 'Date, Description, and Amount are all empty.');
                    continue;
                }

                $infType = normalizeInflowType($r['Inflow Type'] ?? $r['Inflow Marking'] ?? $r['inflowType'] ?? 'INVESTOR_CASH');
                $creditCat = ($infType === 'LOAN_SCF_PLAFOND') ? normalizeCreditCategory($r['Credit Facility'] ?? $r['Credit Category'] ?? $r['creditCategory'] ?? '') : '';
                if ($infType === 'LOAN_SCF_PLAFOND' && $amount > 0 && $creditCat === '') {
                    $addSkipReason($idx, $r, "Inflow Type 'LOAN_SCF_PLAFOND' requires a Credit Facility (SCF, Plafond, or Rekening Koran).");
                    continue;
                }
                if ($infType === 'LOAN_SCF_PLAFOND' && $amount > 0) {
                    try {
                        validateCreditLimit($pdo, $creditCat, $amount, 'deduct');
                    } catch (\Throwable $limErr) {
                        $addSkipReason($idx, $r, $limErr->getMessage());
                        continue;
                    }
                }

                $infPo = trim((string)($r['PO'] ?? $r['PO Number'] ?? $r['poNumber'] ?? ''));
                $infPoItm = trim((string)($r['PO Item'] ?? $r['Order Item'] ?? $r['poItem'] ?? ''));
                $stmt->execute([
                    $infDate,
                    $infDesc,
                    $infType,
                    $creditCat,
                    $infPo,
                    $infPoItm,
                    $amount,
                    trim((string)($r['Payment Method'] ?? $r['paymentMethod'] ?? '')),
                    trim((string)($r['Notes'] ?? $r['notes'] ?? '')),
                    $_SESSION['username'] ?? 'Import'
                ]);
                $newInfId = (int)$pdo->lastInsertId();
                if ($infType === 'LOAN_SCF_PLAFOND' && $amount > 0) {
                    applyCreditAdjustment($pdo, $creditCat, $amount, 'deduct', $infPo, $infPoItm, 'inflow', $newInfId, 'Loan / SCF / Plafond Inflow Import: ' . $infDesc);
                }
                $importedCount++;
            }
        } else {
            $sql = "INSERT INTO invoices (purchase_order_number, order_item, invoice_number, item_number, invoice_date, schedule_payment_45, schedule_payment_60, due_date, status, days_past_due, bill_to, payment_terms, part_no, material_number, description, qty, unit, unit_price, subtotal, tax_category, tax_description, tax_rate, taxable_amount, tax_amount, total, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE total=VALUES(total), status=VALUES(status), days_past_due=VALUES(days_past_due)";
            $stmt = $pdo->prepare($sql);

            $addDaysSql = function($isoDate, $days) {
                if (!$isoDate) return null;
                $ts = strtotime($isoDate);
                if ($ts === false) return null;
                return gmdate('Y-m-d', $ts + ($days * 86400));
            };

            foreach ($rows as $idx => $r) {
                $invNum = trim((string)($r['Invoice Number'] ?? $r['invoiceNumber'] ?? ''));
                if (!$invNum) {
                    $addSkipReason($idx, $r, 'Invoice Number is empty.');
                    continue;
                }

                $invPoNum = trim((string)($r['Purchase Order Number'] ?? $r['PO Number'] ?? $r['purchaseOrderNumber'] ?? ''));
                $invOrderItem = trim((string)($r['Order Item'] ?? $r['PO Item Number'] ?? $r['orderItem'] ?? '10'));
                $invStat = trim((string)($r['Status'] ?? $r['status'] ?? 'Invoiced'));

                $invDate = $formatDate($r['Invoice Date'] ?? $r['invoiceDate'] ?? null);
                $sched45 = $formatDate($r['Schedule Payment (45)'] ?? $r['schedulePayment45'] ?? null);
                $sched60 = $formatDate($r['Schedule Payment (60)'] ?? $r['schedulePayment60'] ?? null);
                $dueDate = $formatDate($r['Due Date'] ?? $r['dueDate'] ?? null);

                $qtyVal = $parseImportNum($r['Qty'] ?? $r['qty'] ?? 0);
                $unitPriceVal = $parseImportNum($r['Unit Price'] ?? $r['unitPrice'] ?? 0);
                $subtotalVal = $parseImportNum($r['Subtotal'] ?? $r['subtotal'] ?? 0);
                if ($subtotalVal == 0.0 && $qtyVal > 0 && $unitPriceVal > 0) {
                    $subtotalVal = $qtyVal * $unitPriceVal;
                }
                $taxRateVal = $parseImportNum($r['Tax Rate'] ?? $r['taxRate'] ?? 0);
                $taxableVal = $parseImportNum($r['Taxable Amount'] ?? $r['taxableAmount'] ?? $subtotalVal);
                if ($taxableVal == 0.0 && $subtotalVal > 0) $taxableVal = $subtotalVal;
                $taxAmtVal = $parseImportNum($r['Tax Amount'] ?? $r['taxAmount'] ?? 0);
                if ($taxAmtVal == 0.0 && $taxableVal > 0 && $taxRateVal > 0) {
                    $taxAmtVal = round($taxableVal * ($taxRateVal / 100), 2);
                }
                $totalVal = $parseImportNum($r['Total'] ?? $r['total'] ?? 0);
                if ($totalVal == 0.0 && $subtotalVal > 0) {
                    $totalVal = round($subtotalVal + $taxAmtVal, 2);
                } elseif ($subtotalVal > 0 && $taxAmtVal > 0 && abs($totalVal - $subtotalVal) < 0.01) {
                    $totalVal = round($subtotalVal + $taxAmtVal, 2);
                }

                if (!$sched45 && $invDate) $sched45 = $addDaysSql($invDate, 45);
                if (!$sched60 && $invDate) $sched60 = $addDaysSql($invDate, 60);
                if (!$dueDate && $invDate) $dueDate = ($totalVal >= 500000000) ? $sched60 : $sched45;

                $rawPastDue = trim((string)($r['Days Past Due'] ?? $r['daysPastDue'] ?? ''));
                $daysPastDue = ($rawPastDue !== '') ? (int)$rawPastDue : 0;

                $stmt->execute([
                    $invPoNum,
                    $invOrderItem,
                    $invNum,
                    trim((string)($r['Item Number'] ?? $r['itemNumber'] ?? '10')),
                    $invDate,
                    $sched45,
                    $sched60,
                    $dueDate,
                    $invStat,
                    $daysPastDue,
                    trim((string)($r['Bill to'] ?? $r['Bill To'] ?? $r['billTo'] ?? '')),
                    trim((string)($r['Payment Terms'] ?? $r['paymentTerms'] ?? '')),
                    trim((string)($r['Part No'] ?? $r['Part Number'] ?? $r['partNo'] ?? '')),
                    trim((string)($r['Material Number'] ?? $r['materialNumber'] ?? '')),
                    trim((string)($r['Description'] ?? $r['description'] ?? '')),
                    $qtyVal,
                    trim((string)($r['Unit of Measure'] ?? $r['Unit'] ?? $r['UoM'] ?? $r['unit'] ?? 'EA')),
                    $unitPriceVal,
                    $subtotalVal,
                    trim((string)($r['Tax Category'] ?? $r['taxCategory'] ?? '')),
                    trim((string)($r['Tax Description'] ?? $r['taxDescription'] ?? '')),
                    $taxRateVal,
                    $taxableVal,
                    $taxAmtVal,
                    $totalVal,
                    $_SESSION['username'] ?? 'Import'
                ]);
                syncPoStatusFromInvoice($pdo, $invPoNum, $invOrderItem, $invStat);
                $importedCount++;
            }
        }

        if ($importedCount === 0) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            echo json_encode([
                'success' => false,
                'count' => 0,
                'skipped' => $skippedCount,
                'reasons' => $skipReasons,
                'message' => 'None of the rows in this file matched the required information for this tab, so nothing was saved.'
            ]);
            exit;
        }

        if ($pdo->inTransaction()) {
            $pdo->commit();
        }
        echo json_encode([
            'success' => true,
            'count' => $importedCount,
            'skipped' => $skippedCount,
            'reasons' => $skipReasons
        ]);
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode([
            'success' => false,
            'message' => $friendly['message'],
            'reasons' => $friendly['reasons'],
            'tip' => $friendly['tip']
        ]);
    }
    exit;
}

// --- 5. INLINE STATUS UPDATE ---
if ($action === 'update_status') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = (int)($input['id'] ?? 0);
    $status = trim((string)($input['status'] ?? ''));
    if (!$id || $status === '') {
        echo json_encode(['success' => false, 'message' => 'Missing id or status']);
        exit;
    }

    try {
        if ($type === 'po') {
            $stmt = $pdo->prepare("UPDATE purchase_orders SET status = ? WHERE id = ?");
            $stmt->execute([$status, $id]);
            echo json_encode(['success' => true, 'po_synced' => false]);
        } elseif ($type === 'investor') {
            ensureInvestorTable($pdo);
            $stmt = $pdo->prepare("UPDATE investor SET status_pengembalian = ? WHERE id = ?");
            $stmt->execute([$status, $id]);
            echo json_encode(['success' => true, 'po_synced' => false]);
        } elseif ($type === 'expenses') {
            ensureExpensesTable($pdo);
            $stmt = $pdo->prepare("UPDATE expenses SET status = ? WHERE id = ?");
            $stmt->execute([$status, $id]);
            echo json_encode(['success' => true, 'po_synced' => false]);
        } else {
            ensureExpensesTable($pdo);
            ensureCreditTables($pdo);
            ensureAutoExpenseSchemaColumns($pdo);
            ensureInvoicesCreditColumns($pdo);

            $invRow = $pdo->prepare("SELECT purchase_order_number, order_item, invoice_number, subtotal, total, status, COALESCE(NULLIF(tax_mode, ''), 'NON_WAPU') AS tax_mode, COALESCE(deduct_ppn, 0) AS deduct_ppn, custom_paid_amount FROM invoices WHERE id = ? LIMIT 1");
            $invRow->execute([$id]);
            $inv = $invRow->fetch();

            $autoUpd = (!empty($input['autoUpdateCredit']) && strtolower(trim((string)$input['autoUpdateCredit'])) === 'yes') ? 'yes' : 'no';
            $creditCat = ($autoUpd === 'yes') ? normalizeCreditCategory($input['creditCategory'] ?? '') : '';
            $taxModeInv = array_key_exists('taxMode', $input)
                ? (strtoupper(trim((string)$input['taxMode'])) === 'WAPU' ? 'WAPU' : 'NON_WAPU')
                : (string)($inv['tax_mode'] ?? 'NON_WAPU');
            $deductPpnInv = array_key_exists('deductPpn', $input)
                ? (($taxModeInv === 'WAPU' && ($input['deductPpn'] === true || $input['deductPpn'] === 1 || in_array(strtolower(trim((string)$input['deductPpn'])), ['1', 'true', 'yes', 'on'], true))) ? 1 : 0)
                : ($taxModeInv === 'WAPU' ? (int)($inv['deduct_ppn'] ?? 0) : 0);
            $customPaidInv = array_key_exists('customPaidAmount', $input)
                ? ($input['customPaidAmount'] !== '' && $input['customPaidAmount'] !== null ? round((float)$input['customPaidAmount'], 2) : null)
                : (isset($inv['custom_paid_amount']) && $inv['custom_paid_amount'] !== null ? (float)$inv['custom_paid_amount'] : null);

            $stmt = $pdo->prepare("UPDATE invoices SET status = ?, auto_update_credit = ?, credit_category = ?, tax_mode = ?, deduct_ppn = ?, custom_paid_amount = ? WHERE id = ?");
            $stmt->execute([$status, $autoUpd, $creditCat, $taxModeInv, $deductPpnInv, $customPaidInv, $id]);

            $syncedPoStatus = $inv
                ? syncPoStatusFromInvoice($pdo, $inv['purchase_order_number'] ?? '', $inv['order_item'] ?? '', $status)
                : null;

            $amt = (isset($input['creditAmount']) && (float)$input['creditAmount'] > 0)
                ? (float)$input['creditAmount']
                : (($customPaidInv !== null && $customPaidInv > 0)
                    ? $customPaidInv
                    : (($taxModeInv === 'WAPU' && $deductPpnInv === 1 && (float)($inv['subtotal'] ?? 0) > 0) ? (float)$inv['subtotal'] : (float)($inv['total'] ?? 0)));
            $shouldPost = (strtolower($status) === 'paid' && $autoUpd === 'yes' && $creditCat !== '' && $amt > 0);
            $autoExpRes = syncAutoExpenseForSource($pdo, 'invoice', $id, [
                'shouldPost' => $shouldPost,
                'expenseDate' => date('Y-m-d'),
                'paymentDescription' => 'Membayar hutang bank ke ' . $creditCat . ($taxModeInv === 'WAPU' ? ' (WAPU)' : ''),
                'poNumber' => $inv['purchase_order_number'] ?? '',
                'poItem' => $inv['order_item'] ?? '',
                'amount' => $amt,
                'outflowType' => 'BANK_LOAN_PAID',
                'creditCategory' => $creditCat,
                'paymentMethod' => 'Transfer bank',
                'status' => 'Hutang',
                'notes' => 'Generated automatically',
                'reason' => "Invoice " . ($inv['invoice_number'] ?? '') . " status updated to {$status}"
            ]);
            $creditEffect = $autoExpRes['credit_updated'] ?? null;
            $creditReversed = $autoExpRes['credit_reversed'] ?? null;

            echo json_encode([
                'success' => true,
                'auto_expense' => $autoExpRes,
                'credit_updated' => $creditEffect,
                'credit_reversed' => $creditReversed,
                'po_synced' => $syncedPoStatus !== null,
                'synced_po_status' => $syncedPoStatus
            ]);
        }
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- 5B. QUICK LOOKUP & QUICK STATUS/PAYMENT UPDATE (STATUS UPDATE PAGE) ---
if ($action === 'quick_lookup') {
    try {
        if ($type === 'po') {
            $poNum = trim((string)($_GET['poNumber'] ?? ''));
            $poItem = trim((string)($_GET['poItem'] ?? ''));
            $stmt = $pdo->prepare("SELECT id, po_number AS poNumber, po_item_number AS poItemNumber, customer, description, quantity, unit, subtotal, status FROM purchase_orders WHERE LOWER(TRIM(po_number)) = LOWER(?) AND (? = '' OR LOWER(TRIM(po_item_number)) = LOWER(?)) ORDER BY po_item_number ASC");
            $stmt->execute([$poNum, $poItem, $poItem]);
            echo json_encode(['success' => true, 'records' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } elseif ($type === 'invoice') {
            ensureInvoicesCreditColumns($pdo);
            $invNum = trim((string)($_GET['invoiceNumber'] ?? ''));
            $itemNum = trim((string)($_GET['orderItem'] ?? ''));
            $stmt = $pdo->prepare("SELECT id, invoice_number AS invoiceNumber, item_number AS itemNumber, purchase_order_number AS purchaseOrderNumber, order_item AS orderItem, bill_to AS billTo, description, subtotal, total, status, COALESCE(auto_update_credit, 'no') AS autoUpdateCredit, COALESCE(credit_category, '') AS creditCategory, COALESCE(NULLIF(tax_mode, ''), 'NON_WAPU') AS taxMode, COALESCE(deduct_ppn, 0) AS deductPpn, custom_paid_amount AS customPaidAmount FROM invoices WHERE LOWER(TRIM(invoice_number)) = LOWER(?) AND (? = '' OR LOWER(TRIM(item_number)) = LOWER(?) OR LOWER(TRIM(order_item)) = LOWER(?)) ORDER BY id ASC");
            $stmt->execute([$invNum, $itemNum, $itemNum, $itemNum]);
            echo json_encode(['success' => true, 'records' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
            $poNum = trim((string)($_GET['poNumber'] ?? ''));
            $orderItem = trim((string)($_GET['orderItem'] ?? ''));
            $stmt = $pdo->prepare("SELECT id, po_number AS poNumber, order_item AS orderItem, material_number AS materialNumber, part_number AS partNumber, description, qty, purchase_price AS purchasePrice, COALESCE(NULLIF(total_price, 0), CASE WHEN COALESCE(qty, 0) > 0 AND COALESCE(purchase_price, 0) > 0 THEN ROUND(purchase_price * qty, 2) ELSE COALESCE(purchase_price, 0) END) AS totalPrice, COALESCE(NULLIF(tax_mode, ''), 'NON_WAPU') AS taxMode, COALESCE(ppn_pct, 0) AS ppnPct, COALESCE(ppn_idr, 0) AS ppnIdr, payment_amount AS paymentAmount, total_fee AS totalFee, COALESCE(NULLIF(total_cogs, 0), COALESCE(NULLIF(total_price, 0), CASE WHEN COALESCE(qty, 0) > 0 AND COALESCE(purchase_price, 0) > 0 THEN ROUND(purchase_price * qty, 2) ELSE COALESCE(purchase_price, 0) END) + COALESCE(ppn_idr, 0) + COALESCE(total_fee, 0)) AS totalCogs, COALESCE(already_transferred, 0) AS alreadyTransferred, COALESCE(credit_category, '') AS creditCategory, COALESCE(funding_source, '') AS fundingSource, date_finished AS dateFinished, actual_finished AS actualFinished FROM purchasing_data WHERE LOWER(TRIM(po_number)) = LOWER(?) AND (? = '' OR LOWER(TRIM(order_item)) = LOWER(?)) ORDER BY id ASC");
            $stmt->execute([$poNum, $orderItem, $orderItem]);
            echo json_encode(['success' => true, 'records' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } elseif ($type === 'investor') {
            ensureInvestorTable($pdo);
            $noSaham = trim((string)($_GET['noSahamRegister'] ?? ''));
            $stmt = $pdo->prepare("SELECT id, nama_investor AS namaInvestor, no_saham_register AS noSahamRegister, invest_tanggal AS investTanggal, nominal, profit, total, tanggal_pelunasan AS tanggalPelunasan, tanggal_transfer AS tanggalTransfer, status_pengembalian AS statusPengembalian FROM investor WHERE LOWER(TRIM(no_saham_register)) = LOWER(?) ORDER BY id ASC");
            $stmt->execute([$noSaham]);
            echo json_encode(['success' => true, 'records' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } else {
            echo json_encode(['success' => false, 'message' => 'Invalid lookup type']);
        }
    } catch (\Throwable $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'quick_update') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!$input) {
        echo json_encode(['success' => false, 'message' => 'No data received']);
        exit;
    }

    try {
        if ($type === 'po') {
            $poNum = trim((string)($input['poNumber'] ?? ''));
            $poItem = trim((string)($input['poItem'] ?? ''));
            $status = trim((string)($input['status'] ?? ''));
            if ($poNum === '' || $poItem === '' || $status === '') {
                echo json_encode(['success' => false, 'message' => 'PO Number, PO Item, and new Status are all required.']);
                exit;
            }
            $find = $pdo->prepare("SELECT id FROM purchase_orders WHERE LOWER(TRIM(po_number)) = LOWER(?) AND LOWER(TRIM(po_item_number)) = LOWER(?) LIMIT 1");
            $find->execute([$poNum, $poItem]);
            $id = $find->fetchColumn();
            if (!$id) {
                echo json_encode(['success' => false, 'message' => "No Purchase Order found matching PO \"{$poNum}\" and PO Item \"{$poItem}\"."]);
                exit;
            }
            $upd = $pdo->prepare("UPDATE purchase_orders SET status = ? WHERE id = ?");
            $upd->execute([$status, $id]);
            echo json_encode(['success' => true, 'message' => "PO {$poNum} (Item {$poItem}) status updated to \"{$status}\"."]);
        } elseif ($type === 'invoice') {
            ensureExpensesTable($pdo);
            ensureCreditTables($pdo);
            ensureAutoExpenseSchemaColumns($pdo);
            ensureInvoicesCreditColumns($pdo);

            $invNum = trim((string)($input['invoiceNumber'] ?? ''));
            $orderItem = trim((string)($input['orderItem'] ?? ''));
            $status = trim((string)($input['status'] ?? ''));
            if ($invNum === '' || $orderItem === '' || $status === '') {
                echo json_encode(['success' => false, 'message' => 'Invoice Number, Invoice Order Item, and new Status are all required.']);
                exit;
            }
            $find = $pdo->prepare("SELECT id, purchase_order_number, order_item, subtotal, total, status, COALESCE(NULLIF(tax_mode, ''), 'NON_WAPU') AS tax_mode, COALESCE(deduct_ppn, 0) AS deduct_ppn, custom_paid_amount FROM invoices WHERE LOWER(TRIM(invoice_number)) = LOWER(?) AND (LOWER(TRIM(item_number)) = LOWER(?) OR LOWER(TRIM(order_item)) = LOWER(?)) LIMIT 1");
            $find->execute([$invNum, $orderItem, $orderItem]);
            $inv = $find->fetch(PDO::FETCH_ASSOC);
            if (!$inv) {
                echo json_encode(['success' => false, 'message' => "No Invoice found matching Invoice Number \"{$invNum}\" and Order Item \"{$orderItem}\"."]);
                exit;
            }

            $autoUpd = (!empty($input['autoUpdateCredit']) && strtolower(trim((string)$input['autoUpdateCredit'])) === 'yes') ? 'yes' : 'no';
            $creditCat = ($autoUpd === 'yes') ? normalizeCreditCategory($input['creditCategory'] ?? '') : '';
            $taxModeInv = array_key_exists('taxMode', $input)
                ? (strtoupper(trim((string)$input['taxMode'])) === 'WAPU' ? 'WAPU' : 'NON_WAPU')
                : (string)($inv['tax_mode'] ?? 'NON_WAPU');
            $deductPpnInv = array_key_exists('deductPpn', $input)
                ? (($taxModeInv === 'WAPU' && ($input['deductPpn'] === true || $input['deductPpn'] === 1 || in_array(strtolower(trim((string)$input['deductPpn'])), ['1', 'true', 'yes', 'on'], true))) ? 1 : 0)
                : ($taxModeInv === 'WAPU' ? (int)($inv['deduct_ppn'] ?? 0) : 0);
            $customPaidInv = array_key_exists('customPaidAmount', $input)
                ? ($input['customPaidAmount'] !== '' && $input['customPaidAmount'] !== null ? round((float)$input['customPaidAmount'], 2) : null)
                : (isset($inv['custom_paid_amount']) && $inv['custom_paid_amount'] !== null ? (float)$inv['custom_paid_amount'] : null);

            $upd = $pdo->prepare("UPDATE invoices SET status = ?, auto_update_credit = ?, credit_category = ?, tax_mode = ?, deduct_ppn = ?, custom_paid_amount = ? WHERE id = ?");
            $upd->execute([$status, $autoUpd, $creditCat, $taxModeInv, $deductPpnInv, $customPaidInv, $inv['id']]);
            $syncedPoStatus = syncPoStatusFromInvoice($pdo, $inv['purchase_order_number'] ?? '', $inv['order_item'] ?? '', $status);

            $amt = (isset($input['creditAmount']) && (float)$input['creditAmount'] > 0)
                ? (float)$input['creditAmount']
                : (($customPaidInv !== null && $customPaidInv > 0)
                    ? $customPaidInv
                    : (($taxModeInv === 'WAPU' && $deductPpnInv === 1 && (float)($inv['subtotal'] ?? 0) > 0) ? (float)$inv['subtotal'] : (float)($inv['total'] ?? 0)));
            $shouldPost = (strtolower($status) === 'paid' && $autoUpd === 'yes' && $creditCat !== '' && $amt > 0);
            $autoExpRes = syncAutoExpenseForSource($pdo, 'invoice', (int)$inv['id'], [
                'shouldPost' => $shouldPost,
                'expenseDate' => date('Y-m-d'),
                'paymentDescription' => 'Membayar hutang bank ke ' . $creditCat . ($taxModeInv === 'WAPU' ? ' (WAPU)' : ''),
                'poNumber' => $inv['purchase_order_number'] ?? '',
                'poItem' => $inv['order_item'] ?? '',
                'amount' => $amt,
                'outflowType' => 'BANK_LOAN_PAID',
                'creditCategory' => $creditCat,
                'paymentMethod' => 'Transfer bank',
                'status' => 'Hutang',
                'notes' => 'Generated automatically',
                'reason' => "Status update: Invoice {$invNum} changed to {$status}"
            ]);
            $creditEffect = $autoExpRes['credit_updated'] ?? null;
            $creditReversed = $autoExpRes['credit_reversed'] ?? null;

            echo json_encode([
                'success' => true,
                'po_synced' => $syncedPoStatus !== null,
                'synced_po_status' => $syncedPoStatus,
                'auto_expense' => $autoExpRes,
                'credit_updated' => $creditEffect,
                'credit_reversed' => $creditReversed,
                'message' => "Invoice {$invNum} (Item {$orderItem}) updated to \"{$status}\"."
            ]);
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
            ensureExpensesTable($pdo);
            ensureCreditTables($pdo);
            ensureAutoExpenseSchemaColumns($pdo);

            $poNum = trim((string)($input['poNumber'] ?? ''));
            $poItem = trim((string)($input['poItem'] ?? ''));
            $recId = !empty($input['id']) ? (int)$input['id'] : 0;
            if ($poNum === '' || $poItem === '') {
                echo json_encode(['success' => false, 'message' => 'PO Number and PO Item Number are required for Purchasing Data update.']);
                exit;
            }
            if ($recId > 0) {
                $find = $pdo->prepare("SELECT * FROM purchasing_data WHERE id = ? AND LOWER(TRIM(po_number)) = LOWER(?) AND LOWER(TRIM(order_item)) = LOWER(?) LIMIT 1");
                $find->execute([$recId, $poNum, $poItem]);
            } else {
                $find = $pdo->prepare("SELECT * FROM purchasing_data WHERE LOWER(TRIM(po_number)) = LOWER(?) AND LOWER(TRIM(order_item)) = LOWER(?) LIMIT 1");
                $find->execute([$poNum, $poItem]);
            }
            $row = $find->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                echo json_encode(['success' => false, 'message' => "No Purchasing Data record found for PO \"{$poNum}\" and PO Item \"{$poItem}\"."]);
                exit;
            }

            $prevPay = (float)($row['payment_amount'] ?? 0);
            $qtyRow = (float)($row['qty'] ?? 0);
            $unitPrRow = (float)($row['purchase_price'] ?? 0);
            $totPrRow = ((float)($row['total_price'] ?? 0) > 0)
                ? (float)$row['total_price']
                : (($qtyRow > 0 && $unitPrRow > 0) ? round($qtyRow * $unitPrRow, 2) : $unitPrRow);
            $ppnIdrRow = (float)($row['ppn_idr'] ?? 0);
            $totalFeeRow = (float)($row['total_fee'] ?? 0);
            $needPayRow = ((float)($row['total_cogs'] ?? 0) > 0) ? (float)$row['total_cogs'] : ($totPrRow + $ppnIdrRow + $totalFeeRow);

            $payMode = trim((string)($input['paymentMode'] ?? 'set'));
            $customNominal = isset($input['paymentAmount']) && $input['paymentAmount'] !== '' ? (float)$input['paymentAmount'] : null;

            $newPay = $prevPay;
            if ($payMode === 'dp50') {
                $newPay = $totPrRow * 0.5;
            } elseif ($payMode === 'full100') {
                $newPay = $needPayRow;
            } elseif ($payMode === 'add' && $customNominal !== null) {
                $newPay = $prevPay + $customNominal;
            } elseif (($payMode === 'replace' || $payMode === 'set') && $customNominal !== null) {
                $newPay = $customNominal;
            }

            $newTotalCogs = ($totPrRow > 0) ? round($totPrRow + $ppnIdrRow + $totalFeeRow, 2) : round($newPay + $totalFeeRow, 2);
            $dateFin = !empty($input['dateFinished']) ? normalizeSqlDate($input['dateFinished']) : ($row['date_finished'] ?: null);
            $actFin = !empty($input['actualFinished']) ? normalizeSqlDate($input['actualFinished']) : ($row['actual_finished'] ?: null);
            $aging = computeAgingDelivery($dateFin, $actFin);

            $hasTransferField = array_key_exists('alreadyTransferred', $input);
            $alreadyTransferred = $hasTransferField
                ? ($input['alreadyTransferred'] === true || $input['alreadyTransferred'] === 1 || in_array(strtolower(trim((string)$input['alreadyTransferred'])), ['1', 'true', 'yes', 'on'], true))
                : !empty($row['already_transferred']);
            $fundingSource = $alreadyTransferred
                ? normalizePurchasingFundingSource($input['fundingSource'] ?? ($row['funding_source'] ?? ''), $input['creditCategory'] ?? ($row['credit_category'] ?? ''))
                : '';
            $purCreditCat = ($alreadyTransferred && $fundingSource === 'DIRECT_LOAN')
                ? normalizeCreditCategory($input['creditCategory'] ?? ($row['credit_category'] ?? ''))
                : '';
            if ($alreadyTransferred && $fundingSource === 'DIRECT_LOAN' && $newTotalCogs > 0 && $purCreditCat === '') {
                echo json_encode(['success' => false, 'message' => 'Please select a Credit Facility (Plafond, SCF, or Rekening Koran) when Direct Loan funding is selected.']);
                exit;
            }

            $pdo->beginTransaction();
            try {
                $upd = $pdo->prepare("UPDATE purchasing_data SET payment_amount = ?, total_cogs = ?, date_finished = ?, actual_finished = ?, aging_delivery = ?, already_transferred = ?, credit_category = ?, funding_source = ? WHERE id = ?");
                $upd->execute([$newPay, $newTotalCogs, $dateFin, $actFin, $aging, $alreadyTransferred ? 1 : 0, $purCreditCat, $fundingSource, $row['id']]);

                $purOutflowType = ($fundingSource === 'DIRECT_LOAN' && $purCreditCat !== '') ? 'BANK_LOAN_USED' : 'REGULAR_EXPENSE';
                $descRow = trim((string)($row['description'] ?? ''));
                $purExpDesc = ($purOutflowType === 'BANK_LOAN_USED')
                    ? ('Memakai credit bank ke ' . $purCreditCat)
                    : ($descRow !== '' ? ('Pembelian Material (Cash Pool): ' . $descRow) : ('Pembelian Material (Cash Pool) PO ' . $poNum));
                $purExpDate = !empty($row['payment_date']) ? $row['payment_date'] : date('Y-m-d');
                if ($payMode === 'replace') {
                    $postAmount = max(0.0, $newPay);
                } elseif ($customNominal !== null && $newPay == 0.0) {
                    $postAmount = 0.0;
                } else {
                    $postAmount = ($newPay > 0) ? $newPay : $newTotalCogs;
                }

                $autoExpRes = syncAutoExpenseForSource($pdo, 'purchasing', (int)$row['id'], [
                    'shouldPost' => ($alreadyTransferred && $postAmount > 0),
                    'expenseDate' => $purExpDate,
                    'paymentDescription' => $purExpDesc,
                    'poNumber' => $poNum,
                    'poItem' => $poItem,
                    'amount' => $postAmount,
                    'outflowType' => $purOutflowType,
                    'creditCategory' => $purCreditCat,
                    'fundingSource' => $fundingSource,
                    'paymentMethod' => 'Transfer bank',
                    'status' => 'Pelunasan PO Supplier',
                    'notes' => 'Generated automatically',
                    'reason' => "Status Update ({$payMode}) Purchasing PO {$poNum} (Item {$poItem})"
                ]);
                $pdo->commit();
            } catch (\Throwable $qPurErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $qPurErr;
            }

            echo json_encode([
                'success' => true,
                'recordId' => (int)$row['id'],
                'prevPaymentAmount' => $prevPay,
                'newPaymentAmount' => $newPay,
                'totalCogs' => $newTotalCogs,
                'dateFinished' => $dateFin,
                'actualFinished' => $actFin,
                'agingDelivery' => $aging,
                'alreadyTransferred' => $alreadyTransferred ? 1 : 0,
                'fundingSource' => $fundingSource,
                'creditCategory' => $purCreditCat,
                'auto_expense' => $autoExpRes,
                'credit_updated' => $autoExpRes['credit_updated'] ?? null,
                'credit_reversed' => $autoExpRes['credit_reversed'] ?? null,
                'message' => "Purchasing Data for PO {$poNum} (Item {$poItem}) payment settled updated to Rp " . number_format($newPay, 0, ',', '.') . "."
            ]);
        } elseif ($type === 'investor') {
            ensureInvestorTable($pdo);
            $noSaham = trim((string)($input['noSahamRegister'] ?? ''));
            $status = trim((string)($input['statusPengembalian'] ?? ''));
            $recId = !empty($input['id']) ? (int)$input['id'] : 0;
            if ($noSaham === '' || $status === '') {
                echo json_encode(['success' => false, 'message' => 'No Saham/Register and new Status are required.']);
                exit;
            }
            if ($recId > 0) {
                $find = $pdo->prepare("SELECT * FROM investor WHERE id = ? AND LOWER(TRIM(no_saham_register)) = LOWER(?) LIMIT 1");
                $find->execute([$recId, $noSaham]);
            } else {
                $find = $pdo->prepare("SELECT * FROM investor WHERE LOWER(TRIM(no_saham_register)) = LOWER(?) LIMIT 1");
                $find->execute([$noSaham]);
            }
            $row = $find->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                echo json_encode(['success' => false, 'message' => "No Investor record found matching No Saham/Register \"{$noSaham}\"."]);
                exit;
            }
            $tglTf = !empty($input['tanggalTransfer']) ? normalizeSqlDate($input['tanggalTransfer']) : ($row['tanggal_transfer'] ?: null);
            $isExtend = (stripos($status, 'extend') !== false || stripos($status, 'diperpanjang') !== false);

            if ($isExtend) {
                $newNoSaham = trim((string)($input['newNoSahamRegister'] ?? ''));
                $newTglPelunasan = !empty($input['newTanggalPelunasan']) ? normalizeSqlDate($input['newTanggalPelunasan']) : null;
                if ($newNoSaham === '' || !$newTglPelunasan) {
                    echo json_encode(['success' => false, 'message' => 'New No Saham/Register and New Tanggal Pelunasan are required when extending an investor.']);
                    exit;
                }
                $pdo->beginTransaction();
                try {
                    $upd = $pdo->prepare("UPDATE investor SET status_pengembalian = ?, tanggal_transfer = ? WHERE id = ?");
                    $upd->execute([$status, $tglTf, $row['id']]);

                    $cloneStmt = $pdo->prepare("INSERT INTO investor (nama_investor, no_saham_register, invest_tanggal, nominal, share_profit, profit, total, untuk_modal, tanggal_pelunasan, tanggal_transfer, status_pengembalian, created_by)
                                                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'Belum Lunas', ?)");
                    $cloneStmt->execute([
                        $row['nama_investor'],
                        $newNoSaham,
                        $row['invest_tanggal'] ?: null,
                        (float)$row['nominal'],
                        (float)$row['share_profit'],
                        (float)$row['profit'],
                        (float)$row['total'],
                        $row['untuk_modal'] ?? '',
                        $newTglPelunasan,
                        $_SESSION['username'] ?? 'Hexille'
                    ]);
                    $clonedId = (int)$pdo->lastInsertId();
                    $pdo->commit();

                    echo json_encode([
                        'success' => true,
                        'extended' => true,
                        'recordId' => (int)$row['id'],
                        'newId' => $clonedId,
                        'newNoSahamRegister' => $newNoSaham,
                        'newTanggalPelunasan' => $newTglPelunasan,
                        'message' => "Investor ({$noSaham}) status updated to \"{$status}\" and cloned to new No Saham/Register \"{$newNoSaham}\" (Pelunasan: {$newTglPelunasan})."
                    ]);
                    exit;
                } catch (\Throwable $extErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $extErr;
                }
            } else {
                $upd = $pdo->prepare("UPDATE investor SET status_pengembalian = ?, tanggal_transfer = ? WHERE id = ?");
                $upd->execute([$status, $tglTf, $row['id']]);
                echo json_encode(['success' => true, 'recordId' => (int)$row['id'], 'message' => "Investor ({$noSaham}) status updated to \"{$status}\"."]);
            }
        } else {
            echo json_encode(['success' => false, 'message' => 'Unsupported status update type.']);
        }
    } catch (\Throwable $e) {
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode(['success' => false, 'message' => $friendly['message'], 'reasons' => $friendly['reasons'], 'tip' => $friendly['tip']]);
    }
    exit;
}

// --- 6. DELETE RECORD ---
if ($action === 'delete') {
    $input = json_decode(file_get_contents('php://input'), true);
    $recId = !empty($input['id']) ? (int)$input['id'] : 0;
    if (!$recId) {
        echo json_encode(['success' => false, 'message' => 'Missing record ID to delete.']);
        exit;
    }
    try {
        $creditReversed = deleteRecordWithCreditReversal($pdo, $type, $recId);
        echo json_encode([
            'success' => true,
            'credit_reversed' => $creditReversed
        ]);
    } catch (\Throwable $e) {
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode([
            'success' => false,
            'message' => $friendly['message'],
            'reasons' => $friendly['reasons'],
            'tip' => $friendly['tip']
        ]);
    }
    exit;
}

// --- 7. PO REPORT (COGS & EXPENSES PER PO - ITEM) ---
if ($action === 'po_report') {
    try {
        ensurePurchaseOrdersAribaColumn($pdo);
        ensurePurchasingTable($pdo);
        ensureExpensesTable($pdo);
        ensurePoReportTable($pdo);

        $poRows = $pdo->query("SELECT po_number, po_item_number, po_date, customer, customer_part_number, part_number, description, quantity, unit, subtotal, status FROM purchase_orders ORDER BY po_number DESC, po_item_number ASC")->fetchAll(PDO::FETCH_ASSOC);
        $purRows = $pdo->query("SELECT po_number, order_item, material_number, part_number, description, qty, purchase_price, total_price, payment_amount, COALESCE(total_fee_user1, subtotal_fee, 0) AS total_fee_user1, COALESCE(total_fee_user2, 0) AS total_fee_user2, packing_fee, delivery_fee, official_meeting_fee, total_fee, total_cogs FROM purchasing_data")->fetchAll(PDO::FETCH_ASSOC);
        $expRows = $pdo->query("SELECT po_number, po_item, amount, status FROM expenses WHERE COALESCE(TRIM(po_number), '') != ''")->fetchAll(PDO::FETCH_ASSOC);
        $adjRows = $pdo->query("SELECT po_number, order_item, raw_material_manual, bank_interest_pct, notes FROM po_report_adjustments")->fetchAll(PDO::FETCH_ASSOC);

        $itemsMap = [];
        $makeKey = function($po, $item) {
            return strtolower(trim((string)$po)) . '||' . strtolower(trim((string)$item));
        };

        foreach ($poRows as $p) {
            $k = $makeKey($p['po_number'] ?? '', $p['po_item_number'] ?? '');
            if (!isset($itemsMap[$k])) {
                $itemsMap[$k] = [
                    'poNumber' => trim((string)($p['po_number'] ?? '')),
                    'orderItem' => trim((string)($p['po_item_number'] ?? '')),
                    'materialNumber' => trim((string)($p['customer_part_number'] ?? '')),
                    'partNumber' => trim((string)($p['part_number'] ?? '')),
                    'description' => trim((string)($p['description'] ?? '')),
                    'qty' => (float)($p['quantity'] ?? 0),
                    'unit' => trim((string)($p['unit'] ?? 'EA')),
                    'poDate' => $p['po_date'] ?? null,
                    'customer' => trim((string)($p['customer'] ?? '')),
                    'poStatus' => trim((string)($p['status'] ?? '')),
                    'sellAmount' => 0.0,
                    'purchaseAmount' => 0.0,
                    'totalFeeUser1' => 0.0,
                    'totalFeeUser2' => 0.0,
                    'packingFee' => 0.0,
                    'deliveryFee' => 0.0,
                    'officialMeetingFee' => 0.0,
                    'totalFee' => 0.0,
                    'rawMaterialExpense' => 0.0,
                    'rawMaterialManual' => null,
                    'shareProfit' => 0.0,
                    'operationalExpenses' => 0.0,
                    'bankInterestPct' => 0.0,
                    'notes' => ''
                ];
            }
            $itemsMap[$k]['sellAmount'] += (float)($p['subtotal'] ?? 0);
        }

        foreach ($purRows as $pur) {
            $k = $makeKey($pur['po_number'] ?? '', $pur['order_item'] ?? '');
            if (!isset($itemsMap[$k])) {
                $itemsMap[$k] = [
                    'poNumber' => trim((string)($pur['po_number'] ?? '')),
                    'orderItem' => trim((string)($pur['order_item'] ?? '')),
                    'materialNumber' => trim((string)($pur['material_number'] ?? '')),
                    'partNumber' => trim((string)($pur['part_number'] ?? '')),
                    'description' => trim((string)($pur['description'] ?? '')),
                    'qty' => (float)($pur['qty'] ?? 0),
                    'unit' => 'EA',
                    'poDate' => null,
                    'customer' => '',
                    'poStatus' => '',
                    'sellAmount' => 0.0,
                    'purchaseAmount' => 0.0,
                    'totalFeeUser1' => 0.0,
                    'totalFeeUser2' => 0.0,
                    'packingFee' => 0.0,
                    'deliveryFee' => 0.0,
                    'officialMeetingFee' => 0.0,
                    'totalFee' => 0.0,
                    'rawMaterialExpense' => 0.0,
                    'rawMaterialManual' => null,
                    'shareProfit' => 0.0,
                    'operationalExpenses' => 0.0,
                    'bankInterestPct' => 0.0,
                    'notes' => ''
                ];
            } else {
                if (($itemsMap[$k]['materialNumber'] === '' || strtolower($itemsMap[$k]['materialNumber']) === 'tbd') && !empty($pur['material_number'])) {
                    $itemsMap[$k]['materialNumber'] = trim((string)$pur['material_number']);
                }
                if (($itemsMap[$k]['partNumber'] === '' || strtolower($itemsMap[$k]['partNumber']) === 'tbd') && !empty($pur['part_number'])) {
                    $itemsMap[$k]['partNumber'] = trim((string)$pur['part_number']);
                }
            }
            $rowPurTotalPrice = ((float)($pur['total_price'] ?? 0) > 0)
                ? (float)$pur['total_price']
                : (((float)($pur['qty'] ?? 0) > 0 && (float)($pur['purchase_price'] ?? 0) > 0)
                    ? round((float)$pur['purchase_price'] * (float)$pur['qty'], 2)
                    : (float)($pur['purchase_price'] ?? 0));
            $itemsMap[$k]['purchaseAmount'] += $rowPurTotalPrice;
            $itemsMap[$k]['totalFeeUser1'] += (float)($pur['total_fee_user1'] ?? 0);
            $itemsMap[$k]['totalFeeUser2'] += (float)($pur['total_fee_user2'] ?? 0);
            $itemsMap[$k]['packingFee'] += (float)($pur['packing_fee'] ?? 0);
            $itemsMap[$k]['deliveryFee'] += (float)($pur['delivery_fee'] ?? 0);
            $itemsMap[$k]['officialMeetingFee'] += (float)($pur['official_meeting_fee'] ?? 0);
            $itemsMap[$k]['totalFee'] += (float)($pur['total_fee'] ?? 0);
        }

        foreach ($expRows as $exp) {
            $expPo = strtolower(trim((string)($exp['po_number'] ?? '')));
            $expIt = strtolower(trim((string)($exp['po_item'] ?? '')));
            $amt = (float)($exp['amount'] ?? 0);
            $st = strtolower(trim((string)($exp['status'] ?? '')));
            if (!in_array($st, ['pembelian material', 'hutang', 'operasional', 'operational'], true)) {
                continue;
            }
            $field = ($st === 'pembelian material') ? 'rawMaterialExpense' : ($st === 'hutang' ? 'shareProfit' : 'operationalExpenses');

            $k = $expPo . '||' . $expIt;
            if (isset($itemsMap[$k])) {
                $itemsMap[$k][$field] += $amt;
                continue;
            }
            // If expense omitted PO Item, allocate cleanly across matching PO items by Sell Amount weight
            if ($expIt === '' && $expPo !== '') {
                $matchingKeys = [];
                $totSellForPo = 0.0;
                foreach ($itemsMap as $mk => $mv) {
                    if (strtolower(trim((string)$mv['poNumber'])) === $expPo) {
                        $matchingKeys[] = $mk;
                        $totSellForPo += max(0.0, (float)$mv['sellAmount']);
                    }
                }
                $mc = count($matchingKeys);
                if ($mc === 1) {
                    $itemsMap[$matchingKeys[0]][$field] += $amt;
                } elseif ($mc > 1) {
                    foreach ($matchingKeys as $mk) {
                        $weight = ($totSellForPo > 0) ? (max(0.0, (float)$itemsMap[$mk]['sellAmount']) / $totSellForPo) : (1.0 / $mc);
                        $itemsMap[$mk][$field] += ($amt * $weight);
                    }
                }
            }
        }

        foreach ($adjRows as $adj) {
            $k = $makeKey($adj['po_number'] ?? '', $adj['order_item'] ?? '');
            if (!isset($itemsMap[$k])) continue;
            $itemsMap[$k]['rawMaterialManual'] = ($adj['raw_material_manual'] !== null) ? (float)$adj['raw_material_manual'] : null;
            $itemsMap[$k]['bankInterestPct'] = (float)($adj['bank_interest_pct'] ?? 0);
            $itemsMap[$k]['notes'] = trim((string)($adj['notes'] ?? ''));
        }

        $reportRows = [];
        $summary = [
            'totalSellAmount' => 0.0,
            'totalPurchaseAmount' => 0.0,
            'totalRawMaterial' => 0.0,
            'totalShareProfit' => 0.0,
            'totalOperationalExpenses' => 0.0,
            'totalBankInterestIdr' => 0.0,
            'totalAllCogs' => 0.0,
            'totalNetProfit' => 0.0
        ];

        foreach ($itemsMap as $item) {
            $rawMatComp = ($item['rawMaterialManual'] !== null) ? (float)$item['rawMaterialManual'] : (float)$item['rawMaterialExpense'];
            $rawMatSource = ($item['rawMaterialManual'] !== null) ? 'manual' : 'expenses';
            $outflowOps = (float)$item['operationalExpenses'];
            $feeCogsAdd = (float)$item['totalFeeUser1'] + (float)$item['totalFeeUser2'] + (float)$item['packingFee'] + (float)$item['deliveryFee'];
            $opsTotal = $outflowOps + $feeCogsAdd;
            $bankIntIdr = round((float)$item['purchaseAmount'] * ((float)$item['bankInterestPct'] / 100.0), 2);
            $totalCogsComp = (float)$item['purchaseAmount'] + $rawMatComp + (float)$item['shareProfit'] + $opsTotal + $bankIntIdr;
            $netProfit = (float)$item['sellAmount'] - $totalCogsComp;

            $item['outflowOperational'] = $outflowOps;
            $item['operationalExpenses'] = $opsTotal;
            $item['rawMaterialComponent'] = $rawMatComp;
            $item['rawMaterialSource'] = $rawMatSource;
            $item['bankInterestIdr'] = $bankIntIdr;
            $item['totalCogsComponent'] = $totalCogsComp;
            $item['netProfit'] = $netProfit;
            $item['netMarginPct'] = ((float)$item['sellAmount'] > 0) ? round(($netProfit / (float)$item['sellAmount']) * 100, 2) : 0.0;
            $item['profitStatus'] = ($netProfit > 0.005) ? 'Profit' : (($netProfit < -0.005) ? 'Loss' : 'Break-Even');
            $reportRows[] = $item;

            $summary['totalSellAmount'] += (float)$item['sellAmount'];
            $summary['totalPurchaseAmount'] += (float)$item['purchaseAmount'];
            $summary['totalRawMaterial'] += $rawMatComp;
            $summary['totalShareProfit'] += (float)$item['shareProfit'];
            $summary['totalOperationalExpenses'] += $opsTotal;
            $summary['totalBankInterestIdr'] += $bankIntIdr;
            $summary['totalAllCogs'] += $totalCogsComp;
            $summary['totalNetProfit'] += $netProfit;
        }

        echo json_encode([
            'success' => true,
            'data' => $reportRows,
            'summary' => $summary
        ]);
    } catch (\Throwable $e) {
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode(['success' => false, 'message' => $friendly['message'], 'reasons' => $friendly['reasons']]);
    }
    exit;
}

if ($action === 'save_po_report') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!$input) {
        echo json_encode(['success' => false, 'message' => 'No data received.']);
        exit;
    }
    try {
        ensurePoReportTable($pdo);
        $poNum = trim((string)($input['poNumber'] ?? ''));
        $ordItem = trim((string)($input['orderItem'] ?? ''));
        if ($poNum === '') {
            echo json_encode(['success' => false, 'message' => 'PO Number is required.']);
            exit;
        }
        $rawMatManual = (isset($input['rawMaterialManual']) && $input['rawMaterialManual'] !== '' && $input['rawMaterialManual'] !== null)
            ? (float)$input['rawMaterialManual']
            : null;
        $bankIntPct = (float)($input['bankInterestPct'] ?? 0);
        $notes = trim((string)($input['notes'] ?? ''));
        $user = $_SESSION['username'] ?? 'Hexille';

        $find = $pdo->prepare("SELECT id FROM po_report_adjustments WHERE LOWER(TRIM(po_number)) = LOWER(?) AND LOWER(TRIM(order_item)) = LOWER(?) LIMIT 1");
        $find->execute([$poNum, $ordItem]);
        $existingId = $find->fetchColumn();

        if ($existingId) {
            $upd = $pdo->prepare("UPDATE po_report_adjustments SET raw_material_manual = ?, bank_interest_pct = ?, notes = ?, updated_by = ? WHERE id = ?");
            $upd->execute([$rawMatManual, $bankIntPct, $notes, $user, (int)$existingId]);
        } else {
            $ins = $pdo->prepare("INSERT INTO po_report_adjustments (po_number, order_item, raw_material_manual, bank_interest_pct, notes, updated_by) VALUES (?, ?, ?, ?, ?, ?)");
            $ins->execute([$poNum, $ordItem, $rawMatManual, $bankIntPct, $notes, $user]);
        }
        echo json_encode(['success' => true, 'message' => "Saved report adjustments for PO {$poNum}" . ($ordItem !== '' ? " (Item {$ordItem})" : '') . "."]);
    } catch (\Throwable $e) {
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode(['success' => false, 'message' => $friendly['message'], 'reasons' => $friendly['reasons']]);
    }
    exit;
}

// --- 8. RESET ID SEQUENCE (EXPENSES / INFLOW CASH) ---
if ($action === 'reset_id') {
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $targetType = trim((string)($input['type'] ?? $type));
    if (!in_array($targetType, ['expenses', 'inflow'], true)) {
        echo json_encode(['success' => false, 'message' => 'Reset ID is only supported for Outflow Cash (expenses) and Inflow Cash (inflow).']);
        exit;
    }

    try {
        ensureCreditTables($pdo);
        ensureProofTableForRecords($pdo);
        if ($targetType === 'expenses') {
            ensureExpensesTable($pdo);
            $table = 'expenses';
            $sourceType = 'expenses';
            $proofType = 'expenses';
        } else {
            ensureInflowCashTable($pdo);
            $table = 'inflow_cash';
            $sourceType = 'inflow';
            $proofType = '';
        }

        $pdo->beginTransaction();
        $ids = array_map('intval', $pdo->query("SELECT id FROM {$table} ORDER BY id ASC")->fetchAll(PDO::FETCH_COLUMN));
        $count = count($ids);
        if ($count > 0) {
            $maxId = max($ids);
            $offset = $maxId + 100000;
            $updRow = $pdo->prepare("UPDATE {$table} SET id = ? WHERE id = ?");
            $updCtx = $pdo->prepare("UPDATE credit_transactions SET source_id = ? WHERE source_type = ? AND source_id = ?");
            $updProof = ($proofType !== '') ? $pdo->prepare("UPDATE proof_of_transfers SET record_id = ? WHERE record_type = ? AND record_id = ?") : null;

            foreach ($ids as $oldId) {
                $tmpId = $oldId + $offset;
                $updRow->execute([$tmpId, $oldId]);
                $updCtx->execute([$tmpId, $sourceType, $oldId]);
                if ($updProof) $updProof->execute([$tmpId, $proofType, $oldId]);
            }
            $seq = 1;
            foreach ($ids as $oldId) {
                $tmpId = $oldId + $offset;
                $updRow->execute([$seq, $tmpId]);
                $updCtx->execute([$seq, $sourceType, $tmpId]);
                if ($updProof) $updProof->execute([$seq, $proofType, $tmpId]);
                $seq++;
            }
        }
        $pdo->commit();

        $nextAi = $count + 1;
        try {
            $pdo->exec("ALTER TABLE {$table} AUTO_INCREMENT = {$nextAi}");
        } catch (\Throwable $ddlErr) {
            try {
                $pdo->exec("DELETE FROM sqlite_sequence WHERE name = '{$table}'");
                if ($count > 0) {
                    $pdo->exec("INSERT INTO sqlite_sequence (name, seq) VALUES ('{$table}', {$count})");
                }
            } catch (\Throwable $sqErr) {}
        }

        echo json_encode([
            'success' => true,
            'count' => $count,
            'nextId' => $nextAi,
            'message' => ($count > 0 ? "Re-sequenced {$count} IDs (1 to {$count}). Next ID will be {$nextAi}." : "ID counter reset to start from 1.")
        ]);
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode(['success' => false, 'message' => $friendly['message'], 'reasons' => $friendly['reasons']]);
    }
    exit;
}

// --- 9. DELETE ALL RECORDS / RESET CREDIT DATA (TYPED CONFIRMATION REQUIRED) ---
if ($action === 'delete_all') {
    $input = json_decode(file_get_contents('php://input'), true) ?: [];
    $targetType = trim((string)($input['type'] ?? $type));
    $confirmation = trim((string)($input['confirmation'] ?? ''));

    if ($confirmation !== "i'm sure want to reset this data") {
        echo json_encode([
            'success' => false,
            'message' => "Confirmation text did not match. Please type exactly: i'm sure want to reset this data"
        ]);
        exit;
    }

    if (!in_array($targetType, ['po', 'invoice', 'purchasing', 'investor', 'expenses', 'inflow', 'credit'], true)) {
        echo json_encode(['success' => false, 'message' => 'Invalid tab type for Delete All / Reset.']);
        exit;
    }

    try {
        ensureCreditTables($pdo);
        ensureAutoExpenseSchemaColumns($pdo);
        ensureProofTableForRecords($pdo);
        ensureEndingBalanceAdjustmentsTable($pdo);
        ensurePurchasingTable($pdo);
        ensureInvestorTable($pdo);
        ensureExpensesTable($pdo);
        ensureInflowCashTable($pdo);

        $user = $_SESSION['username'] ?? 'Hexille';
        $resetTableAi = '';

        $pdo->beginTransaction();
        if ($targetType === 'po') {
            $pdo->exec("DELETE FROM purchase_orders");
            $resetTableAi = 'purchase_orders';
            $msg = 'All Purchase Orders data have been permanently deleted.';
        } elseif ($targetType === 'invoice') {
            $linkedExpIds = $pdo->query("SELECT id FROM expenses WHERE source_type = 'invoice'")->fetchAll(PDO::FETCH_COLUMN);
            foreach ($linkedExpIds as $eid) {
                reverseSourceCreditTransactions($pdo, 'expenses', (int)$eid, 'Reset all Invoices');
            }
            $pdo->exec("DELETE FROM expenses WHERE source_type = 'invoice'");
            $pdo->exec("DELETE FROM credit_transactions WHERE source_type = 'invoice'");
            $pdo->exec("DELETE FROM invoices");
            $resetTableAi = 'invoices';
            $msg = 'All Invoices data (and their linked auto-generated credit entries) have been permanently deleted.';
        } elseif ($targetType === 'purchasing') {
            $linkedExpIds = $pdo->query("SELECT id FROM expenses WHERE source_type = 'purchasing'")->fetchAll(PDO::FETCH_COLUMN);
            foreach ($linkedExpIds as $eid) {
                reverseSourceCreditTransactions($pdo, 'expenses', (int)$eid, 'Reset all Purchasing Data');
            }
            $pdo->exec("DELETE FROM expenses WHERE source_type = 'purchasing'");
            $pdo->exec("DELETE FROM credit_transactions WHERE source_type = 'purchasing'");
            if (function_exists('deleteAllProofsForType')) {
                deleteAllProofsForType($pdo, 'purchasing');
            } else {
                $pdo->exec("DELETE FROM proof_of_transfers WHERE record_type = 'purchasing'");
            }
            $pdo->exec("DELETE FROM purchasing_data");
            $resetTableAi = 'purchasing_data';
            $msg = 'All Purchasing Data (and linked auto-generated expenses/proofs) have been permanently deleted.';
        } elseif ($targetType === 'investor') {
            if (function_exists('deleteAllProofsForType')) {
                deleteAllProofsForType($pdo, 'investor');
            } else {
                $pdo->exec("DELETE FROM proof_of_transfers WHERE record_type = 'investor'");
            }
            $pdo->exec("DELETE FROM investor");
            $resetTableAi = 'investor';
            $msg = 'All Investor records have been permanently deleted.';
        } elseif ($targetType === 'expenses') {
            $expIds = $pdo->query("SELECT id FROM expenses")->fetchAll(PDO::FETCH_COLUMN);
            foreach ($expIds as $eid) {
                reverseSourceCreditTransactions($pdo, 'expenses', (int)$eid, 'Reset all Outflow Cash');
            }
            if (function_exists('deleteAllProofsForType')) {
                deleteAllProofsForType($pdo, 'expenses');
            } else {
                $pdo->exec("DELETE FROM proof_of_transfers WHERE record_type = 'expenses'");
            }
            $pdo->exec("DELETE FROM expenses");
            $resetTableAi = 'expenses';
            $msg = 'All Outflow Cash records (and their credit transactions) have been permanently deleted.';
        } elseif ($targetType === 'inflow') {
            $infIds = $pdo->query("SELECT id FROM inflow_cash")->fetchAll(PDO::FETCH_COLUMN);
            foreach ($infIds as $iid) {
                reverseSourceCreditTransactions($pdo, 'inflow', (int)$iid, 'Reset all Inflow Cash');
            }
            if (function_exists('deleteAllProofsForType')) {
                deleteAllProofsForType($pdo, 'inflow');
            } else {
                $pdo->exec("DELETE FROM proof_of_transfers WHERE record_type = 'inflow'");
            }
            $pdo->exec("DELETE FROM inflow_cash");
            $resetTableAi = 'inflow_cash';
            $msg = 'All Inflow Cash records (and their credit drawdowns) have been permanently deleted.';
        } else {
            // credit reset
            $updCred = $pdo->prepare("UPDATE company_credits SET used_balance = 0.00, updated_by = ?");
            $updCred->execute([$user]);
            $pdo->exec("DELETE FROM credit_transactions");
            $updAdj = $pdo->prepare("UPDATE ending_balance_adjustments SET adjustment_amount = 0.00, notes = 'Reset via Reset Credit Data', updated_by = ?");
            $updAdj->execute([$user]);
            $msg = 'All Credit Status balances, transaction history, and Ending Balance reconciliation adjustments have been reset.';
        }
        $pdo->commit();

        if ($resetTableAi !== '') {
            try {
                $pdo->exec("ALTER TABLE {$resetTableAi} AUTO_INCREMENT = 1");
            } catch (\Throwable $ddlErr) {
                try {
                    $pdo->exec("DELETE FROM sqlite_sequence WHERE name = '{$resetTableAi}'");
                } catch (\Throwable $sqErr) {}
            }
        }

        echo json_encode(['success' => true, 'message' => $msg]);
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        $friendly = translateDbErrorToFriendly($e->getMessage());
        echo json_encode(['success' => false, 'message' => $friendly['message'], 'reasons' => $friendly['reasons']]);
    }
    exit;
}
?>