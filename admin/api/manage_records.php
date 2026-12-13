<?php
session_start();
header('Content-Type: application/json');
require 'db_connect.php';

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
    $pdo->exec("CREATE TABLE IF NOT EXISTS purchasing_data (
        id INT AUTO_INCREMENT PRIMARY KEY,
        po_number VARCHAR(100) DEFAULT '',
        order_item VARCHAR(50) DEFAULT '',
        material_number VARCHAR(150) DEFAULT '',
        part_number VARCHAR(150) DEFAULT '',
        description TEXT,
        qty DECIMAL(15,2) DEFAULT 0,
        lead_time VARCHAR(50) DEFAULT '',
        uot VARCHAR(50) DEFAULT '',
        purchase_price DECIMAL(18,2) DEFAULT 0,
        payment_amount DECIMAL(18,2) DEFAULT 0,
        manufacture VARCHAR(150) DEFAULT '',
        account VARCHAR(150) DEFAULT '',
        delivered_to VARCHAR(255) DEFAULT '',
        date_finished DATE NULL,
        actual_finished DATE NULL,
        aging_delivery INT NULL,
        fee_per_ea DECIMAL(18,2) DEFAULT 0,
        subtotal_fee DECIMAL(18,2) DEFAULT 0,
        packing_fee DECIMAL(18,2) DEFAULT 0,
        delivery_fee DECIMAL(18,2) DEFAULT 0,
        payment_fee_date DATE NULL,
        total_fee DECIMAL(18,2) DEFAULT 0,
        created_by VARCHAR(100) DEFAULT 'Hexille',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function normalizeSqlDate($val) {
    if (!$val) return null;
    if (is_numeric($val)) {
        $unixTime = ($val - 25569) * 86400;
        return gmdate("Y-m-d", $unixTime);
    }
    $clean = trim((string)$val);
    if ($clean === '') return null;
    if (preg_match('/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/', $clean, $m)) {
        return "{$m[3]}-" . str_pad($m[2], 2, '0', STR_PAD_LEFT) . "-" . str_pad($m[1], 2, '0', STR_PAD_LEFT);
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

// --- 1. DASHBOARD ANALYTICS ---
if ($action === 'analytics') {
    try {
        $poTotals = $pdo->query("SELECT 
            COALESCE(SUM(subtotal), 0) AS total_value,
            COUNT(CASE WHEN status IN ('New', 'Received', 'Confirmed', 'Draft', 'Pending Approval') THEN 1 END) AS pending_count
            FROM purchase_orders")->fetch();

        $invTotals = $pdo->query("SELECT 
            COALESCE(SUM(total), 0) AS total_value,
            COUNT(CASE WHEN status IN ('Invoiced', 'Unpaid', 'Overdue') THEN 1 END) AS unpaid_count
            FROM invoices")->fetch();

        $recentSql = "(SELECT 'Purchase Order' AS type, po_number AS docNum, po_date AS date, status, subtotal AS amount, created_at FROM purchase_orders)
                      UNION ALL
                      (SELECT 'Invoice' AS type, invoice_number AS docNum, invoice_date AS date, status, total AS amount, created_at FROM invoices)
                      ORDER BY created_at DESC LIMIT 5";
        $recent = $pdo->query($recentSql)->fetchAll();

        $purSummary = ['due_soon_count' => 0, 'overdue_count' => 0, 'total_count' => 0];
        $purAlerts = [];
        try {
            ensurePurchasingTable($pdo);

            $purSummary = $pdo->query("SELECT
                COUNT(CASE WHEN actual_finished IS NULL AND date_finished IS NOT NULL AND DATEDIFF(date_finished, CURDATE()) BETWEEN 0 AND 3 THEN 1 END) AS due_soon_count,
                COUNT(CASE WHEN actual_finished IS NULL AND date_finished IS NOT NULL AND DATEDIFF(date_finished, CURDATE()) < 0 THEN 1 END) AS overdue_count,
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
                payment_amount AS paymentAmount,
                date_finished AS dateFinished,
                actual_finished AS actualFinished,
                DATEDIFF(date_finished, CURDATE()) AS daysRemaining
                FROM purchasing_data
                WHERE actual_finished IS NULL
                  AND date_finished IS NOT NULL
                  AND DATEDIFF(date_finished, CURDATE()) <= 3
                ORDER BY
                  DATEDIFF(date_finished, CURDATE()) ASC,
                  created_at DESC
                LIMIT 25")->fetchAll();
        } catch (\Throwable $purErr) {
            // Do not block core PO/Invoice dashboard metrics if purchasing_data table is missing or restricted
        }

        echo json_encode([
            'success' => true,
            'po_value' => (float)$poTotals['total_value'],
            'po_pending' => (int)$poTotals['pending_count'],
            'inv_value' => (float)$invTotals['total_value'],
            'inv_unpaid' => (int)$invTotals['unpaid_count'],
            'recent' => $recent,
            'purchasing_summary' => [
                'due_soon' => (int)($purSummary['due_soon_count'] ?? 0),
                'overdue' => (int)($purSummary['overdue_count'] ?? 0),
                'total' => (int)($purSummary['total_count'] ?? 0)
            ],
            'purchasing_alerts' => $purAlerts
        ]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- 2. FETCH LIST ---
if ($action === 'list') {
    try {
        if ($type === 'po') {
            $stmt = $pdo->query("SELECT id, po_number AS poNumber, po_item_number AS poItemNumber, po_date AS poDate, customer, company_code AS companyCode, purchase_organization AS purchaseOrganization, purchase_group AS purchaseGroup, requisitioner_address AS requisitionerAddress, part_number AS partNumber, customer_part_number AS customerPartNumber, description, category, manufactures, cti_quotation AS ctiQuotation, delivery_term AS deliveryTerm, transport_term AS transportTerm, transport_term_description AS transportTermDescription, transport_location AS transportLocation, need_by AS needBy, payment_term AS paymentTerm, quantity, unit, unit_price AS unitPrice, subtotal, status, created_at AS createdAt FROM purchase_orders ORDER BY created_at DESC");
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
            $stmt = $pdo->query("SELECT id, po_number AS poNumber, order_item AS orderItem, material_number AS materialNumber, part_number AS partNumber, description, qty, lead_time AS leadTime, uot, purchase_price AS purchasePrice, payment_amount AS paymentAmount, manufacture, account, delivered_to AS deliveredTo, date_finished AS dateFinished, actual_finished AS actualFinished, aging_delivery AS agingDelivery, fee_per_ea AS feePerEa, subtotal_fee AS subtotalFee, packing_fee AS packingFee, delivery_fee AS deliveryFee, payment_fee_date AS paymentFeeDate, total_fee AS totalFee, created_at AS createdAt FROM purchasing_data ORDER BY created_at DESC");
        } else {
            $stmt = $pdo->query("SELECT id, invoice_number AS invoiceNumber, purchase_order_number AS purchaseOrderNumber, item_number AS itemNumber, order_item AS orderItem, invoice_date AS invoiceDate, due_date AS dueDate, bill_to AS billTo, payment_terms AS paymentTerms, schedule_payment_45 AS schedulePayment45, schedule_payment_60 AS schedulePayment60, days_past_due AS daysPastDue, part_no AS partNo, material_number AS materialNumber, description, qty, unit, unit_price AS unitPrice, subtotal, tax_category AS taxCategory, tax_description AS taxDescription, tax_rate AS taxRate, tax_amount AS taxAmount, taxable_amount AS taxableAmount, total, status, created_at AS createdAt FROM invoices ORDER BY created_at DESC");
        }
        echo json_encode(['success' => true, 'data' => $stmt->fetchAll()]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- 3. SAVE / UPDATE SINGLE RECORD ---
if ($action === 'save') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!$input) { echo json_encode(['success' => false, 'message' => 'No data received']); exit; }

    try {
        if ($type === 'po') {
            $params = [
                ':poNumber' => $input['poNumber'] ?? '',
                ':poItemNumber' => $input['poItemNumber'] ?? '10',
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
                ':paymentTerm' => $input['paymentTerm'] ?? '',
                ':quantity' => (float)($input['quantity'] ?? 0),
                ':unit' => $input['unit'] ?? 'EA',
                ':unitPrice' => (float)($input['unitPrice'] ?? 0),
                ':subtotal' => (float)($input['subtotal'] ?? 0),
                ':status' => $input['status'] ?? 'New'
            ];
            if (!empty($input['id'])) {
                $sql = "UPDATE purchase_orders SET po_number=:poNumber, po_item_number=:poItemNumber, po_date=:poDate, customer=:customer, company_code=:companyCode, purchase_organization=:purchaseOrganization, purchase_group=:purchaseGroup, requisitioner_address=:requisitionerAddress, part_number=:partNumber, customer_part_number=:customerPartNumber, description=:description, category=:category, manufactures=:manufactures, cti_quotation=:ctiQuotation, delivery_term=:deliveryTerm, transport_term=:transportTerm, transport_term_description=:transportTermDescription, transport_location=:transportLocation, need_by=:needBy, payment_term=:paymentTerm, quantity=:quantity, unit=:unit, unit_price=:unitPrice, subtotal=:subtotal, status=:status WHERE id=:id";
                $params[':id'] = (int)$input['id'];
            } else {
                $sql = "INSERT INTO purchase_orders (po_number, po_item_number, po_date, customer, company_code, purchase_organization, purchase_group, requisitioner_address, part_number, customer_part_number, description, category, manufactures, cti_quotation, delivery_term, transport_term, transport_term_description, transport_location, need_by, payment_term, quantity, unit, unit_price, subtotal, status, created_by)
                        VALUES (:poNumber, :poItemNumber, :poDate, :customer, :companyCode, :purchaseOrganization, :purchaseGroup, :requisitionerAddress, :partNumber, :customerPartNumber, :description, :category, :manufactures, :ctiQuotation, :deliveryTerm, :transportTerm, :transportTermDescription, :transportLocation, :needBy, :paymentTerm, :quantity, :unit, :unitPrice, :subtotal, :status, :createdBy)
                        ON DUPLICATE KEY UPDATE customer=VALUES(customer), description=VALUES(description), quantity=VALUES(quantity), unit_price=VALUES(unit_price), subtotal=VALUES(subtotal), status=VALUES(status)";
                $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
            }
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
            $qty = (float)($input['qty'] ?? 0);
            $feePerEa = (float)($input['feePerEa'] ?? 0);
            $packingFee = (float)($input['packingFee'] ?? 0);
            $deliveryFee = (float)($input['deliveryFee'] ?? 0);
            $subtotalFee = isset($input['subtotalFee']) && $input['subtotalFee'] !== '' ? (float)$input['subtotalFee'] : ($feePerEa * $qty);
            if ($feePerEa > 0 && $qty > 0) $subtotalFee = $feePerEa * $qty;
            $totalFee = $subtotalFee + $packingFee + $deliveryFee;

            $dateFin = normalizeSqlDate($input['dateFinished'] ?? null);
            $actualFin = normalizeSqlDate($input['actualFinished'] ?? null);
            $payFeeDate = normalizeSqlDate($input['paymentFeeDate'] ?? null);
            $aging = computeAgingDelivery($dateFin, $actualFin);

            $params = [
                ':poNumber' => $input['poNumber'] ?? '',
                ':orderItem' => $input['orderItem'] ?? '',
                ':materialNumber' => $input['materialNumber'] ?? '',
                ':partNumber' => $input['partNumber'] ?? '',
                ':description' => $input['description'] ?? '',
                ':qty' => $qty,
                ':leadTime' => $input['leadTime'] ?? '',
                ':uot' => $input['uot'] ?? '',
                ':purchasePrice' => (float)($input['purchasePrice'] ?? 0),
                ':paymentAmount' => (float)($input['paymentAmount'] ?? 0),
                ':manufacture' => $input['manufacture'] ?? '',
                ':account' => $input['account'] ?? '',
                ':deliveredTo' => $input['deliveredTo'] ?? '',
                ':dateFinished' => $dateFin,
                ':actualFinished' => $actualFin,
                ':agingDelivery' => $aging,
                ':feePerEa' => $feePerEa,
                ':subtotalFee' => $subtotalFee,
                ':packingFee' => $packingFee,
                ':deliveryFee' => $deliveryFee,
                ':paymentFeeDate' => $payFeeDate,
                ':totalFee' => $totalFee
            ];

            if (!empty($input['id'])) {
                $sql = "UPDATE purchasing_data SET po_number=:poNumber, order_item=:orderItem, material_number=:materialNumber, part_number=:partNumber, description=:description, qty=:qty, lead_time=:leadTime, uot=:uot, purchase_price=:purchasePrice, payment_amount=:paymentAmount, manufacture=:manufacture, account=:account, delivered_to=:deliveredTo, date_finished=:dateFinished, actual_finished=:actualFinished, aging_delivery=:agingDelivery, fee_per_ea=:feePerEa, subtotal_fee=:subtotalFee, packing_fee=:packingFee, delivery_fee=:deliveryFee, payment_fee_date=:paymentFeeDate, total_fee=:totalFee WHERE id=:id";
                $params[':id'] = (int)$input['id'];
            } else {
                $sql = "INSERT INTO purchasing_data (po_number, order_item, material_number, part_number, description, qty, lead_time, uot, purchase_price, payment_amount, manufacture, account, delivered_to, date_finished, actual_finished, aging_delivery, fee_per_ea, subtotal_fee, packing_fee, delivery_fee, payment_fee_date, total_fee, created_by)
                        VALUES (:poNumber, :orderItem, :materialNumber, :partNumber, :description, :qty, :leadTime, :uot, :purchasePrice, :paymentAmount, :manufacture, :account, :deliveredTo, :dateFinished, :actualFinished, :agingDelivery, :feePerEa, :subtotalFee, :packingFee, :deliveryFee, :paymentFeeDate, :totalFee, :createdBy)";
                $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
            }
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
        } else {
            $params = [
                ':invoiceNumber' => $input['invoiceNumber'] ?? '',
                ':purchaseOrderNumber' => $input['purchaseOrderNumber'] ?? $input['poNumber'] ?? '',
                ':itemNumber' => $input['itemNumber'] ?? '10',
                ':orderItem' => $input['orderItem'] ?? '10',
                ':invoiceDate' => !empty($input['invoiceDate']) ? $input['invoiceDate'] : null,
                ':dueDate' => !empty($input['dueDate']) ? $input['dueDate'] : null,
                ':billTo' => $input['billTo'] ?? '',
                ':paymentTerms' => $input['paymentTerms'] ?? '',
                ':schedulePayment45' => !empty($input['schedulePayment45']) ? $input['schedulePayment45'] : null,
                ':schedulePayment60' => !empty($input['schedulePayment60']) ? $input['schedulePayment60'] : null,
                ':daysPastDue' => (int)($input['daysPastDue'] ?? 0),
                ':partNo' => $input['partNo'] ?? '',
                ':materialNumber' => $input['materialNumber'] ?? '',
                ':description' => $input['description'] ?? '',
                ':qty' => (float)($input['qty'] ?? 0),
                ':unit' => $input['unit'] ?? 'EA',
                ':unitPrice' => (float)($input['unitPrice'] ?? 0),
                ':subtotal' => (float)($input['subtotal'] ?? 0),
                ':taxCategory' => $input['taxCategory'] ?? '',
                ':taxDescription' => $input['taxDescription'] ?? '',
                ':taxRate' => (float)($input['taxRate'] ?? 0),
                ':taxAmount' => (float)($input['taxAmount'] ?? 0),
                ':taxableAmount' => (float)($input['taxableAmount'] ?? 0),
                ':total' => (float)($input['total'] ?? 0),
                ':status' => !empty($input['status']) ? $input['status'] : 'Invoiced'
            ];
            if (!empty($input['id'])) {
                $sql = "UPDATE invoices SET invoice_number=:invoiceNumber, purchase_order_number=:purchaseOrderNumber, item_number=:itemNumber, order_item=:orderItem, invoice_date=:invoiceDate, due_date=:dueDate, bill_to=:billTo, payment_terms=:paymentTerms, schedule_payment_45=:schedulePayment45, schedule_payment_60=:schedulePayment60, days_past_due=:daysPastDue, part_no=:partNo, material_number=:materialNumber, description=:description, qty=:qty, unit=:unit, unit_price=:unitPrice, subtotal=:subtotal, tax_category=:taxCategory, tax_description=:taxDescription, tax_rate=:taxRate, tax_amount=:taxAmount, taxable_amount=:taxableAmount, total=:total, status=:status WHERE id=:id";
                $params[':id'] = (int)$input['id'];
            } else {
                $sql = "INSERT INTO invoices (invoice_number, purchase_order_number, item_number, order_item, invoice_date, due_date, bill_to, payment_terms, schedule_payment_45, schedule_payment_60, days_past_due, part_no, material_number, description, qty, unit, unit_price, subtotal, tax_category, tax_description, tax_rate, tax_amount, taxable_amount, total, status, created_by)
                        VALUES (:invoiceNumber, :purchaseOrderNumber, :itemNumber, :orderItem, :invoiceDate, :dueDate, :billTo, :paymentTerms, :schedulePayment45, :schedulePayment60, :daysPastDue, :partNo, :materialNumber, :description, :qty, :unit, :unitPrice, :subtotal, :taxCategory, :taxDescription, :taxRate, :taxAmount, :taxableAmount, :total, :status, :createdBy)
                        ON DUPLICATE KEY UPDATE total=VALUES(total), status=VALUES(status), days_past_due=VALUES(days_past_due)";
                $params[':createdBy'] = $_SESSION['username'] ?? 'Hexille';
            }
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $syncedPoStatus = syncPoStatusFromInvoice(
                $pdo,
                $params[':purchaseOrderNumber'],
                $params[':orderItem'],
                $params[':status']
            );
            echo json_encode([
                'success' => true,
                'po_synced' => $syncedPoStatus !== null,
                'synced_po_status' => $syncedPoStatus
            ]);
            exit;
        }
        echo json_encode(['success' => true]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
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
        $pdo->beginTransaction();
        $importedCount = 0;

        $formatDate = function($val) {
            if (!$val) return null;
            if (is_numeric($val)) {
                $unixTime = ($val - 25569) * 86400;
                return gmdate("Y-m-d", $unixTime);
            }
            $clean = trim((string)$val);
            if (preg_match('/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/', $clean, $m)) {
                return "{$m[3]}-" . str_pad($m[2], 2, '0', STR_PAD_LEFT) . "-" . str_pad($m[1], 2, '0', STR_PAD_LEFT);
            }
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $clean)) return $clean;
            return null;
        };

        if ($type === 'po') {
            $sql = "INSERT INTO purchase_orders (po_number, po_item_number, po_date, cti_quotation, customer_part_number, part_number, description, category, customer, requisitioner_address, payment_term, purchase_group, purchase_organization, company_code, delivery_term, transport_term, transport_term_description, transport_location, need_by, quantity, unit, unit_price, subtotal, manufactures, status, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE customer=VALUES(customer), description=VALUES(description), quantity=VALUES(quantity), unit_price=VALUES(unit_price), subtotal=VALUES(subtotal), status=VALUES(status)";
            $stmt = $pdo->prepare($sql);

            foreach ($rows as $r) {
                $poNum = trim($r['PO Number'] ?? $r['poNumber'] ?? '');
                if (!$poNum) continue;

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
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Quantity'] ?? $r['quantity'] ?? 0))),
                    trim($r['Unit'] ?? $r['unit'] ?? 'EA'),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Unit Price'] ?? $r['unitPrice'] ?? 0))),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Subtotal'] ?? $r['subtotal'] ?? 0))),
                    trim($r['Manufactures'] ?? $r['manufactures'] ?? ''),
                    trim($r['Status'] ?? $r['status'] ?? 'New'),
                    $_SESSION['username'] ?? 'Import'
                ]);
                $importedCount++;
            }
        } elseif ($type === 'purchasing') {
            ensurePurchasingTable($pdo);
            $parseImportNum = function($val) {
                $s = trim((string)$val);
                if ($s === '') return 0.0;
                if (strpos($s, ',') !== false) {
                    return (float)str_replace(',', '.', str_replace('.', '', $s));
                }
                return (float)$s;
            };
            $sql = "INSERT INTO purchasing_data (po_number, order_item, material_number, part_number, description, qty, lead_time, uot, purchase_price, payment_amount, manufacture, account, delivered_to, date_finished, actual_finished, aging_delivery, fee_per_ea, subtotal_fee, packing_fee, delivery_fee, payment_fee_date, total_fee, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            $stmt = $pdo->prepare($sql);

            foreach ($rows as $r) {
                $matNo = trim($r['Material Number'] ?? $r['materialNumber'] ?? '');
                $descMat = trim($r['Material Description'] ?? $r['Description Material'] ?? $r['Description'] ?? $r['description'] ?? '');
                $poNo = trim($r['PO Number'] ?? $r['poNumber'] ?? '');
                if (!$matNo && !$descMat && !$poNo) continue;

                $qty = $parseImportNum($r['Qty'] ?? $r['qty'] ?? 0);
                $feeEa = $parseImportNum($r['Fee per EA'] ?? $r['feePerEa'] ?? 0);
                $subFee = $feeEa * $qty;
                $packFee = $parseImportNum($r['Packing Fee'] ?? $r['packingFee'] ?? 0);
                $delivFee = $parseImportNum($r['Delivery Fee'] ?? $r['deliveryFee'] ?? 0);
                $totFee = $subFee + $packFee + $delivFee;
                $dateFin = $formatDate($r['Date Finished'] ?? $r['dateFinished'] ?? null);
                $actFin = $formatDate($r['Actual Finished'] ?? $r['actualFinished'] ?? null);
                $aging = computeAgingDelivery($dateFin, $actFin);

                $stmt->execute([
                    $poNo,
                    trim($r['Order Item'] ?? $r['orderItem'] ?? ''),
                    $matNo,
                    trim($r['Part Number'] ?? $r['partNumber'] ?? ''),
                    $descMat,
                    $qty,
                    trim($r['Lead time'] ?? $r['Lead Time'] ?? $r['leadTime'] ?? ''),
                    trim($r['UoT'] ?? $r['uot'] ?? ''),
                    $parseImportNum($r['Purchase Price'] ?? $r['purchasePrice'] ?? 0),
                    $parseImportNum($r['Payment Amount'] ?? $r['paymentAmount'] ?? 0),
                    trim($r['Manufacture'] ?? $r['manufacture'] ?? ''),
                    trim($r['Account'] ?? $r['account'] ?? ''),
                    trim($r['Delivered To'] ?? $r['deliveredTo'] ?? ''),
                    $dateFin,
                    $actFin,
                    $aging,
                    $feeEa,
                    $subFee,
                    $packFee,
                    $delivFee,
                    $formatDate($r['Payment Fee Date'] ?? $r['paymentFeeDate'] ?? null),
                    $totFee,
                    $_SESSION['username'] ?? 'Import'
                ]);
                $importedCount++;
            }
        } else {
            $sql = "INSERT INTO invoices (purchase_order_number, order_item, invoice_number, item_number, invoice_date, schedule_payment_45, schedule_payment_60, due_date, status, days_past_due, bill_to, payment_terms, part_no, material_number, description, qty, unit, unit_price, subtotal, tax_category, tax_description, tax_rate, taxable_amount, tax_amount, total, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE total=VALUES(total), status=VALUES(status), days_past_due=VALUES(days_past_due)";
            $stmt = $pdo->prepare($sql);

            foreach ($rows as $r) {
                $invNum = trim($r['Invoice Number'] ?? $r['invoiceNumber'] ?? '');
                if (!$invNum) continue;

                $invPoNum = trim($r['Purchase Order Number'] ?? $r['purchaseOrderNumber'] ?? '');
                $invOrderItem = trim($r['Order Item'] ?? $r['orderItem'] ?? '10');
                $invStat = trim($r['Status'] ?? $r['status'] ?? 'Invoiced');
                $stmt->execute([
                    $invPoNum,
                    $invOrderItem,
                    $invNum,
                    trim($r['Item Number'] ?? $r['itemNumber'] ?? '10'),
                    $formatDate($r['Invoice Date'] ?? $r['invoiceDate'] ?? null),
                    $formatDate($r['Schedule Payment (45)'] ?? $r['schedulePayment45'] ?? null),
                    $formatDate($r['Schedule Payment (60)'] ?? $r['schedulePayment60'] ?? null),
                    $formatDate($r['Due Date'] ?? $r['dueDate'] ?? null),
                    $invStat,
                    (int)($r['Days Past Due'] ?? $r['daysPastDue'] ?? 0),
                    trim($r['Bill to'] ?? $r['billTo'] ?? ''),
                    trim($r['Payment Terms'] ?? $r['paymentTerms'] ?? ''),
                    trim($r['Part No'] ?? $r['partNo'] ?? ''),
                    trim($r['Material Number'] ?? $r['materialNumber'] ?? ''),
                    trim($r['Description'] ?? $r['description'] ?? ''),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Qty'] ?? $r['qty'] ?? 0))),
                    trim($r['Unit'] ?? $r['unit'] ?? 'EA'),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Unit Price'] ?? $r['unitPrice'] ?? 0))),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Subtotal'] ?? $r['subtotal'] ?? 0))),
                    trim($r['Tax Category'] ?? $r['taxCategory'] ?? ''),
                    trim($r['Tax Description'] ?? $r['taxDescription'] ?? ''),
                    (float)($r['Tax Rate'] ?? $r['taxRate'] ?? 0),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Taxable Amount'] ?? $r['taxableAmount'] ?? 0))),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Tax Amount'] ?? $r['taxAmount'] ?? 0))),
                    (float)str_replace(',', '.', str_replace('.', '', (string)($r['Total'] ?? $r['total'] ?? 0))),
                    $_SESSION['username'] ?? 'Import'
                ]);
                syncPoStatusFromInvoice($pdo, $invPoNum, $invOrderItem, $invStat);
                $importedCount++;
            }
        }

        $pdo->commit();
        echo json_encode(['success' => true, 'count' => $importedCount]);
    } catch (\PDOException $e) {
        $pdo->rollBack();
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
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
        } else {
            $stmt = $pdo->prepare("UPDATE invoices SET status = ? WHERE id = ?");
            $stmt->execute([$status, $id]);

            $invRow = $pdo->prepare("SELECT purchase_order_number, order_item FROM invoices WHERE id = ? LIMIT 1");
            $invRow->execute([$id]);
            $inv = $invRow->fetch();
            $syncedPoStatus = $inv
                ? syncPoStatusFromInvoice($pdo, $inv['purchase_order_number'] ?? '', $inv['order_item'] ?? '', $status)
                : null;

            echo json_encode([
                'success' => true,
                'po_synced' => $syncedPoStatus !== null,
                'synced_po_status' => $syncedPoStatus
            ]);
        }
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// --- 6. DELETE RECORD ---
if ($action === 'delete') {
    $input = json_decode(file_get_contents('php://input'), true);
    $table = ($type === 'po') ? 'purchase_orders' : (($type === 'purchasing') ? 'purchasing_data' : 'invoices');
    try {
        $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ?");
        $stmt->execute([$input['id']]);
        echo json_encode(['success' => true]);
    } catch (\PDOException $e) {
        echo json_encode(['success' => false, 'message' => $e->getMessage()]);
    }
    exit;
}
?>