import Chart from "chart.js/auto";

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

            // Monthly Sales Chart (Current Year, Invoices status Invoiced/Paid only)
            const salesYear = data.sales_year || new Date().getFullYear();
            const monthlySalesArr = Array.isArray(data.monthly_sales) && data.monthly_sales.length === 12
                ? data.monthly_sales.map(v => Math.round(parseFloat(v || 0)))
                : Array(12).fill(0);

            const salesSubEl = document.getElementById('monthlySalesSubtitle');
            if (salesSubEl) salesSubEl.textContent = `Monthly sales value from Invoiced & Paid invoices (${salesYear}).`;

            const salesMonthFilterEl = document.getElementById('filter-monthly-sales-month');
            const salesSummaryValEl = document.getElementById('monthlySalesSummaryVal');
            const shortMonthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const fullMonthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

            const formatCompactIdr = (val) => {
                const n = Number(val || 0);
                if (n >= 1e9) return 'Rp ' + (n / 1e9).toFixed(1).replace('.', ',') + 'B';
                if (n >= 1e6) return 'Rp ' + (n / 1e6).toFixed(0) + 'M';
                if (n >= 1e3) return 'Rp ' + (n / 1e3).toFixed(0) + 'K';
                return 'Rp ' + n;
            };

            const renderMonthlySalesChart = () => {
                const canvasEl = document.getElementById('monthlySalesCanvas');
                if (!canvasEl) return;
                const selMonth = salesMonthFilterEl ? salesMonthFilterEl.value : 'all';

                let categories = shortMonthNames;
                let seriesData = monthlySalesArr;
                let summaryLabel = `${salesYear} Total: `;
                let summaryAmount = monthlySalesArr.reduce((acc, v) => acc + v, 0);

                if (selMonth !== 'all') {
                    const idx = parseInt(selMonth, 10) - 1;
                    if (idx >= 0 && idx < 12) {
                        categories = [`${fullMonthNames[idx]} ${salesYear}`];
                        seriesData = [monthlySalesArr[idx] || 0];
                        summaryLabel = `${fullMonthNames[idx]} ${salesYear}: `;
                        summaryAmount = monthlySalesArr[idx] || 0;
                    }
                }
                if (salesSummaryValEl) {
                    salesSummaryValEl.textContent = summaryLabel + formatMoney(summaryAmount);
                }

                const maxVal = Math.max(0, ...seriesData);

                if (window.monthlySalesChartInstance) {
                    try { window.monthlySalesChartInstance.destroy(); } catch (e) {}
                    window.monthlySalesChartInstance = null;
                }

                window.monthlySalesChartInstance = new Chart(canvasEl.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: categories,
                        datasets: [{
                            label: 'Sales',
                            data: seriesData,
                            backgroundColor: '#465fff',
                            borderRadius: 6,
                            maxBarThickness: selMonth === 'all' ? 36 : 64
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: {
                                display: true,
                                position: 'top',
                                align: 'start',
                                labels: { color: '#6B7280', boxWidth: 12, font: { weight: '600' } }
                            },
                            tooltip: {
                                callbacks: {
                                    label: (ctx) => ` Sales: ${formatMoney(ctx.parsed.y || 0)}`
                                }
                            }
                        },
                        scales: {
                            x: {
                                grid: { display: false },
                                ticks: { color: '#6B7280', font: { size: 12 } }
                            },
                            y: {
                                beginAtZero: true,
                                suggestedMax: maxVal > 0 ? undefined : 1000000,
                                grid: { color: 'rgba(156, 163, 175, 0.2)' },
                                ticks: {
                                    color: '#6B7280',
                                    font: { size: 12 },
                                    callback: (val) => formatCompactIdr(val)
                                }
                            }
                        }
                    }
                });
            };
            window.renderMonthlySalesChart = renderMonthlySalesChart;
            renderMonthlySalesChart();
            salesMonthFilterEl?.addEventListener('change', renderMonthlySalesChart);

            // Real & Forecasting Ending Balance Breakdown
            if (data.ending_balance) {
                window.renderEndingBalanceSuite(data.ending_balance, { prefix: '', editable: false });
            }

            const recentList = Array.isArray(data.recent) ? data.recent : [];
            const tbody = document.getElementById('recent-transactions-tbody');
            if (tbody) {
                if (recentList.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="5" class="px-4 sm:px-5 py-8 text-left sm:text-center whitespace-normal text-gray-500">No transactions recorded yet. Go to Data Entry to create one.</td></tr>`;
                } else {
                    tbody.innerHTML = recentList.map(item => {
                        let statusClass = 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
                        if (['Approved', 'Paid', 'Completed', 'Confirmed', 'Received'].includes(item.status)) statusClass = 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400';
                        else if (['Pending Approval', 'Partial', 'Changed', 'Shipped'].includes(item.status)) statusClass = 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-400';
                        else if (['Overdue', 'Unpaid', 'Failed', 'Rejected', 'Canceled'].includes(item.status)) statusClass = 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';

                        return `<tr class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/20">
                            <td class="px-3 sm:px-5 py-3.5 font-semibold text-gray-800 dark:text-white/90 whitespace-nowrap">${item.type}</td>
                            <td class="px-3 sm:px-5 py-3.5 whitespace-nowrap">${item.docNum || '-'}</td>
                            <td class="px-3 sm:px-5 py-3.5 whitespace-nowrap">${item.date ? item.date.split('T')[0] : '-'}</td>
                            <td class="px-3 sm:px-5 py-3.5 whitespace-nowrap"><span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass}">${item.status}</span></td>
                            <td class="px-3 sm:px-5 py-3.5 text-right font-bold text-gray-800 dark:text-white/90 whitespace-nowrap">${formatMoney(item.amount)}</td>
                        </tr>`;
                    }).join('');
                }
            }

            const buildDueDateBadge = (daysRem, dateStr, upcomingLabel = 'Due') => {
                if (!dateStr || daysRem === null || daysRem === undefined) return '';
                const dRem = parseInt(daysRem, 10);
                if (isNaN(dRem)) return '';
                if (dRem < 0) {
                    return `<span class="mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400">Overdue ${Math.abs(dRem)}d (${dateStr})</span>`;
                }
                if (dRem === 0) {
                    return `<span class="mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Due Today (${dateStr})</span>`;
                }
                const cls = dRem <= 3
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                    : 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300';
                return `<span class="mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}">${upcomingLabel} in ${dRem}d (${dateStr})</span>`;
            };

            const formatDiffLabel = (days, unitPos = 'late', unitNeg = 'earlier') => {
                if (days === null || days === undefined || isNaN(days)) return '';
                const d = parseInt(days, 10);
                if (d === 0) return '0d (Exact Match)';
                if (d > 0) return `+${d}d (${unitPos})`;
                return `${d}d (${unitNeg})`;
            };

            // Weekly & Monthly Purchasing Overview
            const purPeriodData = data.purchasing_period || {};
            const setPeriodKpi = (prefix, obj = {}) => {
                const cntEl = document.getElementById(`pur-kpi-${prefix}-cnt`);
                const valEl = document.getElementById(`pur-kpi-${prefix}-val`);
                const paidEl = document.getElementById(`pur-kpi-${prefix}-paid`);
                if (cntEl) cntEl.textContent = `${obj.count || 0} items`;
                if (valEl) valEl.textContent = formatMoney(obj.purchase_value || 0);
                if (paidEl) paidEl.textContent = formatMoney(obj.paid_amount || 0);
            };
            setPeriodKpi('tw', purPeriodData.this_week);
            setPeriodKpi('lw', purPeriodData.last_week);
            setPeriodKpi('tm', purPeriodData.this_month);
            setPeriodKpi('lm', purPeriodData.last_month);
            const purCardTmEl = document.getElementById('pur-card-tm-val');
            if (purCardTmEl) {
                const tmObj = purPeriodData.this_month || {};
                purCardTmEl.textContent = formatMoney(tmObj.purchase_value || 0);
            }

            window.currentPurPeriodMode = window.currentPurPeriodMode || 'weekly';
            const renderPurchasingPeriodTable = (mode) => {
                const tbodyPeriod = document.getElementById('purchasing-period-tbody');
                if (!tbodyPeriod) return;
                const rows = Array.isArray(purPeriodData[mode]) ? purPeriodData[mode] : [];
                if (rows.length === 0) {
                    tbodyPeriod.innerHTML = `<tr><td colspan="8" class="px-3 py-6 text-center whitespace-normal text-gray-500">No ${mode} purchasing data available (ensure Payment Date is set).</td></tr>`;
                    return;
                }
                const escPeriod = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                tbodyPeriod.innerHTML = rows.map(r => {
                    const poPair = [r.poNumber || '-', r.orderItem || ''].filter(Boolean).join(' - ');
                    const totPr = parseFloat(r.totalPrice || r.purchasePrice || 0) || 0;
                    const paidAmt = parseFloat(r.paymentSettled !== undefined ? r.paymentSettled : (r.paymentAmount || 0)) || 0;
                    const totNeed = parseFloat(r.totalCogs || (totPr + (parseFloat(r.totalFee || 0) || 0))) || 0;
                    const remDue = Math.max(0, r.remainingDue !== undefined ? (parseFloat(r.remainingDue || 0) || 0) : (totNeed - paidAmt));
                    return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/20 align-top">
                        <td class="px-2.5 py-2.5 font-medium text-gray-800 dark:text-white/90 whitespace-nowrap">${escPeriod(r.paymentDate || '-')}</td>
                        <td class="px-2.5 py-2.5 font-bold text-gray-800 dark:text-white/90 whitespace-nowrap">${escPeriod(poPair)}</td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">${escPeriod(r.materialNumber || '-')}</td>
                        <td class="px-2.5 py-2.5 max-w-[200px] whitespace-normal break-words leading-snug text-gray-700 dark:text-gray-300">${escPeriod(r.description || '-')}</td>
                        <td class="px-3 py-2.5 text-right font-normal text-gray-800 dark:text-gray-200 whitespace-nowrap">${formatMoney(totPr)}</td>
                        <td class="px-3 py-2.5 text-right font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">${formatMoney(paidAmt)}</td>
                        <td class="px-3 py-2.5 text-right text-gray-700 dark:text-gray-300 whitespace-nowrap">${formatMoney(r.totalFee || 0)}</td>
                        <td class="px-3 py-2.5 text-right font-bold text-red-600 dark:text-red-400 whitespace-nowrap">${formatMoney(remDue)}</td>
                    </tr>`;
                }).join('');
            };

            window.setPurchasingPeriodMode = function(mode) {
                window.currentPurPeriodMode = mode === 'monthly' ? 'monthly' : 'weekly';
                const btnW = document.getElementById('btnPurPeriodWeekly');
                const btnM = document.getElementById('btnPurPeriodMonthly');
                const activeCls = 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-brand-500 text-white transition-colors';
                const idleCls = 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors';
                if (btnW) btnW.className = window.currentPurPeriodMode === 'weekly' ? activeCls : idleCls;
                if (btnM) btnM.className = window.currentPurPeriodMode === 'monthly' ? activeCls : idleCls;
                renderPurchasingPeriodTable(window.currentPurPeriodMode);
            };
            window.setPurchasingPeriodMode(window.currentPurPeriodMode);

            // Shared Monitor Filter Helper
            const matchesTimeFilter = (filterVal, daysRemRaw, opts = {}) => {
                if (!filterVal || filterVal === 'all') return true;
                const dRem = (daysRemRaw !== null && daysRemRaw !== undefined && !isNaN(parseInt(daysRemRaw, 10))) ? parseInt(daysRemRaw, 10) : null;
                if (filterVal === 'overdue') return dRem !== null && dRem < 0;
                if (filterVal === 'ago_31') return dRem !== null && dRem < 0 && dRem >= -31;
                if (filterVal === 'ago_90') return dRem !== null && dRem < 0 && dRem >= -90;
                if (filterVal === 'ago_365') return dRem !== null && dRem < 0 && dRem >= -365;
                if (filterVal === 'due_3') return dRem !== null && (opts.includeOverdueOnDefault === 'due_3' ? dRem <= 3 : (dRem >= 0 && dRem <= 3));
                if (filterVal === 'due_7') return dRem !== null && (opts.includeOverdueOnDefault === 'due_7' ? dRem <= 7 : (dRem >= 0 && dRem <= 7));
                if (filterVal === 'due_30') return dRem !== null && dRem >= 0 && dRem <= 30;
                if (filterVal === 'due_month') {
                    if (dRem !== null && dRem < 0) return true;
                    if (!opts.dateStr) return false;
                    const now = new Date();
                    const ymNow = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                    return String(opts.dateStr).startsWith(ymNow);
                }
                if (filterVal === 'delayed') return !!opts.isDelayed;
                if (filterVal === 'ontime') return !!opts.isOnTime;
                if (filterVal === 'no_plan') return !!opts.isNoPlan;
                return true;
            };

            // Purchasing Payment Monitor
            const purSummary = data.purchasing_summary || {};
            const dueSoonEl = document.getElementById('badge-pur-due-soon');
            const overdueEl = document.getElementById('badge-pur-overdue');
            if (dueSoonEl) dueSoonEl.textContent = `Due ≤ 3 Days: ${purSummary.due_soon || 0}`;
            if (overdueEl) overdueEl.textContent = `Overdue: ${purSummary.overdue || 0}`;

            const purFilterEl = document.getElementById('filter-pur-payment');
            const renderPurchasingPaymentMonitor = () => {
                const purTbody = document.getElementById('purchasing-alerts-tbody');
                if (!purTbody) return;
                const filterVal = purFilterEl ? purFilterEl.value : 'due_3';
                const allAlerts = Array.isArray(data.purchasing_alerts) ? data.purchasing_alerts : [];
                const alerts = allAlerts.filter(a => matchesTimeFilter(filterVal, a.daysRemaining, { includeOverdueOnDefault: 'due_3' }));

                if (alerts.length === 0) {
                    purTbody.innerHTML = `<tr><td colspan="12" class="px-4 py-6 text-left sm:text-center whitespace-normal text-gray-500">No purchasing payment records match this filter.</td></tr>`;
                    return;
                }
                purTbody.innerHTML = alerts.map(a => {
                    const schedBadge = buildDueDateBadge(a.daysRemaining, a.dateFinished, 'Due');
                    const unitPr = parseFloat(a.purchasePrice || 0) || 0;
                    const totalPr = (parseFloat(a.totalPrice || 0) > 0) ? parseFloat(a.totalPrice) : unitPr;
                    const totFee = parseFloat(a.totalFee || 0) || 0;
                    const needPay = (parseFloat(a.totalCogs || 0) > 0) ? parseFloat(a.totalCogs) : totalPr;
                    const paid = parseFloat(a.paymentAmount || 0) || 0;
                    const rem = Math.max(0, a.remainingBalance !== undefined ? parseFloat(a.remainingBalance || 0) : (needPay - paid));

                    return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/20 align-top">
                        <td class="px-2.5 py-2.5 font-bold text-gray-800 dark:text-white/90 whitespace-nowrap">${a.poNumber || '-'}</td>
                        <td class="px-2 py-2.5 whitespace-nowrap">${a.orderItem || '-'}</td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">
                          <div class="font-medium text-gray-800 dark:text-gray-200">${a.dateFinished || '-'}</div>
                          ${schedBadge}
                        </td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">${a.materialNumber || '-'}</td>
                        <td class="px-2.5 py-2.5 font-normal text-gray-700 dark:text-gray-300 whitespace-nowrap">${a.partNumber || '-'}</td>
                        <td class="px-2.5 py-2.5 max-w-[200px] whitespace-normal break-words leading-snug font-medium text-gray-700 dark:text-gray-300">${a.description || '-'}</td>
                        <td class="px-2.5 py-2.5 text-right text-gray-700 dark:text-gray-300 whitespace-nowrap">${formatMoney(unitPr)}</td>
                        <td class="px-2.5 py-2.5 text-right font-normal text-gray-800 dark:text-gray-200 whitespace-nowrap">${formatMoney(totalPr)}</td>
                        <td class="px-2.5 py-2.5 text-right font-normal text-gray-700 dark:text-gray-300 whitespace-nowrap">${formatMoney(totFee)}</td>
                        <td class="px-2.5 py-2.5 text-right font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">${formatMoney(paid)}</td>
                        <td class="px-2.5 py-2.5 text-right font-normal text-gray-900 dark:text-white whitespace-nowrap">${formatMoney(needPay)}</td>
                        <td class="px-2.5 py-2.5 text-right font-bold text-red-600 dark:text-red-400 whitespace-nowrap">${formatMoney(rem)}</td>
                    </tr>`;
                }).join('');
            };
            renderPurchasingPaymentMonitor();
            purFilterEl?.addEventListener('change', renderPurchasingPaymentMonitor);

            // Purchasing Delivery Monitor
            const delSummary = data.delivery_summary || {};
            const delDue7dEl = document.getElementById('badge-del-due-7d');
            const delOverdueEl = document.getElementById('badge-del-overdue');
            if (delDue7dEl) delDue7dEl.textContent = `Due ≤ 7 Days: ${delSummary.due_7d || 0}`;
            if (delOverdueEl) delOverdueEl.textContent = `Overdue: ${delSummary.overdue || 0}`;

            const delFilterEl = document.getElementById('filter-del-monitor');
            const renderDeliveryMonitor = () => {
                const delTbody = document.getElementById('delivery-alerts-tbody');
                if (!delTbody) return;
                const filterVal = delFilterEl ? delFilterEl.value : 'due_7';
                const allDel = Array.isArray(data.delivery_alerts) ? data.delivery_alerts : [];
                const delAlerts = allDel.filter(d => matchesTimeFilter(filterVal, d.daysRemaining, { includeOverdueOnDefault: 'due_7' }));

                if (delAlerts.length === 0) {
                    delTbody.innerHTML = `<tr><td colspan="9" class="px-4 py-6 text-left sm:text-center whitespace-normal text-gray-500">No undelivered purchasing orders match this filter.</td></tr>`;
                    return;
                }
                delTbody.innerHTML = delAlerts.map(d => {
                    const schedBadge = buildDueDateBadge(d.daysRemaining, d.dateFinished, 'Deliver');
                    const dRem = parseInt(d.daysRemaining, 10);
                    let delBadge = `<span class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">Pending Delivery</span>`;
                    if (!isNaN(dRem) && dRem < 0) {
                        delBadge = `<span class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400">Overdue Delivery</span>`;
                    } else if (dRem === 0) {
                        delBadge = `<span class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Deliver Today</span>`;
                    }
                    return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/20 align-top">
                        <td class="px-2.5 py-2.5 font-bold text-gray-800 dark:text-white/90 whitespace-nowrap">${d.poNumber || '-'}</td>
                        <td class="px-2 py-2.5 whitespace-nowrap">${d.orderItem || '-'}</td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">
                          <div class="font-medium text-gray-800 dark:text-gray-200">${d.dateFinished || '-'}</div>
                          ${schedBadge}
                        </td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">${d.materialNumber || '-'}</td>
                        <td class="px-2.5 py-2.5 font-normal text-gray-700 dark:text-gray-300 whitespace-nowrap">${d.partNumber || '-'}</td>
                        <td class="px-2.5 py-2.5 whitespace-normal break-words leading-snug font-medium text-gray-700 dark:text-gray-300">${d.description || '-'}</td>
                        <td class="px-2 py-2.5 text-center font-semibold whitespace-nowrap">${d.qty || '-'} ${d.uot || ''}</td>
                        <td class="px-2.5 py-2.5 whitespace-normal break-words">
                          <div class="font-medium text-gray-800 dark:text-gray-200">${d.manufacture || '-'}</div>
                          <div class="text-[11px] text-gray-500">${d.deliveredTo ? 'To: ' + d.deliveredTo : ''}</div>
                        </td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">${delBadge}</td>
                    </tr>`;
                }).join('');
            };
            renderDeliveryMonitor();
            delFilterEl?.addEventListener('change', renderDeliveryMonitor);

            // ARIBA Lead Time Monitoring
            const aribaSum = data.ariba_summary || {};
            const elAribaTot = document.getElementById('badge-ariba-total');
            const elAribaOk = document.getElementById('badge-ariba-ontime');
            const elAribaLate = document.getElementById('badge-ariba-late');
            const elAribaNoPlan = document.getElementById('badge-ariba-noplan');
            if (elAribaTot) elAribaTot.textContent = `Tracked: ${aribaSum.total || 0}`;
            if (elAribaOk) elAribaOk.textContent = `On Time / Track: ${aribaSum.on_time || 0}`;
            if (elAribaLate) elAribaLate.textContent = `Delayed / At Risk: ${aribaSum.delayed || 0}`;
            if (elAribaNoPlan) elAribaNoPlan.textContent = `No Plan Yet: ${aribaSum.no_plan || 0}`;

            const aribaFilterEl = document.getElementById('filter-ariba-monitor');
            const renderAribaMonitor = () => {
                const aribaTbody = document.getElementById('ariba-comparison-tbody');
                if (!aribaTbody) return;
                const filterVal = aribaFilterEl ? aribaFilterEl.value : 'all';
                const allAriba = Array.isArray(data.ariba_comparisons) ? data.ariba_comparisons : [];

                const aribaRows = allAriba.filter(row => {
                    const hasPlan = !!row.dateFinished;
                    const hasActual = !!row.actualFinished;
                    const pVsA = hasPlan && row.planVsAribaDays !== null ? parseInt(row.planVsAribaDays, 10) : null;
                    const aVsP = hasPlan && hasActual && row.actualVsPlanDays !== null ? parseInt(row.actualVsPlanDays, 10) : null;
                    const aVsA = hasActual && row.actualVsAribaDays !== null ? parseInt(row.actualVsAribaDays, 10) : null;
                    const remAriba = row.aribaRemainingDays !== null ? parseInt(row.aribaRemainingDays, 10) : null;

                    const isNoPlan = !hasPlan && !hasActual;
                    const isDelayed = !isNoPlan && (
                        (aVsP !== null && aVsP > 0) ||
                        (aVsA !== null && aVsA > 0) ||
                        (pVsA !== null && pVsA > 0) ||
                        (!hasActual && remAriba !== null && remAriba < 0)
                    );
                    const isOnTime = !isNoPlan && !isDelayed;

                    return matchesTimeFilter(filterVal, remAriba, { isDelayed, isOnTime, isNoPlan });
                });

                if (aribaRows.length === 0) {
                    aribaTbody.innerHTML = `<tr><td colspan="8" class="px-4 sm:px-5 py-6 text-left sm:text-center whitespace-normal text-gray-500">No ARIBA Lead Time records match this filter.</td></tr>`;
                    return;
                }
                aribaTbody.innerHTML = aribaRows.map(row => {
                    const hasPlan = !!row.dateFinished;
                    const hasActual = !!row.actualFinished;
                    const pVsA = hasPlan && row.planVsAribaDays !== null ? parseInt(row.planVsAribaDays, 10) : null;
                    const aVsP = hasPlan && hasActual && row.actualVsPlanDays !== null ? parseInt(row.actualVsPlanDays, 10) : null;
                    const aVsA = hasActual && row.actualVsAribaDays !== null ? parseInt(row.actualVsAribaDays, 10) : null;
                    const remAriba = row.aribaRemainingDays !== null ? parseInt(row.aribaRemainingDays, 10) : null;

                    let pillText = 'On Track';
                    let pillCls = 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400';

                    if (!hasPlan && !hasActual) {
                        if (remAriba !== null && remAriba < 0) {
                            pillText = `Overdue vs ARIBA (${Math.abs(remAriba)}d)`;
                            pillCls = 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';
                        } else {
                            pillText = 'No Purchasing Plan Yet';
                            pillCls = 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300';
                        }
                    } else if (hasActual) {
                        if ((aVsP !== null && aVsP > 0) || (aVsA !== null && aVsA > 0)) {
                            pillText = 'Completed Late';
                            pillCls = 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';
                        } else {
                            pillText = 'Completed On Time';
                            pillCls = 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-400';
                        }
                    } else {
                        if (remAriba !== null && remAriba < 0) {
                            pillText = `Overdue vs ARIBA (${Math.abs(remAriba)}d)`;
                            pillCls = 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';
                        } else if (pVsA !== null && pVsA > 0) {
                            pillText = `Schedule Risk (+${pVsA}d vs ARIBA)`;
                            pillCls = 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400';
                        } else {
                            pillText = 'On Schedule';
                            pillCls = 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300';
                        }
                    }

                    const lines = [];
                    if (hasPlan && pVsA !== null) {
                        lines.push(`Plan vs ARIBA: <strong class="${pVsA > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}">${formatDiffLabel(pVsA, 'after ARIBA', 'earlier')}</strong>`);
                    } else {
                        lines.push(`Plan vs ARIBA: <span class="text-gray-400">No Date Finished yet</span>`);
                    }

                    if (hasActual && hasPlan && aVsP !== null) {
                        lines.push(`Actual vs Date Finished: <strong class="${aVsP > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}">${formatDiffLabel(aVsP, 'late', 'early')}</strong>`);
                    } else if (hasActual && aVsA !== null) {
                        lines.push(`Actual vs ARIBA: <strong class="${aVsA > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}">${formatDiffLabel(aVsA, 'after ARIBA', 'early')}</strong>`);
                    } else if (remAriba !== null) {
                        const remLabel = remAriba < 0 ? `Overdue ${Math.abs(remAriba)}d vs ARIBA` : (remAriba === 0 ? 'Due Today vs ARIBA' : `${remAriba}d left to ARIBA Date`);
                        lines.push(`Delivery: <span class="${remAriba <= 0 ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-gray-600 dark:text-gray-300'}">${remLabel}</span>`);
                    }

                    return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/20 align-top">
                        <td class="px-2.5 py-2.5 font-bold text-gray-800 dark:text-white/90 whitespace-nowrap">${row.poNumber || '-'}</td>
                        <td class="px-2 py-2.5 whitespace-nowrap">${row.poItemNumber || '-'}</td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">${row.materialNumber || '-'}</td>
                        <td class="px-2.5 py-2.5 font-semibold text-gray-800 dark:text-gray-200 whitespace-nowrap">${row.partNumber || '-'}</td>
                        <td class="px-2.5 py-2.5 font-semibold text-brand-600 dark:text-brand-400 whitespace-nowrap">${row.confirmedDateAriba || '-'}</td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">${row.dateFinished || '<span class="text-gray-400">-</span>'}</td>
                        <td class="px-2.5 py-2.5 whitespace-nowrap">${row.actualFinished || '<span class="text-amber-600 dark:text-amber-400 text-[11px] font-medium">Pending</span>'}</td>
                        <td class="px-2.5 py-2.5 whitespace-normal">
                          <span class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${pillCls}">${pillText}</span>
                          <div class="text-[11px] text-gray-600 dark:text-gray-300 mt-1 space-y-0.5">${lines.map(l => `<div>${l}</div>`).join('')}</div>
                        </td>
                    </tr>`;
                }).join('');
            };
            renderAribaMonitor();
            aribaFilterEl?.addEventListener('change', renderAribaMonitor);

            // Investor Aging
            const invSummary = data.investor_summary || {};
            const invOverEl = document.getElementById('badge-inv-overdue');
            const invMonthEl = document.getElementById('badge-inv-month');
            if (invOverEl) invOverEl.textContent = `Overdue: ${invSummary.overdue || 0}`;
            if (invMonthEl) invMonthEl.textContent = `Due This Month: ${invSummary.due_this_month || 0}`;

            const invFilterEl = document.getElementById('filter-inv-aging');
            const renderInvestorAging = () => {
                const invAlertsTbody = document.getElementById('investor-alerts-tbody');
                if (!invAlertsTbody) return;
                const filterVal = invFilterEl ? invFilterEl.value : 'due_month';
                const allInv = Array.isArray(data.investor_alerts) ? data.investor_alerts : [];
                const invAlerts = allInv.filter(inv => matchesTimeFilter(filterVal, inv.daysRemaining, { dateStr: inv.tanggalPelunasan }));

                if (invAlerts.length === 0) {
                    invAlertsTbody.innerHTML = `<tr><td colspan="5" class="px-4 sm:px-5 py-6 text-left sm:text-center whitespace-normal text-gray-500">No investor aging records match this filter.</td></tr>`;
                    return;
                }
                invAlertsTbody.innerHTML = invAlerts.map(inv => {
                    const dRem = parseInt(inv.daysRemaining, 10);
                    let badgeHtml = `<span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Due in ${dRem}d</span>`;
                    if (!isNaN(dRem) && dRem < 0) {
                        badgeHtml = `<span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400">Overdue ${Math.abs(dRem)}d</span>`;
                    } else if (dRem === 0) {
                        badgeHtml = `<span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400">Due Today</span>`;
                    }
                    const statText = inv.statusPengembalian || 'Belum Lunas';
                    return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/20">
                        <td class="px-4 sm:px-5 py-3.5 font-bold text-gray-800 dark:text-white/90 whitespace-nowrap">${inv.namaInvestor || '-'}</td>
                        <td class="px-4 sm:px-5 py-3.5 whitespace-nowrap">${inv.noSahamRegister || '-'}</td>
                        <td class="px-4 sm:px-5 py-3.5 whitespace-nowrap">${inv.tanggalPelunasan || '-'} <div class="mt-1">${badgeHtml}</div></td>
                        <td class="px-4 sm:px-5 py-3.5 whitespace-nowrap"><span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300">${statText}</span></td>
                        <td class="px-4 sm:px-5 py-3.5 text-right font-bold text-gray-800 dark:text-white/90 whitespace-nowrap">${formatMoney(inv.total)}</td>
                    </tr>`;
                }).join('');
            };
            renderInvestorAging();
            invFilterEl?.addEventListener('change', renderInvestorAging);

            // Investor Dashboard -> Purchasing Fee Summary (Redesigned KPIs + Grouped Table)
            const purFeesTbody = document.getElementById('purchasing-fees-tbody');
            if (purFeesTbody) {
                const feeRows = Array.isArray(data.purchasing_fees) ? data.purchasing_fees : [];
                let grandAll = 0, u1Sum = 0, u1Paid = 0, u1Pend = 0, u2Sum = 0, u2Paid = 0, u2Pend = 0, packSum = 0, delivSum = 0, meetSum = 0;
                feeRows.forEach(f => {
                    const u1 = parseFloat(f.totalFeeUser1 || 0) || 0;
                    const u2 = parseFloat(f.totalFeeUser2 || 0) || 0;
                    const pk = parseFloat(f.packingFee || 0) || 0;
                    const dl = parseFloat(f.deliveryFee || 0) || 0;
                    const mt = parseFloat(f.officialMeetingFee || 0) || 0;
                    const tot = parseFloat(f.totalFee || 0) || 0;
                    grandAll += tot;
                    u1Sum += u1;
                    if (u1 > 0) { if (f.paymentFeeDate) u1Paid++; else u1Pend++; }
                    u2Sum += u2;
                    if (u2 > 0) { if (f.dateFeePaymentUser2) u2Paid++; else u2Pend++; }
                    packSum += pk;
                    delivSum += dl;
                    meetSum += mt;
                });

                const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
                setTxt('fee-sum-all', formatMoney(grandAll));
                setTxt('fee-sum-count', `${feeRows.length} PO item${feeRows.length === 1 ? '' : 's'} with fees`);
                setTxt('fee-sum-u1', formatMoney(u1Sum));
                setTxt('fee-sum-u1-status', `${u1Paid} dated · ${u1Pend} pending date`);
                setTxt('fee-sum-u2', formatMoney(u2Sum));
                setTxt('fee-sum-u2-status', `${u2Paid} dated · ${u2Pend} pending date`);
                setTxt('fee-sum-other', formatMoney(packSum + delivSum + meetSum));
                setTxt('fee-sum-other-sub', `Pack: ${formatMoney(packSum)} · Deliv: ${formatMoney(delivSum)} · Meet: ${formatMoney(meetSum)}`);

                const escFee = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                if (feeRows.length === 0) {
                    purFeesTbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-gray-500">No Purchasing Fee records found.</td></tr>`;
                } else {
                    purFeesTbody.innerHTML = feeRows.map(f => {
                        const u1Amt = parseFloat(f.totalFeeUser1 || 0) || 0;
                        const u2Amt = parseFloat(f.totalFeeUser2 || 0) || 0;
                        const pkAmt = parseFloat(f.packingFee || 0) || 0;
                        const dlAmt = parseFloat(f.deliveryFee || 0) || 0;
                        const mtAmt = parseFloat(f.officialMeetingFee || 0) || 0;
                        const u1Badge = u1Amt <= 0 ? '<span class="text-gray-400">No Fee</span>' : (f.paymentFeeDate ? `<span class="inline-flex rounded-full bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300 px-2 py-0.5 text-[10px] font-bold">Paid ${escFee(f.paymentFeeDate)}</span>` : '<span class="inline-flex rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold">Pending Date</span>');
                        const u2Badge = u2Amt <= 0 ? '<span class="text-gray-400">No Fee</span>' : (f.dateFeePaymentUser2 ? `<span class="inline-flex rounded-full bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300 px-2 py-0.5 text-[10px] font-bold">Paid ${escFee(f.dateFeePaymentUser2)}</span>` : '<span class="inline-flex rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold">Pending Date</span>');
                        return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/20 align-top">
                            <td class="px-4 py-3 whitespace-nowrap">
                              <div class="font-bold text-gray-900 dark:text-white">${escFee(f.poNumber || '-')}</div>
                              <div class="text-[11px] text-gray-500">Item ${escFee(f.orderItem || '-')}</div>
                            </td>
                            <td class="px-4 py-3 min-w-[200px]">
                              <div class="font-semibold text-gray-800 dark:text-gray-200 whitespace-normal break-words leading-snug">${escFee(f.description || '-')}</div>
                              <div class="text-[11px] text-gray-500 mt-0.5 whitespace-normal break-words">Mat: ${escFee(f.materialNumber || '-')}${f.partNumber ? ` · PN: ${escFee(f.partNumber)}` : ''}</div>
                            </td>
                            <td class="px-4 py-3 text-center whitespace-nowrap">
                              <div class="font-bold text-gray-800 dark:text-gray-200">${window.formatNum(f.qty || 0)}</div>
                              <div class="text-[10px] text-gray-400 uppercase">${escFee(f.uom || 'EA')}</div>
                            </td>
                            <td class="px-4 py-3 whitespace-nowrap space-y-1">
                              <div class="font-bold text-blue-600 dark:text-blue-400">${formatMoney(u1Amt)} <span class="text-[10px] font-normal text-gray-400">(${formatMoney(f.feePerEa || 0)}/u)</span></div>
                              <div class="text-[11px] text-gray-600 dark:text-gray-300">${f.paidFeeToUser1 ? `To: <span class="font-semibold">${escFee(f.paidFeeToUser1)}</span>` : '<span class="text-gray-400">Recipient not set</span>'}</div>
                              <div>${u1Badge}</div>
                            </td>
                            <td class="px-4 py-3 whitespace-nowrap space-y-1">
                              <div class="font-bold text-indigo-600 dark:text-indigo-400">${formatMoney(u2Amt)} <span class="text-[10px] font-normal text-gray-400">(${formatMoney(f.feePerUnitUser2 || 0)}/u)</span></div>
                              <div class="text-[11px] text-gray-600 dark:text-gray-300">${f.paidFeeToUser2 ? `To: <span class="font-semibold">${escFee(f.paidFeeToUser2)}</span>` : '<span class="text-gray-400">Recipient not set</span>'}</div>
                              <div>${u2Badge}</div>
                            </td>
                            <td class="px-4 py-3 whitespace-nowrap text-[11px] space-y-0.5">
                              <div>Pack: <strong class="text-gray-800 dark:text-gray-200">${formatMoney(pkAmt)}</strong>${f.packingFeeTo ? ` <span class="text-gray-400">(${escFee(f.packingFeeTo)})</span>` : ''}</div>
                              <div>Deliv: <strong class="text-gray-800 dark:text-gray-200">${formatMoney(dlAmt)}</strong>${f.deliveryFeeTo ? ` <span class="text-gray-400">(${escFee(f.deliveryFeeTo)})</span>` : ''}</div>
                              <div>Meet: <strong class="text-gray-800 dark:text-gray-200">${formatMoney(mtAmt)}</strong></div>
                            </td>
                            <td class="px-4 py-3 text-right whitespace-nowrap">
                              <div class="text-sm font-extrabold text-gray-900 dark:text-white">${formatMoney(f.totalFee || 0)}</div>
                            </td>
                        </tr>`;
                    }).join('');
                }
            }

            window.goToStatusUpdateCredit = function(cat) {
                window.location.href = `data-tables.html?tab=credit&category=${encodeURIComponent(cat || 'SCF')}`;
            };
            // Company Credit Status (Saldo Akhir Perusahaan)
            window.renderDashboardCredits = function(creditsObj) {
                if (!creditsObj) return;
                window.creditsSnapshotCache = creditsObj;
                window.dashboardCreditsCache = creditsObj;
                const totals = creditsObj.totals || { totalLimit: 0, usedBalance: 0, availableBalance: 0 };
                const elTotLim = document.getElementById('credit-total-limit');
                const elTotUsed = document.getElementById('credit-total-used');
                const elTotAvail = document.getElementById('credit-total-available');
                if (elTotLim) elTotLim.textContent = window.formatCreditMoney(totals.totalLimit);
                if (elTotUsed) elTotUsed.textContent = window.formatCreditMoney(totals.usedBalance);
                if (elTotAvail) elTotAvail.textContent = window.formatCreditMoney(totals.availableBalance);

                const cardsBox = document.getElementById('creditCategoryCards');
                if (cardsBox) cardsBox.innerHTML = window.renderCreditCardsHtml(creditsObj, 'window.goToStatusUpdateCredit', 'Update');
            };
            if (data.credits) window.renderDashboardCredits(data.credits);
        })
        .catch(err => console.error('Error fetching analytics:', err));

        window.initSharedCreditModal();
    });
}

