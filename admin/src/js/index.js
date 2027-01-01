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
  const curFile = (window.location.pathname.split('/').pop() || 'dashboard.html').toLowerCase();
  document.querySelectorAll('a.menu-item[href]').forEach(a => {
    const hrefFile = (a.getAttribute('href') || '').split('?')[0].split('/').pop().toLowerCase();
    if (hrefFile && hrefFile === curFile) {
      a.classList.remove('menu-item-inactive');
      a.classList.add('menu-item-active');
    } else if (hrefFile) {
      a.classList.remove('menu-item-active');
      a.classList.add('menu-item-inactive');
    }
  });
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

// Shared Company Credit Status (Saldo Akhir Perusahaan) Helpers
window.formatCreditMoney = function(v) {
    return 'Rp ' + window.formatNum(Math.round((parseFloat(v || 0) || 0) * 100) / 100);
};

window.bindCreditNumFormat = function(el) {
    if (!el || el._creditNumFmtBound) return;
    el._creditNumFmtBound = true;
    el.addEventListener('input', function() {
        let cursor = this.selectionStart, oldLen = this.value.length;
        let val = this.value.replace(/[^0-9,]/g, '').split(',');
        if (val.length > 2) val = [val[0], val.slice(1).join('')];
        if (val[0]) val[0] = val[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        this.value = val.join(',');
        let newLen = this.value.length;
        if (typeof cursor === 'number') this.setSelectionRange(cursor + (newLen - oldLen), cursor + (newLen - oldLen));
    });
};

window.bindCreditBalanceInputs = function(limEl, usedEl, availEl) {
    if (!limEl || !usedEl || !availEl || limEl._creditSyncBound) return;
    limEl._creditSyncBound = true;
    [limEl, usedEl, availEl].forEach(window.bindCreditNumFormat);

    const syncAvailFromUsed = () => {
        const l = window.parseNum(limEl.value);
        const u = window.parseNum(usedEl.value);
        availEl.value = window.formatNum(Math.round((l - u) * 100) / 100);
    };
    const syncUsedFromAvail = () => {
        const l = window.parseNum(limEl.value);
        const a = window.parseNum(availEl.value);
        usedEl.value = window.formatNum(Math.max(0, Math.round((l - a) * 100) / 100));
    };
    limEl.addEventListener('input', syncAvailFromUsed);
    usedEl.addEventListener('input', syncAvailFromUsed);
    availEl.addEventListener('input', syncUsedFromAvail);
};

window.populateCreditInputs = function(category, limEl, usedEl, availEl, creditsObj) {
    const src = creditsObj || window.creditsSnapshotCache || window.dashboardCreditsCache;
    const cats = src?.categories || [];
    const found = cats.find(c => c.category === category);
    if (!found) return false;
    if (limEl) limEl.value = window.formatNum(found.totalLimit);
    if (usedEl) usedEl.value = window.formatNum(found.usedBalance);
    if (availEl) availEl.value = window.formatNum(found.availableBalance);
    return true;
};

window.fetchCreditsSnapshot = async function(limit = 50) {
    const resp = await fetch(`/admin/api/manage_records.php?action=credits_list&limit=${encodeURIComponent(limit)}`, {
        credentials: 'same-origin',
        cache: 'no-store'
    });
    const res = await resp.json();
    if (res && res.success && res.credits) {
        window.creditsSnapshotCache = res.credits;
        window.dashboardCreditsCache = res.credits;
        if (res.ending_balance) window.endingBalanceCache = res.ending_balance;
        return res.credits;
    }
    throw new Error((res && res.message) || 'Failed to load company credit data.');
};

window.renderCreditCardsHtml = function(creditsObj, onClickFnName = 'window.openCreditUpdateModal', btnLabel = 'Update', showAudit = false) {
    const cats = Array.isArray(creditsObj?.categories) ? creditsObj.categories : [];
    return cats.map(c => {
        const pctUsed = c.totalLimit > 0 ? Math.min(100, Math.max(0, Math.round((c.usedBalance / c.totalLimit) * 100))) : 0;
        const availColor = c.availableBalance < 0 ? 'text-red-600 dark:text-red-400' : 'text-brand-600 dark:text-brand-400';
        const auditRow = showAudit
            ? `<div class="text-[11px] text-gray-400 dark:text-gray-500 pt-1 flex items-center justify-between gap-2"><span>Used: ${pctUsed}%</span><span class="truncate">${c.updatedBy || 'System'}${c.updatedAt ? ' · ' + c.updatedAt : ''}</span></div>`
            : '';
        return `
          <div class="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sm text-gray-900 dark:text-white">${c.category}</span>
              <span class="text-[11px] font-semibold text-gray-400 dark:text-gray-500">${pctUsed}% used</span>
            </div>
            <div class="space-y-1.5 text-xs">
              <div class="flex justify-between gap-2"><span class="text-gray-500">Total Limit</span><span class="font-semibold text-gray-800 dark:text-gray-200">${window.formatCreditMoney(c.totalLimit)}</span></div>
              <div class="flex justify-between gap-2"><span class="text-gray-500">Used Balance</span><span class="font-semibold text-orange-600 dark:text-orange-400">${window.formatCreditMoney(c.usedBalance)}</span></div>
              <div class="flex justify-between gap-2 pt-1 border-t border-gray-100 dark:border-gray-800"><span class="font-bold text-gray-700 dark:text-gray-300">Current Available</span><span class="font-bold ${availColor}">${window.formatCreditMoney(c.availableBalance)}</span></div>
            </div>
            <div class="space-y-1">
              <div class="w-full h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                <div class="h-full bg-brand-500 transition-all" style="width: ${pctUsed}%"></div>
              </div>
              ${auditRow}
            </div>
          </div>
        `;
    }).join('');
};

window.renderCreditLogsTbody = function(tbodyEl, logs) {
    if (!tbodyEl) return;
    const rows = Array.isArray(logs) ? logs : [];
    if (rows.length === 0) {
        tbodyEl.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-gray-500">No credit transactions recorded yet.</td></tr>`;
        return;
    }
    const actionLabels = {
        manual_update: { label: 'Manual Update', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300' },
        credit_use: { label: 'Credit Used', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300' },
        purchasing_deduct: { label: 'Purchasing Deduct', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300' },
        expense_deduct: { label: 'Expense Deduct', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300' },
        invoice_deduct: { label: 'Invoice Deduct', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300' },
        credit_restore: { label: 'Credit Restored', cls: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300' },
        invoice_paid_restore: { label: 'Invoice Paid Restore', cls: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300' },
        purchasing_restore: { label: 'Purchasing Restore', cls: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300' },
        expense_restore: { label: 'Expense Restore', cls: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300' },
        credit_reversal: { label: 'Credit Reversed', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300' },
        balance_adjust: { label: 'Balance Adjustment', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300' }
    };
    tbodyEl.innerHTML = rows.map(r => {
        const badge = actionLabels[r.actionType] || { label: r.actionType || '-', cls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' };
        const delta = parseFloat(r.deltaUsed || 0) || 0;
        const deltaStr = delta > 0 ? `+${window.formatCreditMoney(delta)} used` : (delta < 0 ? `-${window.formatCreditMoney(Math.abs(delta))} used` : 'Rp 0');
        const deltaCls = delta > 0 ? 'text-orange-600 dark:text-orange-400' : (delta < 0 ? 'text-green-600 dark:text-green-400' : 'text-gray-500');
        const poRef = r.poNumber ? `${r.poNumber}${r.poItem ? ' / ' + r.poItem : ''}` : (r.sourceType || '-');
        return `
          <tr class="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
            <td class="px-4 py-3 text-xs text-gray-600 dark:text-gray-400">${r.createdAt || '-'}</td>
            <td class="px-4 py-3 font-bold text-gray-900 dark:text-white">${r.category || '-'}</td>
            <td class="px-4 py-3"><span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}">${badge.label}</span></td>
            <td class="px-4 py-3 text-right font-semibold text-gray-800 dark:text-gray-200">${window.formatCreditMoney(r.amount)}</td>
            <td class="px-4 py-3 text-right font-semibold ${deltaCls}">${deltaStr}</td>
            <td class="px-4 py-3 text-xs">${poRef}</td>
            <td class="px-4 py-3 text-xs max-w-[260px] whitespace-normal">${r.notes || '-'}</td>
            <td class="px-4 py-3 text-xs font-medium">${r.createdBy || '-'}</td>
          </tr>
        `;
    }).join('');
};

window.initSharedCreditModal = function() {
    const modal = document.getElementById('creditUpdateModal');
    if (!modal || modal._creditModalInitialized) return;
    modal._creditModalInitialized = true;

    const limEl = document.getElementById('creditModalLimit');
    const usedEl = document.getElementById('creditModalUsed');
    const availEl = document.getElementById('creditModalAvailable');
    window.bindCreditBalanceInputs(limEl, usedEl, availEl);

    window.onCreditCategoryChange = async function(category) {
        if (!window.populateCreditInputs(category, limEl, usedEl, availEl)) {
            try {
                const credits = await window.fetchCreditsSnapshot(50);
                window.populateCreditInputs(category, limEl, usedEl, availEl, credits);
            } catch (err) {
                console.error(err);
            }
        }
    };

    window.openCreditUpdateModal = async function(category = 'SCF') {
        const sel = document.getElementById('creditModalCategory');
        if (sel) sel.value = category;
        const notesEl = document.getElementById('creditModalNotes');
        if (notesEl) notesEl.value = '';
        await window.onCreditCategoryChange(category);
        window.showModal('creditUpdateModal');
    };

    window.submitCreditUpdate = function(e) {
        e.preventDefault();
        const cat = document.getElementById('creditModalCategory')?.value || 'SCF';
        const totalLimit = window.parseNum(document.getElementById('creditModalLimit')?.value);
        const usedBalance = window.parseNum(document.getElementById('creditModalUsed')?.value);
        const availableBalance = window.parseNum(document.getElementById('creditModalAvailable')?.value);
        const notes = document.getElementById('creditModalNotes')?.value || '';

        fetch('/admin/api/manage_records.php?action=credit_update&limit=200', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ category: cat, totalLimit, usedBalance, availableBalance, notes })
        })
        .then(r => r.json())
        .then(res => {
            if (res.success && res.credits) {
                window.creditsSnapshotCache = res.credits;
                window.dashboardCreditsCache = res.credits;
                if (res.ending_balance) window.endingBalanceCache = res.ending_balance;
                if (typeof window.renderDashboardCredits === 'function') window.renderDashboardCredits(res.credits);
                if (typeof window.renderDataTablesCredits === 'function') window.renderDataTablesCredits(res.credits, res.ending_balance);
                window.closeModal('creditUpdateModal');
                if (typeof window.showStatusToast === 'function') window.showStatusToast(`Credit balance for ${cat} updated.`);
            } else {
                alert(res.message || 'Failed to update credit balance.');
            }
        })
        .catch(() => alert('Network error while updating credit balance.'));
    };
};

// Shared Ending Balance (Real + Forecasting + Adjustments) Helpers
window.formatSignedCreditMoney = function(v, signMode = 'plain') {
    const n = Number(v || 0);
    const absStr = window.formatCreditMoney(Math.abs(n));
    if (signMode === 'plus') return '+ ' + absStr;
    if (signMode === 'minus') return '- ' + absStr;
    if (n < 0) return '-' + absStr;
    return absStr;
};

window.parseSignedNum = function(val) {
    if (val === null || val === undefined || val === '') return 0;
    const raw = String(val).trim();
    const isNeg = raw.startsWith('-');
    const clean = raw.replace(/^-+/, '');
    const mag = window.parseNum(clean);
    return isNeg ? -mag : mag;
};

window.formatSignedNum = function(val) {
    if (val === '' || val === null || val === undefined || isNaN(val)) return '0';
    const n = Number(val);
    if (n < 0) return '-' + window.formatNum(Math.abs(n));
    return window.formatNum(n);
};

window.renderEndingBalanceSuite = function(ebData, opts = {}) {
    if (!ebData) return;
    window.endingBalanceCache = ebData;
    const p = opts.prefix || '';
    const editable = !!opts.editable;
    const forecastFilterEl = document.getElementById(`${p}filter-forecast-days`);
    const winKey = forecastFilterEl ? forecastFilterEl.value : 'all';

    const paidInv = parseFloat(ebData.paid_invoices || 0) || 0;
    const inflowCashTot = parseFloat(ebData.inflow_cash || 0) || 0;
    const investorInflowTot = parseFloat(ebData.investor_inflow || 0) || 0;
    const loanInflowTot = parseFloat(ebData.loan_inflow || 0) || 0;
    const totalCashIn = parseFloat(ebData.total_cash_in ?? (paidInv + inflowCashTot)) || 0;
    const invWins = ebData.invoiced_windows || {};
    const invoicedInWin = parseFloat(invWins[winKey] || 0) || 0;

    const loanObj = ebData.bank_loan || {};
    const scfUsed = parseFloat(loanObj.scf_used || 0) || 0;
    const plafUsed = parseFloat(loanObj.plafond_used || 0) || 0;
    const rkUsed = parseFloat(loanObj.rk_used || 0) || 0;
    const bankLoanUsedBalance = parseFloat(loanObj.used_balance ?? (scfUsed + plafUsed + rkUsed)) || 0;
    const bankLoanUsed = parseFloat(loanObj.total_used ?? bankLoanUsedBalance) || 0;

    const purPay = parseFloat(ebData.total_payment_amount || 0) || 0;
    const purFee = parseFloat(ebData.total_fee || 0) || 0;
    const invProfit = parseFloat(ebData.total_investor_profit || 0) || 0;
    const expensesTot = parseFloat(ebData.total_expenses || 0) || 0;
    const expBreakdown = ebData.expense_breakdown || {};
    const expRegular = parseFloat(expBreakdown.regular_expense ?? 0) || 0;
    const expLoanUsed = parseFloat(expBreakdown.bank_loan_used ?? 0) || 0;
    const expLoanPaid = parseFloat(expBreakdown.bank_loan_paid ?? 0) || 0;
    // Single Source of Truth: Total Deductions (-) strictly equals Total Expenses
    const totalDed = expensesTot;

    const raw = ebData.raw || {};
    const adjs = ebData.adjustments || {};
    const getAdjInfo = (k) => adjs[k] || { amount: 0, notes: '', updatedBy: '', updatedAt: '' };
    const adjRealNet = parseFloat(ebData.real_ending_balance_adjustment ?? getAdjInfo('real_ending_balance').amount ?? 0) || 0;
    const adjFcNet = parseFloat(ebData.forecast_ending_balance_adjustment ?? getAdjInfo('forecast_ending_balance').amount ?? 0) || 0;

    const formulaRealEnd = totalCashIn - totalDed;
    const realEnd = formulaRealEnd + adjRealNet;
    const forecastIn = totalCashIn + invoicedInWin;
    const formulaForecastEnd = realEnd + invoicedInWin;
    const forecastEnd = formulaForecastEnd + adjFcNet;

    const realInEl = document.getElementById(`${p}real-eb-in`);
    const realInSubEl = document.getElementById(`${p}real-eb-in-sub`);
    const realOutEl = document.getElementById(`${p}real-eb-out`);
    const realNetEl = document.getElementById(`${p}real-eb-net`);
    const realSubEl = document.getElementById(`${p}real-eb-sub`);
    const realAdjEl = document.getElementById(`${p}real-eb-adj`);
    if (realInEl) realInEl.textContent = window.formatCreditMoney(totalCashIn);
    if (realInSubEl) {
        realInSubEl.innerHTML = p === 'dt-'
            ? `(Paid: ${window.formatCreditMoney(paidInv)} · Inflow: ${window.formatCreditMoney(inflowCashTot)})`
            : `Paid Invoices: ${window.formatCreditMoney(paidInv)}<br>Inflow Cash: ${window.formatCreditMoney(inflowCashTot)}`;
    }
    if (realOutEl) realOutEl.textContent = window.formatCreditMoney(totalDed);
    if (realAdjEl) realAdjEl.textContent = (Math.abs(adjRealNet) > 0.005 ? (adjRealNet > 0 ? '+ ' : '- ') : '') + window.formatCreditMoney(Math.abs(adjRealNet));
    if (realNetEl) {
        realNetEl.textContent = window.formatSignedCreditMoney(realEnd);
        realNetEl.className = `${p === 'dt-' ? 'text-2xl mt-1' : 'text-xl sm:text-2xl'} font-bold truncate ${realEnd < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`;
    }
    if (realSubEl) {
        const realAdjTxt = (Math.abs(adjRealNet) > 0.005 ? (adjRealNet > 0 ? '+' : '-') : '') + window.formatCreditMoney(Math.abs(adjRealNet));
        if (p === 'dt-') {
            realSubEl.textContent = Math.abs(adjRealNet) > 0.005
                ? `Before Adjustment: ${window.formatSignedCreditMoney(formulaRealEnd)} · Adjusted: ${realAdjTxt}`
                : 'Paid invoices minus Total Expenses (Single Source of Truth)';
        } else {
            realSubEl.textContent = Math.abs(adjRealNet) > 0.005 ? `Includes Balance Adj: ${realAdjTxt}` : '';
        }
    }

    const bankLoanSubParts = [
        `SCF ${window.formatCreditMoney(scfUsed)} · Plafond ${window.formatCreditMoney(plafUsed)} · RK ${window.formatCreditMoney(rkUsed)}`
    ];
    const expSubSummary = `Regular: ${window.formatCreditMoney(expRegular)} · Loan Used: ${window.formatCreditMoney(expLoanUsed)} · Loan Paid: ${window.formatCreditMoney(expLoanPaid)}`;

    const fcInEl = document.getElementById(`${p}fc-eb-in`);
    const fcInSubEl = document.getElementById(`${p}fc-eb-in-sub`);
    const fcOutEl = document.getElementById(`${p}fc-eb-out`);
    const fcNetEl = document.getElementById(`${p}fc-eb-net`);
    const fcSubEl = document.getElementById(`${p}fc-eb-sub`);
    const fcAdjEl = document.getElementById(`${p}fc-eb-adj`);
    const fcWinBadgeEl = document.getElementById(`${p}fc-window-badge`);
    const winLabel = winKey === 'all' ? 'All Days' : `Next ${winKey}d + Overdue`;
    const unpaidCounts = ebData.unpaid_counts || {};
    const winCount = unpaidCounts[winKey] !== undefined ? parseInt(unpaidCounts[winKey], 10) : 0;
    const ovAmt = parseFloat(ebData.overdue_amount || 0) || 0;
    const ovCnt = parseInt(ebData.overdue_count || 0, 10) || 0;

    if (fcWinBadgeEl) fcWinBadgeEl.textContent = winLabel;
    if (fcInEl) fcInEl.textContent = window.formatCreditMoney(forecastIn);
    if (fcInSubEl) {
        if (p === 'dt-') {
            fcInSubEl.textContent = `(Cash In: ${window.formatCreditMoney(totalCashIn)} · Unpaid: ${window.formatCreditMoney(invoicedInWin)})`;
        } else {
            fcInSubEl.innerHTML = `Cash In (Paid + Inflow): ${window.formatCreditMoney(totalCashIn)}<br>Unpaid (${winLabel}): ${window.formatCreditMoney(invoicedInWin)}`;
        }
    }
    if (fcOutEl) fcOutEl.textContent = window.formatCreditMoney(totalDed);
    if (fcAdjEl) fcAdjEl.textContent = (Math.abs(adjFcNet) > 0.005 ? (adjFcNet > 0 ? '+ ' : '- ') : '') + window.formatCreditMoney(Math.abs(adjFcNet));
    if (fcNetEl) {
        fcNetEl.textContent = window.formatSignedCreditMoney(forecastEnd);
        fcNetEl.className = `${p === 'dt-' ? 'text-2xl mt-1' : 'text-xl sm:text-2xl'} font-bold truncate ${forecastEnd < 0 ? 'text-red-600 dark:text-red-400' : 'text-brand-600 dark:text-brand-400'}`;
    }
    if (fcSubEl) {
        const fcAdjTxt = (Math.abs(adjFcNet) > 0.005 ? (adjFcNet > 0 ? '+' : '-') : '') + window.formatCreditMoney(Math.abs(adjFcNet));
        if (p === 'dt-') {
            fcSubEl.textContent = Math.abs(adjFcNet) > 0.005
                ? `Before Forecast Adj: ${window.formatSignedCreditMoney(formulaForecastEnd)} · Adjusted: ${fcAdjTxt}`
                : 'Real Ending Balance plus expected unpaid invoices';
        } else {
            const totalNetAdj = adjRealNet + adjFcNet;
            const totalNetAdjTxt = (totalNetAdj > 0 ? '+' : '-') + window.formatCreditMoney(Math.abs(totalNetAdj));
            fcSubEl.textContent = Math.abs(totalNetAdj) > 0.005 ? `Includes Balance Adj: ${totalNetAdjTxt}` : '';
        }
    }

    const rawWinMap = raw.invoiced_windows || {};
    const rawForecastWindowVal = parseFloat(rawWinMap[winKey] ?? invoicedInWin) || 0;

    // Clean 5-Column Balance Breakdown Table for Database Records
    const ledgerTbody = document.getElementById('dtEbLedgerTbody');
    if (ledgerTbody && p === 'dt-') {
        const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const fmtAdjCell = (adjInfo) => {
            const amt = parseFloat(adjInfo.amount || 0) || 0;
            const hasCustomNote = adjInfo.notes && adjInfo.notes !== 'Default baseline' && adjInfo.notes !== 'Manual Ending Balance category adjustment';
            const noteLine = hasCustomNote
                ? `<div class="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 whitespace-normal max-w-[200px] ml-auto">${escHtml(adjInfo.notes)}</div>`
                : '';
            if (Math.abs(amt) <= 0.005) {
                return `<span class="text-gray-400">Rp 0</span>${noteLine}`;
            }
            const sign = amt > 0 ? '+ ' : '- ';
            return `<span class="inline-flex rounded-md bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300">${sign}${window.formatCreditMoney(Math.abs(amt))}</span>${noteLine}`;
        };

        const ledgerRows = [
            {
                title: "Paid Invoices",
                sub: 'Cash already received from Paid invoices',
                tag: '+ Cash In',
                tagCls: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400',
                adjKey: 'paid_invoices',
                rawVal: parseFloat(raw.paid_invoices ?? paidInv) || 0,
                finalHtml: `<div class="text-green-600 dark:text-green-400 font-bold">+ ${window.formatCreditMoney(paidInv)}</div>`
            },
            {
                title: "Inflow Cash",
                sub: `Investor Cash: ${window.formatCreditMoney(investorInflowTot)} · Loan/SCF/Plafond Drawdown: ${window.formatCreditMoney(loanInflowTot)}`,
                tag: '+ Cash In',
                tagCls: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400',
                adjKey: 'inflow_cash',
                rawVal: parseFloat(raw.inflow_cash ?? inflowCashTot) || 0,
                finalHtml: `<div class="text-green-600 dark:text-green-400 font-bold">+ ${window.formatCreditMoney(inflowCashTot)}</div>`
            },
            {
                title: `Unpaid Invoices (${winLabel})`,
                sub: `${winCount} unpaid (${ovCnt} overdue: ${window.formatCreditMoney(ovAmt)}) · Added in Forecast`,
                tag: '+ Expected',
                tagCls: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300',
                adjKey: 'invoiced_forecast',
                rawVal: rawForecastWindowVal,
                finalHtml: `<div class="text-blue-600 dark:text-blue-400 font-bold">+ ${window.formatCreditMoney(invoicedInWin)}</div><div class="text-[10px] text-gray-400">Forecast only</div>`
            },
            {
                title: 'Total Expenses (Total Deductions)',
                sub: expSubSummary,
                tag: '- Total Deductions',
                tagCls: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400',
                adjKey: 'total_expenses',
                rawVal: parseFloat(raw.total_expenses ?? expensesTot) || 0,
                finalHtml: `<div class="text-red-600 dark:text-red-400 font-bold">- ${window.formatCreditMoney(expensesTot)}</div>`
            }
        ];

        const referenceRows = [
            {
                title: 'Bank Loan Used (Credit Debt)',
                sub: `${bankLoanSubParts.join(' · ')} · Separate debt ledger`,
                tag: 'Reference',
                tagCls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
                adjKey: 'bank_loan',
                rawVal: parseFloat(raw.bank_loan ?? loanObj.raw_total_used ?? bankLoanUsed) || 0,
                finalHtml: `<div class="text-orange-600 dark:text-orange-400 font-bold">${window.formatCreditMoney(bankLoanUsed)}</div>`
            },
            {
                title: 'Total Payment Amount',
                sub: 'Supplier payments recorded in Purchasing Data (excluded from Total Deductions)',
                tag: 'Reference',
                tagCls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
                adjKey: 'total_payment_amount',
                rawVal: parseFloat(raw.total_payment_amount ?? purPay) || 0,
                finalHtml: `<div class="text-gray-800 dark:text-gray-200 font-bold">${window.formatCreditMoney(purPay)}</div>`
            },
            {
                title: 'Total Fee',
                sub: 'Transfer & purchasing fees (excluded from Total Deductions)',
                tag: 'Reference',
                tagCls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
                adjKey: 'total_fee',
                rawVal: parseFloat(raw.total_fee ?? purFee) || 0,
                finalHtml: `<div class="text-gray-800 dark:text-gray-200 font-bold">${window.formatCreditMoney(purFee)}</div>`
            },
            {
                title: 'Total Profit From Investor',
                sub: 'Investor profit share commitments (excluded from Total Deductions)',
                tag: 'Reference',
                tagCls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
                adjKey: 'total_investor_profit',
                rawVal: parseFloat(raw.total_investor_profit ?? invProfit) || 0,
                finalHtml: `<div class="text-gray-800 dark:text-gray-200 font-bold">${window.formatCreditMoney(invProfit)}</div>`
            }
        ];

        const renderLedgerRowHtml = (row) => {
            const adjInfo = getAdjInfo(row.adjKey);
            return `
              <tr class="hover:bg-gray-50/80 dark:hover:bg-white/[0.02] transition-colors">
                <td class="px-4 py-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">${row.title}</span>
                    <span class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${row.tagCls}">${row.tag}</span>
                  </div>
                  <div class="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">${row.sub}</div>
                </td>
                <td class="px-4 py-3 text-right font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">${window.formatCreditMoney(row.rawVal)}</td>
                <td class="px-4 py-3 text-right whitespace-nowrap">${fmtAdjCell(adjInfo)}</td>
                <td class="px-4 py-3 text-right whitespace-nowrap">${row.finalHtml}</td>
                <td class="px-4 py-3 text-right whitespace-nowrap">
                  <button type="button" onclick="window.openEbAdjustModal('${row.adjKey}')" class="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-brand-400 hover:text-brand-600 px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 transition-colors">Adjust</button>
                </td>
              </tr>
            `;
        };
        const componentHtml = ledgerRows.map(renderLedgerRowHtml).join('');
        const referenceHtml = `<tr class="bg-gray-100/80 dark:bg-gray-800/60"><td colspan="5" class="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">Separate Reference Metrics (Not Deducted from Real Ending Balance)</td></tr>` + referenceRows.map(renderLedgerRowHtml).join('');

        const realNetAdjInfo = getAdjInfo('real_ending_balance');
        const fcNetAdjInfo = getAdjInfo('forecast_ending_balance');
        const reconHtml = `
          <tr class="bg-amber-50/40 dark:bg-amber-500/[0.05] border-t-2 border-gray-200 dark:border-gray-700 hover:bg-amber-50/70 dark:hover:bg-amber-500/10">
            <td class="px-4 py-3.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">Real Ending Balance</span>
                <span class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400">= Actual Cash</span>
              </div>
              <div class="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">Total Cash In (Paid Invoices + Inflow Cash) minus Outflow Cash · Direct correction applies here</div>
            </td>
            <td class="px-4 py-3.5 text-right font-medium text-gray-600 dark:text-gray-400 whitespace-nowrap">${window.formatSignedCreditMoney(formulaRealEnd)}</td>
            <td class="px-4 py-3.5 text-right whitespace-nowrap">${fmtAdjCell(realNetAdjInfo)}</td>
            <td class="px-4 py-3.5 text-right font-bold whitespace-nowrap ${realEnd < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}">${window.formatSignedCreditMoney(realEnd)}</td>
            <td class="px-4 py-3.5 text-right whitespace-nowrap">
              <button type="button" onclick="window.openEbAdjustModal('real_ending_balance')" class="rounded-lg bg-brand-500 hover:bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors">Adjust</button>
            </td>
          </tr>
          <tr class="bg-blue-50/40 dark:bg-blue-500/[0.05] hover:bg-blue-50/70 dark:hover:bg-blue-500/10">
            <td class="px-4 py-3.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">Forecasting Ending Balance</span>
                <span class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">= Projected (${winLabel})</span>
              </div>
              <div class="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">Real Ending Balance + Expected Unpaid Invoices + Forecast correction</div>
            </td>
            <td class="px-4 py-3.5 text-right font-medium text-gray-600 dark:text-gray-400 whitespace-nowrap">${window.formatSignedCreditMoney(formulaForecastEnd)}</td>
            <td class="px-4 py-3.5 text-right whitespace-nowrap">${fmtAdjCell(fcNetAdjInfo)}</td>
            <td class="px-4 py-3.5 text-right font-bold whitespace-nowrap ${forecastEnd < 0 ? 'text-red-600 dark:text-red-400' : 'text-brand-600 dark:text-brand-400'}">${window.formatSignedCreditMoney(forecastEnd)}</td>
            <td class="px-4 py-3.5 text-right whitespace-nowrap">
              <button type="button" onclick="window.openEbAdjustModal('forecast_ending_balance')" class="rounded-lg bg-brand-500 hover:bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors">Adjust</button>
            </td>
          </tr>
        `;

        ledgerTbody.innerHTML = componentHtml + reconHtml + referenceHtml;
    }

    const fcFooterInfoEl = document.getElementById(`${p}fc-eb-footer-info`);
    const fcBtnEl = p === 'dt-' ? document.getElementById('dtBtnViewForecastInvoices') : document.getElementById('btnViewForecastInvoices');
    if (fcFooterInfoEl) {
        fcFooterInfoEl.textContent = winKey === 'all'
            ? `Forecast includes ${winCount} unpaid invoices (${ovCnt} overdue) totaling ${window.formatCreditMoney(invoicedInWin)}.`
            : `Forecast includes ${winCount} invoices due within ${winKey} days or overdue (${ovCnt} overdue) totaling ${window.formatCreditMoney(invoicedInWin)}.`;
    }
    if (fcBtnEl) {
        const targetHref = `data-tables.html?tab=invoice&forecastDays=${encodeURIComponent(winKey)}`;
        const btnTxt = winKey === 'all'
            ? 'View All Unpaid & Overdue Invoices →'
            : `View Overdue & Next ${winKey} Days Invoices →`;
        if (fcBtnEl.tagName.toLowerCase() === 'a') {
            fcBtnEl.href = targetHref;
        } else {
            fcBtnEl.onclick = () => { window.location.href = targetHref; };
        }
        fcBtnEl.textContent = btnTxt;
    }

    if (forecastFilterEl && !forecastFilterEl._ebBound) {
        forecastFilterEl._ebBound = true;
        forecastFilterEl.addEventListener('change', () => window.renderEndingBalanceSuite(window.endingBalanceCache, opts));
    }
};

window.initSharedEbAdjustModal = function() {
    const modal = document.getElementById('ebAdjustModal');
    if (!modal || modal._ebModalInit) return;
    modal._ebModalInit = true;

    const keyEl = document.getElementById('ebAdjustKey');
    const titleEl = document.getElementById('ebAdjustModalTitle');
    const rawEl = document.getElementById('ebAdjustRaw');
    const offsetEl = document.getElementById('ebAdjustOffset');
    const effEl = document.getElementById('ebAdjustEffective');
    const notesEl = document.getElementById('ebAdjustNotes');

    const rawLabelEl = document.getElementById('ebAdjustRawLabel');

    const metaMap = {
        paid_invoices: { label: "Adjust Paid Invoices", baseLabel: 'Recorded Total (From Records)' },
        inflow_cash: { label: "Adjust Inflow Cash", baseLabel: 'Recorded Total (From Records)' },
        invoiced_forecast: { label: 'Adjust Unpaid Invoices (Forecast)', baseLabel: 'Recorded Total (From Records)' },
        bank_loan: { label: 'Adjust Bank Loan Used', baseLabel: 'Recorded Total (From Records)' },
        total_payment_amount: { label: 'Adjust Total Payment Amount', baseLabel: 'Recorded Total (From Records)' },
        total_fee: { label: 'Adjust Total Fee', baseLabel: 'Recorded Total (From Records)' },
        total_investor_profit: { label: 'Adjust Total Profit From Investor', baseLabel: 'Recorded Total (From Records)' },
        total_expenses: { label: 'Adjust Total Expenses', baseLabel: 'Recorded Total (From Records)' },
        real_ending_balance: { label: 'Adjust Real Ending Balance', baseLabel: 'Calculated Balance (Before Adjustment)' },
        forecast_ending_balance: { label: 'Adjust Forecasting Ending Balance', baseLabel: 'Calculated Forecast (Before Adjustment)' }
    };

    const getRawForKey = (k) => {
        const eb = window.endingBalanceCache || {};
        const raw = eb.raw || {};
        const winKey = document.getElementById('dt-filter-forecast-days')?.value || 'all';
        if (k === 'invoiced_forecast') {
            return parseFloat((raw.invoiced_windows || {})[winKey] ?? 0) || 0;
        }
        if (k === 'real_ending_balance') {
            return parseFloat(eb.formula_real_ending_balance ?? ((eb.paid_invoices || 0) - (eb.total_deductions || 0))) || 0;
        }
        if (k === 'forecast_ending_balance') {
            const realEnd = parseFloat(eb.real_ending_balance ?? 0) || 0;
            const winIn = parseFloat((eb.invoiced_windows || {})[winKey] ?? 0) || 0;
            return realEnd + winIn;
        }
        return parseFloat(raw[k] ?? 0) || 0;
    };

    offsetEl?.addEventListener('input', () => {
        const k = keyEl?.value || '';
        const rawVal = getRawForKey(k);
        const offVal = window.parseSignedNum(offsetEl.value);
        if (effEl) effEl.value = window.formatSignedNum(Math.round((rawVal + offVal) * 100) / 100);
    });

    effEl?.addEventListener('input', () => {
        const k = keyEl?.value || '';
        const rawVal = getRawForKey(k);
        const effVal = window.parseSignedNum(effEl.value);
        if (offsetEl) offsetEl.value = window.formatSignedNum(Math.round((effVal - rawVal) * 100) / 100);
    });

    window.resetEbAdjustZero = function() {
        const k = keyEl?.value || '';
        const rawVal = getRawForKey(k);
        if (offsetEl) offsetEl.value = '0';
        if (effEl) effEl.value = window.formatSignedNum(rawVal);
    };

    window.openEbAdjustModal = async function(categoryKey) {
        if (!window.endingBalanceCache) {
            try { await window.fetchCreditsSnapshot(200); } catch (e) {}
        }
        const eb = window.endingBalanceCache || {};
        const rawVal = getRawForKey(categoryKey);
        const adjObj = (eb.adjustments || {})[categoryKey] || { amount: 0, notes: '' };
        const offVal = parseFloat(adjObj.amount || 0) || 0;
        const meta = metaMap[categoryKey] || { label: 'Adjust Balance Category', baseLabel: 'System Value (Raw from DB)' };

        if (keyEl) keyEl.value = categoryKey;
        if (titleEl) titleEl.textContent = meta.label;
        if (rawLabelEl) rawLabelEl.textContent = meta.baseLabel || 'System Value (Raw from DB)';
        if (rawEl) rawEl.value = window.formatSignedCreditMoney(rawVal);
        if (offsetEl) offsetEl.value = window.formatSignedNum(offVal);
        if (effEl) effEl.value = window.formatSignedNum(Math.round((rawVal + offVal) * 100) / 100);
        if (notesEl) notesEl.value = adjObj.notes && adjObj.notes !== 'Default baseline' ? adjObj.notes : '';

        window.showModal('ebAdjustModal');
    };

    window.submitEbAdjustment = function(e) {
        e.preventDefault();
        const categoryKey = keyEl?.value || '';
        const adjustmentAmount = window.parseSignedNum(offsetEl?.value);
        const notes = notesEl?.value || '';

        fetch('/admin/api/manage_records.php?action=ending_balance_adjust', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ categoryKey, adjustmentAmount, notes })
        })
        .then(r => r.json())
        .then(res => {
            if (res && res.success) {
                if (res.credits) {
                    window.creditsSnapshotCache = res.credits;
                    window.dashboardCreditsCache = res.credits;
                }
                if (res.ending_balance) window.endingBalanceCache = res.ending_balance;
                if (typeof window.renderDataTablesCredits === 'function') window.renderDataTablesCredits(res.credits, res.ending_balance);
                window.closeModal('ebAdjustModal');
                if (typeof window.showStatusToast === 'function') window.showStatusToast('Ending Balance category adjustment saved.');
            } else {
                alert((res && res.message) || 'Failed to save adjustment.');
            }
        })
        .catch(() => alert('Network error while saving balance adjustment.'));
    };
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

    styleEl.innerHTML = `@page { size: ${w}mm ${h}mm; margin: 5mm; }\n@media screen { .page-container { width: ${w}mm !important; max-width: ${w}mm !important; min-height: ${h}mm !important; } }\n@media print { .page-container { width: 100% !important; max-width: 100% !important; min-height: 0 !important; } }`;
    document.querySelectorAll('.page-container').forEach(container => {
        container.style.removeProperty('width');
        container.style.removeProperty('max-width');
        container.style.removeProperty('min-height');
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

    const selected = sizes[size] || { pageSize: 'A4 portrait', w: '210mm', minH: '297mm' };
    document.documentElement.style.setProperty('--print-size', selected.pageSize);
    styleEl.innerHTML = `@page { size: ${selected.pageSize}; margin: 5mm; }\n@media screen { .page-container { width: ${selected.w} !important; max-width: ${selected.w} !important; min-height: ${selected.minH} !important; } }\n@media print { .page-container { width: 100% !important; max-width: 100% !important; min-height: 0 !important; } }`;
    containers.forEach(container => {
        container.style.removeProperty('width');
        container.style.removeProperty('max-width');
        container.style.removeProperty('min-height');
        container.querySelectorAll('textarea').forEach(ta => window.autoExpand(ta));
    });
};

window.printDocument = function() {
    const sel = document.getElementById('canvasSizeSelect');
    const size = sel ? sel.value : 'a4-p';
    window.updateCanvasSize(size);
    document.querySelectorAll('.page-container textarea').forEach(ta => window.autoExpand(ta));
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            window.print();
        });
    });
};

window.showAdminForceChangePassModal = function(username) {
    if (document.getElementById('ctiAdminForcePwdOverlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'ctiAdminForcePwdOverlay';
    overlay.className = 'fixed inset-0 z-[100000] flex items-center justify-center bg-black/70 p-4';
    overlay.innerHTML = `
      <div class="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden">
        <div class="px-6 py-5 border-b border-gray-100 dark:border-gray-800">
          <h3 class="text-lg font-bold text-gray-900 dark:text-white">Password Change Required</h3>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">Signed in as <strong>${String(username || '').replace(/[<>&"]/g, '')}</strong>. Please set a new password to continue.</p>
        </div>
        <form id="ctiAdminForcePwdForm" class="p-6 flex flex-col gap-4">
          <div id="ctiAdminForcePwdErr" class="hidden rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3 py-2 text-xs text-red-700 dark:text-red-300"></div>
          <div>
            <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">New Password</label>
            <input type="password" id="ctiAdminNewPwd" required minlength="4" class="form-input-cti bg-transparent" placeholder="Enter new password" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Confirm New Password</label>
            <input type="password" id="ctiAdminConfirmPwd" required minlength="4" class="form-input-cti bg-transparent" placeholder="Confirm new password" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="submit" id="ctiAdminForcePwdSubmit" class="px-5 py-2.5 text-sm font-semibold rounded-lg bg-brand-500 text-white hover:bg-brand-600 transition-colors">Update Password</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);

    const form = document.getElementById('ctiAdminForcePwdForm');
    const errBox = document.getElementById('ctiAdminForcePwdErr');
    const submitBtn = document.getElementById('ctiAdminForcePwdSubmit');
    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        errBox.classList.add('hidden');
        const newPassword = document.getElementById('ctiAdminNewPwd').value;
        const confirmPassword = document.getElementById('ctiAdminConfirmPwd').value;
        if (newPassword !== confirmPassword) {
            errBox.textContent = 'Passwords do not match.';
            errBox.classList.remove('hidden');
            return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = 'Updating...';
        try {
            const res = await fetch('/admin/api/change_password.php', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newPassword, confirmPassword })
            });
            const json = await res.json();
            if (!json.success) {
                errBox.textContent = json.message || 'Failed to update password.';
                errBox.classList.remove('hidden');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Update Password';
                return;
            }
            if (localStorage.getItem('ctiRememberMe') === '1') {
                try {
                    const bytes = new TextEncoder().encode(newPassword);
                    let bin = '';
                    bytes.forEach(b => { bin += String.fromCharCode(b); });
                    localStorage.setItem('ctiRememberedCred', btoa(bin));
                } catch (e) {}
            }
            overlay.remove();
        } catch (err) {
            errBox.textContent = 'Network error while updating password.';
            errBox.classList.remove('hidden');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Update Password';
        }
    });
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

            const username = data.username || '';
            const role = data.role;

            const nameParts = String(username).trim().split(/\s+/).filter(Boolean);
            let avatarInitials = 'U';
            if (nameParts.length === 1) {
                avatarInitials = nameParts[0].charAt(0).toUpperCase();
            } else if (nameParts.length > 1) {
                avatarInitials = (nameParts[0].charAt(0) + nameParts[nameParts.length - 1].charAt(0)).toUpperCase();
            }

            const hU = document.getElementById('headerUsername'), 
                  hAvatar = document.getElementById('headerUserAvatar'),
                  dU = document.getElementById('dropdownUsername'), 
                  dR = document.getElementById('dropdownRole');
            if(hU) hU.innerText = username; 
            if(hAvatar) hAvatar.innerText = avatarInitials;
            if(dU) dU.innerText = username; 
            if(dR) dR.innerText = role;

            if (role !== 'Administrator') {
                const userTab = document.getElementById('userManagementTabBtn');
                const masterTab = document.getElementById('masterDataTabBtn');
                if (userTab) userTab.style.display = 'none';
                if (masterTab) masterTab.style.display = 'none';
            }

            if (data.mustChangePassword && typeof window.showAdminForceChangePassModal === 'function') {
                window.showAdminForceChangePassModal(username);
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
        const m = document.getElementById(id);
        if (!m) { resolve(''); return; }
        m.classList.remove('hidden');
        setTimeout(() => { m.classList.remove('opacity-0'); m.children[0].classList.remove('scale-95'); }, 10);
        if (m.dataset.manualClose === 'true') {
            resolve('opened');
            return;
        }
        const close = (action) => {
            m.classList.add('opacity-0'); m.children[0].classList.add('scale-95');
            setTimeout(() => { m.classList.add('hidden'); resolve(action); }, 300);
        };
        m.querySelectorAll('button').forEach(btn => btn.addEventListener('click', function handler() { close(this.id); this.removeEventListener('click', handler); }));
    });
};

window.closeModal = function(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add('opacity-0');
    if (m.children[0]) m.children[0].classList.add('scale-95');
    setTimeout(() => { m.classList.add('hidden'); }, 300);
};

window.showFeedbackModal = function({ status = 'success', title = 'Notice', subtitle = '', message = '', reasons = [], tip = '' }) {
    const modalEl = document.getElementById('importResultModal');
    if (!modalEl) {
        const extra = reasons && reasons.length ? '\n\n' + reasons.join('\n') : '';
        const tipTxt = tip ? '\n\nTip: ' + tip : '';
        alert(`${title}\n${message}${extra}${tipTxt}`);
        return;
    }

    const iconEl = document.getElementById('importResultIcon');
    const titleEl = document.getElementById('importResultTitle');
    const subEl = document.getElementById('importResultSubtitle');
    const msgEl = document.getElementById('importResultMessage');
    const boxEl = document.getElementById('importResultDetailsBox');
    const listEl = document.getElementById('importResultDetailsList');
    const tipEl = document.getElementById('importResultTip');

    if (titleEl) titleEl.textContent = title || 'Notice';
    if (subEl) subEl.textContent = subtitle || '';
    if (msgEl) msgEl.textContent = message || '';

    if (iconEl) {
        if (status === 'success') {
            iconEl.className = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-600 dark:bg-green-500/20 dark:text-green-400';
            iconEl.innerHTML = '<svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>';
        } else if (status === 'warning') {
            iconEl.className = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400';
            iconEl.innerHTML = '<svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A2 2 0 004.5 20h15a2 2 0 001.71-3.14l-7.5-13a2 2 0 00-3.42 0z"/></svg>';
        } else {
            iconEl.className = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-400';
            iconEl.innerHTML = '<svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>';
        }
    }

    if (boxEl && listEl) {
        if (Array.isArray(reasons) && reasons.length > 0) {
            listEl.innerHTML = reasons.map(r => {
                const esc = String(r).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                return `<li>${esc}</li>`;
            }).join('');
            boxEl.classList.remove('hidden');
        } else {
            listEl.innerHTML = '';
            boxEl.classList.add('hidden');
        }
    }

    if (tipEl) {
        if (tip) {
            tipEl.textContent = tip;
            tipEl.classList.remove('hidden');
        } else {
            tipEl.textContent = '';
            tipEl.classList.add('hidden');
        }
    }

    window.showModal('importResultModal');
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
// 2+. FEATURE MODULES (MODULARIZED FOR <500KB)
// ==========================================
import "./components/cti-shared-helpers";
import "./components/dashboard-analytics";
import "./components/form-entry";
import "./components/data-tables";
import "./components/documents-do-pl";
import "./components/status-update";
import "./components/po-report";
