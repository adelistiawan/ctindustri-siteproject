import { isPurchasingMultiSheetWorkbook, parsePurchasingMultiSheetWorkbook } from "./purchasing-multisheet-importer";
import { ensureExcelJSLoaded } from "./cti-shared-helpers";

// ==========================================
// 4. DATA TABLES, PRESETS, MASTER CRUD, & FILE IMPORT
// ==========================================
if (document.getElementById('dynamicTbody')) {
    window.currentActiveTab = 'po'; 
    window.currentData = [];
    window.filteredData = [];
    window.userPresets = { po: {}, invoice: {}, purchasing: {}, investor: {}, expenses: {}, inflow: {} };
    window.currentMasterTab = 'uom';
    window.cachedMasterData = {};

    window.colsDefinition = {
        po: [
          { key: 'poNumber', label: 'PO Number', default: true }, { key: 'poItemNumber', label: 'PO Item', default: true },
          { key: 'poDate', label: 'PO Date', default: true }, { key: 'ctiQuotation', label: 'Quotation', default: true },
          { key: 'customerPartNumber', label: 'Customer Part No', default: true }, { key: 'partNumber', label: 'Part Number', default: true },
          { key: 'description', label: 'Description', default: true }, { key: 'category', label: 'Category', default: true },
          { key: 'customer', label: 'Customer', default: true }, { key: 'requisitionerAddress', label: 'Requisitioner', default: true },
          { key: 'paymentTerm', label: 'Payment Term', default: true }, { key: 'purchaseGroup', label: 'Purch Group', default: true },
          { key: 'purchaseOrganization', label: 'Purch Org', default: true }, { key: 'companyCode', label: 'Company Code', default: true },
          { key: 'deliveryTerm', label: 'Delivery Term', default: true }, { key: 'transportTerm', label: 'Transport Term', default: true },
          { key: 'transportTermDescription', label: 'Transport Desc', default: true }, { key: 'transportLocation', label: 'Transport Loc', default: true },
          { key: 'needBy', label: 'Need By', default: true }, { key: 'confirmedDateAriba', label: 'Confirmed Date in ARIBA', default: true },
          { key: 'quantity', label: 'Qty', default: true },
          { key: 'unit', label: 'Unit of Measure', default: true }, { key: 'unitPrice', label: 'Unit Price', default: true },
          { key: 'subtotal', label: 'Subtotal', default: true }, { key: 'manufactures', label: 'Manufacture', default: true },
          { key: 'status', label: 'Status', default: true }
        ],
        invoice: [
          { key: 'purchaseOrderNumber', label: 'PO Number', default: true }, { key: 'orderItem', label: 'Order Item', default: true },
          { key: 'invoiceNumber', label: 'Invoice No', default: true }, { key: 'itemNumber', label: 'Item Number', default: true },
          { key: 'invoiceDate', label: 'Inv Date', default: true }, { key: 'schedulePayment45', label: 'Sched 45', default: true },
          { key: 'schedulePayment60', label: 'Sched 60', default: true }, { key: 'dueDate', label: 'Due Date', default: true },
          { key: 'status', label: 'Status', default: true }, { key: 'daysPastDue', label: 'Days Past Due', default: true },
          { key: 'billTo', label: 'Bill To', default: true }, { key: 'paymentTerms', label: 'Payment Terms', default: true },
          { key: 'partNo', label: 'Part No', default: true }, { key: 'materialNumber', label: 'Material No', default: true },
          { key: 'description', label: 'Description', default: true }, { key: 'qty', label: 'Qty', default: true },
          { key: 'unit', label: 'Unit of Measure', default: true }, { key: 'unitPrice', label: 'Unit Price', default: true },
          { key: 'subtotal', label: 'Subtotal', default: true }, { key: 'taxCategory', label: 'Tax Category', default: true },
          { key: 'taxDescription', label: 'Tax Description', default: true }, { key: 'taxRate', label: 'Tax Rate', default: true },
          { key: 'taxableAmount', label: 'Taxable Amount', default: true }, { key: 'taxAmount', label: 'Tax Amount', default: true },
          { key: 'total', label: 'Total', default: true }
        ],
        purchasing: [
          { key: 'poNumber', label: 'PO Number', default: true }, { key: 'orderItem', label: 'Order Item', default: true },
          { key: 'materialNumber', label: 'Material Number', default: true }, { key: 'partNumber', label: 'Part Number', default: true },
          { key: 'description', label: 'Material Description', default: true }, { key: 'qty', label: 'Qty', default: true },
          { key: 'uom', label: 'UoM', default: true }, { key: 'leadTime', label: 'Lead Time', default: true },
          { key: 'uot', label: 'UoT', default: true }, { key: 'purchasePrice', label: 'Unit Price', default: true },
          { key: 'totalPrice', label: 'Total Price', default: true }, { key: 'taxMode', label: 'Tax Type', default: true },
          { key: 'ppnPct', label: 'PPN (%)', default: true }, { key: 'ppnIdr', label: 'PPN (IDR)', default: true },
          { key: 'paymentAmount', label: 'Payment Settled', default: true },
          { key: 'paymentDate', label: 'Payment Date', default: true }, { key: 'manufacture', label: 'Manufacture', default: true },
          { key: 'account', label: 'Account', default: true }, { key: 'deliveredTo', label: 'Delivered To', default: true },
          { key: 'dateFinished', label: 'Date Finished', default: true }, { key: 'actualFinished', label: 'Actual Finished', default: true },
          { key: 'agingDelivery', label: 'Aging Delivery', default: true }, { key: 'feePerEa', label: 'Fee/Unit (User 1)', default: true },
          { key: 'totalFeeUser1', label: 'Total Fee (User 1)', default: true }, { key: 'paidFeeToUser1', label: 'Paid Fee to (User 1)', default: true },
          { key: 'paymentFeeDate', label: 'Date Fee Payment (User 1)', default: true }, { key: 'feePerUnitUser2', label: 'Fee/Unit (User 2)', default: true },
          { key: 'totalFeeUser2', label: 'Total Fee (User 2)', default: true }, { key: 'paidFeeToUser2', label: 'Paid Fee to (User 2)', default: true },
          { key: 'dateFeePaymentUser2', label: 'Date Fee Payment (User 2)', default: true }, { key: 'packingFee', label: 'Packing Fee', default: true },
          { key: 'packingFeeTo', label: 'Packing Fee to', default: true }, { key: 'deliveryFee', label: 'Delivery Fee', default: true },
          { key: 'deliveryFeeTo', label: 'Delivery Fee to', default: true }, { key: 'officialMeetingFee', label: 'Official Meeting Fee', default: true },
          { key: 'totalFee', label: 'Total Fee', default: true }, { key: 'totalCogs', label: 'Total Need to be Paid', default: true },
          { key: 'proofFiles', label: 'Transfer Receipt', default: true }
        ],
        investor: [
          { key: 'id', label: 'No', default: true }, { key: 'namaInvestor', label: 'Nama Investor', default: true },
          { key: 'noSahamRegister', label: 'No Saham/Register', default: true }, { key: 'investTanggal', label: 'Invest Tanggal', default: true },
          { key: 'nominal', label: 'Nominal', default: true }, { key: 'shareProfit', label: 'Share Pofit', default: true },
          { key: 'profit', label: 'Profit', default: true }, { key: 'total', label: 'Total', default: true },
          { key: 'untukModal', label: 'Untuk Modal', default: true }, { key: 'tanggalPelunasan', label: 'Tanggal Pelunasan', default: true },
          { key: 'tanggalTransfer', label: 'Tanggal Transfer', default: true }, { key: 'statusPengembalian', label: 'Status pengembalian', default: true },
          { key: 'proofFiles', label: 'Transfer Receipt', default: true }
        ],
        expenses: [
          { key: 'id', label: 'ID Expenses', default: true },
          { key: 'expenseDate', label: 'Date', default: true }, { key: 'paymentDescription', label: 'Payment Description', default: true },
          { key: 'poNumber', label: 'PO', default: true }, { key: 'poItem', label: 'PO Item', default: true },
          { key: 'amount', label: 'Amount', default: true }, { key: 'outflowType', label: 'Outflow Marking', default: true },
          { key: 'creditCategory', label: 'Credit Facility', default: true }, { key: 'paymentMethod', label: 'Payment Method', default: true },
          { key: 'status', label: 'Status', default: true }, { key: 'notes', label: 'Notes', default: true },
          { key: 'proofFiles', label: 'Transfer Receipt', default: true }
        ],
        inflow: [
          { key: 'id', label: 'ID Inflow', default: true },
          { key: 'inflowDate', label: 'Date', default: true }, { key: 'inflowDescription', label: 'Description', default: true },
          { key: 'inflowType', label: 'Inflow Type', default: true }, { key: 'creditCategory', label: 'Credit Facility', default: true },
          { key: 'poNumber', label: 'PO', default: true }, { key: 'poItem', label: 'PO Item', default: true },
          { key: 'amount', label: 'Amount', default: true }, { key: 'paymentMethod', label: 'Payment Method', default: true },
          { key: 'notes', label: 'Notes', default: true },
          { key: 'proofFiles', label: 'Transfer Receipt', default: true }
        ]
    };

    window.activeColumns = {
        po: window.colsDefinition.po.filter(c => c.default).map(c => c.key),
        invoice: window.colsDefinition.invoice.filter(c => c.default).map(c => c.key),
        purchasing: window.colsDefinition.purchasing.filter(c => c.default).map(c => c.key),
        investor: window.colsDefinition.investor.filter(c => c.default).map(c => c.key),
        expenses: window.colsDefinition.expenses.filter(c => c.default).map(c => c.key),
        inflow: window.colsDefinition.inflow.filter(c => c.default).map(c => c.key)
    };

    fetch('/admin/api/manage_presets.php?action=get', { credentials: 'same-origin', cache: 'no-store' })
    .then(r => r.json())
    .then(res => { if (res.success && res.presets) window.userPresets = res.presets; });

    fetch('/admin/api/manage_master.php?action=get_all', { credentials: 'same-origin', cache: 'no-store' })
    .then(r => r.json())
    .then(res => {
        if (res.success) {
            window.cachedMasterData = res;
            if (window.filteredData && window.filteredData.length > 0 && document.getElementById('dynamicTbody')) {
                window.drawTableHTML();
            }
        }
    })
    .catch(() => {});

    window.getStatusOptions = function(tabType, currentVal = '') {
        const poFallback = ['New', 'Confirmed', 'Received', 'Changed', 'Partial', 'Shipped', 'Invoiced', 'Completed', 'Rejected', 'Failed'];
        const invFallback = ['Invoiced', 'Unpaid', 'Paid', 'Partial', 'Overdue', 'Pending Approval', 'Rejected', 'Canceled'];
        const investorFallback = ['Lunas', 'Belum Lunas', 'Diperpanjang'];
        const expenseFallback = ['Operasional', 'Hutang', 'Investasi', 'Pembelian Material'];
        let list;
        if (tabType === 'po') {
            list = window.cachedMasterData?.poStatuses?.length > 0 ? window.cachedMasterData.poStatuses.map(x => x.name) : [...poFallback];
        } else if (tabType === 'investor') {
            list = window.cachedMasterData?.investorStatuses?.length > 0 ? window.cachedMasterData.investorStatuses.map(x => x.name) : [...investorFallback];
        } else if (tabType === 'expenses') {
            list = window.cachedMasterData?.expenseStatuses?.length > 0 ? window.cachedMasterData.expenseStatuses.map(x => x.name) : [...expenseFallback];
        } else {
            list = window.cachedMasterData?.invStatuses?.length > 0 ? window.cachedMasterData.invStatuses.map(x => x.name) : [...invFallback];
        }
        if (currentVal && currentVal !== '-' && !list.includes(currentVal)) {
            list.unshift(currentVal);
        }
        return list;
    };

    window.getStatusBadgeClass = function(val) {
        const norm = String(val || '').trim().toLowerCase();
        if (['approved', 'paid', 'completed', 'confirmed', 'received', 'pembelian material'].includes(norm) || /^lunas\b/.test(norm)) return 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400';
        if (['pending approval', 'partial', 'changed', 'shipped', 'diperpanjang', 'investasi'].includes(norm)) return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-400';
        if (['invoiced', 'new', 'operasional'].includes(norm)) return 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-400';
        if (['overdue', 'unpaid', 'failed', 'rejected', 'canceled', 'belum lunas', 'hutang'].includes(norm)) return 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
    };

    window.showStatusToast = function(msg) {
        let toast = document.getElementById('ctiStatusToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'ctiStatusToast';
            toast.className = 'fixed bottom-5 right-5 z-[99999] bg-gray-900 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-lg transition-opacity duration-300';
            document.body.appendChild(toast);
        }
        toast.textContent = msg;
        toast.classList.remove('hidden', 'opacity-0');
        clearTimeout(window._ctiToastTimer);
        window._ctiToastTimer = setTimeout(() => {
            toast.classList.add('opacity-0');
            setTimeout(() => toast.classList.add('hidden'), 300);
        }, 3200);
    };

    window.updateRecordStatusInline = function(id, selectEl) {
        const newStatus = selectEl.value;
        const type = window.currentActiveTab;
        const statusKey = (type === 'investor') ? 'statusPengembalian' : 'status';
        const prevRow = window.currentData.find(r => String(r.id) === String(id));
        const prevStatus = prevRow ? (prevRow[statusKey] || '') : '';

        const sendStatusUpdate = (creditOpts = null) => {
            selectEl.disabled = true;
            const payload = { id: id, status: newStatus };
            if (creditOpts && creditOpts.autoUpdateCredit === 'yes') {
                payload.autoUpdateCredit = 'yes';
                payload.creditCategory = creditOpts.creditCategory;
                payload.creditDirection = creditOpts.creditDirection;
            }
            fetch(`/admin/api/manage_records.php?action=update_status&type=${type}`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            .then(r => r.json())
            .then(res => {
                selectEl.disabled = false;
                if (res.success) {
                    if (prevRow) prevRow[statusKey] = newStatus;
                    const filtRow = window.filteredData.find(r => String(r.id) === String(id));
                    if (filtRow) filtRow[statusKey] = newStatus;
                    selectEl.className = `rounded-full px-2.5 py-1 text-xs font-bold border-0 cursor-pointer outline-none ${window.getStatusBadgeClass(newStatus)}`;

                    let toastMsg = `Status updated to "${newStatus}".`;
                    if (type === 'invoice' && res.po_synced && res.synced_po_status) {
                        toastMsg = `Invoice updated to "${newStatus}" — PO status synced to "${res.synced_po_status}".`;
                    }
                    if (res.credit_updated && res.credit_updated.category) {
                        toastMsg += ` Credit (${res.credit_updated.category}) updated.`;
                        window.creditsSnapshotCache = null;
                        window.endingBalanceCache = null;
                    }
                    if (Array.isArray(res.credit_reversed) && res.credit_reversed.length > 0) {
                        const revCats = res.credit_reversed.map(c => c.category).join(', ');
                        toastMsg += ` Credit reversed on ${revCats}.`;
                        window.creditsSnapshotCache = null;
                        window.endingBalanceCache = null;
                    }
                    window.showStatusToast(toastMsg);
                } else {
                    selectEl.value = prevStatus;
                    alert(res.message || 'Failed to update status.');
                }
            })
            .catch(() => {
                selectEl.disabled = false;
                selectEl.value = prevStatus;
                alert('Network error updating status.');
            });
        };

        if (type === 'invoice' && String(newStatus).trim().toLowerCase() === 'paid' && String(prevStatus).trim().toLowerCase() !== 'paid') {
            const modalEl = document.getElementById('invoicePaidCreditModal');
            if (modalEl) {
                const descEl = document.getElementById('invPaidCreditDesc');
                if (descEl && prevRow) {
                    descEl.textContent = `Invoice ${prevRow.invoiceNumber || ''} (Total Rp ${window.formatNum(prevRow.total || 0)}) is being marked Paid. Update Company Credit balance too?`;
                }
                window.showModal('invoicePaidCreditModal').then((btnId) => {
                    if (btnId === 'btnInvCreditCancel') {
                        selectEl.value = prevStatus;
                        return;
                    }
                    if (btnId === 'btnInvCreditApply') {
                        const cat = document.getElementById('invPaidCreditCategory')?.value || 'SCF';
                        const dir = document.getElementById('invPaidCreditDirection')?.value || 'release';
                        sendStatusUpdate({ autoUpdateCredit: 'yes', creditCategory: cat, creditDirection: dir });
                    } else {
                        sendStatusUpdate(null);
                    }
                });
                return;
            }
        }

        sendStatusUpdate(null);
    };

    window.activeInvoiceForecastDays = new URLSearchParams(window.location.search).get('forecastDays') || '';
    window.activePurchasingPeriod = new URLSearchParams(window.location.search).get('period') || '';

    const parseRowDateMidnight = (str) => {
        if (!str) return null;
        const clean = String(str).split('T')[0].trim();
        let d = null;
        if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
            d = new Date(`${clean}T00:00:00`);
        } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
            const [dd, mm, yyyy] = clean.split('/');
            d = new Date(`${yyyy}-${mm}-${dd}T00:00:00`);
        }
        return (d && !isNaN(d.getTime())) ? d : null;
    };

    const getInvoiceExpectedPayDate = (row) => {
        const direct = parseRowDateMidnight(row.dueDate) || parseRowDateMidnight(row.schedulePayment45);
        if (direct) return direct;
        const invD = parseRowDateMidnight(row.invoiceDate);
        if (invD) {
            const terms = parseInt(String(row.paymentTerms || '').replace(/\D+/g, ''), 10) || 45;
            const copy = new Date(invD.getTime());
            copy.setDate(copy.getDate() + terms);
            return copy;
        }
        return parseRowDateMidnight(row.createdAt);
    };

    const applyDataTablesFilters = (rows, type, searchQuery = '') => {
        let out = Array.isArray(rows) ? [...rows] : [];
        const forecastBannerEl = document.getElementById('invoiceForecastBanner');
        const forecastBannerTxtEl = document.getElementById('invoiceForecastBannerText');

        if (type === 'invoice' && window.activeInvoiceForecastDays) {
            const fKey = String(window.activeInvoiceForecastDays);
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            out = out.filter(r => {
                const st = String(r.status || '').trim().toLowerCase();
                if (['paid', 'canceled', 'cancelled', 'rejected', 'failed'].includes(st)) return false;
                if (fKey === 'all') return true;
                const maxDays = parseInt(fKey, 10);
                if (isNaN(maxDays)) return true;
                const expD = getInvoiceExpectedPayDate(r);
                if (!expD) return false;
                const diffDays = Math.floor((expD.getTime() - today.getTime()) / 86400000);
                return diffDays <= maxDays;
            });

            if (forecastBannerEl && forecastBannerTxtEl) {
                forecastBannerEl.classList.remove('hidden');
                forecastBannerTxtEl.textContent = fKey === 'all'
                    ? `Forecast Filter Active: Showing All Unpaid & Overdue Invoices (${out.length} records)`
                    : `Forecast Filter Active: Showing Overdue & Invoices Due in Next ${fKey} Days (${out.length} records)`;
            }
        } else if (type === 'purchasing' && window.activePurchasingPeriod) {
            const pKey = String(window.activePurchasingPeriod).toLowerCase();
            const now = new Date();
            now.setHours(0, 0, 0, 0);
            const dayIdx = (now.getDay() + 6) % 7; // Monday = 0
            const startThisWeek = new Date(now);
            startThisWeek.setDate(now.getDate() - dayIdx);
            const endThisWeek = new Date(startThisWeek);
            endThisWeek.setDate(startThisWeek.getDate() + 6);
            const startLastWeek = new Date(startThisWeek);
            startLastWeek.setDate(startThisWeek.getDate() - 7);
            const endLastWeek = new Date(startThisWeek);
            endLastWeek.setDate(startThisWeek.getDate() - 1);
            const startThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            const endThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            const startLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const endLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

            const labelMap = {
                this_week: 'This Week',
                last_week: 'Last Week',
                this_month: 'This Month',
                last_month: 'Last Month'
            };

            out = out.filter(r => {
                const pd = parseRowDateMidnight(r.paymentDate);
                if (!pd) return false;
                if (pKey === 'this_week') return pd >= startThisWeek && pd <= endThisWeek;
                if (pKey === 'last_week') return pd >= startLastWeek && pd <= endLastWeek;
                if (pKey === 'this_month') return pd >= startThisMonth && pd <= endThisMonth;
                if (pKey === 'last_month') return pd >= startLastMonth && pd <= endLastMonth;
                return true;
            });

            if (forecastBannerEl && forecastBannerTxtEl) {
                forecastBannerEl.classList.remove('hidden');
                forecastBannerTxtEl.textContent = `Payment Date Filter Active: ${labelMap[pKey] || pKey} (${out.length} records)`;
            }
        } else if (forecastBannerEl) {
            forecastBannerEl.classList.add('hidden');
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            out = out.filter(row => Object.values(row).some(v => String(v).toLowerCase().includes(q)));
        }
        return out;
    };

    window.clearInvoiceForecastFilter = function() {
        window.activeInvoiceForecastDays = '';
        window.activePurchasingPeriod = '';
        const url = new URL(window.location.href);
        url.searchParams.delete('forecastDays');
        url.searchParams.delete('period');
        window.history.replaceState({}, '', url.toString());
        const q = document.getElementById('searchInput')?.value || '';
        window.filteredData = applyDataTablesFilters(window.currentData, window.currentActiveTab, q);
        window.drawTableHTML();
    };

    window.renderTable = function(type) {
        window.currentActiveTab = type;
        const mainContainer = document.getElementById('tableContainer') || document.querySelector('.overflow-x-auto');
        const userContainer = document.getElementById('userContainer');
        const masterContainer = document.getElementById('masterDataContainer');
        const creditContainer = document.getElementById('creditContainer');

        if (mainContainer) mainContainer.classList.remove('hidden');
        if (userContainer) userContainer.classList.add('hidden');
        if (masterContainer) masterContainer.classList.add('hidden');
        if (creditContainer) creditContainer.classList.add('hidden');

        const tbody = document.getElementById('dynamicTbody');
        if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="px-5 py-8 text-center text-gray-500">Loading data from database...</td></tr>`;

        fetch(`/admin/api/manage_records.php?action=list&type=${type}`, { credentials: 'same-origin', cache: 'no-store' })
        .then(res => res.json())
        .then(data => {
            if (!data || !data.success) {
                console.error(`Failed loading ${type} records:`, data && data.message);
                window.currentData = [];
                window.filteredData = [];
                if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="px-5 py-8 text-center text-red-500">Failed to load records: ${(data && data.message) ? data.message : 'Unknown server error'}</td></tr>`;
                return;
            }
            window.currentData = data.data || [];
            const searchInput = document.getElementById('searchInput');
            if(searchInput) searchInput.value = '';
            window.filteredData = applyDataTablesFilters(window.currentData, type, '');
            window.drawTableHTML();
        })
        .catch(err => {
            console.error(`Error loading ${type} records:`, err);
            if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="px-5 py-8 text-center text-red-500">Failed to load records from database.</td></tr>`;
        });
    };

    window.drawTableHTML = function() {
        const thead = document.getElementById('dynamicThead'), tbody = document.getElementById('dynamicTbody');
        const cols = window.colsDefinition[window.currentActiveTab];
        const activeKeys = window.activeColumns[window.currentActiveTab];

        let thHtml = '<tr>';
        cols.forEach(col => { 
            if(activeKeys.includes(col.key)) {
                thHtml += `<th class="px-5 py-4 font-bold border-r border-gray-200 dark:border-gray-700 last:border-0 align-middle text-gray-800 dark:text-gray-200" style="resize: horizontal; overflow: auto; min-width: 150px; white-space: nowrap;">${col.label}</th>`; 
            }
        });
        thHtml += `<th class="px-4 sm:px-5 py-4 font-bold text-right md:sticky md:right-0 bg-gray-50 dark:bg-gray-800 md:shadow-[-5px_0_10px_-5px_rgba(0,0,0,0.05)] border-l border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 whitespace-nowrap">Actions</th></tr>`;
        thead.innerHTML = thHtml;

        if(window.filteredData.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${activeKeys.length + 1}" class="px-4 sm:px-5 py-8 text-left sm:text-center whitespace-normal text-gray-500">No records found.</td></tr>`;
            return;
        }

        let tbHtml = '';
        window.filteredData.forEach(row => {
            tbHtml += `<tr class="hover:bg-gray-50 dark:hover:bg-white/[0.02]">`;
            cols.forEach(col => { 
                if(activeKeys.includes(col.key)) {
                    let displayVal = (row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== '') ? row[col.key] : '-';
                    if(col.key === 'status' || col.key === 'statusPengembalian') {
                        const rawStatus = row[col.key] || '';
                        const opts = window.getStatusOptions(window.currentActiveTab, rawStatus);
                        const badge = window.getStatusBadgeClass(rawStatus);
                        const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
                        displayVal = `<select onchange="window.updateRecordStatusInline('${row.id}', this)" class="rounded-full px-2.5 py-1 text-xs font-bold border-0 cursor-pointer outline-none ${badge}">
                            ${!rawStatus ? '<option value="" selected>-</option>' : ''}
                            ${opts.map(st => `<option value="${escapeAttr(st)}" ${rawStatus===st?'selected':''} class="bg-white text-gray-800 dark:bg-gray-800 dark:text-gray-200">${escapeAttr(st)}</option>`).join('')}
                        </select>`;
                    } 
                    else if (col.key === 'agingDelivery' && displayVal !== '-') {
                        const ag = parseInt(displayVal, 10);
                        if (!isNaN(ag)) {
                            const agBadge = ag >= 0 ? 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400' : 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';
                            const label = ag > 0 ? `+${ag} days` : (ag < 0 ? `${ag} days` : '0 days (On Time)');
                            displayVal = `<span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${agBadge}">${label}</span>`;
                        }
                    }
                    else if (col.key === 'outflowType') {
                        const rawType = String(row.outflowType || 'REGULAR_EXPENSE').toUpperCase();
                        const badgeMap = {
                            REGULAR_EXPENSE: { text: 'Regular Expense', cls: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300' },
                            BANK_LOAN_USED: { text: 'Bank Loan Used', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300' },
                            BANK_LOAN_PAID: { text: 'Bank Loan Paid', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300' }
                        };
                        const info = badgeMap[rawType] || badgeMap.REGULAR_EXPENSE;
                        displayVal = `<span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${info.cls}">${info.text}</span>`;
                    }
                    else if (col.key === 'inflowType') {
                        const rawInf = String(row.inflowType || 'INVESTOR_CASH').toUpperCase();
                        const infBadgeMap = {
                            INVESTOR_CASH: { text: 'Investor Cash', cls: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400' },
                            LOAN_SCF_PLAFOND: { text: 'Loan / SCF / Plafond', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300' }
                        };
                        const info = infBadgeMap[rawInf] || infBadgeMap.INVESTOR_CASH;
                        displayVal = `<span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${info.cls}">${info.text}</span>`;
                    }
                    else if (col.key === 'shareProfit' && displayVal !== '-') {
                        const pctNum = parseFloat(displayVal.toString().replace(/,/g, '.'));
                        displayVal = (!isNaN(pctNum) && pctNum !== 0) ? `${window.formatNum(pctNum)}%` : '-';
                    }
                    else if (col.key === 'proofFiles') {
                        const files = Array.isArray(row.proofFiles) ? row.proofFiles : [];
                        if (files.length > 0) {
                            const first = files[0];
                            const extra = files.length > 1 ? ` (+${files.length - 1})` : '';
                            const fPath = String(first.filePath || '').replace(/"/g, '&quot;');
                            const fName = String(first.fileName || 'View').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                            displayVal = `<div class="inline-flex items-center gap-1.5">
                                <a href="${fPath}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 rounded bg-green-50 dark:bg-green-500/15 px-2 py-0.5 text-xs font-bold text-green-700 dark:text-green-300 hover:underline max-w-[140px] truncate" title="${fName}">${fName}${extra}</a>
                                <button type="button" onclick="window.openProofModalForRow('${window.currentActiveTab}', '${row.id}')" class="rounded bg-brand-50 dark:bg-brand-500/15 px-2.5 py-0.5 text-[11px] font-bold text-brand-600 dark:text-brand-300 hover:bg-brand-100">Receipt (${files.length})</button>
                            </div>`;
                        } else {
                            displayVal = `<button type="button" onclick="window.openProofModalForRow('${window.currentActiveTab}', '${row.id}')" class="rounded border border-dashed border-gray-300 dark:border-gray-600 px-2.5 py-0.5 text-[11px] font-semibold text-gray-500 hover:border-brand-500 hover:text-brand-600">Receipt</button>`;
                        }
                    }
                    else if (['quantity', 'qty', 'unitPrice', 'subtotal', 'taxableAmount', 'taxAmount', 'total', 'purchasePrice', 'totalPrice', 'paymentAmount', 'feePerEa', 'totalFeeUser1', 'feePerUnitUser2', 'totalFeeUser2', 'subtotalFee', 'packingFee', 'deliveryFee', 'officialMeetingFee', 'totalFee', 'totalCogs', 'nominal', 'profit', 'amount'].includes(col.key) && displayVal !== '-') {
                        const numVal = parseFloat(displayVal.toString().replace(/,/g, ''));
                        if (!isNaN(numVal)) {
                            displayVal = new Intl.NumberFormat('id-ID').format(numVal);
                        }
                    }
                    tbHtml += `<td class="px-5 py-3 border-r border-gray-100 dark:border-gray-800 last:border-0 align-middle text-gray-700 dark:text-gray-300 whitespace-nowrap">${displayVal}</td>`;
                }
            });
            const isLockedPurchasingExp = window.currentActiveTab === 'expenses' && String(row.sourceType || '').toUpperCase() === 'PURCHASING';
            const delBtnHtml = isLockedPurchasingExp
                ? `<button type="button" disabled title="Auto-posted from Purchasing Data — delete from Purchasing Data tab" class="text-gray-400 font-semibold px-3 py-1.5 bg-gray-100 dark:bg-gray-800 rounded cursor-not-allowed">Auto (Pur)</button>`
                : `<button onclick="window.confirmDelete('${row.id}', '${window.currentActiveTab}')" class="text-red-500 font-bold hover:text-red-700 px-3 py-1.5 bg-red-50 dark:bg-red-500/10 rounded transition-colors">Delete</button>`;
            tbHtml += `<td class="px-4 sm:px-5 py-3 text-right md:sticky md:right-0 bg-white dark:bg-gray-900 md:shadow-[-5px_0_10px_-5px_rgba(0,0,0,0.05)] border-l border-gray-100 dark:border-gray-800 align-middle whitespace-nowrap">
                <button onclick="window.openEditModal('${row.id}')" class="text-blue-500 font-bold hover:text-blue-700 mr-2 px-3 py-1.5 bg-blue-50 dark:bg-blue-500/10 rounded transition-colors">Edit</button>
                ${delBtnHtml}
            </td></tr>`;
        });
        tbody.innerHTML = tbHtml;
    };

    window.handleSearch = function() {
        const q = document.getElementById('searchInput').value || '';
        window.filteredData = applyDataTablesFilters(window.currentData, window.currentActiveTab, q);
        window.drawTableHTML();
    };

    function showImportResultModal(opts) {
        window.showFeedbackModal(opts);
    }

    const IMPORT_TAB_CONFIG = {
        po: {
            label: 'Purchase Orders',
            expectedNames: ['po number', 'po item number', 'po date', 'description', 'quantity', 'unit price', 'subtotal'],
            requiredAny: ['po number'],
            friendlyRequired: 'PO Number'
        },
        invoice: {
            label: 'Invoices',
            expectedNames: ['invoice number', 'purchase order number', 'po number', 'invoice date', 'qty', 'unit price', 'subtotal', 'total'],
            requiredAny: ['invoice number'],
            friendlyRequired: 'Invoice Number'
        },
        purchasing: {
            label: 'Purchasing Data',
            expectedNames: ['po number', 'material number', 'material description', 'description', 'qty', 'unit price', 'total price', 'payment settled', 'payment amount', 'fee/unit (user 1)', 'total need to be paid', 'total cogs', 'uom'],
            requiredAny: ['po number', 'material number', 'material description', 'description'],
            friendlyRequired: 'PO Number, Material Number, or Material Description'
        },
        investor: {
            label: 'Investor',
            expectedNames: ['nama investor', 'no saham/register', 'invest tanggal', 'nominal', 'share pofit', 'share profit', 'profit', 'total', 'untuk modal', 'status pengembalian'],
            requiredAny: ['nama investor', 'nominal'],
            friendlyRequired: 'Nama Investor or Nominal'
        },
        expenses: {
            label: 'Outflow Cash',
            expectedNames: ['date', 'expense date', 'payment', 'payment description', 'po', 'po number', 'po item', 'amount', 'outflow marking', 'outflow type', 'marking', 'credit facility', 'credit category', 'payment method', 'status', 'notes'],
            requiredAny: ['payment', 'payment description', 'amount', 'date', 'expense date'],
            friendlyRequired: 'Date, Payment (or Payment Description), or Amount'
        },
        inflow: {
            label: 'Inflow Cash',
            expectedNames: ['date', 'inflow date', 'description', 'inflow description', 'inflow type', 'inflow marking', 'credit facility', 'credit category', 'po', 'po number', 'po item', 'amount', 'payment method', 'notes'],
            requiredAny: ['description', 'inflow description', 'amount', 'date', 'inflow date'],
            friendlyRequired: 'Date, Description, or Amount'
        }
    };

    window.triggerExcelImport = function() {
        let fileInput = document.getElementById('excelImportInput');
        if (!fileInput) {
            fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.id = 'excelImportInput';
            fileInput.accept = '.xlsx, .xls, .csv';
            fileInput.style.display = 'none';
            document.body.appendChild(fileInput);

            fileInput.addEventListener('change', function(e) {
                const file = e.target.files[0];
                if (!file) return;

                const ext = file.name.split('.').pop().toLowerCase();
                if (['xml', 'cxml'].includes(ext)) {
                    showImportResultModal({
                        status: 'warning',
                        title: 'Wrong File Type for This Page',
                        subtitle: file.name,
                        message: 'Ariba cXML (.xml) files are only used in Data Entry → Invoice tab.',
                        reasons: ['This upload button only accepts Excel or CSV spreadsheets (.xlsx, .xls, .csv).'],
                        tip: 'Go to Data Entry → Invoice to upload Ariba cXML files, or choose an Excel file here.'
                    });
                    fileInput.value = '';
                    return;
                }

                const reader = new FileReader();
                reader.onload = function(evt) {
                    try {
                        const data = new Uint8Array(evt.target.result);
                        const workbook = XLSX.read(data, { type: 'array', cellNF: true, cellDates: false });
                        const activeTab = window.currentActiveTab;
                        const parsed = parseExcelWorkbook(workbook, activeTab);

                        if (!parsed || parsed.error) {
                            showImportResultModal({
                                status: 'warning',
                                title: 'Could Not Read Spreadsheet Columns',
                                subtitle: file.name,
                                message: parsed?.message || 'This spreadsheet does not match the selected tab.',
                                reasons: parsed?.reasons || [],
                                tip: parsed?.tip || 'Click "Export Excel" on this tab to download a sample spreadsheet and compare the column headings.'
                            });
                            return;
                        }

                        if (!parsed.rows || parsed.rows.length === 0) {
                            showImportResultModal({
                                status: 'warning',
                                title: 'No Data Rows Found',
                                subtitle: `${file.name} • Sheet "${parsed.sheetName}"`,
                                message: `We found your column headings on Row ${parsed.headerRow}, but there were no filled data rows below it.`,
                                reasons: ['Every row below the heading row was empty.'],
                                tip: 'Make sure the spreadsheet has data rows directly under the column headings.'
                            });
                            return;
                        }

                        uploadImportData(parsed.rows, activeTab, {
                            fileName: file.name,
                            sheetName: parsed.sheetName,
                            headerRow: parsed.headerRow
                        });
                    } catch (err) {
                        console.error('Excel/CSV import error:', err);
                        showImportResultModal({
                            status: 'error',
                            title: 'Could Not Open This File',
                            subtitle: file.name,
                            message: 'We could not read this Excel or CSV file.',
                            reasons: ['The file may be damaged, password-protected, or saved in an unsupported format.'],
                            tip: 'Try opening the file in Excel and re-saving it as a standard .xlsx workbook.'
                        });
                    }
                };
                reader.readAsArrayBuffer(file);
            });
        }
        fileInput.value = '';
        fileInput.click();
    };

    function parseExcelWorkbook(workbook, activeTab) {
        if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
            return { error: true, message: 'This Excel file does not contain any sheets.' };
        }
        if (activeTab === 'purchasing' && isPurchasingMultiSheetWorkbook(workbook)) {
            return parsePurchasingMultiSheetWorkbook(workbook, XLSX);
        }
        const cfg = IMPORT_TAB_CONFIG[activeTab] || IMPORT_TAB_CONFIG.invoice;
        let bestCandidate = null;

        // Scan sheets to find the sheet & row (within top 25 rows) that holds the real column headers
        for (const sheetName of workbook.SheetNames) {
            const sheet = workbook.Sheets[sheetName];
            if (!sheet || !sheet['!ref']) continue;
            const range = XLSX.utils.decode_range(sheet['!ref']);
            const maxScanRow = Math.min(range.e.r, range.s.r + 25);

            for (let r = range.s.r; r <= maxScanRow; r++) {
                const rowHeaders = [];
                for (let c = range.s.c; c <= range.e.c; c++) {
                    const addr = XLSX.utils.encode_cell({ r, c });
                    const cell = sheet[addr];
                    const h = cell ? String(cell.w || cell.v || '').replace(/\s+/g, ' ').trim() : '';
                    rowHeaders.push(h);
                }
                const lowerSet = new Set(rowHeaders.map(h => h.toLowerCase()).filter(Boolean));
                let score = 0;
                cfg.expectedNames.forEach(name => { if (lowerSet.has(name)) score++; });
                const hasRequired = cfg.requiredAny.some(name => lowerSet.has(name));

                if (!bestCandidate || score > bestCandidate.score || (score === bestCandidate.score && hasRequired && !bestCandidate.hasRequired)) {
                    bestCandidate = { sheetName, sheet, range, headerRowIdx: r, headers: rowHeaders, score, hasRequired };
                }
            }
        }

        if (!bestCandidate) {
            return { error: true, message: 'The spreadsheet appears to be completely empty.' };
        }

        if (bestCandidate.score === 0 || !bestCandidate.hasRequired) {
            const topCols = [];
            for (let c = bestCandidate.range.s.c; c <= bestCandidate.range.e.c; c++) {
                const cell = bestCandidate.sheet[XLSX.utils.encode_cell({ r: bestCandidate.range.s.r, c })];
                const txt = cell ? String(cell.w || cell.v || '').replace(/\s+/g, ' ').trim() : '';
                if (txt) topCols.push(txt);
            }
            return {
                error: true,
                message: `This file does not appear to have the column headings needed for "${cfg.label}".`,
                reasons: [
                    `Checked sheet "${bestCandidate.sheetName}" (first ${Math.min(25, bestCandidate.range.e.r - bestCandidate.range.s.r + 1)} rows).`,
                    `Required column headings: ${cfg.friendlyRequired}.`,
                    topCols.length > 0 ? `Top row text found instead: ${topCols.slice(0, 6).join(', ')}.` : 'The top rows had no recognizable column headings.'
                ],
                tip: `Check that you selected the "${cfg.label}" tab above, or click "Export Excel" to see the exact column names expected.`
            };
        }

        const rows = parseExcelSheetRowsFromHeader(bestCandidate.sheet, bestCandidate.range, bestCandidate.headerRowIdx, bestCandidate.headers);
        return {
            error: false,
            sheetName: bestCandidate.sheetName,
            headerRow: bestCandidate.headerRowIdx + 1,
            rows
        };
    }

    function parseExcelSheetRowsFromHeader(sheet, range, headerRowIdx, headers) {

        const dateHeaders = new Set([
            'po date', 'need by', 'invoice date', 'schedule payment (45)', 'schedule payment (60)',
            'due date', 'date finished', 'actual finished', 'payment fee date', 'date fee payment (user 1)', 'date fee payment (user 2)',
            'invest tanggal', 'tanggal pelunasan', 'tanggal transfer', 'date', 'expense date'
        ]);
        const pctHeaders = new Set(['tax rate', 'share pofit', 'share profit']);
        const textCodeHeaders = new Set([
            'purchase order number', 'po number', 'po', 'po item', 'order item', 'po item number', 'invoice number',
            'item number', 'part no', 'part number', 'customer part number', 'material number',
            'company code', 'purchase group', 'purchase organization', 'payment term', 'payment terms',
            'no saham/register'
        ]);

        const rows = [];
        for (let R = headerRowIdx + 1; R <= range.e.r; R++) {
            const rowObj = { _excelRow: R + 1 };
            let hasAnyValue = false;

            for (let C = range.s.c; C <= range.e.c; C++) {
                const header = headers[C - range.s.c];
                if (!header) continue;
                const addr = XLSX.utils.encode_cell({ r: R, c: C });
                const cell = sheet[addr];
                if (!cell || cell.v === undefined || cell.v === null || cell.v === '') {
                    rowObj[header] = '';
                    continue;
                }

                hasAnyValue = true;
                const hLower = header.toLowerCase();

                // Date cell handling (Excel serial date or DD/MM/YY / DD/MM/YYYY text)
                if (dateHeaders.has(hLower)) {
                    if (cell.t === 'n' && XLSX.SSF && typeof XLSX.SSF.parse_date_code === 'function') {
                        const dc = XLSX.SSF.parse_date_code(cell.v);
                        if (dc && dc.y && dc.m && dc.d) {
                            rowObj[header] = `${String(dc.y).padStart(4, '0')}-${String(dc.m).padStart(2, '0')}-${String(dc.d).padStart(2, '0')}`;
                            continue;
                        }
                    }
                    rowObj[header] = String(cell.w || cell.v || '').trim();
                    continue;
                }

                // Percentage cell handling (e.g. Excel 0.11 formatted as 11,00% or text "11,00%")
                if (pctHeaders.has(hLower)) {
                    if (cell.t === 'n') {
                        const isPctFmt = String(cell.z || '').includes('%') || (cell.v > 0 && cell.v < 1);
                        rowObj[header] = isPctFmt ? String(Math.round(cell.v * 10000) / 100) : String(cell.v);
                    } else {
                        const s = String(cell.w || cell.v || '').replace(/%/g, '').trim();
                        rowObj[header] = String(window.parseNum(s));
                    }
                    continue;
                }

                // Preserve leading zeros for document/part IDs
                if (textCodeHeaders.has(hLower)) {
                    rowObj[header] = String(cell.w !== undefined ? cell.w : cell.v).trim();
                    continue;
                }

                if (cell.t === 'n') {
                    rowObj[header] = String(cell.v);
                } else {
                    rowObj[header] = String(cell.w || cell.v || '').trim();
                }
            }

            if (hasAnyValue) rows.push(rowObj);
        }
        return rows;
    }

    function uploadImportData(rows, type, meta = {}) {
        const subInfo = [meta.fileName, meta.sheetName ? `Sheet "${meta.sheetName}"` : '', meta.headerRow ? `Headers on Row ${meta.headerRow}` : ''].filter(Boolean).join(' • ');
        fetch(`/admin/api/manage_records.php?action=import&type=${type}`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rows)
        })
        .then(async r => {
            const raw = await r.text();
            let res;
            try {
                res = JSON.parse(raw);
            } catch (parseErr) {
                throw new Error('The server returned an unexpected response while saving your spreadsheet.');
            }
            if (res.success && res.count > 0) {
                const skipNote = res.skipped > 0 ? ` (${res.skipped} empty or incomplete rows were skipped.)` : '';
                showImportResultModal({
                    status: 'success',
                    title: 'Import Successful',
                    subtitle: subInfo,
                    message: `Successfully saved ${res.count} records into ${(IMPORT_TAB_CONFIG[type]?.label || 'Database')}.${skipNote}`,
                    reasons: Array.isArray(res.reasons) && res.skipped > 0 ? res.reasons : []
                });
                window.renderTable(type);
            } else {
                showImportResultModal({
                    status: 'warning',
                    title: 'No Records Were Saved',
                    subtitle: subInfo,
                    message: res.message || 'None of the rows in this spreadsheet could be saved.',
                    reasons: Array.isArray(res.reasons) && res.reasons.length > 0 ? res.reasons : ['Check that your rows have valid values in the required columns.'],
                    tip: 'Review the rows listed above, or click "Export Excel" on this tab to compare with the expected format.'
                });
            }
        })
        .catch(err => {
            console.error('Import error:', err);
            showImportResultModal({
                status: 'error',
                title: 'Import Could Not Finish',
                subtitle: subInfo,
                message: (err && err.message) ? err.message : 'Unable to reach the server while importing.',
                reasons: ['Please check your internet connection and make sure you are still signed in.'],
                tip: 'If the problem persists after refreshing the page, contact your administrator.'
            });
        });
    }

    // Import button now natively rendered inside data-tables.html toolbar

    // ==========================================
    // 6. MASTER DATA MANAGEMENT TAB
    // ==========================================
    window.renderMasterDataTab = function() {
        const mainContainer = document.getElementById('tableContainer') || document.querySelector('.overflow-x-auto');
        const userContainer = document.getElementById('userContainer');
        const masterContainer = document.getElementById('masterDataContainer');
        const creditContainer = document.getElementById('creditContainer');

        if (mainContainer) mainContainer.classList.add('hidden');
        if (userContainer) userContainer.classList.add('hidden');
        if (creditContainer) creditContainer.classList.add('hidden');
        if (masterContainer) masterContainer.classList.remove('hidden');

        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('sub') === 'onedrive' || urlParams.get('onedrive')) {
            window.switchMasterSubTab('onedrive');
            return;
        }
        window.fetchAndDrawMasterData();
    };

    window.renderDataTablesCredits = function(creditsObj, endingBalanceObj = null) {
        if (!creditsObj) return;
        const totals = creditsObj.totals || { totalLimit: 0, usedBalance: 0, availableBalance: 0 };
        const elLim = document.getElementById('dt-credit-total-limit');
        const elUsed = document.getElementById('dt-credit-total-used');
        const elAvail = document.getElementById('dt-credit-total-available');
        if (elLim) elLim.textContent = window.formatCreditMoney(totals.totalLimit);
        if (elUsed) elUsed.textContent = window.formatCreditMoney(totals.usedBalance);
        if (elAvail) elAvail.textContent = window.formatCreditMoney(totals.availableBalance);

        const cardsBox = document.getElementById('dtCreditCategoryCards');
        if (cardsBox) cardsBox.innerHTML = window.renderCreditCardsHtml(creditsObj, 'window.openCreditUpdateModal', 'Update', true);

        const ebSrc = endingBalanceObj || window.endingBalanceCache;
        if (ebSrc && typeof window.renderEndingBalanceSuite === 'function') {
            window.renderEndingBalanceSuite(ebSrc, { prefix: 'dt-', editable: true });
        }

        const logsBody = document.getElementById('dtCreditLogsTbody');
        if (logsBody) window.renderCreditLogsTbody(logsBody, creditsObj.recent_logs || []);
    };

    window.renderCreditTab = async function() {
        window.currentActiveTab = 'credit';
        const mainContainer = document.getElementById('tableContainer') || document.querySelector('.overflow-x-auto');
        const userContainer = document.getElementById('userContainer');
        const masterContainer = document.getElementById('masterDataContainer');
        const creditContainer = document.getElementById('creditContainer');

        if (mainContainer) mainContainer.classList.add('hidden');
        if (userContainer) userContainer.classList.add('hidden');
        if (masterContainer) masterContainer.classList.add('hidden');
        if (creditContainer) creditContainer.classList.remove('hidden');

        window.initSharedCreditModal();
        window.initSharedEbAdjustModal();
        const logsBody = document.getElementById('dtCreditLogsTbody');
        if (logsBody) logsBody.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-gray-500">Loading credit balances from database...</td></tr>`;

        try {
            const credits = await window.fetchCreditsSnapshot(200);
            window.renderDataTablesCredits(credits, window.endingBalanceCache);
        } catch (err) {
            if (logsBody) logsBody.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-red-500">${err.message || 'Failed to load credit balances.'}</td></tr>`;
        }
    };

    window.switchMasterSubTab = function(entity) {
        window.currentMasterTab = entity;
        const btnMap = {
            uom: 'subTabUom',
            category: 'subTabCat',
            manufacture: 'subTabMfg',
            status: 'subTabStatus',
            operation: 'subTabOp',
            onedrive: 'subTabOneDrive'
        };
        Object.keys(btnMap).forEach(e => {
            const btn = document.getElementById(btnMap[e]);
            if (btn) btn.className = e === entity ? 'px-3 h-[34px] text-xs font-semibold rounded-lg bg-brand-500 text-white' : 'px-3 h-[34px] text-xs font-semibold rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300';
        });
        const tblWrap = document.getElementById('masterTableWrapper');
        const crudBtns = document.getElementById('masterCrudActions');
        const odPanel = document.getElementById('oneDriveConfigPanel');
        if (entity === 'onedrive') {
            if (tblWrap) tblWrap.classList.add('hidden');
            if (crudBtns) crudBtns.classList.add('hidden');
            if (odPanel) odPanel.classList.remove('hidden');
            if (typeof window.loadOneDriveStatus === 'function') window.loadOneDriveStatus();
            return;
        }
        if (tblWrap) tblWrap.classList.remove('hidden');
        if (crudBtns) crudBtns.classList.remove('hidden');
        if (odPanel) odPanel.classList.add('hidden');

        if (!window.cachedMasterData || (entity === 'status' && (!Array.isArray(window.cachedMasterData.investorStatuses) || !Array.isArray(window.cachedMasterData.expenseStatuses)))) {
            window.fetchAndDrawMasterData();
        } else {
            window.drawMasterTable();
        }
    };

    window.loadOneDriveStatus = async function() {
        const badgeEl = document.getElementById('odStatusBadge');
        const infoEl = document.getElementById('odConnectedAccountInfo');
        const disBtn = document.getElementById('odDisconnectBtn');
        const bannerEl = document.getElementById('odNoticeBanner');
        const odParam = new URLSearchParams(window.location.search).get('onedrive');
        const odMsg = new URLSearchParams(window.location.search).get('msg');
        if (bannerEl) {
            if (odParam === 'connected') {
                bannerEl.className = 'rounded-lg px-4 py-2.5 text-xs font-semibold bg-green-50 text-green-700 border border-green-200';
                bannerEl.textContent = 'Microsoft OneDrive account connected successfully! Receipt uploads will now sync to your company OneDrive.';
                bannerEl.classList.remove('hidden');
            } else if (odParam === 'missing_config') {
                bannerEl.className = 'rounded-lg px-4 py-2.5 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200';
                bannerEl.textContent = 'Please save your Azure Client ID & Client Secret first before connecting.';
                bannerEl.classList.remove('hidden');
            } else if (odParam === 'error') {
                bannerEl.className = 'rounded-lg px-4 py-2.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200';
                bannerEl.textContent = odMsg || 'OneDrive connection failed.';
                bannerEl.classList.remove('hidden');
            } else {
                bannerEl.classList.add('hidden');
            }
        }
        try {
            const res = await (await fetch('/admin/api/onedrive_auth.php?action=status', { credentials: 'same-origin', cache: 'no-store' })).json();
            if (!res || !res.success) return;
            const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
            setVal('odTenantId', res.tenantId || 'common');
            setVal('odClientId', res.clientId || '');
            setVal('odFolderPath', res.folderPath || 'CTI Transaction Receipts');
            setVal('odRedirectUri', res.redirectUri || '');
            if (res.connected) {
                if (badgeEl) {
                    badgeEl.className = 'inline-flex rounded-full px-3 py-1 text-xs font-bold bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300';
                    badgeEl.textContent = 'Connected';
                }
                if (infoEl) infoEl.innerHTML = `Connected as: <strong>${res.accountName || 'Microsoft User'}</strong> (${res.accountEmail || '-'})`;
                if (disBtn) disBtn.classList.remove('hidden');
            } else {
                if (badgeEl) {
                    badgeEl.className = 'inline-flex rounded-full px-3 py-1 text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300';
                    badgeEl.textContent = res.configured ? 'Ready to Connect' : 'Not Configured';
                }
                if (infoEl) infoEl.textContent = 'Not connected yet — receipts still save cleanly on the server.';
                if (disBtn) disBtn.classList.add('hidden');
            }
        } catch (e) {}
    };

    window.saveOneDriveConfig = async function() {
        const tenantId = document.getElementById('odTenantId')?.value.trim() || 'common';
        const clientId = document.getElementById('odClientId')?.value.trim() || '';
        const clientSecret = document.getElementById('odClientSecret')?.value.trim() || '';
        const folderPath = document.getElementById('odFolderPath')?.value.trim() || 'CTI Transaction Receipts';
        if (!clientId) return alert('Application (Client) ID is required.');
        const res = await (await fetch('/admin/api/onedrive_auth.php?action=save_config', {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tenantId, clientId, clientSecret, folderPath, enabled: true })
        })).json();
        if (res && res.success) {
            window.showStatusToast(res.message || 'OneDrive settings saved.');
            window.loadOneDriveStatus();
        } else {
            alert((res && res.message) || 'Failed to save OneDrive config.');
        }
    };

    window.disconnectOneDrive = async function() {
        if (!confirm('Disconnect your Microsoft OneDrive account? Server copies remain untouched.')) return;
        const res = await (await fetch('/admin/api/onedrive_auth.php?action=disconnect', { method: 'POST', credentials: 'same-origin' })).json();
        if (res && res.success) {
            window.showStatusToast(res.message || 'Disconnected.');
            window.loadOneDriveStatus();
        }
    };

    window.fetchAndDrawMasterData = function() {
        fetch('/admin/api/manage_master.php?action=get_all', { credentials: 'same-origin', cache: 'no-store' })
        .then(r => r.json())
        .then(res => {
            if (res.success) {
                window.cachedMasterData = res;
                window.drawMasterTable();
            } else {
                const tbody = document.getElementById('masterTbody');
                if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="px-5 py-8 text-center text-red-500 font-medium">${res.message || 'Failed to load master data.'}</td></tr>`;
            }
        })
        .catch(err => {
            console.error('Fetch Master Data Error:', err);
            const tbody = document.getElementById('masterTbody');
            if (tbody) tbody.innerHTML = '<tr><td colspan="10" class="px-5 py-8 text-center text-red-500 font-medium">Error loading master data. Check console or network tab.</td></tr>';
        });
    };

    window.drawMasterTable = function() {
        const thead = document.getElementById('masterThead'), tbody = document.getElementById('masterTbody');
        if (!thead || !tbody) return;

        const tab = window.currentMasterTab;
        let th = '<tr>', tb = '';

        if (tab === 'uom') {
            th += '<th class="px-5 py-3 border-r border-gray-200">Code</th><th class="px-5 py-3 border-r border-gray-200">Description</th><th class="px-5 py-3 text-right">Actions</th></tr>';
            const list = window.cachedMasterData.uom || [];
            tb = list.map(item => `<tr>
                <td class="px-5 py-3 font-bold border-r border-gray-100">${item.code}</td>
                <td class="px-5 py-3 border-r border-gray-100">${item.description || '-'}</td>
                <td class="px-5 py-3 text-right whitespace-nowrap">
                  <button onclick="window.editMasterRecord('uom', ${item.id})" class="text-blue-500 font-bold hover:text-blue-700 bg-blue-50 px-3 py-1 rounded transition-colors mr-2">Edit</button>
                  <button onclick="window.deleteMasterRecord('uom', ${item.id})" class="text-red-500 font-bold hover:text-red-700 bg-red-50 px-3 py-1 rounded transition-colors">Delete</button>
                </td>
            </tr>`).join('');
        } else if (tab === 'category') {
            th += '<th class="px-5 py-3 border-r border-gray-200">Category Name</th><th class="px-5 py-3 text-right">Actions</th></tr>';
            const list = window.cachedMasterData.categories || [];
            tb = list.map(item => `<tr>
                <td class="px-5 py-3 font-bold border-r border-gray-100">${item.name}</td>
                <td class="px-5 py-3 text-right whitespace-nowrap">
                  <button onclick="window.editMasterRecord('category', ${item.id})" class="text-blue-500 font-bold hover:text-blue-700 bg-blue-50 px-3 py-1 rounded transition-colors mr-2">Edit</button>
                  <button onclick="window.deleteMasterRecord('category', ${item.id})" class="text-red-500 font-bold hover:text-red-700 bg-red-50 px-3 py-1 rounded transition-colors">Delete</button>
                </td>
            </tr>`).join('');
        } else if (tab === 'manufacture') {
            th += '<th class="px-5 py-3 border-r border-gray-200">Manufacturer Name</th><th class="px-5 py-3 text-right">Actions</th></tr>';
            const list = window.cachedMasterData.manufactures || [];
            tb = list.map(item => `<tr>
                <td class="px-5 py-3 font-bold border-r border-gray-100">${item.name}</td>
                <td class="px-5 py-3 text-right whitespace-nowrap">
                  <button onclick="window.editMasterRecord('manufacture', ${item.id})" class="text-blue-500 font-bold hover:text-blue-700 bg-blue-50 px-3 py-1 rounded transition-colors mr-2">Edit</button>
                  <button onclick="window.deleteMasterRecord('manufacture', ${item.id})" class="text-red-500 font-bold hover:text-red-700 bg-red-50 px-3 py-1 rounded transition-colors">Delete</button>
                </td>
            </tr>`).join('');
        } else if (tab === 'status') {
            th += '<th class="px-5 py-3 border-r border-gray-200">Type</th><th class="px-5 py-3 border-r border-gray-200">Status Name</th><th class="px-5 py-3 text-right">Actions</th></tr>';
            const list = [
                ...(window.cachedMasterData.poStatuses || []).map(x => ({ ...x, type: 'PO' })),
                ...(window.cachedMasterData.invStatuses || []).map(x => ({ ...x, type: 'Invoice' })),
                ...(window.cachedMasterData.investorStatuses || []).map(x => ({ ...x, type: 'Investor' })),
                ...(window.cachedMasterData.expenseStatuses || []).map(x => ({ ...x, type: 'Expenses' }))
            ];
            tb = list.map(item => `<tr>
                <td class="px-5 py-3 uppercase font-semibold text-brand-500 border-r border-gray-100">${item.type}</td>
                <td class="px-5 py-3 font-bold border-r border-gray-100">${item.name}</td>
                <td class="px-5 py-3 text-right whitespace-nowrap">
                  <button onclick="window.editMasterRecord('status', ${item.id})" class="text-blue-500 font-bold hover:text-blue-700 bg-blue-50 px-3 py-1 rounded transition-colors mr-2">Edit</button>
                  <button onclick="window.deleteMasterRecord('status', ${item.id})" class="text-red-500 font-bold hover:text-red-700 bg-red-50 px-3 py-1 rounded transition-colors">Delete</button>
                </td>
            </tr>`).join('');
        } else if (tab === 'operation') {
            th += '<th class="px-5 py-3 border-r border-gray-200">Company Code</th><th class="px-5 py-3 border-r border-gray-200">Customer</th><th class="px-5 py-3 border-r border-gray-200">Purch Org</th><th class="px-5 py-3 border-r border-gray-200">Purch Group</th><th class="px-5 py-3 border-r border-gray-200">Req Address</th><th class="px-5 py-3 border-r border-gray-200">Delivery Term</th><th class="px-5 py-3 border-r border-gray-200">Transport Term</th><th class="px-5 py-3 border-r border-gray-200">Trans Desc</th><th class="px-5 py-3 border-r border-gray-200">Trans Loc</th><th class="px-5 py-3 text-right whitespace-nowrap">Actions</th></tr>';
            const list = window.cachedMasterData.operations || [];
            tb = list.map(item => `<tr>
                <td class="px-5 py-3 border-r border-gray-100">${item.company_code}</td>
                <td class="px-5 py-3 border-r border-gray-100 text-xs">${item.customer}</td>
                <td class="px-5 py-3 border-r border-gray-100">${item.purchase_org}</td>
                <td class="px-5 py-3 border-r border-gray-100 font-bold">${item.purchase_group}</td>
                <td class="px-5 py-3 border-r border-gray-100 text-xs">${item.requisitioner_address}</td>
                <td class="px-5 py-3 border-r border-gray-100">${item.delivery_term}</td>
                <td class="px-5 py-3 border-r border-gray-100 font-bold text-brand-500">${item.transport_term}</td>
                <td class="px-5 py-3 border-r border-gray-100 text-xs">${item.transport_term_desc}</td>
                <td class="px-5 py-3 border-r border-gray-100 text-xs">${item.transport_location}</td>
                <td class="px-5 py-3 text-right whitespace-nowrap">
                  <button onclick="window.editMasterRecord('operation', ${item.id})" class="text-blue-500 font-bold hover:text-blue-700 bg-blue-50 px-3 py-1 rounded transition-colors mb-1 md:mb-0 md:mr-2">Edit</button>
                  <button onclick="window.deleteMasterRecord('operation', ${item.id})" class="text-red-500 font-bold hover:text-red-700 bg-red-50 px-3 py-1 rounded transition-colors">Delete</button>
                </td>
            </tr>`).join('');
        }

        thead.innerHTML = th;
        tbody.innerHTML = tb || '<tr><td colspan="10" class="px-5 py-8 text-center text-gray-500">No master records found.</td></tr>';
    };

    function setMasterModalSize(isWide) {
        const card = document.getElementById('addMasterModalCard');
        if (!card) return;
        card.classList.toggle('max-w-2xl', !!isWide);
        card.classList.toggle('max-w-md', !isWide);
    }

    function renderMasterOperationFields(data) {
        const d = data || {};
        return `<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Company Code</label><input type="text" id="mCode" value="${d.company_code || ''}" class="form-input-cti w-full" required /></div>
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Customer</label><input type="text" id="mCust" value="${d.customer || ''}" class="form-input-cti w-full" required /></div>
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Purchase Organization</label><input type="text" id="mOrg" value="${d.purchase_org || ''}" class="form-input-cti w-full" required /></div>
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Purchase Group</label><input type="text" id="mGrp" value="${d.purchase_group || ''}" class="form-input-cti w-full" required /></div>
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Requisitioner Address</label><input type="text" id="mReq" value="${d.requisitioner_address || ''}" class="form-input-cti w-full" required /></div>
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Delivery Term</label><input type="text" id="mDeliv" value="${d.delivery_term || ''}" class="form-input-cti w-full" required /></div>
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Transport Term (e.g. PM, Z39)</label><input type="text" id="mTrans" value="${d.transport_term || ''}" class="form-input-cti w-full" required /></div>
                 <div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Transport Description</label><input type="text" id="mDesc" value="${d.transport_term_desc || ''}" class="form-input-cti w-full" required /></div>
                 <div class="sm:col-span-2"><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Transport Location</label><input type="text" id="mLoc" value="${d.transport_location || ''}" class="form-input-cti w-full" required /></div>
               </div>`;
    }

    window.openAddMasterModal = function() {
        const tab = window.currentMasterTab;
        const title = document.getElementById('addMasterModalTitle');
        const form = document.getElementById('addMasterForm');
        setMasterModalSize(tab === 'operation');
        
        let html = '<input type="hidden" id="mId" value="" />';
        if (tab === 'uom') {
            title.innerText = 'Add UoM';
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Code (e.g. PCS)</label><input type="text" id="mCode" class="form-input-cti w-full uppercase" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Description (Optional)</label><input type="text" id="mDesc" class="form-input-cti w-full" /></div>`;
        } else if (tab === 'category') {
            title.innerText = 'Add Category';
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Category Name</label><input type="text" id="mName" class="form-input-cti w-full" required /></div>`;
        } else if (tab === 'manufacture') {
            title.innerText = 'Add Manufacturer';
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Manufacturer Name</label><input type="text" id="mName" class="form-input-cti w-full" required /></div>`;
        } else if (tab === 'status') {
            title.innerText = 'Add Status';
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Type</label><select id="mType" class="form-input-cti w-full"><option value="po">Purchase Order</option><option value="invoice">Invoice</option><option value="investor">Investor</option><option value="expenses">Expenses</option></select></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Status Name</label><input type="text" id="mName" class="form-input-cti w-full" required /></div>`;
        } else if (tab === 'operation') {
            title.innerText = 'Add Logistics Matrix';
            html += renderMasterOperationFields(null);
        }

        form.innerHTML = html;
        window.showModal('addMasterModal');
    };

    window.editMasterRecord = function(entity, id) {
        const title = document.getElementById('addMasterModalTitle');
        const form = document.getElementById('addMasterForm');
        let data = null;

        if (entity === 'uom') data = window.cachedMasterData.uom.find(x => x.id == id);
        else if (entity === 'category') data = window.cachedMasterData.categories.find(x => x.id == id);
        else if (entity === 'manufacture') data = window.cachedMasterData.manufactures.find(x => x.id == id);
        else if (entity === 'status') data = [
            ...(window.cachedMasterData.poStatuses||[]).map(x => ({ ...x, type: 'PO' })),
            ...(window.cachedMasterData.invStatuses||[]).map(x => ({ ...x, type: 'Invoice' })),
            ...(window.cachedMasterData.investorStatuses||[]).map(x => ({ ...x, type: 'Investor' })),
            ...(window.cachedMasterData.expenseStatuses||[]).map(x => ({ ...x, type: 'Expenses' }))
        ].find(x => x.id == id);
        else if (entity === 'operation') data = window.cachedMasterData.operations.find(x => x.id == id);

        if (!data) return;

        setMasterModalSize(entity === 'operation');
        title.innerText = 'Edit Record';
        let html = `<input type="hidden" id="mId" value="${data.id}" />`;

        if (entity === 'uom') {
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Code</label><input type="text" id="mCode" value="${data.code}" class="form-input-cti w-full uppercase" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Description</label><input type="text" id="mDesc" value="${data.description||''}" class="form-input-cti w-full" /></div>`;
        } else if (entity === 'category' || entity === 'manufacture') {
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Name</label><input type="text" id="mName" value="${data.name}" class="form-input-cti w-full" required /></div>`;
        } else if (entity === 'status') {
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Type</label><select id="mType" class="form-input-cti w-full"><option value="po" ${data.type==='PO'?'selected':''}>Purchase Order</option><option value="invoice" ${data.type==='Invoice'?'selected':''}>Invoice</option><option value="investor" ${data.type==='Investor'?'selected':''}>Investor</option><option value="expenses" ${data.type==='Expenses'?'selected':''}>Expenses</option></select></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Status Name</label><input type="text" id="mName" value="${data.name}" class="form-input-cti w-full" required /></div>`;
        } else if (entity === 'operation') {
            html += renderMasterOperationFields(data);
        }

        form.innerHTML = html;
        window.showModal('addMasterModal');
    };

    window.submitMasterForm = function() {
        const tab = window.currentMasterTab;
        const idField = document.getElementById('mId');
        const id = idField && idField.value ? idField.value : null;
        const action = id ? 'edit' : 'add';
        let payload = { id: id };

        if (tab === 'uom') {
            if (!document.getElementById('mCode').value) return alert("Code is required");
            payload.code = document.getElementById('mCode').value;
            payload.description = document.getElementById('mDesc').value;
        } else if (tab === 'category' || tab === 'manufacture') {
            if (!document.getElementById('mName').value) return alert("Name is required");
            payload.name = document.getElementById('mName').value;
        } else if (tab === 'status') {
            if (!document.getElementById('mName').value) return alert("Name is required");
            payload.type = document.getElementById('mType').value;
            payload.name = document.getElementById('mName').value;
        } else if (tab === 'operation') {
            if (!document.getElementById('mCode').value || !document.getElementById('mGrp').value) return alert("Please fill required fields");
            payload.company_code = document.getElementById('mCode').value;
            payload.customer = document.getElementById('mCust').value;
            payload.purchase_org = document.getElementById('mOrg').value;
            payload.purchase_group = document.getElementById('mGrp').value;
            payload.requisitioner_address = document.getElementById('mReq').value;
            payload.delivery_term = document.getElementById('mDeliv').value;
            payload.transport_term = document.getElementById('mTrans').value;
            payload.transport_term_desc = document.getElementById('mDesc').value;
            payload.transport_location = document.getElementById('mLoc').value;
        }

        fetch(`/admin/api/manage_master.php?action=${action}&entity=${tab}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        .then(r => r.json())
        .then(res => {
            if (res.success) {
                window.closeModal('addMasterModal');
                window.fetchAndDrawMasterData();
            } else {
                alert("Save failed: " + (res.message || 'Error'));
            }
        });
    };

    window.deleteMasterRecord = function(entity, id) {
        if (!confirm("Delete this master record?")) return;
        fetch(`/admin/api/manage_master.php?action=delete&entity=${entity}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: id })
        })
        .then(r => r.json())
        .then(res => {
            if (res.success) window.fetchAndDrawMasterData();
            else alert("Delete failed: " + (res.message || 'Error'));
        });
    };

    window.openColumnConfig = function() {
        const box = document.getElementById('colCheckboxes');
        const cols = window.colsDefinition[window.currentActiveTab];
        const activeKeys = window.activeColumns[window.currentActiveTab];
        box.innerHTML = cols.map(c => `<label class="flex items-center gap-3 text-sm font-medium text-gray-700 dark:text-gray-300 p-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 rounded transition-colors"><input type="checkbox" value="${c.key}" class="custom-checkbox col-chk" ${activeKeys.includes(c.key) ? 'checked' : ''} /> ${c.label}</label>`).join('');
        const presets = window.userPresets[window.currentActiveTab] || {};
        const select = document.getElementById('presetSelect');
        select.innerHTML = `<option value="">Custom (No Preset)</option>` + Object.keys(presets).map(p => `<option value="${p}">${p}</option>`).join('');
        document.getElementById('newPresetName').value = '';
        window.showModal('colModal');
    };

    window.selectAllCols = function(isSelect) { document.querySelectorAll('.col-chk').forEach(cb => cb.checked = isSelect); };
    window.loadPresetData = function(presetName) {
        if(!presetName) return;
        const savedKeys = (window.userPresets[window.currentActiveTab] || {})[presetName];
        if(savedKeys) document.querySelectorAll('.col-chk').forEach(cb => { cb.checked = savedKeys.includes(cb.value); });
    };

    window.saveNewPreset = function() {
        const checks = document.querySelectorAll('.col-chk:checked');
        const newCols = Array.from(checks).map(cb => cb.value);
        const name = document.getElementById('newPresetName').value.trim();
        if(!name) return alert('Please enter a preset name.');
        if(newCols.length === 0) return alert('Select at least one column.');

        fetch('/admin/api/manage_presets.php?action=save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ table_type: window.currentActiveTab, preset_name: name, columns: newCols })
        })
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                if (!window.userPresets[window.currentActiveTab]) window.userPresets[window.currentActiveTab] = {};
                window.userPresets[window.currentActiveTab][name] = newCols;
                window.openColumnConfig();
            } else alert('Failed to save preset.');
        });
    };

    window.applyColumnConfig = function() {
        const checks = document.querySelectorAll('.col-chk:checked');
        const newCols = Array.from(checks).map(cb => cb.value);
        if(newCols.length === 0) return alert('Please select at least one column.');
        window.activeColumns[window.currentActiveTab] = newCols;
        window.drawTableHTML();
        window.closeModal('colModal');
    };

    window.openEditModal = function(id) {
        window.editingRecordId = id;
        const row = window.currentData.find(r => String(r.id) === String(id));
        if(!row) return;
        const form = document.getElementById('editDataForm');
        const cols = window.colsDefinition[window.currentActiveTab];

        const dateKeys = ['poDate', 'needBy', 'confirmedDateAriba', 'invoiceDate', 'dueDate', 'schedulePayment45', 'schedulePayment60', 'paymentDate', 'dateFinished', 'actualFinished', 'paymentFeeDate', 'dateFeePaymentUser2', 'investTanggal', 'tanggalPelunasan', 'tanggalTransfer', 'expenseDate', 'inflowDate'];
        const readonlyKeys = window.currentActiveTab === 'purchasing'
            ? ['agingDelivery', 'subtotalFee', 'totalFee']
            : (window.currentActiveTab === 'investor' || window.currentActiveTab === 'expenses' || window.currentActiveTab === 'inflow' ? ['id', 'total'].filter(k => window.currentActiveTab === 'investor' || k === 'id') : []);

        form.innerHTML = cols.filter(c => c.key !== 'proofFiles').map(c => {
          const val = (row[c.key] !== null && row[c.key] !== undefined) ? String(row[c.key]) : '';
          if (c.key === 'outflowType' && window.currentActiveTab === 'expenses') {
            const curMark = (val || 'REGULAR_EXPENSE').toUpperCase();
            return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
                <select name="outflowType" class="form-input-cti bg-transparent w-full">
                  <option value="REGULAR_EXPENSE" ${curMark==='REGULAR_EXPENSE'?'selected':''}>Regular Expense (Cash / Bank Outflow)</option>
                  <option value="BANK_LOAN_USED" ${curMark==='BANK_LOAN_USED'?'selected':''}>Bank Loan Used (Purchase / Expense via Loan)</option>
                  <option value="BANK_LOAN_PAID" ${curMark==='BANK_LOAN_PAID'?'selected':''}>Bank Loan Paid (Repay Bank Loan)</option>
                </select></div>`;
          }
          if (c.key === 'creditCategory' && window.currentActiveTab === 'expenses') {
            const curMark = (row.outflowType || 'REGULAR_EXPENSE').toUpperCase();
            const isDis = curMark === 'REGULAR_EXPENSE';
            return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
                <select name="creditCategory" class="form-input-cti bg-transparent w-full disabled:opacity-50" ${isDis ? 'disabled' : ''}>
                  <option value="">Not Applicable</option>
                  <option value="SCF" ${val==='SCF'?'selected':''}>SCF</option>
                  <option value="Plafond" ${val==='Plafond'?'selected':''}>Plafond</option>
                  <option value="Rekening Koran" ${val==='Rekening Koran'?'selected':''}>Rekening Koran</option>
                </select></div>`;
          }
          if (c.key === 'inflowType' && window.currentActiveTab === 'inflow') {
            const curInf = (val || 'INVESTOR_CASH').toUpperCase();
            return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
                <select name="inflowType" class="form-input-cti bg-transparent w-full">
                  <option value="INVESTOR_CASH" ${curInf==='INVESTOR_CASH'?'selected':''}>Investor Cash</option>
                  <option value="LOAN_SCF_PLAFOND" ${curInf==='LOAN_SCF_PLAFOND'?'selected':''}>Loan / SCF / Plafond Drawdown</option>
                </select></div>`;
          }
          if (c.key === 'creditCategory' && window.currentActiveTab === 'inflow') {
            const curInf = (row.inflowType || 'INVESTOR_CASH').toUpperCase();
            const isDis = curInf === 'INVESTOR_CASH';
            return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
                <select name="creditCategory" class="form-input-cti bg-transparent w-full disabled:opacity-50" ${isDis ? 'disabled' : ''}>
                  <option value="">Not Applicable</option>
                  <option value="SCF" ${val==='SCF'?'selected':''}>SCF</option>
                  <option value="Plafond" ${val==='Plafond'?'selected':''}>Plafond</option>
                  <option value="Rekening Koran" ${val==='Rekening Koran'?'selected':''}>Rekening Koran</option>
                </select></div>`;
          }
          if (c.key === 'taxMode' && window.currentActiveTab === 'purchasing') {
            const curTax = String(val || 'NON_WAPU').toUpperCase() === 'WAPU' ? 'WAPU' : 'NON_WAPU';
            return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
                <select name="taxMode" class="form-input-cti bg-transparent w-full">
                  <option value="NON_WAPU" ${curTax==='NON_WAPU'?'selected':''}>NON WAPU</option>
                  <option value="WAPU" ${curTax==='WAPU'?'selected':''}>WAPU (Add PPN)</option>
                </select></div>`;
          }
          if(c.key === 'status' || c.key === 'statusPengembalian') {
            const statusList = window.getStatusOptions(window.currentActiveTab, val);

            return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
                <select name="${c.key}" class="form-input-cti bg-transparent w-full">
                  <option value="">Select Status</option>
                  ${statusList.map(st => `<option value="${st}" ${val===st?'selected':''}>${st}</option>`).join('')}
                </select></div>`;
          }
          const inputType = dateKeys.includes(c.key) ? 'date' : 'text';
          const cleanDateVal = inputType === 'date' && val ? val.split('T')[0] : val;
          const roAttr = readonlyKeys.includes(c.key) ? 'readonly' : '';
          return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
              <input type="${inputType}" name="${c.key}" value="${cleanDateVal.replace(/"/g, '&quot;')}" ${roAttr} class="form-input-cti bg-transparent w-full ${roAttr ? 'font-semibold text-brand-500' : ''}" /></div>`;
        }).join('') + (window.currentActiveTab === 'purchasing' ? (() => {
            const isTr = row.alreadyTransferred === 1 || row.alreadyTransferred === '1' || row.alreadyTransferred === true;
            const curCat = String(row.creditCategory || '');
            const curFund = String(row.fundingSource || (curCat ? 'DIRECT_LOAN' : 'CASH_POOL')).toUpperCase();
            return `<div class="md:col-span-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/40 p-3.5 space-y-2.5">
              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" name="alreadyTransferred" value="1" ${isTr ? 'checked' : ''} class="h-4 w-4 rounded border-gray-300 text-brand-500" />
                <span class="text-sm font-bold text-gray-800 dark:text-white">Already Transferred Payment</span>
              </label>
              <div id="editPurCreditBox" class="${isTr ? '' : 'hidden'} pt-2 border-t border-gray-200 dark:border-gray-700 space-y-2.5">
                <div class="flex flex-wrap items-center gap-4">
                  <label class="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-200">
                    <input type="radio" name="fundingSource" value="CASH_POOL" ${curFund !== 'DIRECT_LOAN' ? 'checked' : ''} class="edit-pur-credit-cb" />
                    <span>Cash Pool (Regular Outflow)</span>
                  </label>
                  <label class="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-200">
                    <input type="radio" name="fundingSource" value="DIRECT_LOAN" ${curFund === 'DIRECT_LOAN' ? 'checked' : ''} class="edit-pur-credit-cb" />
                    <span>Direct Loan (SCF/Plafond/RK)</span>
                  </label>
                </div>
                <div id="editPurFacilityRow" class="${curFund === 'DIRECT_LOAN' ? '' : 'hidden'} flex flex-wrap items-center gap-4">
                  <span class="text-xs font-semibold text-gray-600 dark:text-gray-300">Credit Facility:</span>
                  ${['Plafond', 'SCF', 'Rekening Koran'].map(cat => `
                    <label class="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-200">
                      <input type="checkbox" name="creditCategory" value="${cat}" ${curCat === cat ? 'checked' : ''} class="edit-pur-credit-cb" />
                      <span>${cat}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
            </div>`;
        })() : (window.currentActiveTab === 'invoice' ? (() => {
            const curAuto = String(row.autoUpdateCredit || 'no').toLowerCase() === 'yes' ? 'yes' : 'no';
            const curCat = String(row.creditCategory || 'SCF') || 'SCF';
            const curTaxMode = String(row.taxMode || 'NON_WAPU').toUpperCase() === 'WAPU' ? 'WAPU' : 'NON_WAPU';
            const curDeduct = row.deductPpn === 1 || row.deductPpn === '1' || row.deductPpn === true;
            const curCustomPaid = (row.customPaidAmount !== null && row.customPaidAmount !== undefined && row.customPaidAmount !== '') ? row.customPaidAmount : (curDeduct ? (row.subtotal || '') : (row.total || ''));
            return `<div class="md:col-span-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/40 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Company Credit Auto-Update (When Paid)</label>
                <select name="autoUpdateCredit" class="form-input-cti bg-white dark:bg-gray-900 w-full">
                  <option value="no" ${curAuto==='no'?'selected':''}>No</option>
                  <option value="yes" ${curAuto==='yes'?'selected':''}>Yes (When Paid)</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Credit Facility</label>
                <select name="creditCategory" class="form-input-cti bg-white dark:bg-gray-900 w-full">
                  <option value="SCF" ${curCat==='SCF'?'selected':''}>SCF</option>
                  <option value="Plafond" ${curCat==='Plafond'?'selected':''}>Plafond</option>
                  <option value="Rekening Koran" ${curCat==='Rekening Koran'?'selected':''}>Rekening Koran</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Tax Transaction Type</label>
                <select name="taxMode" class="form-input-cti bg-white dark:bg-gray-900 w-full">
                  <option value="NON_WAPU" ${curTaxMode==='NON_WAPU'?'selected':''}>NON WAPU</option>
                  <option value="WAPU" ${curTaxMode==='WAPU'?'selected':''}>WAPU</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Custom Paid Amount (IDR)</label>
                <input type="text" name="customPaidAmount" value="${String(curCustomPaid).replace(/"/g, '&quot;')}" class="form-input-cti bg-white dark:bg-gray-900 w-full font-semibold" />
              </div>
              <div class="sm:col-span-2">
                <label class="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-200">
                  <input type="checkbox" name="deductPpn" value="1" ${curDeduct ? 'checked' : ''} class="h-4 w-4 rounded border-gray-300 text-brand-500" />
                  <span>Deduct PPN &mdash; Use Invoice Subtotal when WAPU</span>
                </label>
              </div>
            </div>`;
        })() : '')) + (['purchasing', 'investor', 'expenses', 'inflow'].includes(window.currentActiveTab) ? (() => {
            const rcCnt = parseInt(row.proofCount || 0, 10) || 0;
            return `<div class="md:col-span-2 rounded-xl border border-brand-200 dark:border-brand-500/30 bg-brand-50/40 dark:bg-brand-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div class="text-xs font-bold text-gray-800 dark:text-white">Transfer Receipts (${rcCnt} attached)</div>
                <div class="text-[11px] text-gray-500 dark:text-gray-400">View, upload, replace file, or edit receipt notes for this record.</div>
              </div>
              <button type="button" onclick="window.closeModal('editDataModal'); window.openProofModalForRow('${window.currentActiveTab}', '${row.id}');" class="px-3.5 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold shadow-sm transition-colors">View / Edit Receipts</button>
            </div>`;
        })() : '');

        if (window.currentActiveTab === 'purchasing') {
            const recalcEditPur = (fromTotalPrice = false) => {
                const getVal = (n) => form.querySelector(`[name="${n}"]`);
                const q = parseFloat(getVal('qty')?.value || 0) || 0;
                const up = parseFloat(getVal('purchasePrice')?.value || 0) || 0;
                if (!fromTotalPrice && getVal('totalPrice') && up > 0) {
                    getVal('totalPrice').value = Math.round((q > 0 ? up * q : up) * 100) / 100;
                }
                const totPriceVal = parseFloat(getVal('totalPrice')?.value || 0) || (q > 0 ? up * q : up);
                const taxModeVal = String(getVal('taxMode')?.value || 'NON_WAPU').toUpperCase();
                const isEditWapu = taxModeVal === 'WAPU';
                const ppnPctVal = isEditWapu ? (parseFloat(getVal('ppnPct')?.value || 0) || 0) : 0;
                const ppnIdrVal = isEditWapu ? Math.round(totPriceVal * (ppnPctVal / 100) * 100) / 100 : 0;
                if (getVal('ppnIdr')) getVal('ppnIdr').value = ppnIdrVal;
                if (!isEditWapu && getVal('ppnPct')) getVal('ppnPct').value = 0;

                const f1 = parseFloat(getVal('feePerEa')?.value || 0) || 0;
                const f2 = parseFloat(getVal('feePerUnitUser2')?.value || 0) || 0;
                const p = parseFloat(getVal('packingFee')?.value || 0) || 0;
                const dFee = parseFloat(getVal('deliveryFee')?.value || 0) || 0;
                const mFee = parseFloat(getVal('officialMeetingFee')?.value || 0) || 0;
                const payAmt = parseFloat(getVal('paymentAmount')?.value || 0) || 0;

                const sub1 = Math.round(q * f1 * 100) / 100;
                const sub2 = Math.round(q * f2 * 100) / 100;
                const totFee = Math.round((sub1 + sub2 + p + dFee + mFee) * 100) / 100;
                const needBase = totPriceVal > 0 ? totPriceVal : payAmt;
                const cogs = Math.round((needBase + ppnIdrVal + totFee) * 100) / 100;

                if (getVal('totalFeeUser1')) getVal('totalFeeUser1').value = sub1;
                if (getVal('totalFeeUser2')) getVal('totalFeeUser2').value = sub2;
                if (getVal('subtotalFee')) getVal('subtotalFee').value = totFee;
                if (getVal('totalFee')) getVal('totalFee').value = totFee;
                if (getVal('totalCogs')) getVal('totalCogs').value = cogs;

                const df = getVal('dateFinished')?.value || '';
                const af = getVal('actualFinished')?.value || '';
                if (getVal('agingDelivery')) {
                    if (df && af) {
                        const t1 = Date.parse(df), t2 = Date.parse(af);
                        getVal('agingDelivery').value = (!isNaN(t1) && !isNaN(t2)) ? String(Math.round((t1 - t2) / 86400000)) : '';
                    } else {
                        getVal('agingDelivery').value = '';
                    }
                }
            };
            ['qty', 'purchasePrice', 'taxMode', 'ppnPct', 'feePerEa', 'feePerUnitUser2', 'packingFee', 'deliveryFee', 'officialMeetingFee', 'paymentAmount', 'dateFinished', 'actualFinished'].forEach(n => {
                const el = form.querySelector(`[name="${n}"]`);
                if (el) el.addEventListener('input', () => recalcEditPur(false));
                if (el) el.addEventListener('change', () => recalcEditPur(false));
            });
            const tpEditEl = form.querySelector('[name="totalPrice"]');
            if (tpEditEl) tpEditEl.addEventListener('input', () => recalcEditPur(true));
            const editTransChk = form.querySelector('[name="alreadyTransferred"]');
            const editPurCreditBox = document.getElementById('editPurCreditBox');
            const editPurFacilityRow = document.getElementById('editPurFacilityRow');
            const editPurFundRadios = Array.from(form.querySelectorAll('input[name="fundingSource"]'));
            const editPurCbs = Array.from(form.querySelectorAll('.edit-pur-credit-cb[name="creditCategory"]'));
            const syncEditPurBox = () => {
                if (!editTransChk || !editPurCreditBox) return;
                editPurCreditBox.classList.toggle('hidden', !editTransChk.checked);
                if (!editTransChk.checked) {
                    editPurCbs.forEach(cb => { cb.checked = false; });
                    if (editPurFacilityRow) editPurFacilityRow.classList.add('hidden');
                    return;
                }
                const fMode = editPurFundRadios.find(r => r.checked)?.value || 'CASH_POOL';
                const showFac = fMode === 'DIRECT_LOAN';
                if (editPurFacilityRow) editPurFacilityRow.classList.toggle('hidden', !showFac);
                if (!showFac) editPurCbs.forEach(cb => { cb.checked = false; });
            };
            if (editTransChk) editTransChk.addEventListener('change', syncEditPurBox);
            editPurFundRadios.forEach(r => r.addEventListener('change', syncEditPurBox));
            editPurCbs.forEach(cb => {
                cb.addEventListener('change', () => {
                    if (cb.checked) editPurCbs.forEach(other => { if (other !== cb) other.checked = false; });
                });
            });
        } else if (window.currentActiveTab === 'investor') {
            const recalcEditInvst = (fromProfit = false) => {
                const nomEl = form.querySelector('[name="nominal"]');
                const pctEl = form.querySelector('[name="shareProfit"]');
                const profEl = form.querySelector('[name="profit"]');
                const totEl = form.querySelector('[name="total"]');
                const nom = parseFloat(nomEl?.value || 0) || 0;
                const pct = parseFloat(pctEl?.value || 0) || 0;
                let prof = parseFloat(profEl?.value || 0) || 0;
                if (!fromProfit && pct > 0 && profEl) {
                    prof = Math.round(nom * (pct / 100) * 100) / 100;
                    profEl.value = prof;
                }
                if (totEl) totEl.value = Math.round((nom + prof) * 100) / 100;
            };
            ['nominal', 'shareProfit'].forEach(n => {
                const el = form.querySelector(`[name="${n}"]`);
                if (el) el.addEventListener('input', () => recalcEditInvst(false));
            });
            const profEl = form.querySelector('[name="profit"]');
            if (profEl) profEl.addEventListener('input', () => recalcEditInvst(true));
        } else if (window.currentActiveTab === 'expenses') {
            const markSel = form.querySelector('[name="outflowType"]');
            const catSel = form.querySelector('[name="creditCategory"]');
            if (markSel && catSel) {
                const syncEditExpMark = () => {
                    if (markSel.value === 'REGULAR_EXPENSE') {
                        catSel.value = '';
                        catSel.disabled = true;
                    } else {
                        catSel.disabled = false;
                        if (!catSel.value) catSel.value = 'SCF';
                    }
                };
                markSel.addEventListener('change', syncEditExpMark);
            }
        } else if (window.currentActiveTab === 'inflow') {
            const typeSel = form.querySelector('[name="inflowType"]');
            const catSel = form.querySelector('[name="creditCategory"]');
            if (typeSel && catSel) {
                const syncEditInfType = () => {
                    if (typeSel.value === 'INVESTOR_CASH') {
                        catSel.value = '';
                        catSel.disabled = true;
                    } else {
                        catSel.disabled = false;
                        if (!catSel.value) catSel.value = 'SCF';
                    }
                };
                typeSel.addEventListener('change', syncEditInfType);
            }
        } else if (window.currentActiveTab === 'invoice') {
            const recalcEditInv = (fromSubtotalOrTax = false) => {
                const getVal = (n) => form.querySelector(`[name="${n}"]`);
                const q = window.parseNum(getVal('qty')?.value || 0);
                const p = window.parseNum(getVal('unitPrice')?.value || 0);
                const rate = window.parseNum(getVal('taxRate')?.value || 0);
                let sub = window.parseNum(getVal('subtotal')?.value || 0);
                if (!fromSubtotalOrTax) {
                    sub = Math.round(q * p * 100) / 100;
                    if (getVal('subtotal')) getVal('subtotal').value = sub;
                }
                if (getVal('taxableAmount')) getVal('taxableAmount').value = sub;
                let taxAmt = window.parseNum(getVal('taxAmount')?.value || 0);
                if (fromSubtotalOrTax !== 'taxAmt') {
                    taxAmt = Math.round(sub * (rate / 100) * 100) / 100;
                    if (getVal('taxAmount')) getVal('taxAmount').value = taxAmt;
                }
                if (getVal('total')) getVal('total').value = Math.round((sub + taxAmt) * 100) / 100;
            };
            ['qty', 'unitPrice', 'taxRate'].forEach(n => {
                const el = form.querySelector(`[name="${n}"]`);
                if (el) el.addEventListener('input', () => recalcEditInv(false));
            });
            const subEl = form.querySelector('[name="subtotal"]');
            if (subEl) subEl.addEventListener('input', () => recalcEditInv(true));
            const taxAmtEl = form.querySelector('[name="taxAmount"]');
            if (taxAmtEl) taxAmtEl.addEventListener('input', () => recalcEditInv('taxAmt'));
        } else if (window.currentActiveTab === 'po') {
            const recalcEditPo = () => {
                const q = window.parseNum(form.querySelector('[name="quantity"]')?.value || 0);
                const p = window.parseNum(form.querySelector('[name="unitPrice"]')?.value || 0);
                const subEl = form.querySelector('[name="subtotal"]');
                if (subEl) subEl.value = Math.round(q * p * 100) / 100;
            };
            ['quantity', 'unitPrice'].forEach(n => {
                const el = form.querySelector(`[name="${n}"]`);
                if (el) el.addEventListener('input', recalcEditPo);
            });
        }

        window.showModal('editDataModal');
    };

    window.saveEditedData = function(e) {
        e.preventDefault();
        const updates = Object.fromEntries(new FormData(e.target).entries());
        if (window.currentActiveTab === 'purchasing') {
            const trEl = e.target.querySelector('[name="alreadyTransferred"]');
            const isTr = !!(trEl && trEl.checked);
            updates.alreadyTransferred = isTr ? '1' : '0';
            const checkedFund = e.target.querySelector('input[name="fundingSource"]:checked')?.value || 'CASH_POOL';
            updates.fundingSource = isTr ? checkedFund : '';
            const checkedCat = e.target.querySelector('.edit-pur-credit-cb[name="creditCategory"]:checked');
            updates.creditCategory = (isTr && checkedFund === 'DIRECT_LOAN' && checkedCat) ? checkedCat.value : '';
        }
        if (window.currentActiveTab === 'invoice') {
            const dedEl = e.target.querySelector('[name="deductPpn"]');
            updates.deductPpn = (updates.taxMode === 'WAPU' && dedEl && dedEl.checked) ? '1' : '0';
        }
        const numericKeys = ['quantity', 'unitPrice', 'subtotal', 'qty', 'taxRate', 'taxableAmount', 'taxAmount', 'total', 'customPaidAmount', 'purchasePrice', 'totalPrice', 'ppnPct', 'ppnIdr', 'paymentAmount', 'feePerEa', 'totalFeeUser1', 'feePerUnitUser2', 'totalFeeUser2', 'subtotalFee', 'packingFee', 'deliveryFee', 'officialMeetingFee', 'totalFee', 'totalCogs', 'nominal', 'shareProfit', 'profit', 'amount'];
        numericKeys.forEach(k => {
            if (updates[k] !== undefined && updates[k] !== '') {
                updates[k] = window.parseNum(updates[k]).toString();
            }
        });
        const idx = window.currentData.findIndex(r => String(r.id) === String(window.editingRecordId));
        if(idx > -1) {
            const updatedRecord = { ...window.currentData[idx], ...updates };
            fetch(`/admin/api/manage_records.php?action=save&type=${window.currentActiveTab}`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedRecord)
            })
            .then(async res => {
                const raw = await res.text();
                try { return JSON.parse(raw); } catch (e) { throw new Error('The server returned an unexpected response while updating the record.'); }
            })
            .then(data => {
                if (data.success) {
                    window.renderTable(window.currentActiveTab);
                    let toastMsg = '';
                    if (window.currentActiveTab === 'invoice' && data.po_synced && data.synced_po_status) {
                        toastMsg = `Invoice saved — matching PO status updated to "${data.synced_po_status}".`;
                    }
                    if (Array.isArray(data.credit_reversed) && data.credit_reversed.length > 0) {
                        const revCats = data.credit_reversed.map(c => c.category).join(', ');
                        toastMsg += (toastMsg ? ' ' : '') + `Credit reversed on ${revCats}.`;
                        window.creditsSnapshotCache = null;
                        window.endingBalanceCache = null;
                    }
                    if (toastMsg) window.showStatusToast(toastMsg);
                } else {
                    window.showFeedbackModal({
                        status: 'error',
                        title: 'Could Not Update Record',
                        message: data.message || 'Failed to update the record in the database.',
                        reasons: Array.isArray(data.reasons) ? data.reasons : [],
                        tip: data.tip || 'Double-check the edited fields and try saving again.'
                    });
                }
            })
            .catch(err => {
                window.showFeedbackModal({
                    status: 'error',
                    title: 'Could Not Update Record',
                    message: (err && err.message) ? err.message : 'Unable to reach the server while updating.',
                    reasons: ['Please check your connection and make sure you are signed in.']
                });
            });
        }
        window.closeModal('editDataModal');
    };

    window.deletingRecordId = null;
    window.deletingType = null;
    window.confirmDelete = function(id, type) {
        window.deletingRecordId = id;
        window.deletingType = type;
        window.showModal('deleteModal');
    };

    document.addEventListener("DOMContentLoaded", () => {
        const btnConfirmDelete = document.getElementById('btnConfirmDelete');
        if (btnConfirmDelete) {
            btnConfirmDelete.addEventListener('click', () => {
                if (window.deletingType === 'user') {
                    window.deleteUserApi(window.deletingRecordId);
                    window.closeModal('deleteModal');
                    return;
                }

                fetch(`/admin/api/manage_records.php?action=delete&type=${window.deletingType}`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: window.deletingRecordId })
                })
                .then(r => r.json())
                .then(res => {
                    window.closeModal('deleteModal');
                    if (res.success) {
                        window.renderTable(window.currentActiveTab);
                        if (Array.isArray(res.credit_reversed) && res.credit_reversed.length > 0) {
                            window.creditsSnapshotCache = null;
                            window.endingBalanceCache = null;
                            const revDesc = res.credit_reversed.map(c => `${c.category} (${window.formatCreditMoney(c.amount)})`).join(', ');
                            window.showStatusToast(`Record deleted — credit reversed on ${revDesc}.`);
                        } else {
                            window.showStatusToast('Record deleted.');
                        }
                    } else {
                        window.showFeedbackModal({
                            status: 'error',
                            title: 'Could Not Delete Record',
                            message: res.message || 'Delete failed.',
                            reasons: Array.isArray(res.reasons) ? res.reasons : [],
                            tip: res.tip || 'Refresh the page and try deleting the record again.'
                        });
                    }
                })
                .catch(() => {
                    window.closeModal('deleteModal');
                    window.showFeedbackModal({
                        status: 'error',
                        title: 'Could Not Delete Record',
                        message: 'Unable to reach the server while deleting this record.',
                        reasons: ['Check your internet connection and verify you are signed in.']
                    });
                });
            });
        }
    });

    window.exportToExcel = function() {
        if(window.filteredData.length === 0) return alert('No data.');
        let exportData = [];

        const formatDateForExcel = (dateStr) => {
            if (!dateStr) return '';
            if (dateStr.includes('/')) return dateStr;
            const parts = dateStr.split('T')[0].split('-');
            if (parts.length === 3) return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
            return dateStr;
        };

        const toExcelNum = (v) => {
            if (v === '' || v === null || v === undefined) return '';
            if (typeof v === 'number') return isFinite(v) ? v : '';
            const n = window.parseNum(v);
            return isNaN(n) ? '' : n;
        };

        let rpCols = [];
        let numCols = [];

        if (window.currentActiveTab === 'po') {
            rpCols = ['Unit Price', 'Subtotal'];
            numCols = ['Quantity'];
            exportData = window.filteredData.map(row => ({
                "PO Number": row.poNumber || '',
                "PO Item Number": row.poItemNumber || '',
                "PO Date": formatDateForExcel(row.poDate),
                "CTI Quotation": row.ctiQuotation || '',
                "Customer Part Number": row.customerPartNumber || '',
                "Part Number": row.partNumber || '',
                "Description": row.description || '',
                "Category": row.category || '',
                "Customer": row.customer || '',
                "Requisitioner Address": row.requisitionerAddress || '',
                "Payment Term": row.paymentTerm || '',
                "Purchase Group": row.purchaseGroup || '',
                "Purchase Organization": row.purchaseOrganization || '',
                "Company Code": row.companyCode || '',
                "Delivery Term": row.deliveryTerm || '',
                "Transport Term": row.transportTerm || '',
                "Transport Term Description": row.transportTermDescription || '',
                "Transport Location": row.transportLocation || '',
                "Need By": formatDateForExcel(row.needBy),
                "Confirmed Date in ARIBA": formatDateForExcel(row.confirmedDateAriba),
                "Quantity": toExcelNum(row.quantity),
                "Unit of Measure": row.unit || '',
                "Unit Price": toExcelNum(row.unitPrice),
                "Subtotal": toExcelNum(row.subtotal),
                "Manufactures": row.manufactures || '',
                "Status": row.status || ''
            }));
        } else if (window.currentActiveTab === 'invoice') {
            rpCols = ['Unit Price', 'Subtotal', 'Taxable Amount', 'Tax Amount', 'Total'];
            numCols = ['Qty', 'Tax Rate', 'Days Past Due'];
            exportData = window.filteredData.map(row => ({
                "Purchase Order Number": row.purchaseOrderNumber || '',
                "Order Item": row.orderItem || '',
                "Invoice Number": row.invoiceNumber || '',
                "Item Number": row.itemNumber || '',
                "Invoice Date": formatDateForExcel(row.invoiceDate),
                "Schedule Payment (45)": formatDateForExcel(row.schedulePayment45),
                "Schedule Payment (60)": formatDateForExcel(row.schedulePayment60),
                "Due Date": formatDateForExcel(row.dueDate),
                "Status": row.status || '',
                "Days Past Due": (row.daysPastDue !== '' && row.daysPastDue !== null && row.daysPastDue !== undefined) ? toExcelNum(row.daysPastDue) : '',
                "Bill to": row.billTo || '',
                "Payment Terms": row.paymentTerms || '',
                "Part No": row.partNo || '',
                "Material Number": row.materialNumber || '',
                "Description": row.description || '',
                "Qty": toExcelNum(row.qty),
                "Unit of Measure": row.unit || '',
                "Unit Price": toExcelNum(row.unitPrice),
                "Subtotal": toExcelNum(row.subtotal),
                "Tax Category": row.taxCategory || '',
                "Tax Description": row.taxDescription || '',
                "Tax Rate": toExcelNum(row.taxRate),
                "Taxable Amount": toExcelNum(row.taxableAmount),
                "Tax Amount": toExcelNum(row.taxAmount),
                "Total": toExcelNum(row.total)
            }));
        } else if (window.currentActiveTab === 'purchasing') {
            rpCols = ['Unit Price', 'Total Price', 'PPN (IDR)', 'Payment Settled', 'Fee/Unit (User 1)', 'Total Fee (User 1)', 'Fee/Unit (User 2)', 'Total Fee (User 2)', 'Packing Fee', 'Delivery Fee', 'Official Meeting Fee', 'Total Fee', 'Total Need to be Paid'];
            numCols = ['Qty', 'PPN (%)', 'Aging Delivery'];
            exportData = window.filteredData.map(row => ({
                "PO Number": row.poNumber || '',
                "Order Item": row.orderItem || '',
                "Material Number": row.materialNumber || '',
                "Part Number": row.partNumber || '',
                "Material Description": row.description || '',
                "Qty": toExcelNum(row.qty),
                "UoM": row.uom || '',
                "Lead Time": row.leadTime || '',
                "UoT": row.uot || '',
                "Unit Price": toExcelNum(row.purchasePrice),
                "Total Price": toExcelNum(row.totalPrice || row.purchasePrice),
                "Tax Type": row.taxMode || 'NON_WAPU',
                "PPN (%)": toExcelNum(row.ppnPct || 0),
                "PPN (IDR)": toExcelNum(row.ppnIdr || 0),
                "Payment Settled": toExcelNum(row.paymentAmount),
                "Payment Date": formatDateForExcel(row.paymentDate),
                "Manufacture": row.manufacture || '',
                "Account": row.account || '',
                "Delivered To": row.deliveredTo || '',
                "Date Finished": formatDateForExcel(row.dateFinished),
                "Actual Finished": formatDateForExcel(row.actualFinished),
                "Aging Delivery": (row.agingDelivery !== '' && row.agingDelivery !== null && row.agingDelivery !== undefined) ? toExcelNum(row.agingDelivery) : '',
                "Fee/Unit (User 1)": toExcelNum(row.feePerEa),
                "Total Fee (User 1)": toExcelNum(row.totalFeeUser1),
                "Paid Fee to (User 1)": row.paidFeeToUser1 || '',
                "Date Fee Payment (User 1)": formatDateForExcel(row.paymentFeeDate),
                "Fee/Unit (User 2)": toExcelNum(row.feePerUnitUser2),
                "Total Fee (User 2)": toExcelNum(row.totalFeeUser2),
                "Paid Fee to (User 2)": row.paidFeeToUser2 || '',
                "Date Fee Payment (User 2)": formatDateForExcel(row.dateFeePaymentUser2),
                "Packing Fee": toExcelNum(row.packingFee),
                "Packing Fee to": row.packingFeeTo || '',
                "Delivery Fee": toExcelNum(row.deliveryFee),
                "Delivery Fee to": row.deliveryFeeTo || '',
                "Official Meeting Fee": toExcelNum(row.officialMeetingFee),
                "Total Fee": toExcelNum(row.totalFee),
                "Total Need to be Paid": toExcelNum(row.totalCogs)
            }));
        } else if (window.currentActiveTab === 'investor') {
            exportData = window.filteredData.map((row, idx) => ({
                "No": row.id || (idx + 1),
                "Nama Investor": row.namaInvestor || '',
                "No Saham/Register": row.noSahamRegister || '',
                "Invest Tanggal": formatDateForExcel(row.investTanggal),
                "Nominal": row.nominal || '',
                "Share Pofit": row.shareProfit ? `${row.shareProfit}%` : '-',
                "Profit": row.profit || '',
                "Total": row.total || '',
                "Untuk Modal": row.untukModal || '',
                "Tanggal Pelunasan": formatDateForExcel(row.tanggalPelunasan),
                "Tanggal Transfer": formatDateForExcel(row.tanggalTransfer),
                "Status pengembalian": row.statusPengembalian || ''
            }));
        } else if (window.currentActiveTab === 'expenses') {
            rpCols = ['Amount'];
            numCols = ['ID Expenses'];
            exportData = window.filteredData.map(row => ({
                "ID Expenses": toExcelNum(row.id),
                "Date": formatDateForExcel(row.expenseDate),
                "Payment": row.paymentDescription || '',
                "PO": row.poNumber || '',
                "PO Item": row.poItem || '',
                "Amount": toExcelNum(row.amount),
                "Outflow Marking": row.outflowType || 'REGULAR_EXPENSE',
                "Credit Facility": row.creditCategory || '',
                "Payment Method": row.paymentMethod || '',
                "Status": row.status || '',
                "Notes": row.notes || ''
            }));
        } else if (window.currentActiveTab === 'inflow') {
            rpCols = ['Amount'];
            numCols = ['ID Inflow'];
            exportData = window.filteredData.map(row => ({
                "ID Inflow": toExcelNum(row.id),
                "Date": formatDateForExcel(row.inflowDate),
                "Description": row.inflowDescription || '',
                "Inflow Type": row.inflowType || 'INVESTOR_CASH',
                "Credit Facility": row.creditCategory || '',
                "PO": row.poNumber || '',
                "PO Item": row.poItem || '',
                "Amount": toExcelNum(row.amount),
                "Payment Method": row.paymentMethod || '',
                "Notes": row.notes || ''
            }));
        }

        const ws = XLSX.utils.json_to_sheet(exportData);
        if (ws['!ref'] && (rpCols.length || numCols.length)) {
            const rng = XLSX.utils.decode_range(ws['!ref']);
            const rpSet = new Set(rpCols);
            const numSet = new Set(numCols);
            const colWidths = ws['!cols'] || [];
            for (let C = rng.s.c; C <= rng.e.c; C++) {
                const hdrCell = ws[XLSX.utils.encode_cell({ r: rng.s.r, c: C })];
                const hdr = hdrCell ? String(hdrCell.v || '') : '';
                const isRp = rpSet.has(hdr);
                const isNum = numSet.has(hdr);
                if (!isRp && !isNum) continue;
                if (isRp) colWidths[C] = { wch: Math.max((colWidths[C]?.wch || 0), 20) };
                for (let R = rng.s.r + 1; R <= rng.e.r; R++) {
                    const addr = XLSX.utils.encode_cell({ r: R, c: C });
                    const cell = ws[addr];
                    if (!cell || cell.v === '' || cell.v === null || cell.v === undefined) continue;
                    const nVal = typeof cell.v === 'number' ? cell.v : toExcelNum(cell.v);
                    if (nVal === '' || isNaN(nVal)) continue;
                    cell.t = 'n';
                    cell.v = nVal;
                    if (isRp) {
                        cell.z = Number.isInteger(nVal) ? '"Rp "#,##0;-"Rp "#,##0;"Rp "0' : '"Rp "#,##0.00;-"Rp "#,##0.00;"Rp "0';
                    } else {
                        cell.z = Number.isInteger(nVal) ? '#,##0' : '#,##0.##';
                    }
                }
            }
            if (colWidths.length) ws['!cols'] = colWidths;
        }
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Records");
        const prefixMap = { po: 'Purchase_Orders', invoice: 'Invoices', purchasing: 'Purchasing_Data', investor: 'Investor', expenses: 'Outflow_Cash', inflow: 'Inflow_Cash' };
        XLSX.writeFile(wb, `${prefixMap[window.currentActiveTab] || 'Records'}_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    // Proof of Transfer Modal + Reset ID + Delete All Typed Confirmation
    window._proofContext = { type: '', id: 0, refKey: '', subtitle: '' };

    const escapeProofHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const loadProofModalList = () => {
        const listEl = document.getElementById('proofModalList');
        if (!listEl) return;
        listEl.innerHTML = '<p class="text-gray-400">Loading receipts...</p>';
        const ctx = window._proofContext;
        fetch(`/admin/api/upload_proof.php?action=list&record_type=${encodeURIComponent(ctx.type)}&record_id=${encodeURIComponent(ctx.id)}&reference_key=${encodeURIComponent(ctx.refKey)}`, { credentials: 'same-origin', cache: 'no-store' })
        .then(r => r.json())
        .then(res => {
            const rows = (res && res.success && Array.isArray(res.data)) ? res.data : [];
            if (!rows.length) {
                listEl.innerHTML = '<p class="text-gray-400">No transfer receipts uploaded yet for this record.</p>';
                return;
            }
            listEl.innerHTML = rows.map(p => {
              const fp = String(p.file_path || '');
              const isImg = /\.(png|jpe?g|webp|gif)$/i.test(fp);
              const previewHtml = isImg
                ? `<a href="${escapeProofHtml(fp)}" target="_blank" rel="noopener" class="block w-14 h-14 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 shrink-0 bg-gray-100"><img src="${escapeProofHtml(fp)}" alt="${escapeProofHtml(p.file_name)}" class="w-full h-full object-cover" /></a>`
                : `<a href="${escapeProofHtml(fp)}" target="_blank" rel="noopener" class="flex items-center justify-center w-14 h-14 rounded-lg border border-gray-200 dark:border-gray-700 shrink-0 bg-red-50 text-red-600 font-bold text-[10px] uppercase">PDF</a>`;
              return `
              <div class="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3 space-y-2">
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    ${previewHtml}
                    <div class="min-w-0">
                      <a href="${escapeProofHtml(fp)}" target="_blank" rel="noopener" class="font-bold text-brand-600 hover:underline truncate block">${escapeProofHtml(p.file_name)}</a>
                      <div class="text-[11px] text-gray-500">${p.notes ? escapeProofHtml(p.notes) + ' · ' : ''}${escapeProofHtml(p.created_at || '')}${p.onedrive_web_url ? ` · <a href="${escapeProofHtml(p.onedrive_web_url)}" target="_blank" rel="noopener" class="text-blue-600 font-semibold hover:underline">Open in OneDrive</a>` : ''}</div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <a href="${escapeProofHtml(fp)}" target="_blank" rel="noopener" class="px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 font-bold text-[11px]">View</a>
                    <button type="button" onclick="document.getElementById('proof-edit-box-${p.id}')?.classList.toggle('hidden')" class="px-2.5 py-1 rounded bg-blue-50 text-blue-600 hover:bg-blue-100 font-bold text-[11px]">Edit</button>
                    <button type="button" onclick="window.deleteProofAttachment(${p.id})" class="px-2.5 py-1 rounded bg-red-50 text-red-600 hover:bg-red-100 font-bold text-[11px]">Remove</button>
                  </div>
                </div>
                <div id="proof-edit-box-${p.id}" class="hidden pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
                  <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Edit Receipt Note</label>
                    <input type="text" id="proof-edit-note-${p.id}" value="${escapeProofHtml(p.notes || '')}" class="form-input-cti w-full !h-[34px] text-xs" placeholder="Receipt note..." />
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Replace File (Optional)</label>
                    <input type="file" id="proof-edit-file-${p.id}" accept=".pdf,.png,.jpg,.jpeg,.webp" class="block w-full text-[11px] text-gray-600 dark:text-gray-300 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-semibold file:bg-gray-200 dark:file:bg-gray-700" />
                  </div>
                  <div class="flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('proof-edit-box-${p.id}')?.classList.add('hidden')" class="px-2.5 py-1 rounded border border-gray-300 text-[11px] font-semibold text-gray-600 dark:text-gray-300">Cancel</button>
                    <button type="button" onclick="window.updateProofAttachment(${p.id})" class="px-3 py-1 rounded bg-brand-500 hover:bg-brand-600 text-white text-[11px] font-bold">Save Changes</button>
                  </div>
                </div>
              </div>`;
            }).join('');
        })
        .catch(() => {
            listEl.innerHTML = '<p class="text-red-500">Failed to load receipts.</p>';
        });
    };

    window.openProofModalForRow = function(recordType, recordId) {
        const row = (window.currentData || []).find(r => String(r.id) === String(recordId));
        if (!row) return;
        let refKey = String(row.id);
        let subtitle = '';
        if (recordType === 'investor') {
            refKey = String(row.noSahamRegister || '');
            subtitle = `Investor: ${row.namaInvestor || '-'} · Register: ${refKey || '-'}`;
        } else if (recordType === 'purchasing') {
            refKey = row.poNumber ? `${row.poNumber}${row.orderItem ? '-' + row.orderItem : ''}` : '';
            subtitle = `Purchasing PO: ${refKey || ('#' + row.id)}`;
        } else if (recordType === 'inflow') {
            refKey = `INF-${row.id}`;
            subtitle = `Inflow Cash ID #${row.id} · ${row.inflowDescription || ''}`;
        } else {
            subtitle = `Outflow Cash ID #${row.id} · ${row.paymentDescription || ''}`;
        }
        window._proofContext = { type: recordType, id: row.id, refKey, subtitle };
        const subEl = document.getElementById('proofModalSubtitle');
        if (subEl) subEl.textContent = subtitle;
        const fileEl = document.getElementById('proofModalFileInput');
        if (fileEl) fileEl.value = '';
        const notesEl = document.getElementById('proofModalNotesInput');
        if (notesEl) notesEl.value = '';
        loadProofModalList();
        window.showModal('proofModal');
    };

    window.submitProofUpload = async function(e) {
        e.preventDefault();
        const fileInput = document.getElementById('proofModalFileInput');
        if (!fileInput || !fileInput.files || fileInput.files.length === 0) return alert('Please choose at least one file to upload.');
        const btn = document.getElementById('btnUploadProofModal');
        if (btn) btn.disabled = true;
        const fd = new FormData();
        fd.append('record_type', window._proofContext.type);
        fd.append('record_id', String(window._proofContext.id || 0));
        fd.append('reference_key', window._proofContext.refKey || '');
        fd.append('notes', document.getElementById('proofModalNotesInput')?.value || '');
        Array.from(fileInput.files).forEach(f => fd.append('files[]', f));
        try {
            const resp = await fetch('/admin/api/upload_proof.php?action=upload', { method: 'POST', credentials: 'same-origin', body: fd });
            const res = await resp.json();
            if (btn) btn.disabled = false;
            if (res && res.success) {
                fileInput.value = '';
                const notesEl = document.getElementById('proofModalNotesInput');
                if (notesEl) notesEl.value = '';
                loadProofModalList();
                window.renderTable(window.currentActiveTab);
                window.showStatusToast(res.message || 'Transfer receipt uploaded.');
            } else {
                alert((res && res.message) || 'Upload failed.');
            }
        } catch (err) {
            if (btn) btn.disabled = false;
            alert('Network error uploading receipt.');
        }
    };

    window.updateProofAttachment = async function(proofId) {
        const noteEl = document.getElementById(`proof-edit-note-${proofId}`);
        const fileEl = document.getElementById(`proof-edit-file-${proofId}`);
        const fd = new FormData();
        fd.append('id', String(proofId));
        fd.append('notes', noteEl ? noteEl.value : '');
        if (fileEl && fileEl.files && fileEl.files.length > 0) {
            fd.append('file', fileEl.files[0]);
        }
        try {
            const resp = await fetch('/admin/api/upload_proof.php?action=update', { method: 'POST', credentials: 'same-origin', body: fd });
            const res = await resp.json();
            if (res && res.success) {
                loadProofModalList();
                window.renderTable(window.currentActiveTab);
                window.showStatusToast(res.message || 'Transfer receipt updated.');
            } else {
                alert((res && res.message) || 'Update failed.');
            }
        } catch (err) {
            alert('Network error updating transfer receipt.');
        }
    };

    window.deleteProofAttachment = async function(proofId) {
        if (!confirm('Delete this Transfer Receipt file?')) return;
        try {
            const resp = await fetch('/admin/api/upload_proof.php?action=delete', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: proofId })
            });
            const res = await resp.json();
            if (res && res.success) {
                loadProofModalList();
                window.renderTable(window.currentActiveTab);
                window.showStatusToast('Attachment deleted.');
            } else {
                alert((res && res.message) || 'Delete failed.');
            }
        } catch (err) {
            alert('Network error deleting attachment.');
        }
    };

    window.resetSequenceIds = async function() {
        const t = window.currentActiveTab;
        if (!['expenses', 'inflow'].includes(t)) return;
        const label = t === 'inflow' ? 'ID Inflow' : 'ID Expenses';
        if (!confirm(`Re-sequence ${label} starting from 1 and reset auto-increment to match?`)) return;
        try {
            const resp = await fetch(`/admin/api/manage_records.php?action=reset_id&type=${t}`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: t })
            });
            const res = await resp.json();
            if (res && res.success) {
                window.renderTable(t);
                window.showStatusToast(res.message || `${label} reset.`);
            } else {
                alert((res && res.message) || `Failed to reset ${label}.`);
            }
        } catch (err) {
            alert('Network error resetting IDs.');
        }
    };

    window._deleteAllTargetTab = '';
    const REQUIRED_RESET_PHRASE = "i'm sure want to reset this data";

    window.openDeleteAllModal = function(overrideTab = '') {
        const target = overrideTab || window.currentActiveTab;
        window._deleteAllTargetTab = target;
        const tabLabels = {
            po: 'Purchase Orders',
            invoice: 'Invoices',
            purchasing: 'Purchasing Data',
            investor: 'Investor',
            expenses: 'Outflow Cash',
            inflow: 'Inflow Cash',
            credit: 'Credit Status & Balance Adjustments',
            master_current: `Master Data (${window.currentMasterTab || 'current'})`,
            master_all: 'All Master Data Records'
        };
        const titleEl = document.getElementById('deleteAllModalTitle');
        const subEl = document.getElementById('deleteAllModalSubtitle');
        const bodyEl = document.getElementById('deleteAllModalBody');
        const phraseInput = document.getElementById('deleteAllPhraseInput');
        const errEl = document.getElementById('deleteAllErrorMsg');
        const confirmBtn = document.getElementById('btnConfirmDeleteAll');

        const lbl = tabLabels[target] || target;
        if (titleEl) titleEl.textContent = target === 'credit' ? 'Reset Credit Data?' : `Delete All ${lbl}?`;
        if (subEl) subEl.textContent = target === 'credit' ? 'Resets Used Balances, Transaction History & Balance Adjustments to 0.' : 'Permanently removes every record in this tab and resets its ID counter.';
        if (bodyEl) {
            bodyEl.textContent = target === 'credit'
                ? 'This will reset SCF, Plafond, and Rekening Koran Used Balances to Rp 0, clear Credit Balance Transaction History, and zero out all Ending Balance manual adjustments.'
                : `You are about to permanently delete ALL records inside "${lbl}" along with any linked auto-generated entries and receipts. This cannot be undone.`;
        }
        if (confirmBtn) {
            confirmBtn.textContent = target === 'credit' ? 'Confirm Reset Credit' : 'Confirm Delete All';
            confirmBtn.disabled = true;
        }
        if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
        if (phraseInput) {
            phraseInput.value = '';
            phraseInput.oninput = () => {
                const matched = phraseInput.value.trim() === REQUIRED_RESET_PHRASE;
                if (confirmBtn) confirmBtn.disabled = !matched;
                if (errEl) errEl.classList.add('hidden');
            };
        }
        window.showModal('deleteAllConfirmModal');
    };

    window.confirmDeleteAllTab = async function() {
        const target = window._deleteAllTargetTab || window.currentActiveTab;
        const phrase = document.getElementById('deleteAllPhraseInput')?.value.trim() || '';
        const errEl = document.getElementById('deleteAllErrorMsg');
        if (phrase !== REQUIRED_RESET_PHRASE) {
            if (errEl) {
                errEl.textContent = `Please type exact text: ${REQUIRED_RESET_PHRASE}`;
                errEl.classList.remove('hidden');
            }
            return;
        }
        const btn = document.getElementById('btnConfirmDeleteAll');
        if (btn) btn.disabled = true;
        try {
            const isMasterTarget = target === 'master_current' || target === 'master_all';
            const endpoint = isMasterTarget
                ? `/admin/api/manage_master.php?action=delete_all&entity=${encodeURIComponent(target === 'master_current' ? (window.currentMasterTab || 'uom') : 'all')}`
                : `/admin/api/manage_records.php?action=delete_all&type=${encodeURIComponent(target)}`;
            const bodyPayload = isMasterTarget
                ? { entity: (target === 'master_current' ? (window.currentMasterTab || 'uom') : 'all'), confirmation: phrase }
                : { type: target, confirmation: phrase };
            const resp = await fetch(endpoint, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload)
            });
            const res = await resp.json();
            if (res && res.success) {
                window.closeModal('deleteAllConfirmModal');
                window.creditsSnapshotCache = null;
                window.endingBalanceCache = null;
                if (isMasterTarget && typeof window.fetchAndDrawMasterData === 'function') {
                    window.fetchAndDrawMasterData();
                } else if (target === 'credit' && typeof window.renderCreditTab === 'function') {
                    window.renderCreditTab();
                } else {
                    window.renderTable(window.currentActiveTab);
                }
                window.showStatusToast(res.message || 'Data reset completed.');
            } else {
                if (errEl) {
                    errEl.textContent = (res && res.message) || 'Reset failed.';
                    errEl.classList.remove('hidden');
                }
                if (btn) btn.disabled = false;
            }
        } catch (err) {
            if (errEl) {
                errEl.textContent = 'Network error while resetting data.';
                errEl.classList.remove('hidden');
            }
            if (btn) btn.disabled = false;
        }
    };
}

