import "jsvectormap/dist/jsvectormap.min.css";
import "flatpickr/dist/flatpickr.min.css";
import "dropzone/dist/dropzone.css";
import "../css/prism.css";
import "../css/style.css";
import "../js/components/prism.js";

import persist from "@alpinejs/persist";
import Alpine from "alpinejs";
import flatpickr from "flatpickr";
import Dropzone from "dropzone";

import chart01 from "./components/charts/chart-01";
import chart02 from "./components/charts/chart-02";
import chart03 from "./components/charts/chart-03";
import chart04 from "./components/charts/chart-04";
import map01 from "./components/map-01";
import "./components/carousels/carousel-01";
import "./components/carousels/carousel-02";
import "./components/carousels/carousel-03";
import "./components/carousels/carousel-04";
import "./components/trending-stocks.js";
import "./components/calendar-init.js";
import "./components/task-drag.js";
import "./components/image-resize";

Alpine.plugin(persist);
window.Alpine = Alpine;

Alpine.data("dropdown", () => ({
  open: false,
  toggle() { this.open = !this.open; if (this.open) this.position(); },
  position() {
    this.$nextTick(() => {
      const button = this.$el; const dropdown = this.$refs.dropdown; const rect = button.getBoundingClientRect();
      dropdown.style.position = "fixed"; dropdown.style.top = `${rect.bottom + window.scrollY}px`; dropdown.style.right = `${window.innerWidth - rect.right}px`; dropdown.style.zIndex = "999";
      const dropdownRect = dropdown.getBoundingClientRect();
      if (dropdownRect.bottom > window.innerHeight) dropdown.style.top = `${rect.top + window.scrollY - dropdownRect.height}px`;
    });
  },
  init() { this.$watch("open", (value) => { if (value) this.position(); }); },
}));

Alpine.start();

flatpickr(".datepicker", { mode: "range", static: true, monthSelectorType: "static", dateFormat: "M j, Y", defaultDate: [new Date().setDate(new Date().getDate() - 6), new Date()] });
flatpickr(".datepickerTwo", { static: true, monthSelectorType: "static", dateFormat: "M j, Y" });
if (document.querySelectorAll("#demo-upload").length) new Dropzone("#demo-upload", { url: "/file/post" });

document.addEventListener("DOMContentLoaded", () => {
  chart01(); chart02(); chart03(); chart04(); map01();
});

// ==========================================
// 1. GLOBAL SESSION, NUMBER & SIZING UTILS
// ==========================================
window.parseNum = function(str) {
    if (str === '' || str === null || str === undefined) return 0;
    if (typeof str === 'number') return isNaN(str) ? 0 : str;
    const s = str.toString().trim();
    if (!s) return 0;
    if (s.includes(',')) {
        return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
    }
    const parts = s.split('.');
    if (parts.length === 2 && parts[1].length !== 3) {
        return parseFloat(s) || 0;
    }
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
        return parseFloat(s.replace(/\./g, '')) || 0;
    }
    return parseFloat(s) || 0;
};

window.formatNum = function(num) {
    if (num === '' || num === null || num === undefined || isNaN(num)) return '';
    let str = num.toString();
    let parts = str.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return parts.join(',');
};

window.applyCustomCanvasSize = function() {
    const wInput = document.getElementById('customCanvasWidth');
    const hInput = document.getElementById('customCanvasHeight');
    const w = parseFloat(wInput ? wInput.value : 210) || 210;
    const h = parseFloat(hInput ? hInput.value : 297) || 297;

    document.documentElement.style.setProperty('--print-size', `${w}mm ${h}mm`);

    let styleEl = document.getElementById('printPageStyle');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'printPageStyle';
        document.head.appendChild(styleEl);
    }

    styleEl.innerHTML = `@page { size: ${w}mm ${h}mm; margin: 6mm; }`;
    document.querySelectorAll('.page-container').forEach(container => {
        container.style.setProperty('width', `${w}mm`, 'important');
        container.style.setProperty('max-width', `${w}mm`, 'important');
        container.style.setProperty('min-height', `${h}mm`, 'important');
        container.querySelectorAll('textarea').forEach(ta => window.autoExpand(ta));
    });
};

window.updateCanvasSize = function(size) {
    let styleEl = document.getElementById('printPageStyle');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'printPageStyle';
        document.head.appendChild(styleEl);
    }

    const customBox = document.getElementById('customCanvasSizeBox');
    if (size === 'custom') {
        if (customBox) customBox.classList.remove('hidden');
        window.applyCustomCanvasSize();
        return;
    } else if (customBox) {
        customBox.classList.add('hidden');
    }

    const containers = document.querySelectorAll('.page-container');

    const sizes = {
        'a3-p':        { pageSize: 'A3 portrait',        w: '297mm',   minH: '420mm' },
        'a4-p':        { pageSize: 'A4 portrait',        w: '210mm',   minH: '297mm' },
        'a5-p':        { pageSize: 'A5 portrait',        w: '148mm',   minH: '210mm' },
        'a6-p':        { pageSize: '105mm 148mm',        w: '105mm',   minH: '148mm' },
        'b4-p':        { pageSize: '257mm 364mm',        w: '257mm',   minH: '364mm' },
        'b5-p':        { pageSize: '182mm 257mm',        w: '182mm',   minH: '257mm' },
        'f4-p':        { pageSize: '210mm 330mm',        w: '210mm',   minH: '330mm' },
        'letter-p':    { pageSize: 'letter portrait',    w: '215.9mm', minH: '279.4mm' },
        'legal-p':     { pageSize: 'legal portrait',     w: '215.9mm', minH: '355.6mm' },
        'tabloid-p':   { pageSize: '279.4mm 431.8mm',    w: '279.4mm', minH: '431.8mm' },
        'executive-p': { pageSize: '184.2mm 266.7mm',    w: '184.2mm', minH: '266.7mm' },
        'a3-l':        { pageSize: 'A3 landscape',       w: '420mm',   minH: '297mm' },
        'a4-l':        { pageSize: 'A4 landscape',       w: '297mm',   minH: '210mm' },
        'a5-l':        { pageSize: 'A5 landscape',       w: '210mm',   minH: '148mm' },
        'a6-l':        { pageSize: '148mm 105mm',        w: '148mm',   minH: '105mm' },
        'b4-l':        { pageSize: '364mm 257mm',        w: '364mm',   minH: '257mm' },
        'b5-l':        { pageSize: '257mm 182mm',        w: '257mm',   minH: '182mm' },
        'f4-l':        { pageSize: '330mm 210mm',        w: '330mm',   minH: '210mm' },
        'letter-l':    { pageSize: 'letter landscape',   w: '279.4mm', minH: '215.9mm' },
        'legal-l':     { pageSize: 'legal landscape',    w: '355.6mm', minH: '215.9mm' },
        'tabloid-l':   { pageSize: '431.8mm 279.4mm',    w: '431.8mm', minH: '279.4mm' },
        'executive-l': { pageSize: '266.7mm 184.2mm',    w: '266.7mm', minH: '184.2mm' }
    };

    const selected = sizes[size];
    if (selected) {
        document.documentElement.style.setProperty('--print-size', selected.pageSize);
        styleEl.innerHTML = `@page { size: ${selected.pageSize}; margin: 6mm; }`;
        containers.forEach(container => {
            container.style.setProperty('width', selected.w, 'important');
            container.style.setProperty('max-width', selected.w, 'important');
            container.style.setProperty('min-height', selected.minH, 'important');
            container.querySelectorAll('textarea').forEach(ta => window.autoExpand(ta));
        });
    } else {
        document.documentElement.style.setProperty('--print-size', 'A4 portrait');
        styleEl.innerHTML = '@page { size: A4 portrait; margin: 6mm; }';
        containers.forEach(container => {
            container.style.setProperty('width', '210mm', 'important');
            container.style.setProperty('max-width', '210mm', 'important');
            container.style.setProperty('min-height', '297mm', 'important');
            container.querySelectorAll('textarea').forEach(ta => window.autoExpand(ta));
        });
    }
};

document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('headerUsername')) {
        fetch('/admin/api/get_users.php?action=current', {
            credentials: 'same-origin',
            cache: 'no-store'
        })
        .then(res => res.json())
        .then(data => {
            if (!data.success) {
                localStorage.removeItem('loginTimestamp');
                localStorage.removeItem('adminUsername');
                window.location.href = '/'; 
                return;
            }

            const username = data.username;
            const role = data.role;

            const hU = document.getElementById('headerUsername'), 
                  dU = document.getElementById('dropdownUsername'), 
                  dR = document.getElementById('dropdownRole');
            if(hU) hU.innerText = username; 
            if(dU) dU.innerText = username; 
            if(dR) dR.innerText = role;

            if (role !== 'Administrator') {
                const userTab = document.getElementById('userManagementTabBtn');
                const masterTab = document.getElementById('masterDataTabBtn');
                if (userTab) userTab.style.display = 'none';
                if (masterTab) masterTab.style.display = 'none';
            }
        })
        .catch(err => {
            console.error("Session check failed", err);
            localStorage.removeItem('loginTimestamp');
            localStorage.removeItem('adminUsername');
            window.location.href = '/';
        });

        const logoutBtn = document.getElementById('logoutBtn');
        if(logoutBtn) {
          logoutBtn.addEventListener('click', (e) => {
            e.preventDefault(); 
            localStorage.removeItem('loginTimestamp'); 
            localStorage.removeItem('adminUsername'); 
            fetch('/admin/api/login.php?action=logout', { credentials: 'same-origin' })
              .finally(() => { window.location.href = '/'; });
          });
        }
    }
});

window.showModal = function(id) {
    return new Promise((resolve) => {
        const m = document.getElementById(id); m.classList.remove('hidden');
        setTimeout(() => { m.classList.remove('opacity-0'); m.children[0].classList.remove('scale-95'); }, 10);
        const close = (action) => {
            m.classList.add('opacity-0'); m.children[0].classList.add('scale-95');
            setTimeout(() => { m.classList.add('hidden'); resolve(action); }, 300);
        };
        m.querySelectorAll('button').forEach(btn => btn.addEventListener('click', function handler() { close(this.id); this.removeEventListener('click', handler); }));
    });
};

window.closeModal = function(id) {
    const m = document.getElementById(id); m.classList.add('opacity-0'); m.children[0].classList.add('scale-95');
    setTimeout(() => { m.classList.add('hidden'); }, 300);
};

window.autoExpand = function(textarea) {
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
};

document.addEventListener('input', function (event) {
    if (event.target && event.target.tagName && event.target.tagName.toLowerCase() === 'textarea') {
        window.autoExpand(event.target);
    }
}, false);

// ==========================================
// 2. DASHBOARD ANALYTICS
// ==========================================
if (document.getElementById('metric-po-value')) {
    document.addEventListener('DOMContentLoaded', () => {
        const formatMoney = (amount) => {
            if (!amount) return 'Rp 0';
            return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
        };

        fetch('/admin/api/manage_records.php?action=analytics', { credentials: 'same-origin', cache: 'no-store' })
        .then(res => res.json())
        .then(data => {
            if (!data || !data.success) {
                console.error('Analytics load failed:', data && data.message);
                return;
            }
            document.getElementById('metric-po-value').innerText = formatMoney(data.po_value);
            document.getElementById('metric-invoice-value').innerText = formatMoney(data.inv_value);
            document.getElementById('metric-active-pos').innerText = data.po_pending;
            document.getElementById('metric-unpaid-invoices').innerText = data.inv_unpaid;

            const recentList = Array.isArray(data.recent) ? data.recent : [];
            const tbody = document.getElementById('recent-transactions-tbody');
            if (tbody) {
                if (recentList.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="5" class="px-5 py-8 text-center text-gray-500">No transactions recorded yet. Go to Data Entry to create one.</td></tr>`;
                } else {
                    tbody.innerHTML = recentList.map(item => {
                        let statusClass = 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
                        if (['Approved', 'Paid', 'Completed', 'Confirmed', 'Received'].includes(item.status)) statusClass = 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400';
                        else if (['Pending Approval', 'Partial', 'Changed', 'Shipped'].includes(item.status)) statusClass = 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-400';
                        else if (['Overdue', 'Unpaid', 'Failed', 'Rejected', 'Canceled'].includes(item.status)) statusClass = 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';

                        return `<tr class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/20">
                            <td class="px-5 py-4 font-semibold text-gray-800 dark:text-white/90">${item.type}</td>
                            <td class="px-5 py-4">${item.docNum || '-'}</td>
                            <td class="px-5 py-4">${item.date ? item.date.split('T')[0] : '-'}</td>
                            <td class="px-5 py-4"><span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass}">${item.status}</span></td>
                            <td class="px-5 py-4 text-right font-bold text-gray-800 dark:text-white/90">${formatMoney(item.amount)}</td>
                        </tr>`;
                    }).join('');
                }
            }

            // Purchasing Delivery Reminders (<= 3 days before Delivery Date & Overdue)
            const purSummary = data.purchasing_summary || {};
            const dueSoonEl = document.getElementById('badge-pur-due-soon');
            const overdueEl = document.getElementById('badge-pur-overdue');
            if (dueSoonEl) dueSoonEl.textContent = `Due ≤ 3 Days: ${purSummary.due_soon || 0}`;
            if (overdueEl) overdueEl.textContent = `Overdue: ${purSummary.overdue || 0}`;

            const purTbody = document.getElementById('purchasing-alerts-tbody');
            if (purTbody) {
                const alerts = Array.isArray(data.purchasing_alerts) ? data.purchasing_alerts : [];
                if (alerts.length === 0) {
                    purTbody.innerHTML = `<tr><td colspan="6" class="px-5 py-8 text-center text-gray-500">No deliveries due within 3 days or overdue.</td></tr>`;
                } else {
                    purTbody.innerHTML = alerts.map(a => {
                        let schedBadge = '';
                        if (a.dateFinished && a.daysRemaining !== null && a.daysRemaining !== undefined) {
                            const dRem = parseInt(a.daysRemaining, 10);
                            if (dRem < 0) {
                                schedBadge = `<span class="mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400">Overdue ${Math.abs(dRem)}d (${a.dateFinished})</span>`;
                            } else if (dRem === 0) {
                                schedBadge = `<span class="mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Due Today (${a.dateFinished})</span>`;
                            } else {
                                schedBadge = `<span class="mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Due in ${dRem}d (${a.dateFinished})</span>`;
                            }
                        }

                        const descSafe = (a.description || '').replace(/"/g, '&quot;');
                        return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/20">
                            <td class="px-5 py-3.5 whitespace-nowrap">
                              <div class="font-bold text-gray-800 dark:text-white/90">${a.poNumber || '-'}</div>
                              ${schedBadge}
                            </td>
                            <td class="px-5 py-3.5 whitespace-nowrap">${a.orderItem || '-'}</td>
                            <td class="px-5 py-3.5 whitespace-nowrap">${a.materialNumber || '-'}</td>
                            <td class="px-5 py-3.5 whitespace-nowrap">${a.partNumber || '-'}</td>
                            <td class="px-5 py-3.5 max-w-[280px] truncate font-medium text-gray-700 dark:text-gray-300" title="${descSafe}">${a.description || '-'}</td>
                            <td class="px-5 py-3.5 text-right font-semibold text-gray-800 dark:text-white/90 whitespace-nowrap">${formatMoney(a.paymentAmount)}</td>
                        </tr>`;
                    }).join('');
                }
            }
        })
        .catch(err => console.error('Error fetching analytics:', err));
    });
}

// ==========================================
// 3. FORM ENTRY & MASTER DATA
// ==========================================
if (document.getElementById('formPO') || document.getElementById('formInvoice') || document.getElementById('formPurchasing')) {
    window.masterOperations = [];
    window.masterCategories = [];
    window.masterManufactures = [];
    window.masterUom = [];
    window.masterPoStatuses = [];
    window.masterInvStatuses = [];

    window.updateDropdown = function(id, optionsData, selectedValue = '') {
        const el = document.getElementById(id);
        if (!el) return;
        
        const placeholder = el.getAttribute('placeholder') || '-- Select --';
        el.innerHTML = `<option value="">${placeholder}</option>` + optionsData.map(o => `<option value="${o.value}">${o.text}</option>`).join('');
        
        if (selectedValue) {
            el.value = selectedValue;
        }
    };

    window.saveToDatabase = async function(event, dbName) {
        event.preventDefault();
        const form = event.target;
        const formData = new FormData(form);
        const dataRecord = Object.fromEntries(formData.entries());
        const type = (dbName === 'cti_po_db') ? 'po' : ((dbName === 'cti_purchasing_db') ? 'purchasing' : 'invoice');

        const numericFields = ['quantity', 'unitPrice', 'subtotal', 'qty', 'taxRate', 'taxableAmount', 'taxAmount', 'total', 'purchasePrice', 'paymentAmount', 'feePerEa', 'subtotalFee', 'packingFee', 'deliveryFee', 'totalFee'];
        numericFields.forEach(field => {
            if (dataRecord[field]) dataRecord[field] = window.parseNum(dataRecord[field]).toString();
        });

        const action = await window.showModal('saveModal');
        if (action === 'btnSaveCancel') return;

        fetch(`/admin/api/manage_records.php?action=save&type=${type}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dataRecord)
        })
        .then(res => res.json())
        .then(async (data) => {
            if (data.success) {
                const labelMap = { po: 'Purchase Orders', invoice: 'Invoices', purchasing: 'Purchasing Data' };
                let msg = `Data successfully saved to ${labelMap[type] || 'Database'}.`;
                if (type === 'invoice' && data.po_synced && data.synced_po_status) {
                    msg += ` Matching PO status updated to "${data.synced_po_status}".`;
                }
                document.getElementById('successModalMessage').innerText = msg;
                await window.showModal('successModal');
                form.reset();
                const hintEl = document.getElementById('invPoSyncHint');
                if (hintEl) hintEl.classList.add('hidden');
                const purHint = document.getElementById('purPaymentProgressHint');
                if (purHint) purHint.classList.add('hidden');
            } else {
                alert('Save failed: ' + (data.message || 'Server error'));
            }
        })
        .catch(err => {
            console.error('Error saving record:', err);
            alert('Connection error while saving.');
        });
    };

    document.addEventListener('DOMContentLoaded', () => {
        fetch('/admin/api/manage_master.php?action=get_all')
        .then(r => r.json())
        .then(res => {
            if (!res.success) return;
            window.masterOperations = res.operations || [];
            window.masterCategories = res.categories || [];
            window.masterManufactures = res.manufactures || [];
            window.masterUom = res.uom || [];
            window.masterPoStatuses = res.poStatuses || [];
            window.masterInvStatuses = res.invStatuses || [];

            window.updateDropdown('poCategory', window.masterCategories.map(c => ({value: c.name, text: c.name})));
            window.updateDropdown('poManufactures', window.masterManufactures.map(m => ({value: m.name, text: m.name})));
            const purMfgDatalist = document.getElementById('purManufactureDatalist');
            if (purMfgDatalist) {
                purMfgDatalist.innerHTML = window.masterManufactures.map(m => `<option value="${m.name}"></option>`).join('');
            }
            
            const uomOptions = window.masterUom.map(u => ({value: u.code, text: `${u.code} (${u.description || u.code})`}));
            window.updateDropdown('poUnit', uomOptions);
            window.updateDropdown('invUnit', window.masterUom.map(u => ({value: u.code, text: u.code})));
            
            const poStatusList = window.masterPoStatuses.length > 0
                ? window.masterPoStatuses.map(s => ({ value: s.name, text: s.name }))
                : ['New', 'Confirmed', 'Received', 'Changed', 'Partial', 'Shipped', 'Invoiced', 'Completed', 'Rejected', 'Failed'].map(n => ({ value: n, text: n }));
            const invStatusList = window.masterInvStatuses.length > 0
                ? window.masterInvStatuses.map(s => ({ value: s.name, text: s.name }))
                : ['Invoiced', 'Unpaid', 'Paid', 'Partial', 'Overdue', 'Pending Approval', 'Rejected', 'Canceled'].map(n => ({ value: n, text: n }));

            window.updateDropdown('poStatus', poStatusList);
            window.updateDropdown('invStatus', invStatusList);

            const uniqueCodes = [...new Set(window.masterOperations.map(o => o.company_code))];
            window.updateDropdown('poCompanyCode', uniqueCodes.map(c => ({value: c, text: c})));

            const uniqueCusts = [...new Set(window.masterOperations.map(o => o.customer))];
            window.updateDropdown('poCustomer', uniqueCusts.map(c => ({value: c, text: c})));

            const allGroups = [...new Set(window.masterOperations.map(o => o.purchase_group))];
            window.updateDropdown('poPurchaseGroup', allGroups.map(g => ({value: g, text: g})));

            const allTerms = [...new Set(window.masterOperations.map(o => o.transport_term))];
            window.updateDropdown('poTransTerm', allTerms.map(t => ({value: t, text: t})));
        })
        .catch(err => console.error('Error fetching master data:', err));

        const coCodeSelect = document.getElementById('poCompanyCode');
        const custInput = document.getElementById('poCustomer');
        const purchOrgInput = document.getElementById('poPurchOrg');
        const purchGrpSelect = document.getElementById('poPurchaseGroup');
        const reqInput = document.getElementById('poRequisitioner');
        
        const transTermSelect = document.getElementById('poTransTerm');
        const delivTermInput = document.getElementById('poDeliveryTerm');
        const transDescInput = document.getElementById('poTransDesc');
        const transLocInput = document.getElementById('poTransLoc');

        const refreshCascades = (trigger) => {
            const selCode = coCodeSelect ? coCodeSelect.value : '';
            const selGrp = purchGrpSelect ? purchGrpSelect.value : '';
            
            if (trigger === 'code') {
                const matchedCode = window.masterOperations.filter(o => o.company_code === selCode);
                if (matchedCode.length > 0) {
                    if (custInput) custInput.value = matchedCode[0].customer;
                    if (purchOrgInput) purchOrgInput.value = matchedCode[0].purchase_org;
                    const uniqueGroups = [...new Set(matchedCode.map(o => o.purchase_group))];
                    window.updateDropdown('poPurchaseGroup', uniqueGroups.map(g => ({value: g, text: g})));
                    if (reqInput) reqInput.value = '';
                } else {
                    const allGroups = [...new Set(window.masterOperations.map(o => o.purchase_group))];
                    window.updateDropdown('poPurchaseGroup', allGroups.map(g => ({value: g, text: g})));
                    if (reqInput) reqInput.value = '';
                }
            }

            if (trigger === 'group') {
                const matchedGrp = window.masterOperations.filter(o => o.purchase_group === selGrp && (!selCode || o.company_code === selCode));
                if (matchedGrp.length > 0 && reqInput) {
                    reqInput.value = matchedGrp[0].requisitioner_address;
                } else if (!selGrp && reqInput) {
                    reqInput.value = '';
                }
            }

            if (trigger === 'code' || trigger === 'group') {
                let matchedTrans = window.masterOperations;
                if (selCode) matchedTrans = matchedTrans.filter(o => o.company_code === selCode);
                if (selGrp) matchedTrans = matchedTrans.filter(o => o.purchase_group === selGrp);
                
                const uniqueTerms = [...new Set(matchedTrans.map(o => o.transport_term))].filter(Boolean);
                const currentTerm = transTermSelect ? transTermSelect.value : '';
                
                window.updateDropdown('poTransTerm', uniqueTerms.map(t => ({value: t, text: t})));
                
                if (currentTerm && uniqueTerms.includes(currentTerm)) {
                    transTermSelect.value = currentTerm;
                } else if (selGrp && uniqueTerms.length > 0) {
                    transTermSelect.value = uniqueTerms[0];
                }
                if (transTermSelect) transTermSelect.dispatchEvent(new Event('change'));
            }
        };

        if (coCodeSelect) coCodeSelect.addEventListener('change', () => refreshCascades('code'));
        if (purchGrpSelect) purchGrpSelect.addEventListener('change', () => refreshCascades('group'));

        if (transTermSelect) {
            transTermSelect.addEventListener('change', (e) => {
                const selTerm = e.target.value;
                const selGrp = purchGrpSelect ? purchGrpSelect.value : '';
                const selCode = coCodeSelect ? coCodeSelect.value : '';
                
                let match = window.masterOperations.find(o => o.transport_term === selTerm && o.purchase_group === selGrp && o.company_code === selCode) || 
                            window.masterOperations.find(o => o.transport_term === selTerm && o.company_code === selCode) ||
                            window.masterOperations.find(o => o.transport_term === selTerm);

                if (match) {
                    if (delivTermInput) delivTermInput.value = match.delivery_term || 'Transport Condition';
                    if (transDescInput) transDescInput.value = match.transport_term_desc || '';
                    if (transLocInput) transLocInput.value = match.transport_location || '';
                } else {
                    if (delivTermInput && !selTerm) delivTermInput.value = '';
                    if (transDescInput && !selTerm) transDescInput.value = '';
                    if (transLocInput && !selTerm) transLocInput.value = '';
                }
            });
        }

        if (window.flatpickr) {
            flatpickr(".cti-datepicker", { dateFormat: "Y-m-d", altInput: true, altFormat: "d/m/Y", allowInput: true, onChange: function(selectedDates, dateStr, instance) { instance.element.dispatchEvent(new Event('change', { bubbles: true })); } });
        }

        document.addEventListener('paste', function(e) {
            const target = e.target;
            if (target.tagName === 'INPUT' && target.classList.contains('form-input-cti')) {
                let pastedText = (e.clipboardData || window.clipboardData).getData('text').trim();
                const match = pastedText.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
                if (match) {
                    e.preventDefault();
                    let day = match[1].padStart(2, '0'), month = match[2].padStart(2, '0'), year = match[3].length === 2 ? "20" + match[3] : match[3];
                    if (target.type === 'date') { target.value = `${year}-${month}-${day}`; target.dispatchEvent(new Event('change', { bubbles: true })); } 
                    else { target.value = `${day}/${month}/${year}`; target.dispatchEvent(new Event('input', { bubbles: true })); }
                }
            }
        });

        document.querySelectorAll('.format-num').forEach(input => {
            input.addEventListener('input', function(e) {
                let cursor = this.selectionStart, oldLen = this.value.length;
                let val = this.value.replace(/[^0-9,]/g, '').split(',');
                if(val.length > 2) val = [val[0], val.slice(1).join('')];
                if (val[0]) val[0] = val[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
                this.value = val.join(',');
                let newLen = this.value.length;
                this.setSelectionRange(cursor + (newLen - oldLen), cursor + (newLen - oldLen));
            });
        });

        const calcPO = () => { 
            const poQty = document.getElementById('poQty'), poPrice = document.getElementById('poPrice'), poSubtotal = document.getElementById('poSubtotal');
            if(poSubtotal && poQty && poPrice) poSubtotal.value = window.formatNum((window.parseNum(poQty.value) * window.parseNum(poPrice.value)).toFixed(2));
        };
        const elPoQty = document.getElementById('poQty'), elPoPrice = document.getElementById('poPrice');
        if(elPoQty) elPoQty.addEventListener('input', calcPO); 
        if(elPoPrice) elPoPrice.addEventListener('input', calcPO);

        const calcInv = () => {
          const invQty = document.getElementById('invQty'), invPrice = document.getElementById('invPrice'), invSubtotal = document.getElementById('invSubtotal'), invTaxRate = document.getElementById('invTaxRate'), invTaxable = document.getElementById('invTaxable'), invTaxAmt = document.getElementById('invTaxAmt'), invTotal = document.getElementById('invTotal');
          if(!invQty) return;
          const sub = window.parseNum(invQty.value) * window.parseNum(invPrice.value);
          if(invSubtotal) invSubtotal.value = window.formatNum(sub.toFixed(2)); 
          if(invTaxable) invTaxable.value = window.formatNum(sub.toFixed(2));
          const tax = sub * ((window.parseNum(invTaxRate?.value) || 0) / 100);
          if(invTaxAmt) invTaxAmt.value = window.formatNum(tax.toFixed(2)); 
          if(invTotal) invTotal.value = window.formatNum((sub + tax).toFixed(2));
        };
        window.calcInv = calcInv;
        const elInvQty = document.getElementById('invQty'), elInvPrice = document.getElementById('invPrice'), elInvTaxRate = document.getElementById('invTaxRate');
        if(elInvQty) elInvQty.addEventListener('input', calcInv); 
        if(elInvPrice) elInvPrice.addEventListener('input', calcInv); 
        if(elInvTaxRate) elInvTaxRate.addEventListener('input', calcInv);

        let invPoSelect = document.getElementById('invPoNumber');
        let purPoSelect = document.getElementById('purPoNumber');
        if (invPoSelect || purPoSelect) {
            fetch('/admin/api/manage_records.php?action=list&type=po', { credentials: 'same-origin', cache: 'no-store' })
            .then(res => res.json())
            .then(data => {
                const poDb = data.success ? data.data : [];
                window.invPoDb = poDb;

                let datalist = document.getElementById('poDatalist');
                if (!datalist) {
                    datalist = document.createElement('datalist');
                    datalist.id = 'poDatalist';
                    document.body.appendChild(datalist);
                }
                datalist.innerHTML = poDb.map(po => `<option value="${po.poNumber}-${po.poItemNumber}">${po.poNumber} - ${po.poItemNumber}</option>`).join('');

                const toDatalistInput = (el, placeholderText) => {
                    if (!el) return null;
                    if (el.tagName.toLowerCase() === 'select') {
                        const inputEl = document.createElement('input');
                        inputEl.type = 'text';
                        Array.from(el.attributes).forEach(attr => inputEl.setAttribute(attr.name, attr.value));
                        inputEl.setAttribute('list', 'poDatalist');
                        if (!inputEl.placeholder) inputEl.placeholder = placeholderText;
                        el.parentNode.replaceChild(inputEl, el);
                        return inputEl;
                    }
                    el.setAttribute('list', 'poDatalist');
                    return el;
                };

                if (invPoSelect) {
                    invPoSelect = toDatalistInput(invPoSelect, 'Select or type PO Number...');

                    let hintEl = document.getElementById('invPoSyncHint');
                    if (!hintEl && invPoSelect.parentNode) {
                        hintEl = document.createElement('p');
                        hintEl.id = 'invPoSyncHint';
                        hintEl.className = 'hidden mt-1.5 text-xs font-medium leading-snug';
                        invPoSelect.parentNode.appendChild(hintEl);
                    }

                    const previewPoTargetStatus = (invStatus) => {
                        const norm = String(invStatus || '').trim().toLowerCase();
                        if (norm === 'paid') return 'Paid / Completed';
                        if (['invoiced', 'unpaid', 'overdue', 'pending approval'].includes(norm)) return 'Invoiced';
                        if (norm === 'partial') return 'Partial';
                        return '';
                    };

                    const updateInvPoSyncHint = () => {
                        if (!hintEl) return;
                        const rawPo = (invPoSelect.value || '').trim();
                        const orderItm = (document.getElementById('invOrderItem')?.value || '').trim();
                        const invStat = (document.getElementById('invStatus')?.value || '').trim();

                        if (!rawPo) {
                            hintEl.classList.add('hidden');
                            hintEl.textContent = '';
                            return;
                        }

                        const matched = poDb.find(p => `${p.poNumber}-${p.poItemNumber}` === rawPo)
                            || (orderItm ? poDb.find(p => p.poNumber === rawPo && String(p.poItemNumber || '') === orderItm) : null)
                            || poDb.find(p => p.poNumber === rawPo);

                        hintEl.classList.remove('hidden');
                        if (matched) {
                            const target = previewPoTargetStatus(invStat);
                            hintEl.className = 'mt-1.5 text-xs font-medium leading-snug text-green-600 dark:text-green-400';
                            hintEl.textContent = target
                                ? `PO found (Current PO Status: ${matched.status || 'New'}). Saving will also sync PO status to ${target}.`
                                : `PO found (Current PO Status: ${matched.status || 'New'}).`;
                        } else {
                            hintEl.className = 'mt-1.5 text-xs font-medium leading-snug text-amber-600 dark:text-amber-400';
                            hintEl.textContent = 'PO not found in database — PO status will not auto-update (update PO manually or re-save invoice after adding PO).';
                        }
                    };

                    const applySelectedPo = function() {
                        const val = (invPoSelect.value || '').trim();
                        const selectedPo = poDb.find(p => `${p.poNumber}-${p.poItemNumber}` === val);
                        const qtyInput = document.getElementById('invQty'), qtyLimitTxt = document.getElementById('invQtyLimitTxt'), invUnit = document.getElementById('invUnit');

                        if(selectedPo) {
                            invPoSelect.value = selectedPo.poNumber || val;
                            if(document.getElementById('invOrderItem')) document.getElementById('invOrderItem').value = selectedPo.poItemNumber || '';
                            if(document.getElementById('invPaymentTerms')) document.getElementById('invPaymentTerms').value = selectedPo.paymentTerm || '';
                            if(document.getElementById('invBillTo')) document.getElementById('invBillTo').value = selectedPo.customer || '';
                            if(document.getElementById('invPartNo')) document.getElementById('invPartNo').value = selectedPo.partNumber || '';
                            if(document.getElementById('invMaterialNumber')) document.getElementById('invMaterialNumber').value = selectedPo.customerPartNumber || '';
                            if(document.getElementById('invDescription')) document.getElementById('invDescription').value = selectedPo.description || '';
                            if(document.getElementById('invPrice')) document.getElementById('invPrice').value = selectedPo.unitPrice ? window.formatNum(selectedPo.unitPrice) : '';
                            if(selectedPo.unit && invUnit) invUnit.value = selectedPo.unit;
                            if(selectedPo.quantity && qtyInput && qtyLimitTxt) {
                                qtyInput.value = window.formatNum(selectedPo.quantity);
                                qtyLimitTxt.innerText = `(Max: ${window.formatNum(selectedPo.quantity)})`;
                            }
                            calcInv();
                        }
                        updateInvPoSyncHint();
                    };

                    invPoSelect.addEventListener('change', applySelectedPo);
                    invPoSelect.addEventListener('input', updateInvPoSyncHint);
                    const orderItemEl = document.getElementById('invOrderItem');
                    if (orderItemEl) orderItemEl.addEventListener('input', updateInvPoSyncHint);
                    const invStatusEl = document.getElementById('invStatus');
                    if (invStatusEl) invStatusEl.addEventListener('change', updateInvPoSyncHint);
                }

                if (purPoSelect) {
                    purPoSelect = toDatalistInput(purPoSelect, 'Search PO or type PO Number...');
                    purPoSelect.addEventListener('change', () => {
                        const val = (purPoSelect.value || '').trim();
                        const selectedPo = poDb.find(p => `${p.poNumber}-${p.poItemNumber}` === val)
                            || poDb.find(p => p.poNumber === val);
                        if (selectedPo) {
                            purPoSelect.value = selectedPo.poNumber || val;
                            if (document.getElementById('purOrderItem')) document.getElementById('purOrderItem').value = selectedPo.poItemNumber || '';
                            if (document.getElementById('purMaterialNumber')) document.getElementById('purMaterialNumber').value = selectedPo.customerPartNumber || '';
                            if (document.getElementById('purPartNumber')) document.getElementById('purPartNumber').value = selectedPo.partNumber || '';
                            if (document.getElementById('purDescription')) document.getElementById('purDescription').value = selectedPo.description || '';
                            if (document.getElementById('purManufacture') && selectedPo.manufactures) document.getElementById('purManufacture').value = selectedPo.manufactures;
                            if (document.getElementById('purQty') && selectedPo.quantity) document.getElementById('purQty').value = window.formatNum(selectedPo.quantity);
                            if (window.calcPurchasing) window.calcPurchasing();
                        }
                    });
                }
            });
        }

        // Purchasing Data Live Calculations
        const calcPurchasing = () => {
            const qtyEl = document.getElementById('purQty');
            const feeEaEl = document.getElementById('purFeePerEa');
            const subFeeEl = document.getElementById('purSubtotalFee');
            const packEl = document.getElementById('purPackingFee');
            const delivEl = document.getElementById('purDeliveryFee');
            const totFeeEl = document.getElementById('purTotalFee');
            const dateFinEl = document.getElementById('purDateFinished');
            const actFinEl = document.getElementById('purActualFinished');
            const agingEl = document.getElementById('purAgingDelivery');
            const priceEl = document.getElementById('purPurchasePrice');
            const payEl = document.getElementById('purPaymentAmount');
            const payHintEl = document.getElementById('purPaymentProgressHint');

            if (subFeeEl && qtyEl && feeEaEl) {
                const subFee = window.parseNum(feeEaEl.value) * window.parseNum(qtyEl.value);
                subFeeEl.value = window.formatNum(subFee.toFixed(2));
                if (totFeeEl) {
                    const totFee = subFee + window.parseNum(packEl?.value) + window.parseNum(delivEl?.value);
                    totFeeEl.value = window.formatNum(totFee.toFixed(2));
                }
            }

            if (agingEl && dateFinEl && actFinEl) {
                const df = (dateFinEl.value || '').trim();
                const af = (actFinEl.value || '').trim();
                if (df && af) {
                    const t1 = Date.parse(df);
                    const t2 = Date.parse(af);
                    if (!isNaN(t1) && !isNaN(t2)) {
                        const diffDays = Math.round((t1 - t2) / 86400000);
                        agingEl.value = String(diffDays);
                    }
                } else {
                    agingEl.value = '';
                }
            }

            if (payHintEl && priceEl && payEl) {
                const price = window.parseNum(priceEl.value);
                const paid = window.parseNum(payEl.value);
                if (price > 0) {
                    const pct = Math.round((paid / price) * 100);
                    const remaining = Math.max(0, price - paid);
                    payHintEl.classList.remove('hidden');
                    if (pct >= 100) {
                        payHintEl.className = 'mt-1 text-xs font-semibold text-green-600 dark:text-green-400';
                        payHintEl.textContent = '100% Paid in Full';
                    } else {
                        payHintEl.className = 'mt-1 text-xs font-semibold text-orange-600 dark:text-orange-400';
                        payHintEl.textContent = `${pct}% Paid (DP) — Remaining: ${window.formatNum(remaining.toFixed(2))}`;
                    }
                } else {
                    payHintEl.classList.add('hidden');
                }
            }
        };
        window.calcPurchasing = calcPurchasing;

        window.setPurchasingPaymentPct = function(pct) {
            const priceEl = document.getElementById('purPurchasePrice');
            const payEl = document.getElementById('purPaymentAmount');
            if (!priceEl || !payEl) return;
            const price = window.parseNum(priceEl.value);
            if (price <= 0) return alert('Please enter Purchase Price first.');
            const amt = Math.round(price * pct * 100) / 100;
            payEl.value = window.formatNum(amt);
            calcPurchasing();
        };

        ['purQty', 'purFeePerEa', 'purPackingFee', 'purDeliveryFee', 'purPurchasePrice', 'purPaymentAmount'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('input', calcPurchasing);
        });
        ['purDateFinished', 'purActualFinished'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('change', calcPurchasing);
                el.addEventListener('input', calcPurchasing);
            }
        });
    });
}

// ==========================================
// 4. DATA TABLES, PRESETS, MASTER CRUD, & FILE IMPORT
// ==========================================
if (document.getElementById('dynamicTbody')) {
    window.currentActiveTab = 'po'; 
    window.currentData = [];
    window.filteredData = [];
    window.userPresets = { po: {}, invoice: {}, purchasing: {} };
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
          { key: 'needBy', label: 'Need By', default: true }, { key: 'quantity', label: 'Qty', default: true },
          { key: 'unit', label: 'UoM', default: true }, { key: 'unitPrice', label: 'Unit Price', default: true },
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
          { key: 'unit', label: 'UoM', default: true }, { key: 'unitPrice', label: 'Unit Price', default: true },
          { key: 'subtotal', label: 'Subtotal', default: true }, { key: 'taxCategory', label: 'Tax Category', default: true },
          { key: 'taxDescription', label: 'Tax Description', default: true }, { key: 'taxRate', label: 'Tax Rate', default: true },
          { key: 'taxableAmount', label: 'Taxable Amount', default: true }, { key: 'taxAmount', label: 'Tax Amount', default: true },
          { key: 'total', label: 'Total', default: true }
        ],
        purchasing: [
          { key: 'poNumber', label: 'PO Number', default: true }, { key: 'orderItem', label: 'Order Item', default: true },
          { key: 'materialNumber', label: 'Material Number', default: true }, { key: 'partNumber', label: 'Part Number', default: true },
          { key: 'description', label: 'Material Description', default: true }, { key: 'qty', label: 'Qty', default: true },
          { key: 'leadTime', label: 'Lead Time', default: true }, { key: 'uot', label: 'UoT', default: true },
          { key: 'purchasePrice', label: 'Purchase Price', default: true }, { key: 'paymentAmount', label: 'Payment Amount', default: true },
          { key: 'manufacture', label: 'Manufacture', default: true }, { key: 'account', label: 'Account', default: true },
          { key: 'deliveredTo', label: 'Delivered To', default: true }, { key: 'dateFinished', label: 'Date Finished', default: true },
          { key: 'actualFinished', label: 'Actual Finished', default: true }, { key: 'agingDelivery', label: 'Aging Delivery', default: true },
          { key: 'feePerEa', label: 'Fee per EA', default: true }, { key: 'subtotalFee', label: 'Subtotal Fee', default: true },
          { key: 'packingFee', label: 'Packing Fee', default: true }, { key: 'deliveryFee', label: 'Delivery Fee', default: true },
          { key: 'paymentFeeDate', label: 'Payment Fee Date', default: true }, { key: 'totalFee', label: 'Total Fee', default: true }
        ]
    };

    window.activeColumns = {
        po: window.colsDefinition.po.filter(c => c.default).map(c => c.key),
        invoice: window.colsDefinition.invoice.filter(c => c.default).map(c => c.key),
        purchasing: window.colsDefinition.purchasing.filter(c => c.default).map(c => c.key)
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
        const list = (tabType === 'po')
            ? (window.cachedMasterData?.poStatuses?.length > 0 ? window.cachedMasterData.poStatuses.map(x => x.name) : [...poFallback])
            : (window.cachedMasterData?.invStatuses?.length > 0 ? window.cachedMasterData.invStatuses.map(x => x.name) : [...invFallback]);
        if (currentVal && currentVal !== '-' && !list.includes(currentVal)) {
            list.unshift(currentVal);
        }
        return list;
    };

    window.getStatusBadgeClass = function(val) {
        if (['Approved', 'Paid', 'Completed', 'Confirmed', 'Received'].includes(val)) return 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400';
        if (['Pending Approval', 'Partial', 'Changed', 'Shipped'].includes(val)) return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-400';
        if (['Invoiced', 'New'].includes(val)) return 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-400';
        if (['Overdue', 'Unpaid', 'Failed', 'Rejected', 'Canceled'].includes(val)) return 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';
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
        const prevRow = window.currentData.find(r => String(r.id) === String(id));
        const prevStatus = prevRow ? (prevRow.status || '') : '';
        selectEl.disabled = true;

        fetch(`/admin/api/manage_records.php?action=update_status&type=${type}`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: id, status: newStatus })
        })
        .then(r => r.json())
        .then(res => {
            selectEl.disabled = false;
            if (res.success) {
                if (prevRow) prevRow.status = newStatus;
                const filtRow = window.filteredData.find(r => String(r.id) === String(id));
                if (filtRow) filtRow.status = newStatus;
                selectEl.className = `rounded-full px-2.5 py-1 text-xs font-bold border-0 cursor-pointer outline-none ${window.getStatusBadgeClass(newStatus)}`;

                if (type === 'invoice' && res.po_synced && res.synced_po_status) {
                    window.showStatusToast(`Invoice updated to "${newStatus}" — PO status synced to "${res.synced_po_status}".`);
                } else {
                    window.showStatusToast(`Status updated to "${newStatus}".`);
                }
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

    window.renderTable = function(type) {
        window.currentActiveTab = type;
        const mainContainer = document.getElementById('tableContainer') || document.querySelector('.overflow-x-auto');
        const userContainer = document.getElementById('userContainer');
        const masterContainer = document.getElementById('masterDataContainer');

        if (mainContainer) mainContainer.classList.remove('hidden');
        if (userContainer) userContainer.classList.add('hidden');
        if (masterContainer) masterContainer.classList.add('hidden');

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
            window.filteredData = [...window.currentData];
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
        thHtml += `<th class="px-5 py-4 font-bold text-right sticky right-0 bg-gray-50 dark:bg-gray-800 shadow-[-5px_0_10px_-5px_rgba(0,0,0,0.05)] border-l border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 whitespace-nowrap">Actions</th></tr>`;
        thead.innerHTML = thHtml;

        if(window.filteredData.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${activeKeys.length + 1}" class="px-5 py-8 text-center text-gray-500">No records found.</td></tr>`;
            return;
        }

        let tbHtml = '';
        window.filteredData.forEach(row => {
            tbHtml += `<tr class="hover:bg-gray-50 dark:hover:bg-white/[0.02]">`;
            cols.forEach(col => { 
                if(activeKeys.includes(col.key)) {
                    let displayVal = (row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== '') ? row[col.key] : '-';
                    if(col.key === 'status') {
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
                    else if (['quantity', 'qty', 'unitPrice', 'subtotal', 'taxableAmount', 'taxAmount', 'total', 'purchasePrice', 'paymentAmount', 'feePerEa', 'subtotalFee', 'packingFee', 'deliveryFee', 'totalFee'].includes(col.key) && displayVal !== '-') {
                        const numVal = parseFloat(displayVal.toString().replace(/,/g, ''));
                        if (!isNaN(numVal)) {
                            displayVal = new Intl.NumberFormat('id-ID').format(numVal);
                        }
                    }
                    tbHtml += `<td class="px-5 py-3 border-r border-gray-100 dark:border-gray-800 last:border-0 align-middle text-gray-700 dark:text-gray-300 whitespace-nowrap">${displayVal}</td>`;
                }
            });
            tbHtml += `<td class="px-5 py-3 text-right sticky right-0 bg-white dark:bg-gray-900 shadow-[-5px_0_10px_-5px_rgba(0,0,0,0.05)] border-l border-gray-100 dark:border-gray-800 align-middle whitespace-nowrap">
                <button onclick="window.openEditModal('${row.id}')" class="text-blue-500 font-bold hover:text-blue-700 mr-3 px-3 py-1.5 bg-blue-50 dark:bg-blue-500/10 rounded transition-colors">Edit</button>
                <button onclick="window.confirmDelete('${row.id}', '${window.currentActiveTab}')" class="text-red-500 font-bold hover:text-red-700 px-3 py-1.5 bg-red-50 dark:bg-red-500/10 rounded transition-colors">Delete</button>
            </td></tr>`;
        });
        tbody.innerHTML = tbHtml;
    };

    window.handleSearch = function() {
        const q = document.getElementById('searchInput').value.toLowerCase();
        window.filteredData = window.currentData.filter(row => Object.values(row).some(v => String(v).toLowerCase().includes(q)));
        window.drawTableHTML();
    };

    window.triggerExcelImport = function() {
        let fileInput = document.getElementById('excelImportInput');
        if (!fileInput) {
            fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.id = 'excelImportInput';
            fileInput.accept = '.xlsx, .xls, .csv, .xml, .cxml, .txt';
            fileInput.style.display = 'none';
            document.body.appendChild(fileInput);

            fileInput.addEventListener('change', function(e) {
                const file = e.target.files[0];
                if (!file) return;

                const ext = file.name.split('.').pop().toLowerCase();

                if (['xml', 'cxml', 'txt'].includes(ext)) {
                    if (window.currentActiveTab !== 'invoice') {
                        alert("cXML import is currently only supported for the Invoices tab.");
                        fileInput.value = '';
                        return;
                    }
                    
                    const reader = new FileReader();
                    reader.onload = function(evt) {
                        try {
                            const xmlText = evt.target.result;
                            if (ext === 'txt' && !xmlText.trim().startsWith('<')) throw new Error("Text file does not appear to be valid XML.");

                            const parser = new DOMParser();
                            const xmlDoc = parser.parseFromString(xmlText, "text/xml");
                            if(xmlDoc.getElementsByTagName("parsererror").length > 0) throw new Error("Invalid XML format structure");

                            const getAttr = (node, attr) => node ? node.getAttribute(attr) : '';
                            const getVal = (node) => node ? node.textContent.trim() : '';
                            const formatXmlNum = (val) => {
                                if (!val && val !== 0) return "0";
                                const num = parseFloat(val);
                                return isNaN(num) ? "0" : num.toString().replace('.', ',');
                            };

                            const header = xmlDoc.querySelector('InvoiceDetailRequestHeader');
                            if (!header) throw new Error("Missing InvoiceDetailRequestHeader");
                            
                            const invoiceNumber = getAttr(header, 'invoiceID');
                            const invoiceDateRaw = getAttr(header, 'invoiceDate'); 
                            const invoiceDateObj = new Date(invoiceDateRaw);
                            const invoiceDate = invoiceDateObj.toISOString().split('T')[0];
                            
                            const addDays = (dateObj, days) => {
                                let d = new Date(dateObj);
                                d.setDate(d.getDate() + days);
                                return d.toISOString().split('T')[0];
                            };

                            const pTerm = xmlDoc.querySelector('PaymentTerm');
                            const payDays = pTerm ? parseInt(getAttr(pTerm, 'payInNumberOfDays') || '0') : 0;
                            
                            const sched45 = addDays(invoiceDateObj, 45);
                            const sched60 = addDays(invoiceDateObj, 60);

                            const billToNode = Array.from(xmlDoc.querySelectorAll('InvoicePartner Contact')).find(c => getAttr(c, 'role') === 'billTo');
                            const billTo = billToNode ? getVal(billToNode.querySelector('Name')) : '';

                            const orderNode = xmlDoc.querySelector('OrderReference');
                            const poNumber = getAttr(orderNode, 'orderID');

                            const summaryNode = xmlDoc.querySelector('InvoiceDetailSummary');
                            const taxDetail = summaryNode ? summaryNode.querySelector('TaxDetail') : null;
                            const taxCategory = getAttr(taxDetail, 'category');
                            const taxRateRaw = getAttr(taxDetail, 'percentageRate');
                            const taxRate = taxRateRaw ? parseFloat(taxRateRaw) / 100 : 0;
                            const taxDesc = taxDetail ? getVal(taxDetail.querySelector('Description')) : '';
                            
                            const totalRaw = summaryNode ? getVal(summaryNode.querySelector('GrossAmount Money')) : 0;
                            const headerTotalNum = parseFloat(totalRaw) || 0;

                            const dynamicDueDate = (headerTotalNum >= 500000000) ? sched60 : sched45;

                            const commentsNode = xmlDoc.querySelector('Comments');
                            const commentsText = commentsNode ? commentsNode.textContent.toLowerCase() : '';
                            const isCanceled = file.name.toLowerCase().includes('cancel') || commentsText.includes('cancel');

                            let status = "Invoiced";
                            const today = new Date();
                            today.setHours(0, 0, 0, 0);
                            const s45Date = new Date(sched45);
                            const s60Date = new Date(sched60);
                            
                            if (isCanceled) status = "Canceled";
                            else if (headerTotalNum < 500000000 && s45Date < today) status = "Paid";
                            else if (headerTotalNum >= 500000000 && s60Date < today) status = "Paid";

                            let daysPastDue = "";
                            if (status === "Invoiced") {
                                const dueD = new Date(dynamicDueDate);
                                const diffTime = today.getTime() - dueD.getTime();
                                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                                daysPastDue = Math.max(0, diffDays);
                            }

                            const items = [];
                            const itemNodes = xmlDoc.querySelectorAll('InvoiceDetailItem');
                            itemNodes.forEach(item => {
                                const itemNumber = getAttr(item, 'invoiceLineNumber');
                                const qty = formatXmlNum(getAttr(item, 'quantity'));
                                const uom = getVal(item.querySelector('UnitOfMeasure'));
                                const unitPriceRaw = getVal(item.querySelector('UnitPrice Money'));
                                const subtotalRaw = getVal(item.querySelector('SubtotalAmount Money'));
                                
                                const subtotalNum = parseFloat(subtotalRaw) || 0;
                                const lineTaxAmountNum = subtotalNum * taxRate;
                                const lineTotalNum = subtotalNum + lineTaxAmountNum;

                                const ref = item.querySelector('InvoiceDetailItemReference');
                                const orderItem = getAttr(ref, 'lineNumber');
                                const partNo = ref ? getVal(ref.querySelector('SupplierPartID')) : '';
                                const matNo = ref ? getVal(ref.querySelector('BuyerPartID')) : '';
                                const desc = ref ? getVal(ref.querySelector('Description')) : '';

                                items.push({
                                    "Purchase Order Number": poNumber, "Order Item": orderItem, "Invoice Number": invoiceNumber,
                                    "Item Number": itemNumber, "Invoice Date": invoiceDate, "Schedule Payment (45)": sched45,
                                    "Schedule Payment (60)": sched60, "Due Date": dynamicDueDate, "Status": status,
                                    "Days Past Due": daysPastDue, "Bill to": billTo, "Payment Terms": payDays,
                                    "Part No": partNo, "Material Number": matNo, "Description": desc, "Qty": qty,
                                    "Unit": uom, "Unit Price": formatXmlNum(unitPriceRaw), "Subtotal": formatXmlNum(subtotalRaw),
                                    "Tax Category": taxCategory, "Tax Description": taxDesc, "Tax Rate": taxRate,
                                    "Taxable Amount": formatXmlNum(subtotalRaw), "Tax Amount": formatXmlNum(lineTaxAmountNum.toString()),
                                    "Total": formatXmlNum(lineTotalNum.toString())
                                });
                            });

                            if (items.length === 0) throw new Error("No valid items found in cXML.");
                            uploadImportData(items, window.currentActiveTab);

                        } catch (err) {
                            console.error(err);
                            if (ext === 'txt' || ext === 'csv') parseExcelFallback(evt.target.result, file);
                            else alert("Failed to parse cXML file: " + err.message);
                        }
                    };
                    reader.readAsText(file);
                } 
                else {
                    const reader = new FileReader();
                    reader.onload = function(evt) { parseExcelFallback(evt.target.result, file, true); };
                    reader.readAsArrayBuffer(file);
                }

                function parseExcelFallback(dataBuffer, fileObj, isArrayBuffer = false) {
                    try {
                        let workbook;
                        if (isArrayBuffer) {
                            const data = new Uint8Array(dataBuffer);
                            workbook = XLSX.read(data, { type: 'array' });
                        } else {
                            workbook = XLSX.read(dataBuffer, { type: 'string' });
                        }
                        
                        const firstSheet = workbook.SheetNames[0];
                        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { raw: false });

                        if (!rows || rows.length === 0) return alert("No data found in spreadsheet.");
                        uploadImportData(rows, window.currentActiveTab);
                    } catch (err) {
                        alert("Excel/CSV parsing error. Please check file format.");
                    }
                }
            });
        }
        fileInput.value = '';
        fileInput.click();
    };

    function uploadImportData(rows, type) {
        fetch(`/admin/api/manage_records.php?action=import&type=${type}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rows)
        })
        .then(r => r.json())
        .then(res => {
            if (res.success) {
                alert(`Successfully imported ${res.count} records!`);
                window.renderTable(type);
            } else alert("Import failed: " + (res.message || 'Error'));
        })
        .catch(err => alert("Network error during import."));
    }

    document.addEventListener('DOMContentLoaded', () => {
        const exportBtn = document.querySelector('button[onclick*="exportToExcel"]');
        if (exportBtn && !document.getElementById('btnImportDataMaster')) {
            const importBtn = document.createElement('button');
            importBtn.id = 'btnImportDataMaster';
            importBtn.type = 'button';
            importBtn.className = 'flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-5 h-[46px] text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors mr-2';
            importBtn.innerHTML = '<span class="mr-1.5 font-bold">📥</span> Import File';
            importBtn.onclick = window.triggerExcelImport;
            exportBtn.parentNode.insertBefore(importBtn, exportBtn);
        }
    });

    // ==========================================
    // 6. MASTER DATA MANAGEMENT TAB
    // ==========================================
    window.renderMasterDataTab = function() {
        const mainContainer = document.getElementById('tableContainer') || document.querySelector('.overflow-x-auto');
        const userContainer = document.getElementById('userContainer');
        const masterContainer = document.getElementById('masterDataContainer');

        if (mainContainer) mainContainer.classList.add('hidden');
        if (userContainer) userContainer.classList.add('hidden');
        if (masterContainer) masterContainer.classList.remove('hidden');

        window.fetchAndDrawMasterData();
    };

    window.switchMasterSubTab = function(entity) {
        window.currentMasterTab = entity;
        ['uom', 'category', 'manufacture', 'status', 'operation'].forEach(e => {
            const btn = document.getElementById(`subTab${e.charAt(0).toUpperCase() + e.slice(1)}`);
            if (btn) btn.className = e === entity ? 'px-4 py-2 text-xs font-bold rounded-lg bg-brand-500 text-white' : 'px-4 py-2 text-xs font-bold rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300';
        });
        window.drawMasterTable();
    };

    window.fetchAndDrawMasterData = function() {
        fetch('/admin/api/manage_master.php?action=get_all')
        .then(r => r.json())
        .then(res => { if (res.success) { window.cachedMasterData = res; window.drawMasterTable(); } })
        .catch(err => console.error('Fetch Master Data Error:', err));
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
            const list = [...(window.cachedMasterData.poStatuses || []).map(x => ({ ...x, type: 'PO' })), ...(window.cachedMasterData.invStatuses || []).map(x => ({ ...x, type: 'Invoice' }))];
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

    window.openAddMasterModal = function() {
        const tab = window.currentMasterTab;
        const title = document.getElementById('addMasterModalTitle');
        const form = document.getElementById('addMasterForm');
        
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
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Type</label><select id="mType" class="form-input-cti w-full"><option value="po">Purchase Order</option><option value="invoice">Invoice</option></select></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Status Name</label><input type="text" id="mName" class="form-input-cti w-full" required /></div>`;
        } else if (tab === 'operation') {
            title.innerText = 'Add Logistics Matrix';
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Company Code</label><input type="text" id="mCode" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Customer</label><input type="text" id="mCust" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Purchase Organization</label><input type="text" id="mOrg" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Purchase Group</label><input type="text" id="mGrp" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Requisitioner Address</label><input type="text" id="mReq" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Delivery Term</label><input type="text" id="mDeliv" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Transport Term (e.g. PM, Z39)</label><input type="text" id="mTrans" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Transport Description</label><input type="text" id="mDesc" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Transport Location</label><input type="text" id="mLoc" class="form-input-cti w-full" required /></div>`;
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
        else if (entity === 'status') data = [...(window.cachedMasterData.poStatuses||[]), ...(window.cachedMasterData.invStatuses||[])].find(x => x.id == id);
        else if (entity === 'operation') data = window.cachedMasterData.operations.find(x => x.id == id);

        if (!data) return;

        title.innerText = 'Edit Record';
        let html = `<input type="hidden" id="mId" value="${data.id}" />`;

        if (entity === 'uom') {
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Code</label><input type="text" id="mCode" value="${data.code}" class="form-input-cti w-full uppercase" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Description</label><input type="text" id="mDesc" value="${data.description||''}" class="form-input-cti w-full" /></div>`;
        } else if (entity === 'category' || entity === 'manufacture') {
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Name</label><input type="text" id="mName" value="${data.name}" class="form-input-cti w-full" required /></div>`;
        } else if (entity === 'status') {
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Type</label><select id="mType" class="form-input-cti w-full"><option value="po" ${data.type==='PO'?'selected':''}>Purchase Order</option><option value="invoice" ${data.type==='Invoice'?'selected':''}>Invoice</option></select></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Status Name</label><input type="text" id="mName" value="${data.name}" class="form-input-cti w-full" required /></div>`;
        } else if (entity === 'operation') {
            html += `<div><label class="block text-sm font-bold text-gray-700 mb-1">Company Code</label><input type="text" id="mCode" value="${data.company_code}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Customer</label><input type="text" id="mCust" value="${data.customer}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Purchase Organization</label><input type="text" id="mOrg" value="${data.purchase_org}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Purchase Group</label><input type="text" id="mGrp" value="${data.purchase_group}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Requisitioner Address</label><input type="text" id="mReq" value="${data.requisitioner_address}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Delivery Term</label><input type="text" id="mDeliv" value="${data.delivery_term}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Transport Term</label><input type="text" id="mTrans" value="${data.transport_term}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Transport Description</label><input type="text" id="mDesc" value="${data.transport_term_desc}" class="form-input-cti w-full" required /></div>
                     <div><label class="block text-sm font-bold text-gray-700 mb-1">Transport Location</label><input type="text" id="mLoc" value="${data.transport_location}" class="form-input-cti w-full" required /></div>`;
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
        select.innerHTML = `<option value="">-- Custom (No Preset) --</option>` + Object.keys(presets).map(p => `<option value="${p}">${p}</option>`).join('');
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

        const dateKeys = ['poDate', 'needBy', 'invoiceDate', 'dueDate', 'schedulePayment45', 'schedulePayment60', 'dateFinished', 'actualFinished', 'paymentFeeDate'];
        const readonlyKeys = window.currentActiveTab === 'purchasing' ? ['agingDelivery', 'subtotalFee', 'totalFee'] : [];

        form.innerHTML = cols.map(c => {
          const val = (row[c.key] !== null && row[c.key] !== undefined) ? String(row[c.key]) : '';
          if(c.key === 'status') {
            const statusList = window.getStatusOptions(window.currentActiveTab, val);

            return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
                <select name="${c.key}" class="form-input-cti bg-transparent w-full">
                  ${statusList.map(st => `<option value="${st}" ${val===st?'selected':''}>${st}</option>`).join('')}
                </select></div>`;
          }
          const inputType = dateKeys.includes(c.key) ? 'date' : 'text';
          const cleanDateVal = inputType === 'date' && val ? val.split('T')[0] : val;
          const roAttr = readonlyKeys.includes(c.key) ? 'readonly' : '';
          return `<div><label class="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1.5">${c.label}</label>
              <input type="${inputType}" name="${c.key}" value="${cleanDateVal.replace(/"/g, '&quot;')}" ${roAttr} class="form-input-cti bg-transparent w-full ${roAttr ? 'font-semibold text-brand-500' : ''}" /></div>`;
        }).join('');

        if (window.currentActiveTab === 'purchasing') {
            const recalcEditPur = () => {
                const getVal = (n) => form.querySelector(`[name="${n}"]`);
                const q = parseFloat(getVal('qty')?.value || 0) || 0;
                const f = parseFloat(getVal('feePerEa')?.value || 0) || 0;
                const p = parseFloat(getVal('packingFee')?.value || 0) || 0;
                const dFee = parseFloat(getVal('deliveryFee')?.value || 0) || 0;
                const sub = Math.round(q * f * 100) / 100;
                const tot = Math.round((sub + p + dFee) * 100) / 100;
                if (getVal('subtotalFee')) getVal('subtotalFee').value = sub;
                if (getVal('totalFee')) getVal('totalFee').value = tot;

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
            ['qty', 'feePerEa', 'packingFee', 'deliveryFee', 'dateFinished', 'actualFinished'].forEach(n => {
                const el = form.querySelector(`[name="${n}"]`);
                if (el) el.addEventListener('input', recalcEditPur);
                if (el) el.addEventListener('change', recalcEditPur);
            });
        }

        window.showModal('editDataModal');
    };

    window.saveEditedData = function(e) {
        e.preventDefault();
        const updates = Object.fromEntries(new FormData(e.target).entries());
        const numericKeys = ['quantity', 'unitPrice', 'subtotal', 'qty', 'taxRate', 'taxableAmount', 'taxAmount', 'total', 'purchasePrice', 'paymentAmount', 'feePerEa', 'subtotalFee', 'packingFee', 'deliveryFee', 'totalFee'];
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
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedRecord)
            })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    window.renderTable(window.currentActiveTab);
                    if (window.currentActiveTab === 'invoice' && data.po_synced && data.synced_po_status) {
                        window.showStatusToast(`Invoice saved — matching PO status updated to "${data.synced_po_status}".`);
                    }
                } else alert('Failed to update record in database.');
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
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: window.deletingRecordId })
                })
                .then(r => r.json())
                .then(res => {
                    window.closeModal('deleteModal');
                    if (res.success) window.renderTable(window.currentActiveTab);
                    else alert('Delete failed.');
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

        if (window.currentActiveTab === 'po') {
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
                "Quantity": row.quantity || '',
                "Unit": row.unit || '',
                "Unit Price": row.unitPrice || '',
                "Subtotal": row.subtotal || '',
                "Manufactures": row.manufactures || '',
                "Status": row.status || ''
            }));
        } else if (window.currentActiveTab === 'invoice') {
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
                "Days Past Due": row.daysPastDue || '',
                "Bill to": row.billTo || '',
                "Payment Terms": row.paymentTerms || '',
                "Part No": row.partNo || '',
                "Material Number": row.materialNumber || '',
                "Description": row.description || '',
                "Qty": row.qty || '',
                "Unit": row.unit || '',
                "Unit Price": row.unitPrice || '',
                "Subtotal": row.subtotal || '',
                "Tax Category": row.taxCategory || '',
                "Tax Description": row.taxDescription || '',
                "Tax Rate": row.taxRate || '',
                "Taxable Amount": row.taxableAmount || '',
                "Tax Amount": row.taxAmount || '',
                "Total": row.total || ''
            }));
        } else if (window.currentActiveTab === 'purchasing') {
            exportData = window.filteredData.map(row => ({
                "PO Number": row.poNumber || '',
                "Order Item": row.orderItem || '',
                "Material Number": row.materialNumber || '',
                "Part Number": row.partNumber || '',
                "Material Description": row.description || '',
                "Qty": row.qty || '',
                "Lead Time": row.leadTime || '',
                "UoT": row.uot || '',
                "Purchase Price": row.purchasePrice || '',
                "Payment Amount": row.paymentAmount || '',
                "Manufacture": row.manufacture || '',
                "Account": row.account || '',
                "Delivered To": row.deliveredTo || '',
                "Date Finished": formatDateForExcel(row.dateFinished),
                "Actual Finished": formatDateForExcel(row.actualFinished),
                "Aging Delivery": row.agingDelivery ?? '',
                "Fee per EA": row.feePerEa || '',
                "Subtotal Fee": row.subtotalFee || '',
                "Packing Fee": row.packingFee || '',
                "Delivery Fee": row.deliveryFee || '',
                "Payment Fee Date": formatDateForExcel(row.paymentFeeDate),
                "Total Fee": row.totalFee || ''
            }));
        }

        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Records");
        const prefixMap = { po: 'Purchase_Orders', invoice: 'Invoices', purchasing: 'Purchasing_Data' };
        XLSX.writeFile(wb, `${prefixMap[window.currentActiveTab] || 'Records'}_${new Date().toISOString().split('T')[0]}.xlsx`);
    };
}

// ==========================================
// 7. DELIVERY ORDER / PACKING LIST SHARED UTILS
// ==========================================

function initTomSelectClean(id, options = null, onChangeCallback = null) {
    const el = document.getElementById(id);
    if (!el) return null;

    el.className = '';

    if (el.tomselect) {
        if (Array.isArray(options)) {
            el.tomselect.clear(true);
            el.tomselect.clearOptions();
            el.tomselect.addOptions(options);
            el.tomselect.refreshOptions(false);
        }
        return el.tomselect;
    }

    const config = {
        create: false,
        allowEmptyOption: true,
        plugins: ['dropdown_input']
    };

    if (Array.isArray(options)) {
        config.options = options;
        config.valueField = 'value';
        config.labelField = 'text';
        config.searchField = 'text';
    }

    if (typeof onChangeCallback === 'function') {
        config.onChange = onChangeCallback;
    }

    if (typeof TomSelect !== 'undefined') {
        return new TomSelect(el, config);
    }
    return null;
}

function safeSetVal(id, val, forceWhiteOnBlue = false) {
    const elem = document.getElementById(id);
    if (!elem) return;
    const cleanVal = (val !== undefined && val !== null) ? String(val) : '';
    elem.value = cleanVal;
    elem.setAttribute('value', cleanVal);
    if (forceWhiteOnBlue) {
        elem.classList.add('excel-input-white');
    }
    if (elem.tagName && elem.tagName.toLowerCase() === 'textarea') {
        window.autoExpand(elem);
    }
}

function getFormattedDeliveryDate() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }).formatToParts(now);
    const day = parts.find(p => p.type === 'day')?.value || '';
    const month = parts.find(p => p.type === 'month')?.value || '';
    const year = parts.find(p => p.type === 'year')?.value || '';
    return {
        space: `${day} ${month} ${year}`,
        dash: `${day}-${month}-${year}`,
        delivered: `Delivered-${day}-${month}-${year}`
    };
}

function buildPoGroupsAndOptions(poList) {
    const groupsMap = new Map();
    const normText = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const normCode = (s) => {
        const v = normText(s).replace(/\s+/g, '');
        return (v === 'tbd' || v === '-') ? '' : v;
    };

    poList.forEach((po) => {
        const pNum = (po.poNumber || po.po_number || '').trim();
        if (!pNum) return;
        if (!groupsMap.has(pNum)) {
            groupsMap.set(pNum, { items: [], seenKeys: new Set() });
        }
        const entry = groupsMap.get(pNum);
        const itemNum = normText(po.poItemNumber || po.po_item_number || '');
        const mat = normCode(po.customerPartNumber || po.customer_part_number || po.materialNumber || '');
        const pn = normCode(po.partNumber || po.part_number || '');
        const desc = normText(po.description || '');
        const qty = String(window.parseNum(po.quantity || po.qty || 0));
        const uom = normText(po.unit || po.uom || '');

        const contentKey = `cnt:${mat}|${pn}|${desc}|${qty}|${uom}`;
        const itemKey = (itemNum && itemNum !== '10' && !mat && !pn) ? `itm:${itemNum}|${desc}` : '';

        if (!entry.seenKeys.has(contentKey) && (!itemKey || !entry.seenKeys.has(itemKey))) {
            entry.seenKeys.add(contentKey);
            if (itemKey) entry.seenKeys.add(itemKey);
            entry.items.push(po);
        }
    });

    const groupedByPo = new Map();
    const options = [];

    groupsMap.forEach((entry, pNum) => {
        const sorted = entry.items.slice().sort((a, b) => {
            const ia = parseFloat(a.poItemNumber || a.po_item_number || 0);
            const ib = parseFloat(b.poItemNumber || b.po_item_number || 0);
            return (isNaN(ia) || isNaN(ib))
                ? String(a.poItemNumber || '').localeCompare(String(b.poItemNumber || ''))
                : ia - ib;
        });
        groupedByPo.set(pNum, sorted);

        const pCus = (sorted[0]?.customer || 'No Cust').trim();
        const itemWord = sorted.length === 1 ? 'item' : 'items';
        const text = `${pNum} (${pCus}) — ${sorted.length} ${itemWord}`;
        options.push({ value: pNum, text });
    });

    return { groupedByPo, options };
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function updatePoChecklistTitle(docType, poNum, checkedCount, totalCount) {
    const titleEl = document.getElementById(`${docType}PoChecklistTitle`);
    if (titleEl) {
        titleEl.textContent = `PO ${poNum} Items (${checkedCount}/${totalCount} selected):`;
    }
}

function getCheckedPoChecklistItems(docType) {
    const allItems = docType === 'do' ? (window.activeDoPoItems || []) : (window.activePlPoItems || []);
    const listEl = document.getElementById(`${docType}PoChecklistItems`);
    if (!listEl) return allItems;
    const checkedIndices = Array.from(listEl.querySelectorAll('input[type="checkbox"]:checked'))
        .map(cb => parseInt(cb.dataset.itemIndex, 10))
        .filter(idx => !isNaN(idx) && allItems[idx]);
    return checkedIndices.map(idx => allItems[idx]);
}

function ensurePoChecklistBox(docType) {
    let box = document.getElementById(`${docType}PoChecklistBox`);
    let listEl = document.getElementById(`${docType}PoChecklistItems`);
    if (box && listEl) return { box, listEl };

    const selectEl = document.getElementById(`${docType}PoSelect`);
    const ctrlPanel = selectEl ? selectEl.closest('.no-print') : null;
    if (!ctrlPanel) return { box: null, listEl: null };

    box = document.createElement('div');
    box.id = `${docType}PoChecklistBox`;
    box.className = 'hidden pt-2 border-t border-gray-100 dark:border-gray-700 flex flex-col gap-2 text-[11px]';
    box.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span id="${docType}PoChecklistTitle" class="font-bold text-brand-500 uppercase">Select Items from PO:</span>
        <div class="flex items-center gap-2">
          <button type="button" onclick="window.toggleAllPoChecklist('${docType}', true)" class="px-2 py-1 rounded bg-brand-50 text-brand-600 hover:bg-brand-100 font-bold text-[10px] uppercase">Select All</button>
          <button type="button" onclick="window.toggleAllPoChecklist('${docType}', false)" class="px-2 py-1 rounded bg-gray-100 text-gray-600 hover:bg-gray-200 font-bold text-[10px] uppercase">Unselect All</button>
        </div>
      </div>
      <div id="${docType}PoChecklistItems" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-1"></div>
    `;
    ctrlPanel.appendChild(box);
    listEl = document.getElementById(`${docType}PoChecklistItems`);
    return { box, listEl };
}

function renderPoChecklist(docType, poNum, items) {
    const { box, listEl } = ensurePoChecklistBox(docType);
    if (!box || !listEl) return;

    if (docType === 'do') {
        window.activeDoPoNum = poNum || '';
        window.activeDoPoItems = items || [];
    } else {
        window.activePlPoNum = poNum || '';
        window.activePlPoItems = items || [];
    }

    if (!items || items.length <= 1) {
        box.classList.add('hidden');
        box.style.display = 'none';
        listEl.innerHTML = '';
        return;
    }

    box.classList.remove('hidden');
    box.style.display = 'flex';
    listEl.innerHTML = items.map((po, idx) => {
        const itm = po.poItemNumber || po.po_item_number || String(idx + 1);
        const mat = po.customerPartNumber || po.customer_part_number || po.materialNumber || '';
        const desc = (po.description || '').replace(/\s+/g, ' ').trim();
        const shortDesc = desc.length > 42 ? desc.slice(0, 42) + '...' : desc;
        const qtyRaw = po.quantity || po.qty || '';
        const qty = window.formatNum(qtyRaw) || qtyRaw;
        const uom = po.unit || po.uom || '';
        return `
          <label class="flex items-start gap-2 p-2 rounded border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50 hover:border-brand-400 cursor-pointer select-none">
            <input type="checkbox" checked data-doc-type="${docType}" data-item-index="${idx}" class="mt-0.5 rounded border-gray-300 text-brand-500 focus:ring-brand-500 w-3.5 h-3.5 shrink-0">
            <div class="min-w-0 leading-tight">
              <div class="font-bold text-gray-800 dark:text-gray-100 truncate">Item ${escapeHtml(itm)}${mat ? ' • ' + escapeHtml(mat) : ''}</div>
              <div class="text-[10px] text-gray-500 dark:text-gray-300 truncate">${escapeHtml(shortDesc)}${qty ? ' (' + escapeHtml(qty) + ' ' + escapeHtml(uom) + ')' : ''}</div>
            </div>
          </label>
        `;
    }).join('');

    updatePoChecklistTitle(docType, poNum, items.length, items.length);

    listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', () => {
            const selected = getCheckedPoChecklistItems(docType);
            updatePoChecklistTitle(docType, poNum, selected.length, items.length);
            if (docType === 'do' && window.populateDoFromRecord) {
                window.populateDoFromRecord(selected, { keepHeader: true });
            } else if (docType === 'pl' && window.populatePlFromRecord) {
                window.populatePlFromRecord(selected, { keepHeader: true });
            }
        });
    });
}

window.toggleAllPoChecklist = function(docType, checked) {
    const listEl = document.getElementById(`${docType}PoChecklistItems`);
    if (!listEl) return;
    const allItems = docType === 'do' ? (window.activeDoPoItems || []) : (window.activePlPoItems || []);
    const poNum = docType === 'do' ? (window.activeDoPoNum || '') : (window.activePlPoNum || '');
    listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.checked = !!checked;
    });
    const selected = getCheckedPoChecklistItems(docType);
    updatePoChecklistTitle(docType, poNum, selected.length, allItems.length);
    if (docType === 'do' && window.populateDoFromRecord) {
        window.populateDoFromRecord(selected, { keepHeader: true });
    } else if (docType === 'pl' && window.populatePlFromRecord) {
        window.populatePlFromRecord(selected, { keepHeader: true });
    }
};

function mergeUniqueCommaList(existingStr, newValues) {
    const set = new Set();
    String(existingStr || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .forEach(s => set.add(s));
    newValues
        .map(v => String(v || '').trim())
        .filter(Boolean)
        .forEach(v => set.add(v));
    return Array.from(set).join(', ');
}

function ensureExcelJSLoaded() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.3.0/exceljs.min.js';
        script.onload = () => resolve(window.ExcelJS);
        script.onerror = (err) => reject(err);
        document.head.appendChild(script);
    });
}

function createHeaderBannerBase64(logoImgEl) {
    return new Promise((resolve) => {
        try {
            const canvas = document.createElement('canvas');
            canvas.width = 411;
            canvas.height = 229;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            const drawTitle = () => {
                ctx.fillStyle = '#000000';
                ctx.font = '900 22px Calibri, Arial, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText('PT. CAHAYA TEKNIK INDUSTRI', canvas.width / 2, 222);
                resolve(canvas.toDataURL('image/png'));
            };

            if (logoImgEl && logoImgEl.complete && logoImgEl.naturalWidth > 0) {
                const lw = 150;
                const lh = 172;
                ctx.drawImage(logoImgEl, (canvas.width - lw) / 2, 4, lw, lh);
                drawTitle();
            } else if (logoImgEl && logoImgEl.src) {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                    ctx.drawImage(img, (canvas.width - 150) / 2, 4, 150, 172);
                    drawTitle();
                };
                img.onerror = () => resolve(null);
                img.src = logoImgEl.src;
            } else {
                resolve(null);
            }
        } catch (e) {
            resolve(null);
        }
    });
}

function createCroppedSignatureBase64(sigImgEl) {
    return new Promise((resolve) => {
        try {
            const processImg = (imgSource) => {
                const natW = imgSource.naturalWidth || imgSource.width;
                const natH = imgSource.naturalHeight || imgSource.height;
                if (!natW || !natH) return resolve(null);

                const canvas = document.createElement('canvas');
                canvas.width = 317;
                canvas.height = 151;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                // Crop signature+stamp band depending on whether source is packing-list.png or delivery-order.png
                if (natH > natW * 0.7) {
                    const isPackingSig = (imgSource.src || '').includes('packing-list');
                    const sy = Math.round(natH * 0.28);
                    const sh = Math.round(natH * (isPackingSig ? 0.70 : 0.48));
                    const sw = Math.round(natW * (isPackingSig ? 1.0 : 0.92));
                    ctx.drawImage(imgSource, 0, sy, sw, sh, 0, 0, canvas.width, canvas.height);
                } else {
                    ctx.drawImage(imgSource, 0, 0, natW, natH, 0, 0, canvas.width, canvas.height);
                }
                resolve(canvas.toDataURL('image/jpeg', 0.95));
            };

            if (sigImgEl && sigImgEl.complete && sigImgEl.naturalWidth > 0) {
                processImg(sigImgEl);
            } else if (sigImgEl && sigImgEl.src) {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => processImg(img);
                img.onerror = () => resolve(null);
                img.src = sigImgEl.src;
            } else {
                resolve(null);
            }
        } catch (e) {
            resolve(null);
        }
    });
}

// Initialize Canvas Size selector with Portrait / Landscape groups & Custom Size
document.addEventListener("DOMContentLoaded", () => {
    const canvasSelect = document.getElementById('canvasSizeSelect');
    if (canvasSelect) {
        if (canvasSelect.tomselect) {
            canvasSelect.tomselect.destroy();
        }

        if (!canvasSelect.querySelector('optgroup')) {
            canvasSelect.innerHTML = `
              <optgroup label="Portrait">
                <option value="a4-p" selected>A4 - Portrait (210 x 297mm)</option>
                <option value="a5-p">A5 - Portrait (148 x 210mm)</option>
                <option value="a3-p">A3 - Portrait (297 x 420mm)</option>
                <option value="a6-p">A6 - Portrait (105 x 148mm)</option>
                <option value="b4-p">B4 - Portrait (257 x 364mm)</option>
                <option value="b5-p">B5 - Portrait (182 x 257mm)</option>
                <option value="f4-p">F4 / Folio - Portrait (210 x 330mm)</option>
                <option value="letter-p">Letter - Portrait (215.9 x 279.4mm)</option>
                <option value="legal-p">Legal - Portrait (215.9 x 355.6mm)</option>
                <option value="tabloid-p">Tabloid - Portrait (279.4 x 431.8mm)</option>
                <option value="executive-p">Executive - Portrait (184.2 x 266.7mm)</option>
              </optgroup>
              <optgroup label="Landscape">
                <option value="a4-l">A4 - Landscape (297 x 210mm)</option>
                <option value="a5-l">A5 - Landscape (210 x 148mm)</option>
                <option value="a3-l">A3 - Landscape (420 x 297mm)</option>
                <option value="a6-l">A6 - Landscape (148 x 105mm)</option>
                <option value="b4-l">B4 - Landscape (364 x 257mm)</option>
                <option value="b5-l">B5 - Landscape (257 x 182mm)</option>
                <option value="f4-l">F4 / Folio - Landscape (330 x 210mm)</option>
                <option value="letter-l">Letter - Landscape (279.4 x 215.9mm)</option>
                <option value="legal-l">Legal - Landscape (355.6 x 215.9mm)</option>
                <option value="tabloid-l">Tabloid - Landscape (431.8 x 279.4mm)</option>
                <option value="executive-l">Executive - Landscape (266.7 x 184.2mm)</option>
              </optgroup>
              <optgroup label="Custom">
                <option value="custom">Custom Size (mm)...</option>
              </optgroup>
            `;
        }

        if (!document.getElementById('customCanvasSizeBox')) {
            const ctrlPanel = canvasSelect.closest('.no-print');
            if (ctrlPanel) {
                const customDiv = document.createElement('div');
                customDiv.id = 'customCanvasSizeBox';
                customDiv.className = 'hidden w-full pt-2 mt-2 border-t border-gray-100 dark:border-gray-700 flex flex-wrap items-center gap-3 text-[11px]';
                customDiv.innerHTML = `
                  <span class="font-bold text-purple-600 dark:text-purple-400 uppercase">Custom Paper Dimensions:</span>
                  <label class="flex items-center gap-1.5 text-gray-700 dark:text-gray-300 font-medium">
                    Width (mm):
                    <input type="number" id="customCanvasWidth" value="210" min="50" max="1000" step="0.1" class="w-20 h-[30px] px-2 rounded border border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-center font-bold" oninput="window.applyCustomCanvasSize()" />
                  </label>
                  <span class="text-gray-400 font-bold">×</span>
                  <label class="flex items-center gap-1.5 text-gray-700 dark:text-gray-300 font-medium">
                    Height (mm):
                    <input type="number" id="customCanvasHeight" value="297" min="50" max="1000" step="0.1" class="w-20 h-[30px] px-2 rounded border border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-center font-bold" oninput="window.applyCustomCanvasSize()" />
                  </label>
                `;
                ctrlPanel.appendChild(customDiv);
            }
        }

        const defaultSize = canvasSelect.value || 'a4-p';
        window.updateCanvasSize(defaultSize);

        if (typeof TomSelect !== 'undefined') {
            window.canvasSizeSelectInstance = initTomSelectClean('canvasSizeSelect', null, function(val) {
                if (val) window.updateCanvasSize(val);
            });
            if (window.canvasSizeSelectInstance) {
                window.canvasSizeSelectInstance.setValue(defaultSize, true);
            }
        } else {
            canvasSelect.addEventListener('change', function() {
                window.updateCanvasSize(this.value);
            });
        }
    }
});

// ==========================================
// 8. DELIVERY ORDER
// ==========================================
if (document.getElementById('doForm')) {
    window.globalPoDb = [];
    window.doRowCount = 0;

    document.addEventListener("DOMContentLoaded", () => {
        const doThead = document.querySelector('#doItemsBody')?.previousElementSibling;
        if (doThead) {
            const ths = doThead.querySelectorAll('th');
            ths.forEach((th, idx) => {
                if (th.innerText.includes('QTY')) {
                    th.setAttribute('colspan', '2');
                    if (ths[idx + 1] && ths[idx + 1].innerText.trim() === '') ths[idx + 1].style.display = 'none';
                }
            });
        }
    });

    window.updateDoRowNumbers = function() {
        document.querySelectorAll('#doItemsBody tr').forEach((tr, index) => {
            window.doRowCount = index + 1;
            tr.children[0].innerText = window.doRowCount;
        });
    };

    window.addDoItemRow = function(data = {}) {
        window.doRowCount++;
        const tbody = document.getElementById('doItemsBody');
        const tr = document.createElement('tr');
        tr.className = 'group relative hover:bg-gray-50 print:hover:bg-transparent';
        
        const qtyStr = String(data.qty || '');
        const qtySizeClass = qtyStr.length >= 10 ? '!text-[9.5px]' : (qtyStr.length >= 8 ? '!text-[10px]' : '');
        tr.innerHTML = `
          <td class="p-1 text-center font-bold align-top w-[6%]">${window.doRowCount}</td>
          <td class="p-0 align-top w-[14%]"><textarea class="excel-input text-center font-bold p-1 w-full break-words" rows="1">${data.mat || ''}</textarea></td>
          <td class="p-0 align-top w-[35%]"><textarea class="excel-input text-left font-bold p-1 w-full break-words" rows="2">${data.desc || ''}</textarea></td>
          <td class="p-0 align-top w-[10%]"><input type="text" class="excel-input ${qtySizeClass} !px-0.5 text-center font-bold h-full min-h-[24px] w-full pt-1" value="${qtyStr}"></td>
          <td class="p-0 align-top w-[6%]"><input type="text" class="excel-input !px-0.5 text-center font-bold h-full min-h-[24px] w-full pt-1" value="${data.uom || ''}"></td>
          <td class="p-0 align-top w-[14%]"><textarea class="excel-input text-center font-bold p-1 w-full break-words" rows="1">${data.pn || ''}</textarea></td>
          <td class="p-0 align-top w-[15%]"><textarea class="excel-input text-center font-bold p-1 w-full" rows="2">${data.remark || ''}</textarea></td>
          <td class="absolute -right-8 top-0.5 p-0 border-none no-print">
            <button type="button" onclick="this.closest('tr').remove(); window.updateDoRowNumbers();" class="text-red-500 font-bold bg-red-50 hover:bg-red-100 rounded px-2">X</button>
          </td>
        `;
        tbody.appendChild(tr);
        setTimeout(() => { tr.querySelectorAll('textarea').forEach(ta => { if(ta.value) window.autoExpand(ta); }); }, 10);
    };

    window.getSavedDOs = function() {
        return JSON.parse(localStorage.getItem('cti_do_db')) || [];
    };

    window.populateDoFromRecord = function(poOrList, opts = {}) {
        const records = Array.isArray(poOrList) ? poOrList : (poOrList ? [poOrList] : []);
        const keepHeader = !!(opts && opts.keepHeader);
        const d = getFormattedDeliveryDate();

        if (records.length === 0) {
            safeSetVal('doPoItem1', '', true);
            safeSetVal('doPoItem2', '', true);
            safeSetVal('doPoQty1', '', true);
            safeSetVal('doPoUom1', '', true);
            document.getElementById('doItemsBody').innerHTML = '';
            window.doRowCount = 0;
            window.addDoItemRow();
            return;
        }

        const firstPo = records[0];
        const poNumVal  = firstPo.poNumber || firstPo.po_number || '';
        const poCustVal = firstPo.customer || '';
        const poReqVal  = firstPo.requisitionerAddress || firstPo.requisitioner_address || '';

        const itemList = mergeUniqueCommaList('', records.map(r => r.poItemNumber || r.po_item_number || ''));
        const uoms = Array.from(new Set(records.map(r => (r.unit || r.uom || '').trim()).filter(Boolean)));
        const sameUom = uoms.length === 1;
        const totalQty = records.reduce((sum, r) => sum + window.parseNum(r.quantity || r.qty || 0), 0);
        const qtyDisplay = sameUom
            ? (window.formatNum(totalQty) || String(totalQty))
            : (window.formatNum(firstPo.quantity || firstPo.qty || '') || firstPo.quantity || firstPo.qty || '');

        safeSetVal('doPoItem1', itemList, true);
        safeSetVal('doPoItem2', itemList, true);
        safeSetVal('doPoQty1', qtyDisplay, true);
        safeSetVal('doPoUom1', uoms[0] || '', true);

        if (!keepHeader) {
            safeSetVal('doPoNum', poNumVal, true);
            safeSetVal('doPoNum2', poNumVal, true);
            safeSetVal('doDate', d.dash);

            let shipToText = `SHIP TO : PT CIPTA KRIDA BAHARI - \nSURABAYA MODE: SEA FREIGHT SHIP TO: PT. CIPTA\nKRIDA BAHARI, JL. RAYA TAMBAK OSOWILANGUN NO. 81 D,\nCENTRAL BUSINESS PARK BLOK K, OSOWILANGUN,\nKEL. TAMBAK OSOWILANGUN, KEC. BENOWO, SURABAYA -\nINDONESIA`;
            if (poReqVal) shipToText += `\nATTN ${poReqVal}`;
            shipToText += `\nCONSIGNEE/PENERIMA : ${poCustVal}\nWAREHOUSE MINE PARTS MINE WAREHOUSE\nNTB INDONESIA`;
            safeSetVal('doShipTo', shipToText);
        }

        document.getElementById('doItemsBody').innerHTML = '';
        window.doRowCount = 0;

        records.forEach(po => {
            const poQtyRaw  = po.quantity || po.qty || '';
            const poQtyVal  = window.formatNum(poQtyRaw) || poQtyRaw;
            const poUomVal  = po.unit || po.uom || '';
            const poMatVal  = po.customerPartNumber || po.customer_part_number || po.materialNumber || '';
            const poDescVal = po.description || '';
            const poPnVal   = po.partNumber || po.part_number || '';

            window.addDoItemRow({
                mat: poMatVal,
                desc: poDescVal,
                qty: poQtyVal,
                uom: poUomVal,
                pn: poPnVal,
                remark: d.delivered
            });
        });
    };

    window.initSavedDODropdown = function() {
        const dos = window.getSavedDOs();
        const options = dos.map((d, index) => ({ value: index.toString(), text: `DO: ${d.poNum} - ${d.date || 'No Date'}` }));
        
        window.doSavedSelectInstance = initTomSelectClean('doSavedSelect', options, function(val) {
            if (val === '' || val === null) return;
            const doc = window.getSavedDOs()[parseInt(val, 10)];
            if (doc) {
                const resolvedPoNum = doc.poNum || doc.poNum2 || '';
                const resolvedPoItem = doc.poItem1 || doc.poItem2 || '';
                safeSetVal('doPoNum', resolvedPoNum, true);
                safeSetVal('doPoNum2', doc.poNum2 || resolvedPoNum, true);
                safeSetVal('doPoItem1', resolvedPoItem, true);
                safeSetVal('doPoItem2', doc.poItem2 || resolvedPoItem, true);
                safeSetVal('doPoQty1', doc.poQty1, true);
                safeSetVal('doPoUom1', doc.poUom1, true);
                safeSetVal('doShipTo', doc.shipTo);
                safeSetVal('doArea', doc.area);
                safeSetVal('doDate', doc.date);
                safeSetVal('doTruck', doc.truck);
                
                document.getElementById('doItemsBody').innerHTML = '';
                window.doRowCount = 0;
                if (doc.items && doc.items.length > 0) {
                    doc.items.forEach(item => window.addDoItemRow(item));
                } else {
                    window.addDoItemRow();
                }
            }
        });
    };

    window.saveDeliveryOrder = function() {
        const poNum = document.getElementById('doPoNum').value || document.getElementById('doPoNum2')?.value || '';
        if(!poNum) return alert("Please enter a PO Number to save.");

        const items = [];
        document.querySelectorAll('#doItemsBody tr').forEach(tr => {
            const inputs = tr.querySelectorAll('textarea, input');
            items.push({
                mat: inputs[0].value, desc: inputs[1].value, qty: inputs[2].value,
                uom: inputs[3].value, pn: inputs[4].value, remark: inputs[5].value
            });
        });

        const poItemVal = document.getElementById('doPoItem1')?.value || document.getElementById('doPoItem2')?.value || '';

        const doData = {
            id: Date.now().toString(),
            createdAt: new Date().toISOString(),
            poNum: poNum,
            poNum2: document.getElementById('doPoNum2')?.value || poNum,
            poItem1: poItemVal,
            poItem2: document.getElementById('doPoItem2')?.value || poItemVal,
            poQty1: document.getElementById('doPoQty1') ? document.getElementById('doPoQty1').value : '',
            poUom1: document.getElementById('doPoUom1') ? document.getElementById('doPoUom1').value : '',
            shipTo: document.getElementById('doShipTo') ? document.getElementById('doShipTo').value : '',
            area: document.getElementById('doArea') ? document.getElementById('doArea').value : '',
            date: document.getElementById('doDate') ? document.getElementById('doDate').value : '',
            truck: document.getElementById('doTruck') ? document.getElementById('doTruck').value : '',
            items: items
        };

        const db = window.getSavedDOs();
        const existingIdx = db.findIndex(d => d.poNum === poNum && d.date === doData.date);
        if(existingIdx > -1) {
            if(confirm("A DO for this PO and Date already exists. Overwrite?")) db[existingIdx] = doData;
            else return;
        } else db.push(doData);

        localStorage.setItem('cti_do_db', JSON.stringify(db));
        window.initSavedDODropdown();

        fetch('/admin/api/manage_documents.php?action=save_do', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ do_number: 'DO-' + Date.now(), customer: doData.shipTo, items: items })
        })
        .then(r => r.json())
        .then(res => {
            if (res.success) alert("Delivery Order saved to local and database!");
            else alert("Saved locally, but server returned error: " + (res.message || ''));
        });
    };

    // Exact Excel Template Export matching Form Delivery Order_3.xlsx
    window.exportExcelDO = async function() {
        try {
            const ExcelJS = await ensureExcelJSLoaded();
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet('Sheet1', {
                views: [{ showGridLines: false, zoomScale: 92, zoomScaleNormal: 92 }],
                pageSetup: {
                    paperSize: 9,
                    orientation: 'portrait',
                    scale: 92,
                    margins: { left: 0.25, right: 0, top: 0, bottom: 0, header: 0.315, footer: 0.315 }
                }
            });

            // Exact Column Widths A to L from Form Delivery Order_3.xlsx
            ws.columns = [
                { key: 'A', width: 6.5 },
                { key: 'B', width: 13.0 },
                { key: 'C', width: 12.5 },
                { key: 'D', width: 11.83 },
                { key: 'E', width: 13.0 },
                { key: 'F', width: 8.66 },
                { key: 'G', width: 7.0 },
                { key: 'H', width: 10.0 },
                { key: 'I', width: 4.0 },
                { key: 'J', width: 13.5 },
                { key: 'K', width: 13.0 },
                { key: 'L', width: 4.83 }
            ];

            const poNum   = (document.getElementById('doPoNum')?.value || '').trim();
            const poItem  = (document.getElementById('doPoItem1')?.value || '').trim();
            const qtyRaw  = (document.getElementById('doPoQty1')?.value || '').trim();
            const uom     = (document.getElementById('doPoUom1')?.value || '').trim();
            const shipTo  = document.getElementById('doShipTo')?.value || '';
            const area    = (document.getElementById('doArea')?.value || 'WAREHOUSE MINE').trim();
            const date    = (document.getElementById('doDate')?.value || '').trim();
            const truck   = (document.getElementById('doTruck')?.value || '').trim();
            const poNum2  = (document.getElementById('doPoNum2')?.value || poNum).trim();
            const poItem2 = (document.getElementById('doPoItem2')?.value || poItem).trim();

            const parseExcelVal = (v) => {
                if (v === '' || v === null || v === undefined) return '';
                const clean = String(v).replace(/\./g, '').replace(',', '.');
                return (!isNaN(clean) && clean.trim() !== '') ? Number(clean) : v;
            };

            const fontBase  = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
            const fontBold  = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
            const fontWhite = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
            const fontLink  = { name: 'Calibri', size: 11, underline: true, color: { argb: 'FF0563C1' } };

            const fillDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF203764' } };
            const fillMedBlue  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF305496' } };
            const fillYellow   = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
            const fillRose     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD27A7A' } };

            const thinBlack = { style: 'thin', color: { argb: 'FF000000' } };
            const thinGray  = { style: 'thin', color: { argb: 'FFD9D9D9' } };

            // 1. Header Address & Contact Lines (Rows 7 to 12, Merged B..L)
            const headerTexts = [
                { r: 7,  text: 'Jln. Raden Patah GG Pramuka No. 27 Purworejo, Kota Pasuran, Jawa Timur, Indonesia' },
                { r: 8,  text: 'e-mail : contact@ctindustri.com ; marketing@ctindustri.com ' },
                { r: 9,  text: 'cicik.marketing@ctindustri.com ; manager@ctindustri.com' },
                { r: 10, text: 'www.ctindustri.com', isLink: true },
                { r: 11, text: 'Telp Direktur : 62 812-2222-9829, contact cervice : 62 852 2339 1998, ' },
                { r: 12, text: 'Manager marketing: 081 3947 22257 ' }
            ];
            headerTexts.forEach(h => {
                ws.mergeCells(`B${h.r}:L${h.r}`);
                const cell = ws.getCell(`B${h.r}`);
                if (h.isLink) {
                    cell.value = { text: h.text, hyperlink: 'http://www.ctindustri.com' };
                    cell.font = fontLink;
                } else {
                    cell.value = h.text;
                    cell.font = fontBase;
                }
                cell.alignment = { horizontal: 'center' };
            });

            // Row 13 bottom border across B13:L13
            for (let c = 2; c <= 12; c++) {
                ws.getCell(13, c).border = { bottom: thinBlack };
            }

            // 2. Top Blue PO Reference Bar (Row 14)
            ws.getCell('A14').fill = fillDarkBlue;
            ws.getCell('B14').fill = fillDarkBlue;
            ws.getCell('B14').font = fontWhite;
            ws.getCell('B14').value = `DELIVERY ORDER PO No ${poNum}`;

            for (let c = 3; c <= 12; c++) {
                const cell = ws.getCell(14, c);
                cell.fill = fillMedBlue;
                cell.font = fontWhite;
            }
            ws.getCell('E14').value = 'item';
            ws.getCell('F14').value = /[,\-]/.test(poItem) ? poItem : parseExcelVal(poItem);
            ws.getCell('F14').alignment = { horizontal: 'center' };
            ws.getCell('G14').value = parseExcelVal(qtyRaw);
            ws.getCell('H14').value = uom;

            // 3. Middle Box: Ship To / Area / Date / Truck / PO (Rows 16 to 30)
            ws.getRow(16).height = 14.5;
            ws.getRow(22).height = 11.5;
            for (let r = 23; r <= 29; r++) {
                ws.getRow(r).height = 14.5;
                ws.getRow(r).hidden = true;
            }
            ws.getRow(30).height = 158.5;

            ws.mergeCells('A16:E30');
            ws.mergeCells('G16:H16');
            ws.mergeCells('G17:H17');
            ws.mergeCells('I16:J16');
            ws.mergeCells('I26:L26');
            ws.mergeCells('I27:L27');
            ws.mergeCells('I28:L28');
            ws.mergeCells('I29:L29');
            ws.mergeCells('I30:L30');

            const shipCell = ws.getCell('A16');
            shipCell.value = shipTo;
            shipCell.font = fontBase;
            shipCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

            ws.getCell('F16').value = 'AREA        :';
            ws.getCell('F16').font = fontBase;
            ws.getCell('G16').value = area;
            ws.getCell('G16').font = fontBase;
            ws.getCell('G16').alignment = { horizontal: 'left' };

            ws.getCell('F17').value = 'DATE        :';
            ws.getCell('F17').font = fontBase;
            ws.getCell('G17').value = date;
            ws.getCell('G17').font = fontBase;
            ws.getCell('G17').alignment = { horizontal: 'left' };

            ws.getCell('I16').value = truck ? `TRUCK NUMBER : ${truck}` : 'TRUCK NUMBER :';
            ws.getCell('I16').font = fontBase;
            ws.getCell('I16').alignment = { horizontal: 'left' };
            ws.getCell('I16').fill = fillYellow;
            ws.getCell('J16').fill = fillYellow;
            ws.getCell('K16').value = 'Item';
            ws.getCell('K16').font = fontBase;
            ws.getCell('K16').alignment = { horizontal: 'center' };
            ws.getCell('K16').fill = fillYellow;
            ws.getCell('L16').fill = fillYellow;

            for (let c = 9; c <= 12; c++) {
                const cell = ws.getCell(17, c);
                cell.fill = fillMedBlue;
                cell.font = fontWhite;
            }
            ws.getCell('I17').value = 'PO';
            ws.getCell('J17').value = /[,\-]/.test(poNum2) ? poNum2 : parseExcelVal(poNum2);
            ws.getCell('J17').alignment = { wrapText: true };
            ws.getCell('K17').value = /[,\-]/.test(poItem2) ? poItem2 : parseExcelVal(poItem2);
            ws.getCell('K17').alignment = { horizontal: 'center' };

            // Borders around A16:E30, F16:H30, and I16:L30
            for (let r = 16; r <= 30; r++) {
                for (let c = 1; c <= 12; c++) {
                    const b = {};
                    if (r === 16) b.top = thinBlack;
                    if (r === 30) b.bottom = thinBlack;
                    if (c === 1 || c === 6 || c === 9) b.left = thinBlack;
                    if (c === 5 || c === 8 || c === 12) b.right = thinBlack;
                    if (Object.keys(b).length > 0) {
                        ws.getCell(r, c).border = b;
                    }
                }
            }

            // 4. Items Table Header (Row 32)
            ws.getRow(32).height = 32.0;
            ws.mergeCells('C32:G32');
            ws.mergeCells('H32:I32');
            ws.mergeCells('K32:L32');

            ws.getCell('A32').value = 'NO ITEM';
            ws.getCell('B32').value = 'Material No';
            ws.getCell('C32').value = 'DESCRIPTION PARTS';
            ws.getCell('H32').value = 'QTY';
            ws.getCell('J32').value = 'PN';
            ws.getCell('K32').value = 'REMARK';

            for (let c = 1; c <= 12; c++) {
                const cell = ws.getCell(32, c);
                cell.fill = fillRose;
                cell.font = fontBase;
                cell.alignment = {
                    horizontal: (c === 1 || c === 2) ? 'left' : 'center',
                    vertical: 'middle',
                    wrapText: true
                };
                cell.border = { top: thinGray, bottom: thinGray, left: thinGray, right: thinGray };
            }

            // 5. Items Table Data Rows (Row 33+)
            const itemTrs = Array.from(document.querySelectorAll('#doItemsBody tr'));
            const rowCount = Math.max(1, itemTrs.length);

            for (let idx = 0; idx < rowCount; idx++) {
                const r = 33 + idx;
                ws.getRow(r).height = 50.0;
                ws.mergeCells(`C${r}:G${r}`);
                ws.mergeCells(`K${r}:L${r}`);

                let mat = '', desc = '', itemQty = '', itemUom = '', pn = '', remark = '';
                if (itemTrs[idx]) {
                    const inputs = itemTrs[idx].querySelectorAll('input, textarea');
                    mat     = inputs[0]?.value || '';
                    desc    = inputs[1]?.value || '';
                    itemQty = inputs[2]?.value || '';
                    itemUom = inputs[3]?.value || '';
                    pn      = inputs[4]?.value || '';
                    remark  = inputs[5]?.value || '';
                }

                ws.getCell(`A${r}`).value = idx + 1;
                ws.getCell(`B${r}`).value = mat;
                ws.getCell(`C${r}`).value = desc;
                ws.getCell(`H${r}`).value = parseExcelVal(itemQty);
                ws.getCell(`I${r}`).value = itemUom;
                ws.getCell(`J${r}`).value = pn;
                ws.getCell(`K${r}`).value = remark;

                for (let c = 1; c <= 12; c++) {
                    const cell = ws.getCell(r, c);
                    cell.font = fontBold;
                    cell.alignment = {
                        horizontal: (c >= 3 && c <= 7) ? 'left' : 'center',
                        vertical: 'top',
                        wrapText: true
                    };
                    cell.border = { top: thinGray, bottom: thinGray, left: thinGray, right: thinGray };
                }
            }

            // 6. Footer Section (Matches Rows 35 to 46 in Form Delivery Order_3.xlsx)
            const fStart = 34 + rowCount; // Row 35 when 1 item row
            ws.getCell(`B${fStart}`).value = 'DELIVERY BY ';
            ws.getCell(`B${fStart}`).font = fontBase;
            ws.getCell(`H${fStart}`).value = 'Received in good condition the articles specified above ';
            ws.getCell(`H${fStart}`).font = fontBase;

            ws.getCell(`B${fStart + 1}`).value = 'DIKIRIM OLEH';
            ws.getCell(`B${fStart + 1}`).font = fontBase;

            ws.getCell(`B${fStart + 2}`).value = 'PT. CAHAYA TEKNIK INDUSTRI';
            ws.getCell(`B${fStart + 2}`).font = fontBase;
            ws.getCell(`H${fStart + 2}`).value = 'Received by';
            ws.getCell(`H${fStart + 2}`).font = fontBase;

            ws.getCell(`B${fStart + 10}`).value = 'Cicik Setyobudi Utami, S.Si.';
            ws.getCell(`B${fStart + 10}`).font = fontBase;
            ws.getCell(`H${fStart + 10}`).value = 'Name in Print & Signature ';
            ws.getCell(`H${fStart + 10}`).font = fontBase;

            ws.getCell(`B${fStart + 11}`).value = 'Manager ';
            ws.getCell(`B${fStart + 11}`).font = fontBase;

            // 7. Embed Header Logo Image & Cropped Signature Image
            const headerBannerB64 = await createHeaderBannerBase64(document.getElementById('cti-header-logo-do'));
            if (headerBannerB64) {
                const logoId = wb.addImage({ base64: headerBannerB64, extension: 'png' });
                ws.addImage(logoId, {
                    tl: { col: 4.12, row: 0.3 },
                    br: { col: 7.12, row: 5.7 }
                });
            }

            const sigCroppedB64 = await createCroppedSignatureBase64(document.getElementById('cti-signature-img-do'));
            if (sigCroppedB64) {
                const sigId = wb.addImage({ base64: sigCroppedB64, extension: 'jpeg' });
                ws.addImage(sigId, {
                    tl: { col: 1.05, row: fStart + 2.1 },
                    br: { col: 4.10, row: fStart + 9.1 }
                });
            }

            // 8. Trigger Download
            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Delivery_Order_${poNum || 'Draft'}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Excel export failed:', err);
            alert('Failed to export Excel: ' + err.message);
        }
    };

    window.resetDoForm = function() {
        document.getElementById('doForm').reset();
        safeSetVal('doPoNum', '', true);
        safeSetVal('doPoNum2', '', true);
        safeSetVal('doPoItem1', '', true);
        safeSetVal('doPoItem2', '', true);
        safeSetVal('doPoQty1', '', true);
        safeSetVal('doPoUom1', '', true);
        document.getElementById('doItemsBody').innerHTML = '';
        window.doRowCount = 0;
        window.addDoItemRow();
        if(window.doPoSelectInstance) window.doPoSelectInstance.clear(true);
        if(window.doSavedSelectInstance) window.doSavedSelectInstance.clear(true);
        renderPoChecklist('do', '', []);
    };

    document.addEventListener("DOMContentLoaded", () => {
        const doPoNum = document.getElementById('doPoNum');
        const doPoNum2 = document.getElementById('doPoNum2');
        if (doPoNum && doPoNum2) {
            doPoNum.addEventListener('input', (e) => safeSetVal('doPoNum2', e.target.value, true));
            doPoNum2.addEventListener('input', (e) => safeSetVal('doPoNum', e.target.value, true));
        }

        const doPoItem1 = document.getElementById('doPoItem1');
        const doPoItem2 = document.getElementById('doPoItem2');
        if (doPoItem1 && doPoItem2) {
            doPoItem1.addEventListener('input', (e) => safeSetVal('doPoItem2', e.target.value, true));
            doPoItem2.addEventListener('input', (e) => safeSetVal('doPoItem1', e.target.value, true));
        }

        if (document.getElementById('doItemsBody') && document.getElementById('doItemsBody').children.length === 0) {
            window.addDoItemRow();
        }

        window.initSavedDODropdown();

        const doPoSelectEl = document.getElementById('doPoSelect');
        if (doPoSelectEl) {
            fetch('/admin/api/manage_records.php?action=list&type=po', {
                credentials: 'same-origin',
                cache: 'no-store'
            })
            .then(res => res.json())
            .then(data => {
                window.globalPoDb = data.success ? data.data : [];
                const { groupedByPo, options } = buildPoGroupsAndOptions(window.globalPoDb);
                window.globalDoPoGroups = groupedByPo;

                window.doPoSelectInstance = initTomSelectClean('doPoSelect', options, function(val) {
                    if (val === '' || val === null) return;
                    const records = window.globalDoPoGroups?.get(val) || [];
                    if (records.length > 0) {
                        renderPoChecklist('do', val, records);
                        window.populateDoFromRecord(records);
                    }
                });
            })
            .catch(err => console.error("Error loading PO list for DO:", err));
        }
    });
}

// ==========================================
// 9. PACKING LIST
// ==========================================
if (document.getElementById('plForm')) {
    window.globalPlPoDb = [];
    window.plImagesArray = [];
    window.plRowCount = 0;
    window.plPackingCount = 0;

    document.addEventListener("DOMContentLoaded", () => {
        const plThead = document.querySelector('#plItemsBody')?.previousElementSibling;
        if (plThead) {
            const ths = plThead.querySelectorAll('th');
            ths.forEach((th, idx) => {
                if (th.innerText.includes('QTY')) {
                    th.setAttribute('colspan', '2');
                    th.classList.remove('w-[6%]', 'w-[9%]', 'w-[10%]');
                    th.classList.add('w-[16%]');
                    if (ths[idx + 1] && (ths[idx + 1].innerText.trim() === 'UOM' || ths[idx + 1].innerText.trim() === '')) {
                        ths[idx + 1].style.display = 'none';
                    }
                }
            });
        }
    });

    window.updatePlRowNumbers = function() {
        window.plRowCount = 0;
        document.querySelectorAll('#plItemsBody tr').forEach((tr, index) => {
            window.plRowCount = index + 1;
            tr.children[0].innerText = window.plRowCount;
        });
    };

    window.updatePlPackingNumbers = function() {
        window.plPackingCount = 0;
        document.querySelectorAll('#plPackingBody tr').forEach((tr, index) => {
            window.plPackingCount = index + 1;
            tr.children[0].innerText = window.plPackingCount;
        });
    };
    
    window.loadProductImage = function(event) {
        Array.from(event.target.files).forEach(file => {
            const reader = new FileReader();
            reader.onload = function(e) { window.plImagesArray.push(e.target.result); window.renderPlImages(); };
            reader.readAsDataURL(file);
        });
    };

    window.removePlImage = function(index) {
        window.plImagesArray.splice(index, 1);
        window.renderPlImages();
    };

    window.renderPlImages = function() {
        const gallery = document.getElementById('plImagesGallery');
        const placeholder = document.getElementById('plImgPlaceholderText');
        if(!gallery || !placeholder) return;
        
        gallery.innerHTML = '';
        if(window.plImagesArray.length > 0) {
            placeholder.classList.add('hidden');
            window.plImagesArray.forEach((b64, idx) => {
                gallery.innerHTML += `<div class="relative w-28 h-28 p-1 bg-white border border-gray-200 rounded shadow-sm flex items-center justify-center group/img"><img src="${b64}" class="max-w-full max-h-full object-contain"><button type="button" onclick="window.removePlImage(${idx})" class="absolute -top-2 -right-2 bg-red-500 hover:bg-red-600 text-white w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs no-print opacity-0 group-hover/img:opacity-100 transition shadow-md">X</button></div>`;
            });
        } else {
            placeholder.classList.remove('hidden');
        }
    };

    window.addPlItemRow = function(data = {}) {
        window.plRowCount++;
        const tbody = document.getElementById('plItemsBody');
        const tr = document.createElement('tr');
        tr.className = 'group relative hover:bg-gray-50 print:hover:bg-transparent border-b border-black';
        const qtyStr = String(data.qty || '');
        const qtySizeClass = qtyStr.length >= 10 ? '!text-[9.5px]' : (qtyStr.length >= 8 ? '!text-[10px]' : '');
        tr.innerHTML = `
          <td class="border-r border-black p-1 text-center font-extrabold align-middle text-[12px] bg-gray-50 print:bg-transparent w-[6%]">${window.plRowCount}</td>
          <td class="border-r border-black p-0 align-top w-[33%]"><textarea class="excel-input text-left p-1 w-full border-0 outline-none break-words" rows="1">${data.desc || ''}</textarea></td>
          <td class="border-r border-black p-0 align-top w-[15%]"><textarea class="excel-input p-1 w-full border-0 outline-none text-center break-words" rows="1">${data.mat || ''}</textarea></td>
          <td class="border-r border-black p-0 align-top w-[15%]"><textarea class="excel-input p-1 w-full border-0 outline-none text-center break-words" rows="1">${data.pn || ''}</textarea></td>
          <td class="border-r border-black p-0 align-top w-[10%]"><input type="text" class="excel-input ${qtySizeClass} !px-0.5 text-center h-full min-h-[25px] w-full border-0 outline-none" value="${qtyStr}"></td>
          <td class="border-r border-black p-0 align-top w-[6%]"><input type="text" class="excel-input !px-0.5 text-center h-full min-h-[25px] w-full border-0 outline-none" value="${data.uom || ''}"></td>
          <td class="p-0 align-top w-[15%]"><div class="relative w-full h-full"><textarea class="excel-input p-1 w-full border-0 outline-none text-center font-normal leading-tight" rows="1">${data.dateInfo || ''}</textarea><button type="button" onclick="this.closest('tr').remove(); window.updatePlRowNumbers();" class="no-print absolute -right-8 top-0.5 text-red-500 font-bold bg-red-50 hover:bg-red-100 rounded px-2">X</button></div></td>
        `;
        tbody.appendChild(tr);
        setTimeout(() => { tr.querySelectorAll('textarea').forEach(ta => { if(ta.value) window.autoExpand(ta); }); }, 10);
    };

    window.recalcPlPackingRow = function(tr) {
        if (!tr) return;
        const inputs = tr.querySelectorAll('input');
        if (inputs.length < 3) return;
        const wRaw = (inputs[0].value || '').trim();
        const bRaw = (inputs[1].value || '').trim();
        const wClean = wRaw.replace(/\./g, '').replace(',', '.');
        const bClean = bRaw.replace(/\./g, '').replace(',', '.');
        if (wClean !== '' && bClean !== '' && !isNaN(wClean) && !isNaN(bClean)) {
            const total = parseFloat(wClean) * parseFloat(bClean);
            const rounded = Math.round(total * 100) / 100;
            inputs[2].value = window.formatNum(rounded) || String(rounded);
        }
    };

    window.addPlPackingRow = function(data = {}) {
        window.plPackingCount++;
        const tbody = document.getElementById('plPackingBody');
        const tr = document.createElement('tr');
        tr.className = 'group relative hover:bg-gray-50 print:hover:bg-transparent border-b border-black text-black font-bold bg-cti-yellow';
        tr.innerHTML = `
          <td class="border-r border-black p-1 text-center font-extrabold align-middle text-[12px] w-[6%]">${window.plPackingCount}</td>
          <td class="border-r border-black p-0 align-top w-[30%]"><textarea class="excel-input p-1 w-full border-0 outline-none text-center font-extrabold break-words" rows="1">${data.packDetail || 'P x L x T = '}</textarea></td>
          <td class="border-r border-black p-0 align-top w-[18%]"><input type="text" class="excel-input font-bold text-center h-full min-h-[25px] w-full border-0 outline-none" value="${data.wBox || ''}" oninput="window.recalcPlPackingRow(this.closest('tr'))"></td>
          <td class="border-r border-black p-0 align-top w-[18%]"><input type="text" class="excel-input font-bold text-center h-full min-h-[25px] w-full border-0 outline-none" value="${data.totBox || ''}" oninput="window.recalcPlPackingRow(this.closest('tr'))"></td>
          <td class="border-r border-black p-0 align-top w-[12%]"><input type="text" class="excel-input font-bold text-center h-full min-h-[25px] w-full border-0 outline-none" value="${data.totWeight || '0'}"></td>
          <td class="p-0 align-top w-[16%]"><div class="relative w-full h-full"><input type="text" class="excel-input font-bold text-center h-full min-h-[25px] w-full border-0 outline-none" value="${data.isiBox || ''}"><button type="button" onclick="this.closest('tr').remove(); window.updatePlPackingNumbers();" class="no-print absolute -right-8 top-0.5 text-red-500 font-bold bg-red-50 hover:bg-red-100 rounded px-2">X</button></div></td>
        `;
        tbody.appendChild(tr);
        setTimeout(() => { tr.querySelectorAll('textarea').forEach(ta => { if(ta.value) window.autoExpand(ta); }); }, 10);
    };

    window.populatePlFromRecord = function(poOrList, opts = {}) {
        const records = Array.isArray(poOrList) ? poOrList : (poOrList ? [poOrList] : []);
        const keepHeader = !!(opts && opts.keepHeader);
        const d = getFormattedDeliveryDate();

        if (records.length === 0) {
            safeSetVal('plPoItem', '');
            document.getElementById('plItemsBody').innerHTML = '';
            window.plRowCount = 0;
            window.addPlItemRow();
            return;
        }

        const firstPo = records[0];
        const poNumVal  = firstPo.poNumber || firstPo.po_number || '';
        const poCustVal = firstPo.customer || '';
        const poReqVal  = firstPo.requisitionerAddress || firstPo.requisitioner_address || '';

        const itemList = mergeUniqueCommaList('', records.map(r => r.poItemNumber || r.po_item_number || ''));
        safeSetVal('plPoItem', itemList);

        if (!keepHeader) {
            safeSetVal('plPoNum', poNumVal);
            safeSetVal('plCityDate', `Pasuruan, ${d.space}`);

            let shipToText = `SHIP TO : PT CIPTA KRIDA BAHARI - SURABAYA\nATTENTION : ${poCustVal} (PROJECT)\n\nPT. CIPTA KRIDA BAHARI SURABAYA\nCONTACT CKB SUB\nJln Raya Tambak Osowilangon No 81 D\nCentral Business Park Blok K. Osowilangon\nKel. Tambak Osowilangon. Kec. Benowo. Surabaya\nContact : Aswinanda Chandra, Achmad Purwanto\nE-Mail: aswinanda.candra@ckb.co.id ; achmad.purwanto@ckb.co.id\nHape No : +6231-98541000 ; +6285852324904\n\nCONSIGNEE/PENERIMA : ${poCustVal}\nBENETE BY TELUK BENETE SUMBAWA BARAT\nWAREHOUSE CON1 PARTS MINE WAREHOUSE\n`;
            if (poReqVal) shipToText += `ATTN : ${poReqVal}\n`;
            shipToText += `NTB INDONESIA`;
            safeSetVal('plShipTo', shipToText);

            document.getElementById('plPackingBody').innerHTML = '';
            window.plPackingCount = 0;
            window.addPlPackingRow();
        }

        document.getElementById('plItemsBody').innerHTML = '';
        window.plRowCount = 0;

        records.forEach(po => {
            const poQtyRaw  = po.quantity || po.qty || '';
            const poQtyVal  = window.formatNum(poQtyRaw) || poQtyRaw;
            const poUomVal  = po.unit || po.uom || '';
            const poMatVal  = po.customerPartNumber || po.customer_part_number || po.materialNumber || '';
            const poDescVal = po.description || '';
            const poPnVal   = po.partNumber || po.part_number || '';

            window.addPlItemRow({
                desc: poDescVal,
                mat: poMatVal,
                pn: poPnVal,
                qty: poQtyVal,
                uom: poUomVal,
                dateInfo: d.delivered
            });
        });
    };

    window.getSavedPLs = function() {
        return JSON.parse(localStorage.getItem('cti_pl_db')) || [];
    };

    window.initSavedPLDropdown = function() {
        const pls = window.getSavedPLs();
        const options = pls.map((d, index) => ({ value: index.toString(), text: `PL: ${d.plNum} - PO: ${d.poNum}` }));
        
        window.plSavedSelectInstance = initTomSelectClean('plSavedSelect', options, function(val) {
            if (val === '' || val === null) return;
            const doc = window.getSavedPLs()[parseInt(val, 10)];
            if(doc) {
                safeSetVal('plSlipNum', doc.plNum);
                safeSetVal('plPoNum', doc.poNum);
                safeSetVal('plPoItem', doc.poItem);
                safeSetVal('plCityDate', doc.cityDate);
                safeSetVal('plShipTo', doc.shipTo);
                
                window.plImagesArray = doc.images || (doc.img ? [doc.img] : []);
                window.renderPlImages();
                
                document.getElementById('plItemsBody').innerHTML = '';
                document.getElementById('plPackingBody').innerHTML = '';
                window.plRowCount = 0;
                window.plPackingCount = 0;
                
                if(doc.items && doc.items.length > 0) doc.items.forEach(item => window.addPlItemRow(item));
                else window.addPlItemRow();
                
                if(doc.packing && doc.packing.length > 0) doc.packing.forEach(pack => window.addPlPackingRow(pack));
                else window.addPlPackingRow();
            }
        });
    };

    window.savePackingList = function() {
        const plNum = document.getElementById('plSlipNum').value;
        if(!plNum) return alert("Please enter a PACKING SLIP No to save.");

        const items = [];
        document.querySelectorAll('#plItemsBody tr').forEach((tr) => {
            const inputs = tr.querySelectorAll('input, textarea');
            items.push({
                desc: inputs[0].value, mat: inputs[1].value, pn: inputs[2].value,
                qty: inputs[3].value, uom: inputs[4].value, dateInfo: inputs[5].value,
                text: inputs[0].value
            });
        });

        const packing = [];
        document.querySelectorAll('#plPackingBody tr').forEach((tr) => {
            const inputs = tr.querySelectorAll('input, textarea');
            packing.push({
                packDetail: inputs[0].value, wBox: inputs[1].value, totBox: inputs[2].value,
                totWeight: inputs[3].value, isiBox: inputs[4].value,
                text: inputs[0].value
            });
        });

        const plData = {
            id: Date.now().toString(),
            createdAt: new Date().toISOString(),
            plNum: plNum,
            poNum: document.getElementById('plPoNum') ? document.getElementById('plPoNum').value : '',
            poItem: document.getElementById('plPoItem') ? document.getElementById('plPoItem').value : '',
            cityDate: document.getElementById('plCityDate') ? document.getElementById('plCityDate').value : '',
            shipTo: document.getElementById('plShipTo') ? document.getElementById('plShipTo').value : '',
            images: window.plImagesArray || [],
            items: items,
            packing: packing
        };

        const db = window.getSavedPLs();
        const existingIdx = db.findIndex(d => d.plNum === plNum);
        if(existingIdx > -1) {
            if(confirm("A PL with this number already exists in local storage. Overwrite?")) db[existingIdx] = plData;
            else return;
        } else db.push(plData);

        localStorage.setItem('cti_pl_db', JSON.stringify(db));
        window.initSavedPLDropdown();

        fetch('/admin/api/manage_documents.php?action=save_pl', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pl_number: plNum, items: items, boxes: packing })
        })
        .then(r => r.json())
        .then(res => {
            if (res.success) alert("Packing List saved to local and database!");
            else alert("Saved locally, but server returned error: " + (res.message || ''));
        });
    };

    // Styled ExcelJS Export matching packing-list.html layout & active canvas paper size
    window.exportExcelPL = async function() {
        try {
            const ExcelJS = await ensureExcelJSLoaded();
            const wb = new ExcelJS.Workbook();

            const canvasKey = document.getElementById('canvasSizeSelect')?.value || 'a4-p';
            const isLandscape = canvasKey.endsWith('-l') || (
                canvasKey === 'custom' &&
                (parseFloat(document.getElementById('customCanvasWidth')?.value || 210) >
                 parseFloat(document.getElementById('customCanvasHeight')?.value || 297))
            );
            const paperCodes = { a3: 8, a4: 9, a5: 11, b4: 12, b5: 13, letter: 1, legal: 5, tabloid: 3, executive: 7 };
            const basePaper = canvasKey.split('-')[0];
            const paperSize = paperCodes[basePaper] || 9;

            const ws = wb.addWorksheet('Packing List', {
                views: [{ showGridLines: false, zoomScale: 95, zoomScaleNormal: 95 }],
                pageSetup: {
                    paperSize: paperSize,
                    orientation: isLandscape ? 'landscape' : 'portrait',
                    fitToPage: true,
                    fitToWidth: 1,
                    fitToHeight: 0,
                    margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 }
                }
            });

            ws.columns = [
                { key: 'A', width: 6.5 },
                { key: 'B', width: 35.0 },
                { key: 'C', width: 18.0 },
                { key: 'D', width: 18.0 },
                { key: 'E', width: 11.5 },
                { key: 'F', width: 7.0 },
                { key: 'G', width: 18.5 }
            ];

            const plNum    = (document.getElementById('plSlipNum')?.value || '').trim();
            const poNum    = (document.getElementById('plPoNum')?.value || '').trim();
            const poItem   = (document.getElementById('plPoItem')?.value || '').trim();
            const cityDate = (document.getElementById('plCityDate')?.value || '').trim();
            const shipTo   = document.getElementById('plShipTo')?.value || '';

            const parseExcelVal = (v) => {
                if (v === '' || v === null || v === undefined) return '';
                const clean = String(v).replace(/\./g, '').replace(',', '.');
                return (!isNaN(clean) && clean.trim() !== '') ? Number(clean) : v;
            };

            const loadImageBase64 = (imgEl, maxW = 240, maxH = 240) => new Promise((resolve) => {
                if (!imgEl || !imgEl.src || imgEl.src.startsWith('data:image/gif')) return resolve(null);
                const draw = (srcImg) => {
                    try {
                        const nw = srcImg.naturalWidth || srcImg.width;
                        const nh = srcImg.naturalHeight || srcImg.height;
                        if (!nw || !nh) return resolve(null);
                        const ratio = Math.min(maxW / nw, maxH / nh, 1);
                        const canvas = document.createElement('canvas');
                        canvas.width = Math.round(nw * ratio);
                        canvas.height = Math.round(nh * ratio);
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(srcImg, 0, 0, canvas.width, canvas.height);
                        resolve(canvas.toDataURL('image/png'));
                    } catch (e) { resolve(null); }
                };
                if (imgEl.complete && imgEl.naturalWidth > 0) draw(imgEl);
                else {
                    const tmp = new Image();
                    tmp.crossOrigin = 'anonymous';
                    tmp.onload = () => draw(tmp);
                    tmp.onerror = () => resolve(null);
                    tmp.src = imgEl.src;
                }
            });

            const fontBase      = { name: 'Calibri', size: 10, color: { argb: 'FF000000' } };
            const fontBold      = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF000000' } };
            const fontTitle     = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF000000' } };
            const fontBrown     = { name: 'Calibri', size: 9.5, color: { argb: 'FFC55A11' } };
            const fontLink      = { name: 'Calibri', size: 9.5, underline: true, color: { argb: 'FF0563C1' } };
            const fontBlueBold  = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF244082' } };
            const fontBlueTitle = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF244082' } };
            const fontWhiteBold = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };

            const fillBlue      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF244082' } };
            const fillYellow    = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
            const thinBlack     = { style: 'thin', color: { argb: 'FF000000' } };
            const thinWhite     = { style: 'thin', color: { argb: 'FFFFFFFF' } };
            const thickBlue     = { style: 'medium', color: { argb: 'FF244082' } };

            // 1. Header (Rows 1..6: Logo on left A1:B6, Company info on C1:G6)
            const headerLines = [
                { r: 1, text: 'PT. CAHAYA TEKNIK INDUSTRI', font: fontTitle, h: 20 },
                { r: 2, text: 'Jln. Raden Patah GG Pramuka No. 27 Purworejo, Kota Pasuruan, Jawa Timur, Indonesia', font: fontBrown, h: 15 },
                { r: 3, text: 'e-mail : contact@ctindustri.com ; marketing@ctindustri.com', font: fontBrown, h: 15 },
                { r: 4, text: 'cicik.marketing@ctindustri.com ; manager@ctindustri.com', font: fontBrown, h: 15 },
                { r: 5, text: 'www.ctindustri.com', font: fontLink, isLink: true, h: 15 },
                { r: 6, text: 'Telp Direktur : 62 812-2222-9829, cont cer 62 852 2339 1998, Manager marketing: 081 3947 22257', font: fontBrown, h: 28 }
            ];
            headerLines.forEach(h => {
                ws.getRow(h.r).height = h.h;
                ws.mergeCells(`C${h.r}:G${h.r}`);
                const cell = ws.getCell(`C${h.r}`);
                cell.value = h.isLink ? { text: h.text, hyperlink: 'http://www.ctindustri.com' } : h.text;
                cell.font = h.font;
                cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            });
            for (let c = 1; c <= 7; c++) {
                ws.getCell(6, c).border = { bottom: thickBlue };
            }

            const logoB64 = await loadImageBase64(document.getElementById('cti-header-logo-pl'), 300, 350);
            if (logoB64) {
                const logoId = wb.addImage({ base64: logoB64, extension: 'png' });
                ws.addImage(logoId, {
                    tl: { col: 0.9, row: 0.25 },
                    ext: { width: 82, height: 96 }
                });
            }

            // 2. PACKING SLIP No (Row 8)
            ws.getRow(8).height = 22;
            ws.mergeCells('A8:G8');
            const slipCell = ws.getCell('A8');
            slipCell.value = `PACKING SLIP No : ${plNum}`;
            slipCell.font = fontBlueTitle;
            slipCell.alignment = { horizontal: 'center', vertical: 'middle' };

            // 3. Yellow PO / ITEM Bar (Row 10)
            ws.getRow(10).height = 24;
            ws.mergeCells('A10:C10');
            ws.mergeCells('D10:G10');
            for (let c = 1; c <= 7; c++) {
                const cell = ws.getCell(10, c);
                cell.fill = fillYellow;
                cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF244082' } };
                cell.alignment = { vertical: 'middle' };
            }
            ws.getCell('A10').value = `PO. ${poNum}`;
            ws.getCell('A10').alignment = { horizontal: 'left', vertical: 'middle' };
            ws.getCell('D10').value = `ITEM   ${poItem}`;
            ws.getCell('D10').alignment = { horizontal: 'center', vertical: 'middle' };

            // 4. City/Date (Row 12) & Ship To (Row 13)
            ws.getRow(12).height = 18;
            ws.mergeCells('A12:D12');
            ws.getCell('A12').value = cityDate;
            ws.getCell('A12').font = fontBlueBold;
            ws.getCell('A12').alignment = { horizontal: 'left', vertical: 'middle' };

            const shipLines = Math.max(4, (shipTo || '').split('\n').length + 1);
            ws.getRow(13).height = shipLines * 14.5;
            ws.mergeCells('A13:G13');
            const shipCell = ws.getCell('A13');
            shipCell.value = shipTo.toUpperCase();
            shipCell.font = fontBlueBold;
            shipCell.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };

            // 5. Items Table Header (Row 15)
            const itemHeadRow = 15;
            ws.getRow(itemHeadRow).height = 28;
            ws.mergeCells(`E${itemHeadRow}:F${itemHeadRow}`);
            ws.getCell(`A${itemHeadRow}`).value = 'NO';
            ws.getCell(`B${itemHeadRow}`).value = 'ITEM NAME';
            ws.getCell(`C${itemHeadRow}`).value = 'MATERIAL NUMBER';
            ws.getCell(`D${itemHeadRow}`).value = 'PART NUMBER';
            ws.getCell(`E${itemHeadRow}`).value = 'QTY';
            ws.getCell(`G${itemHeadRow}`).value = 'DELIVERIED DATE';

            for (let c = 1; c <= 7; c++) {
                const cell = ws.getCell(itemHeadRow, c);
                cell.fill = fillBlue;
                cell.font = fontWhiteBold;
                cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                cell.border = {
                    top: thinBlack,
                    bottom: thinBlack,
                    left: c === 1 ? thinBlack : thinWhite,
                    right: c === 7 ? thinBlack : thinWhite
                };
            }

            // 6. Items Table Data Rows (Row 16+)
            const itemTrs = Array.from(document.querySelectorAll('#plItemsBody tr'));
            const itemCount = Math.max(1, itemTrs.length);
            let curRow = itemHeadRow + 1;

            for (let idx = 0; idx < itemCount; idx++) {
                const inputs = itemTrs[idx] ? itemTrs[idx].querySelectorAll('input, textarea') : [];
                const desc     = inputs[0]?.value || '';
                const mat      = inputs[1]?.value || '';
                const pn       = inputs[2]?.value || '';
                const qty      = inputs[3]?.value || '';
                const uom      = inputs[4]?.value || '';
                const dateInfo = inputs[5]?.value || '';

                const maxLines = Math.max(
                    2,
                    desc.split('\n').length,
                    Math.ceil(desc.length / 30),
                    dateInfo.split('\n').length
                );
                ws.getRow(curRow).height = Math.max(24, maxLines * 14.5);

                ws.getCell(`A${curRow}`).value = idx + 1;
                ws.getCell(`B${curRow}`).value = desc;
                ws.getCell(`C${curRow}`).value = mat;
                ws.getCell(`D${curRow}`).value = pn;
                ws.getCell(`E${curRow}`).value = parseExcelVal(qty);
                ws.getCell(`F${curRow}`).value = uom;
                ws.getCell(`G${curRow}`).value = dateInfo;

                for (let c = 1; c <= 7; c++) {
                    const cell = ws.getCell(curRow, c);
                    cell.font = c === 1 ? fontBold : (c === 7 ? fontBase : fontBold);
                    cell.alignment = {
                        horizontal: c === 2 ? 'left' : 'center',
                        vertical: c === 1 ? 'middle' : 'top',
                        wrapText: true
                    };
                    cell.border = { top: thinBlack, bottom: thinBlack, left: thinBlack, right: thinBlack };
                }
                curRow++;
            }

            // 7. Packing Table Header
            curRow += 1;
            const packHeadRow = curRow;
            ws.getRow(packHeadRow).height = 36;
            ws.mergeCells(`E${packHeadRow}:F${packHeadRow}`);
            ws.getCell(`A${packHeadRow}`).value = 'ITEM';
            ws.getCell(`B${packHeadRow}`).value = 'PACKING DETAIL';
            ws.getCell(`C${packHeadRow}`).value = 'WEIGHT/BOX (KG)';
            ws.getCell(`D${packHeadRow}`).value = 'TOTAL BOX';
            ws.getCell(`E${packHeadRow}`).value = 'TOTAL\nWEIGHT\n(KG)';
            ws.getCell(`G${packHeadRow}`).value = 'ISI (BOX)';

            for (let c = 1; c <= 7; c++) {
                const cell = ws.getCell(packHeadRow, c);
                cell.fill = fillBlue;
                cell.font = fontWhiteBold;
                cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                cell.border = {
                    top: thinBlack,
                    bottom: thinBlack,
                    left: c === 1 ? thinBlack : thinWhite,
                    right: c === 7 ? thinBlack : thinWhite
                };
            }
            curRow++;

            // 8. Packing Table Data Rows
            const packTrs = Array.from(document.querySelectorAll('#plPackingBody tr'));
            const packCount = Math.max(1, packTrs.length);

            for (let idx = 0; idx < packCount; idx++) {
                const inputs = packTrs[idx] ? packTrs[idx].querySelectorAll('input, textarea') : [];
                const packDetail = inputs[0]?.value || '';
                const wBox       = inputs[1]?.value || '';
                const totBox     = inputs[2]?.value || '';
                const totWeight  = inputs[3]?.value || '';
                const isiBox     = inputs[4]?.value || '';

                const maxLines = Math.max(1, packDetail.split('\n').length, Math.ceil(packDetail.length / 30));
                ws.getRow(curRow).height = Math.max(24, maxLines * 15);
                ws.mergeCells(`E${curRow}:F${curRow}`);

                ws.getCell(`A${curRow}`).value = idx + 1;
                ws.getCell(`B${curRow}`).value = packDetail;
                ws.getCell(`C${curRow}`).value = parseExcelVal(wBox);
                ws.getCell(`D${curRow}`).value = parseExcelVal(totBox);
                ws.getCell(`E${curRow}`).value = parseExcelVal(totWeight);
                ws.getCell(`G${curRow}`).value = isiBox;

                for (let c = 1; c <= 7; c++) {
                    const cell = ws.getCell(curRow, c);
                    cell.fill = fillYellow;
                    cell.font = fontBold;
                    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                    cell.border = { top: thinBlack, bottom: thinBlack, left: thinBlack, right: thinBlack };
                }
                curRow++;
            }

            // 9. Documentation Images (if uploaded)
            if (Array.isArray(window.plImagesArray) && window.plImagesArray.length > 0) {
                curRow += 1;
                const imgsPerRow = 2;
                for (let i = 0; i < window.plImagesArray.length; i += imgsPerRow) {
                    const imgRowStart = curRow;
                    for (let r = 0; r < 6; r++) ws.getRow(imgRowStart + r).height = 20;
                    for (let j = 0; j < imgsPerRow && (i + j) < window.plImagesArray.length; j++) {
                        const b64 = window.plImagesArray[i + j];
                        const ext = b64.includes('image/png') ? 'png' : 'jpeg';
                        const imgId = wb.addImage({ base64: b64, extension: ext });
                        const startCol = j === 0 ? 0.5 : 3.5;
                        ws.addImage(imgId, {
                            tl: { col: startCol, row: imgRowStart - 1 },
                            br: { col: startCol + 2.5, row: imgRowStart + 5 }
                        });
                    }
                    curRow += 7;
                }
            }

            // 10. Footer: Sales Manager / CICIK S. UTAMI + Signature Image
            curRow += 1;
            ws.mergeCells(`E${curRow}:G${curRow}`);
            ws.getCell(`E${curRow}`).value = 'Sales Manager';
            ws.getCell(`E${curRow}`).font = fontBase;
            ws.getCell(`E${curRow}`).alignment = { horizontal: 'center', vertical: 'middle' };

            curRow++;
            ws.mergeCells(`E${curRow}:G${curRow}`);
            ws.getCell(`E${curRow}`).value = 'CICIK S. UTAMI';
            ws.getCell(`E${curRow}`).font = fontBase;
            ws.getCell(`E${curRow}`).alignment = { horizontal: 'center', vertical: 'middle' };

            const sigCroppedB64 = await createCroppedSignatureBase64(document.getElementById('cti-signature-img-pl'));
            if (sigCroppedB64) {
                const sigId = wb.addImage({ base64: sigCroppedB64, extension: 'jpeg' });
                ws.addImage(sigId, {
                    tl: { col: 4.5, row: curRow + 0.1 },
                    ext: { width: 175, height: 84 }
                });
            }

            // 11. Trigger Download
            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Packing_List_${plNum || poNum || 'Draft'}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Packing List Excel export failed:', err);
            alert('Failed to export Excel: ' + err.message);
        }
    };

    window.resetPlForm = function() {
        document.getElementById('plForm').reset();
        safeSetVal('plSlipNum', '');
        safeSetVal('plPoNum', '');
        safeSetVal('plPoItem', '');
        safeSetVal('plCityDate', '');
        const shipEl = document.getElementById('plShipTo');
        if (shipEl) {
            shipEl.value = '';
            shipEl.style.height = '';
        }
        document.getElementById('plItemsBody').innerHTML = '';
        document.getElementById('plPackingBody').innerHTML = '';
        window.plRowCount = 0;
        window.plPackingCount = 0;
        window.plImagesArray = []; window.renderPlImages();
        window.addPlItemRow(); window.addPlPackingRow();
        if(window.plPoSelectInstance) window.plPoSelectInstance.clear(true);
        if(window.plSavedSelectInstance) window.plSavedSelectInstance.clear(true);
        renderPoChecklist('pl', '', []);
    };

    document.addEventListener("DOMContentLoaded", () => {
        if(document.getElementById('plItemsBody') && document.getElementById('plItemsBody').children.length === 0) window.addPlItemRow();
        if(document.getElementById('plPackingBody') && document.getElementById('plPackingBody').children.length === 0) window.addPlPackingRow();
        
        window.initSavedPLDropdown();

        const plPoSelectEl = document.getElementById('plPoSelect');
        if(plPoSelectEl) {
            fetch('/admin/api/manage_records.php?action=list&type=po', {
                credentials: 'same-origin',
                cache: 'no-store'
            })
            .then(res => res.json())
            .then(data => {
                window.globalPlPoDb = data.success ? data.data : [];
                const { groupedByPo, options } = buildPoGroupsAndOptions(window.globalPlPoDb);
                window.globalPlPoGroups = groupedByPo;

                window.plPoSelectInstance = initTomSelectClean('plPoSelect', options, function(val) {
                    if (val === '' || val === null) return;
                    const records = window.globalPlPoGroups?.get(val) || [];
                    if (records.length > 0) {
                        renderPoChecklist('pl', val, records);
                        window.populatePlFromRecord(records);
                    }
                });
            })
            .catch(err => console.error("Error loading PO list for PL:", err));
        }
    });
}

// ==========================================
// 10. USER MANAGEMENT (MYSQL BACKEND)
// ==========================================
if (document.getElementById('userTbody')) {
    window.renderUsers = function() {
        const mainContainer = document.getElementById('tableContainer') || document.querySelector('.overflow-x-auto');
        const userContainer = document.getElementById('userContainer');
        const masterContainer = document.getElementById('masterDataContainer');

        if (mainContainer) mainContainer.classList.add('hidden');
        if (masterContainer) masterContainer.classList.add('hidden');
        if (userContainer) userContainer.classList.remove('hidden');

        const tbody = document.getElementById('userTbody');
        if (!tbody) return;

        fetch('/admin/api/get_users.php')
        .then(response => response.json())
        .then(data => {
            if (data.success && data.users.length > 0) {
                tbody.innerHTML = data.users.map(u => {
                    let roleClass = u.role === 'Administrator' ? 'bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-400' : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
                    return `<tr class="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                        <td class="px-5 py-4 font-bold text-gray-900 dark:text-white border-r border-gray-100 dark:border-gray-800">${u.username}</td>
                        <td class="px-5 py-4 border-r border-gray-100 dark:border-gray-800"><span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${roleClass}">${u.role || 'User'}</span></td>
                        <td class="px-5 py-4 border-r border-gray-100 dark:border-gray-800 font-medium">${u.validity_date || 'Forever'}</td>
                        <td class="px-5 py-4 text-right">
                            <button onclick="window.openUserModal('edit', '${u.username}')" class="text-blue-500 font-bold hover:text-blue-700 mr-3 px-3 py-1.5 bg-blue-50 dark:bg-blue-500/10 rounded transition-colors">Edit</button>
                            ${u.username !== 'Hexille' ? `<button onclick="window.confirmDelete('${u.username}', 'user')" class="text-red-500 font-bold hover:text-red-700 px-3 py-1.5 bg-red-50 dark:bg-red-500/10 rounded transition-colors">Delete</button>` : `<span class="text-gray-400 text-xs italic font-medium px-3">Protected</span>`}
                        </td>
                    </tr>`;
                }).join('');
            } else {
                tbody.innerHTML = `<tr><td colspan="4" class="px-5 py-8 text-center text-gray-500">No users found.</td></tr>`;
            }
        });
    };

    window.openUserModal = function(mode, username = '') {
        const title = document.getElementById('userModalTitle');
        const nameInput = document.getElementById('uName'), roleInput = document.getElementById('uRole'), dateInput = document.getElementById('uDate'), origInput = document.getElementById('uOriginalName');
        document.getElementById('userForm').reset();

        if(mode === 'add') {
            title.innerText = 'Add New User'; 
            origInput.value = ''; nameInput.readOnly = false; 
            nameInput.classList.remove('bg-gray-50', 'dark:bg-gray-800', 'cursor-not-allowed');
        } else {
            title.innerText = 'Edit User Config';
            origInput.value = username; nameInput.value = username; nameInput.readOnly = true; 
            nameInput.classList.add('bg-gray-50', 'dark:bg-gray-800', 'cursor-not-allowed');
            roleInput.value = 'User'; dateInput.value = '';
        }
        window.showModal('userModal');
    };

    window.saveUser = function(e) {
        e.preventDefault();
        const newName = document.getElementById('uName').value.trim();
        const role = document.getElementById('uRole').value, vDate = document.getElementById('uDate').value, pass = document.getElementById('uPass').value;
        if(!newName) return alert("Username required");

        fetch('/admin/api/save_user.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                username: newName, 
                password: pass, 
                role: role, 
                validity_date: vDate 
            })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                window.closeModal('userModal'); 
                if(window.renderUsers) window.renderUsers();
            } else {
                alert(data.message || 'Failed to save user.');
            }
        });
    };

    window.deleteUserApi = function(username) {
        fetch('/admin/api/delete_user.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: username })
        })
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                if(window.renderUsers) window.renderUsers();
            } else {
                alert(data.message || 'Failed to delete user.');
            }
        });
    };
}

// ==========================================
// 11. IMAGE INJECTOR LOGIC (DO & PL LOGO + SIGNATURE)
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    function loadRealImage(imgIds, possiblePaths, onLoadedCallback = null) {
        const ids = Array.isArray(imgIds) ? imgIds : [imgIds];
        ids.forEach(imgId => {
            const img = document.getElementById(imgId);
            if (!img) return;
            let attempt = 0;
            function tryNextPath() {
                if (attempt >= possiblePaths.length) return;
                const candidate = possiblePaths[attempt];
                if (!candidate) {
                    attempt++;
                    tryNextPath();
                    return;
                }
                const testImg = new Image();
                testImg.onload = () => {
                    img.src = candidate;
                    if (typeof onLoadedCallback === 'function') {
                        onLoadedCallback(img, testImg);
                    }
                };
                testImg.onerror = () => {
                    attempt++;
                    tryNextPath();
                };
                testImg.src = candidate;
            }
            tryNextPath();
        });
    }

    const existingNavLogos = Array.from(document.querySelectorAll('aside img, header img'))
        .map(el => el.currentSrc || el.src || el.getAttribute('src'))
        .filter(src => src && !src.includes('user') && !src.includes('avatar') && !src.startsWith('data:image/gif'));

    const logoPaths = [
        'src/images/logo/logo.png',
        './src/images/logo/logo.png',
        'images/logo/logo.png',
        './images/logo/logo.png',
        '/admin/build/src/images/logo/logo.png',
        '/admin/src/images/logo/logo.png',
        ...existingNavLogos
    ];

    const signaturePaths = [
        'src/images/logistics/delivery-order.png',
        './src/images/logistics/delivery-order.png',
        'images/logistics/delivery-order.png',
        './images/logistics/delivery-order.png',
        '/admin/build/src/images/logistics/delivery-order.png',
        '/admin/src/images/logistics/delivery-order.png'
    ];

    const plSignaturePaths = [
        'src/images/logistics/packing-list.png',
        './src/images/logistics/packing-list.png',
        'images/logistics/packing-list.png',
        './images/logistics/packing-list.png',
        '/admin/build/src/images/logistics/packing-list.png',
        '/admin/src/images/logistics/packing-list.png',
        ...signaturePaths
    ];

    loadRealImage(['cti-header-logo-do', 'cti-header-logo-pl', 'cti-header-logo'], logoPaths);

    loadRealImage(['cti-signature-img-do', 'cti-signature-img'], signaturePaths, (img) => {
        img.style.setProperty('width', '250px', 'important');
        img.style.setProperty('height', 'auto', 'important');
        img.style.setProperty('max-width', '280px', 'important');
        img.style.setProperty('display', 'block', 'important');
    });

    loadRealImage(['cti-signature-img-pl'], plSignaturePaths, (img, testImg) => {
        img.style.setProperty('width', '250px', 'important');
        img.style.setProperty('height', 'auto', 'important');
        img.style.setProperty('max-width', '280px', 'important');
        img.style.setProperty('display', 'block', 'important');
        // Crop out top header text from packing-list.png so it does not duplicate HTML text above it
        try {
            const nw = testImg.naturalWidth || testImg.width;
            const nh = testImg.naturalHeight || testImg.height;
            if (nw && nh && nh > nw * 0.7) {
                const canvas = document.createElement('canvas');
                const sy = Math.round(nh * 0.27);
                const sh = Math.round(nh * 0.72);
                canvas.width = nw;
                canvas.height = sh;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(testImg, 0, sy, nw, sh, 0, 0, nw, sh);
                img.src = canvas.toDataURL('image/png');
            }
        } catch (e) { /* keep loaded image src */ }
    });
});