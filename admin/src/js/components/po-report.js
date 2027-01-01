import { ensureExcelJSLoaded } from "./cti-shared-helpers";

// ==========================================
// 9. REPORT PAGE (COGS & PROFIT PERFORMANCE PER PO-ITEM)
// ==========================================
if (document.getElementById('reportTableBody')) {
    document.addEventListener('DOMContentLoaded', () => {
        let reportRows = [];
        let activeModalRow = null;
        let modalRincianLines = [];

        const fmtMoney = (v) => {
            const n = parseFloat(v || 0) || 0;
            return (n < 0 ? '-Rp ' : 'Rp ') + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(Math.abs(n));
        };
        const escRep = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const makeRowKey = (r) => `${r.poNumber || ''}__${r.orderItem || ''}`;
        const pctOfRev = (val, rev) => rev > 0 ? `${((val / rev) * 100).toFixed(1)}%` : '0.0%';
        const getCtiLogoSrc = () => document.querySelector('img[alt="CTI Logo"]')?.src || 'src/images/logo/logo.png';

        const parseSavedNotesMeta = (notesStr) => {
            if (!notesStr) return null;
            try {
                const parsed = JSON.parse(notesStr);
                return (parsed && typeof parsed === 'object') ? parsed : null;
            } catch (e) {
                return null;
            }
        };

        const getFilteredRows = () => {
            const q = String(document.getElementById('reportSearchInput')?.value || '').trim().toLowerCase();
            if (!q) return reportRows;
            return reportRows.filter(r =>
                String(r.poNumber || '').toLowerCase().includes(q) ||
                String(r.orderItem || '').toLowerCase().includes(q) ||
                String(r.materialNumber || '').toLowerCase().includes(q) ||
                String(r.partNumber || '').toLowerCase().includes(q) ||
                String(r.description || '').toLowerCase().includes(q) ||
                String(r.customer || '').toLowerCase().includes(q)
            );
        };

        const renderStatusBadge = (status, marginPct) => {
            const mText = `${parseFloat(marginPct || 0).toFixed(1)}%`;
            if (status === 'Loss') {
                return `<span class="inline-flex items-center gap-1 rounded-full bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300 px-2.5 py-0.5 text-[11px] font-bold">Loss (${mText})</span>`;
            }
            if (status === 'Break-Even') {
                return `<span class="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 px-2.5 py-0.5 text-[11px] font-bold">Break-Even</span>`;
            }
            return `<span class="inline-flex items-center gap-1 rounded-full bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300 px-2.5 py-0.5 text-[11px] font-bold">Profit (${mText})</span>`;
        };

        const syncLauncherInputs = () => {
            const poDl = document.getElementById('reportPoDatalist');
            const itemDl = document.getElementById('reportItemDatalist');
            const selEl = document.getElementById('reportSinglePoSelect');
            if (poDl) {
                const uniqPos = [...new Set(reportRows.map(r => r.poNumber).filter(Boolean))];
                poDl.innerHTML = uniqPos.map(p => `<option value="${escRep(p)}"></option>`).join('');
            }
            if (itemDl) {
                const typedPo = String(document.getElementById('reportInputPo')?.value || '').trim().toLowerCase();
                const items = typedPo
                    ? reportRows.filter(r => String(r.poNumber || '').toLowerCase() === typedPo).map(r => r.orderItem).filter(Boolean)
                    : reportRows.map(r => r.orderItem).filter(Boolean);
                const uniqItems = [...new Set(items)];
                itemDl.innerHTML = uniqItems.map(it => `<option value="${escRep(it)}"></option>`).join('');
            }
            if (selEl) {
                if (!reportRows.length) {
                    selEl.innerHTML = '<option value="">No PO records available</option>';
                } else {
                    selEl.innerHTML = '<option value="">Select PO Item...</option>' + reportRows.map(item => {
                        const k = makeRowKey(item);
                        const lbl = `PO ${item.poNumber || '-'} • Item ${item.orderItem || '-'} — ${String(item.description || '').slice(0, 38)}`;
                        return `<option value="${escRep(k)}">${escRep(lbl)}</option>`;
                    }).join('');
                }
            }
        };

        const openPoProfitModalForRecord = (r) => {
            activeModalRow = r;
            const sheet = document.getElementById('poProfitSheet');
            const subMeta = document.getElementById('poModalSubMeta');
            if (!sheet) return;

            const poNum = r.poNumber || '-';
            const ordItem = r.orderItem || '';
            const cleanPoTitle = `PO ${poNum}${ordItem ? ' • Item ' + ordItem : ''}`;
            if (subMeta) {
                subMeta.textContent = `${cleanPoTitle}${r.customer ? ' · ' + r.customer : ''}${r.poDate ? ' · ' + r.poDate : ''}`;
            }

            const notesMeta = parseSavedNotesMeta(r.notes);
            const defaultTitle = (notesMeta && notesMeta.projectTitle && !/^PROJECT\b/i.test(notesMeta.projectTitle))
                ? notesMeta.projectTitle
                : cleanPoTitle;
            const sellBase = (notesMeta && notesMeta.hargaJual !== undefined && notesMeta.hargaJual !== null)
                ? parseFloat(notesMeta.hargaJual) || 0
                : (parseFloat(r.sellAmount || 0) || 0);

            const purAmt = parseFloat(r.purchaseAmount || 0) || 0;
            const rawComp = parseFloat(r.rawMaterialComponent || 0) || 0;
            const shareAmt = parseFloat(r.shareProfit || 0) || 0;
            const feeU1 = parseFloat(r.totalFeeUser1 || 0) || 0;
            const feeU2 = parseFloat(r.totalFeeUser2 || 0) || 0;
            const packAmt = parseFloat(r.packingFee || 0) || 0;
            const delivAmt = parseFloat(r.deliveryFee || 0) || 0;
            const outOpsAmt = parseFloat(r.outflowOperational !== undefined ? r.outflowOperational : r.operationalExpenses || 0) || 0;
            const meetAmt = parseFloat(r.officialMeetingFee || 0) || 0;
            const intPct = parseFloat(r.bankInterestPct || 0) || 0;
            const intIdr = Math.round((purAmt * (intPct / 100)) * 100) / 100;

            if (notesMeta && Array.isArray(notesMeta.rincianLines) && notesMeta.rincianLines.length > 0 && notesMeta.v === 2) {
                modalRincianLines = notesMeta.rincianLines.map(ln => ({
                    label: (ln.tag === 'purchase' && ln.label === 'Purchase Amount') ? 'Total Price' : String(ln.label || 'Biaya'),
                    source: (ln.tag === 'purchase') ? 'Purchasing Data (Qty × Unit Price)' : String(ln.source || 'Custom'),
                    amount: parseFloat(ln.amount || 0) || 0,
                    color: String(ln.color || 'bg-slate-500'),
                    tag: String(ln.tag || 'custom')
                }));
            } else {
                modalRincianLines = [
                    { label: 'Total Price', source: 'Purchasing Data (Qty × Unit Price)', amount: purAmt, color: 'bg-blue-500', tag: 'purchase' },
                    { label: 'Raw Material Component', source: 'Outflow Cash (Pembelian Material / Override)', amount: rawComp, color: 'bg-sky-500', tag: 'raw' },
                    { label: 'Share Profit', source: 'Outflow Cash (Hutang)', amount: shareAmt, color: 'bg-purple-500', tag: 'share' },
                    { label: 'Total Fee (User 1)', source: 'Purchasing Data (Operational COGS)', amount: feeU1, color: 'bg-indigo-500', tag: 'fee1' },
                    { label: 'Total Fee (User 2)', source: 'Purchasing Data (Operational COGS)', amount: feeU2, color: 'bg-violet-500', tag: 'fee2' },
                    { label: 'Packing Fee (Biaya Packing)', source: 'Purchasing Data (Operational COGS)', amount: packAmt, color: 'bg-amber-500', tag: 'packing' },
                    { label: 'Delivery Fee (Biaya Pengiriman)', source: 'Purchasing Data (Operational COGS)', amount: delivAmt, color: 'bg-orange-500', tag: 'delivery' },
                    { label: 'Operational Expenses', source: 'Outflow Cash (Status: Operasional)', amount: outOpsAmt, color: 'bg-teal-500', tag: 'operational' }
                ];
                if (meetAmt > 0) {
                    modalRincianLines.push({ label: 'Official Meeting Fee', source: 'Purchasing Data', amount: meetAmt, color: 'bg-cyan-500', tag: 'meeting' });
                }
                modalRincianLines.push({ label: `Bank Interest (${intPct}%)`, source: 'Financing (% × Total Price)', amount: intIdr, color: 'bg-rose-500', tag: 'interest' });
            }
            if (!modalRincianLines.some(ln => ln.tag === 'interest' || /^bank interest/i.test(ln.label || ''))) {
                modalRincianLines.push({ label: `Bank Interest (${intPct}%)`, source: 'Financing (% × Total Price)', amount: intIdr, color: 'bg-rose-500', tag: 'interest' });
            }

            let curTitleDraft = defaultTitle;
            let curSellDraft = sellBase;
            let curIntPctDraft = intPct;
            const logoSrc = getCtiLogoSrc();

            const renderModalSheet = () => {
                const titleInputCur = document.getElementById('poModalTitleInput');
                if (titleInputCur) curTitleDraft = titleInputCur.value;
                const hargaJualInput = document.getElementById('poModalHargaJual');
                if (hargaJualInput) curSellDraft = window.parseNum(hargaJualInput.value);
                const intPctCur = document.getElementById('poModalIntPctInput');
                if (intPctCur) curIntPctDraft = parseFloat(intPctCur.value || 0) || 0;
                const sellVal = curSellDraft;
                const totRincian = modalRincianLines.reduce((acc, ln) => acc + (parseFloat(ln.amount || 0) || 0), 0);
                const netProfit = sellVal - totRincian;
                const marginPct = sellVal > 0 ? ((netProfit / sellVal) * 100) : 0;
                const barBase = Math.max(sellVal, totRincian, 1);
                const segW = (v) => Math.max(0, Math.min(100, (v / barBase) * 100)).toFixed(2);
                const netSegW = netProfit > 0 ? segW(netProfit) : '0';

                sheet.innerHTML = `
                  <!-- Website-Styled PT CTI Executive Header -->
                  <div class="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/40 p-4 sm:p-5 space-y-4">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-700 pb-4">
                      <div class="flex items-center gap-3">
                        <img src="${escRep(logoSrc)}" alt="CTI Logo" class="h-11 w-auto object-contain shrink-0" />
                        <div>
                          <div class="text-sm font-extrabold tracking-tight text-gray-900 dark:text-white">PT. CAHAYA TEKNIK INDUSTRI</div>
                          <div class="text-[11px] text-gray-500 dark:text-gray-400">Individual PO Profit &amp; COGS Performance Statement</div>
                        </div>
                      </div>
                      <div class="text-left sm:text-right">
                        <input type="text" id="poModalTitleInput" value="${escRep(curTitleDraft)}" class="form-input-cti-sm !w-full sm:!w-56 text-sm font-extrabold !text-brand-600 dark:!text-brand-400 text-left sm:text-right" />
                        <div class="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                          ${r.customer ? `${escRep(r.customer)} · ` : ''}${r.poDate ? `PO Date: ${escRep(r.poDate)}` : ''}
                        </div>
                      </div>
                    </div>

                    <!-- KPI Summary Strip -->
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div class="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3">
                        <span class="text-[10px] font-bold uppercase text-gray-500 block">Harga Jual (Sell Amount)</span>
                        <input type="text" inputmode="decimal" id="poModalHargaJual" value="${escRep(window.formatNum(sellVal))}" class="form-input-cti-sm mt-1 w-full text-sm font-extrabold format-num" />
                      </div>
                      <div class="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3">
                        <span class="text-[10px] font-bold uppercase text-gray-500 block">Total COGS &amp; Expenses</span>
                        <div id="poModalTotCogsDisplay" class="mt-1 text-base font-extrabold text-red-600 dark:text-red-400">${fmtMoney(totRincian)}</div>
                      </div>
                      <div class="rounded-lg border border-brand-200 dark:border-brand-500/30 bg-brand-50/40 dark:bg-brand-500/10 p-3">
                        <span class="text-[10px] font-bold uppercase text-brand-600 dark:text-brand-400 block">Net Profit (${marginPct.toFixed(1)}%)</span>
                        <div id="poModalNetProfitText" class="mt-1 text-base font-extrabold ${netProfit < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}">${fmtMoney(netProfit)}</div>
                      </div>
                    </div>
                  </div>

                  <!-- Revenue Composition Bar -->
                  <div class="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 space-y-2">
                    <div class="flex items-center justify-between text-[11px] font-bold text-gray-700 dark:text-gray-200">
                      <span>Revenue Composition Bar</span>
                      <span id="poModalRatioLabel">Cost Ratio: ${pctOfRev(totRincian, sellVal)} &middot; Margin: ${marginPct.toFixed(1)}%</span>
                    </div>
                    <div id="poModalRevBar" class="w-full h-3.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden flex">
                      ${modalRincianLines.map(ln => `<div style="width:${segW(ln.amount)}%" class="${escRep(ln.color)}" title="${escRep(ln.label)}: ${fmtMoney(ln.amount)}"></div>`).join('')}
                      <div id="poModalNetBarSeg" style="width:${netSegW}%" class="bg-green-500" title="Net Profit: ${fmtMoney(netProfit)}"></div>
                    </div>
                    <div class="flex flex-wrap gap-3 text-[10px] text-gray-600 dark:text-gray-400">
                      ${modalRincianLines.map(ln => `<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm ${escRep(ln.color)} inline-block"></span> ${escRep(ln.label)}</span>`).join('')}
                      <span class="inline-flex items-center gap-1 font-bold text-green-600 dark:text-green-400"><span class="w-2.5 h-2.5 rounded-sm bg-green-500 inline-block"></span> Net Profit</span>
                    </div>
                  </div>

                  <!-- Rincian COGS & Expenses Table -->
                  <div class="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                    <div class="px-4 py-3 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div class="text-xs font-bold uppercase text-gray-800 dark:text-white">Rincian (All COGS &amp; Expenses)</div>
                        ${r.description ? `<div class="text-[11px] text-gray-500 dark:text-gray-400">${escRep(r.description)}</div>` : ''}
                      </div>
                      <div class="no-print flex items-center gap-2 text-[11px]">
                        <button type="button" id="poModalAddLineBtn" class="px-3 h-[34px] rounded-lg bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 text-brand-600 dark:text-brand-300 font-bold transition-colors">+ Add Line</button>
                      </div>
                    </div>

                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-xs">
                        <thead class="bg-gray-50/70 dark:bg-gray-800/30 text-[11px] uppercase text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
                          <tr>
                            <th class="px-4 py-2.5 font-semibold min-w-[210px]">Component</th>
                            <th class="px-4 py-2.5 font-semibold">Category / Source</th>
                            <th class="px-4 py-2.5 font-semibold text-right">% Rev</th>
                            <th class="px-4 py-2.5 font-semibold text-right min-w-[160px]">Amount (IDR)</th>
                          </tr>
                        </thead>
                        <tbody id="poModalRincianList" class="divide-y divide-gray-100 dark:divide-gray-800">
                          ${modalRincianLines.map((ln, idx) => `
                            <tr class="hover:bg-gray-50/60 dark:hover:bg-gray-800/20">
                              <td class="px-4 py-2.5">
                                <div class="flex items-center justify-between gap-2">
                                  ${ln.tag === 'custom'
                                    ? `<input type="text" data-rincian-label="${idx}" value="${escRep(ln.label)}" class="form-input-cti-sm w-full font-semibold" />`
                                    : (ln.tag === 'interest'
                                        ? `<div class="flex items-center flex-wrap gap-2 font-semibold text-gray-800 dark:text-gray-200"><span class="w-2 h-2 rounded-full shrink-0 ${escRep(ln.color || 'bg-rose-500')}"></span><span>Bank Interest</span><div class="no-print inline-flex items-center gap-1"><input type="number" step="0.01" min="0" id="poModalIntPctInput" value="${curIntPctDraft}" class="form-input-cti-sm !w-20 text-right font-semibold" /><span class="text-[11px] text-gray-500">%</span></div><span class="print-only hidden text-[11px] text-gray-500">(${curIntPctDraft}%)</span></div>`
                                        : `<div data-rincian-label="${idx}" class="flex items-center gap-2 font-semibold text-gray-800 dark:text-gray-200 leading-snug"><span class="w-2 h-2 rounded-full shrink-0 ${escRep(ln.color || 'bg-slate-400')}"></span><span>${escRep(ln.label)}</span></div>`)}
                                  <button type="button" data-rincian-del="${idx}" class="no-print text-red-500 hover:text-red-700 font-bold text-xs px-1 shrink-0" title="Remove">&times;</button>
                                </div>
                              </td>
                              <td class="px-4 py-2.5 text-[11px] text-gray-500 dark:text-gray-400">${escRep(ln.source || '-')}</td>
                              <td class="px-4 py-2.5 text-right text-[11px] font-semibold text-gray-500" data-rincian-pct="${idx}">${pctOfRev(ln.amount, sellVal)}</td>
                              <td class="px-4 py-2.5 text-right">
                                <input type="text" inputmode="decimal" data-rincian-amt="${idx}" value="${escRep(window.formatNum(ln.amount))}" class="form-input-cti-sm w-36 sm:w-40 text-right font-bold format-num" />
                              </td>
                            </tr>
                          `).join('')}
                        </tbody>
                        <tfoot class="border-t-2 border-gray-200 dark:border-gray-700 bg-brand-50/40 dark:bg-brand-500/10">
                          <tr>
                            <td colspan="2" class="px-4 py-3 text-sm font-extrabold text-gray-900 dark:text-white">Net Profit (Harga Jual &minus; Total Rincian)</td>
                            <td id="poModalMarginBadge" class="px-4 py-3 text-right text-xs font-extrabold ${netProfit < 0 ? 'text-red-600' : 'text-green-600'}">${marginPct.toFixed(1)}%</td>
                            <td id="poModalNetFooter" class="px-4 py-3 text-right text-sm font-extrabold ${netProfit < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}">${fmtMoney(netProfit)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                `;

                const recalcModalTotals = () => {
                    const hjEl = document.getElementById('poModalHargaJual');
                    const sv = hjEl ? window.parseNum(hjEl.value) : 0;
                    const totCost = modalRincianLines.reduce((acc, ln) => acc + (parseFloat(ln.amount || 0) || 0), 0);
                    const np = sv - totCost;
                    const mg = sv > 0 ? ((np / sv) * 100) : 0;
                    const bBase = Math.max(sv, totCost, 1);

                    const cogsEl = document.getElementById('poModalTotCogsDisplay');
                    if (cogsEl) cogsEl.textContent = fmtMoney(totCost);
                    const ratioEl = document.getElementById('poModalRatioLabel');
                    if (ratioEl) ratioEl.textContent = `Cost Ratio: ${pctOfRev(totCost, sv)} · Margin: ${mg.toFixed(1)}%`;

                    modalRincianLines.forEach((ln, i) => {
                        const pctCell = sheet.querySelector(`[data-rincian-pct="${i}"]`);
                        if (pctCell) pctCell.textContent = pctOfRev(parseFloat(ln.amount || 0) || 0, sv);
                    });

                    const barEl = document.getElementById('poModalRevBar');
                    if (barEl) {
                        const segs = barEl.children;
                        modalRincianLines.forEach((ln, i) => {
                            if (segs[i]) segs[i].style.width = `${Math.max(0, Math.min(100, ((parseFloat(ln.amount || 0) || 0) / bBase) * 100)).toFixed(2)}%`;
                        });
                        const lastSeg = document.getElementById('poModalNetBarSeg');
                        if (lastSeg) lastSeg.style.width = np > 0 ? `${Math.max(0, Math.min(100, (np / bBase) * 100)).toFixed(2)}%` : '0%';
                    }

                    const netCls = np < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400';
                    const netEl = document.getElementById('poModalNetProfitText');
                    const netFtr = document.getElementById('poModalNetFooter');
                    const mgEl = document.getElementById('poModalMarginBadge');
                    if (netEl) {
                        netEl.textContent = fmtMoney(np);
                        netEl.className = `mt-1 text-base font-extrabold ${netCls}`;
                    }
                    if (netFtr) {
                        netFtr.textContent = fmtMoney(np);
                        netFtr.className = `px-4 py-3 text-right text-sm font-extrabold ${netCls}`;
                    }
                    if (mgEl) {
                        mgEl.textContent = `${mg.toFixed(1)}%`;
                        mgEl.className = `px-4 py-3 text-right text-xs font-extrabold ${np < 0 ? 'text-red-600' : 'text-green-600'}`;
                    }
                };

                document.getElementById('poModalHargaJual')?.addEventListener('input', recalcModalTotals);
                document.getElementById('poModalIntPctInput')?.addEventListener('input', (e) => {
                    const pv = parseFloat(e.target.value || 0) || 0;
                    curIntPctDraft = pv;
                    const purLine = modalRincianLines.find(ln => ln.tag === 'purchase');
                    const basePur = parseFloat(purLine ? purLine.amount : (r.purchaseAmount || 0)) || 0;
                    const newInt = Math.round((basePur * (pv / 100)) * 100) / 100;
                    const intIdx = modalRincianLines.findIndex(ln => ln.tag === 'interest' || /^bank interest/i.test(ln.label));
                    if (intIdx >= 0) {
                        modalRincianLines[intIdx].label = `Bank Interest (${pv}%)`;
                        modalRincianLines[intIdx].amount = newInt;
                        const amtInput = sheet.querySelector(`[data-rincian-amt="${intIdx}"]`);
                        if (amtInput) amtInput.value = window.formatNum(newInt);
                    } else {
                        modalRincianLines.push({ label: `Bank Interest (${pv}%)`, source: 'Financing (% × Total Price)', amount: newInt, color: 'bg-rose-500', tag: 'interest' });
                        renderModalSheet();
                        return;
                    }
                    recalcModalTotals();
                });

                document.getElementById('poModalAddLineBtn')?.addEventListener('click', () => {
                    modalRincianLines.push({ label: 'Custom Expense', source: 'Manual Entry', amount: 0, color: 'bg-slate-500', tag: 'custom' });
                    renderModalSheet();
                });

                sheet.querySelectorAll('input[data-rincian-label]').forEach(inp => {
                    inp.addEventListener('input', (e) => {
                        const i = parseInt(e.target.getAttribute('data-rincian-label'), 10);
                        if (modalRincianLines[i]) modalRincianLines[i].label = e.target.value;
                    });
                });
                sheet.querySelectorAll('[data-rincian-amt]').forEach(inp => {
                    inp.addEventListener('input', (e) => {
                        const i = parseInt(e.target.getAttribute('data-rincian-amt'), 10);
                        if (modalRincianLines[i]) modalRincianLines[i].amount = window.parseNum(e.target.value);
                        recalcModalTotals();
                    });
                });
                sheet.querySelectorAll('[data-rincian-del]').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const i = parseInt(e.currentTarget.getAttribute('data-rincian-del'), 10);
                        modalRincianLines.splice(i, 1);
                        renderModalSheet();
                    });
                });
            };

            renderModalSheet();
            window.showModal('poProfitModal');
        };

        document.getElementById('poModalSaveBtn')?.addEventListener('click', () => {
            if (!activeModalRow) return;
            const saveBtn = document.getElementById('poModalSaveBtn');
            saveBtn.disabled = true;
            const hjVal = window.parseNum(document.getElementById('poModalHargaJual')?.value || 0);
            const titleVal = document.getElementById('poModalTitleInput')?.value || '';
            const pvVal = parseFloat(document.getElementById('poModalIntPctInput')?.value || 0) || 0;
            const rawLine = modalRincianLines.find(l => l.tag === 'raw');
            const rawManual = rawLine ? (parseFloat(rawLine.amount || 0) || 0) : null;

            const payloadNotes = JSON.stringify({
                v: 2,
                projectTitle: titleVal,
                hargaJual: hjVal,
                rincianLines: modalRincianLines
            });

            fetch('/admin/api/manage_records.php?action=save_po_report', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    poNumber: activeModalRow.poNumber,
                    orderItem: activeModalRow.orderItem || '',
                    rawMaterialManual: rawManual,
                    bankInterestPct: pvVal,
                    notes: payloadNotes
                })
            })
            .then(r => r.json())
            .then(async (res) => {
                saveBtn.disabled = false;
                if (res && res.success) {
                    const msgEl = document.getElementById('successModalMessage');
                    if (msgEl) msgEl.innerText = res.message || 'Saved PO Profit Performance Report.';
                    await window.showModal('successModal');
                    loadReportData();
                } else {
                    alert((res && res.message) || 'Failed to save report changes.');
                }
            })
            .catch(() => { saveBtn.disabled = false; alert('Network error saving PO Report.'); });
        });

        document.getElementById('poModalPdfBtn')?.addEventListener('click', () => {
            document.body.classList.add('printing-po-report');
            const cleanupPrint = () => {
                document.body.classList.remove('printing-po-report');
                window.removeEventListener('afterprint', cleanupPrint);
            };
            window.addEventListener('afterprint', cleanupPrint);
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    window.print();
                    setTimeout(cleanupPrint, 1200);
                });
            });
        });

        const loadLogoBase64 = () => new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const c = document.createElement('canvas');
                    c.width = img.naturalWidth || 120;
                    c.height = img.naturalHeight || 120;
                    c.getContext('2d').drawImage(img, 0, 0);
                    resolve(c.toDataURL('image/png'));
                } catch (e) { resolve(null); }
            };
            img.onerror = () => resolve(null);
            img.src = getCtiLogoSrc();
        });

        document.getElementById('poModalExcelBtn')?.addEventListener('click', async () => {
            if (!activeModalRow) return;
            const ExcelJS = await ensureExcelJSLoaded();
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet('PO Profit Performance', { views: [{ showGridLines: false }] });

            const titleVal = document.getElementById('poModalTitleInput')?.value || `PO ${activeModalRow.poNumber}`;
            const sellVal = window.parseNum(document.getElementById('poModalHargaJual')?.value || 0);
            const totCost = modalRincianLines.reduce((acc, ln) => acc + (parseFloat(ln.amount || 0) || 0), 0);
            const netProfit = sellVal - totCost;
            const marginPct = sellVal > 0 ? (netProfit / sellVal) : 0;
            const costPct = sellVal > 0 ? (totCost / sellVal) : 0;

            ws.getColumn(1).width = 36;
            ws.getColumn(2).width = 38;
            ws.getColumn(3).width = 18;
            ws.getColumn(4).width = 26;

            const boxBorder = {
                top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
            };
            const dotArgb = {
                'bg-blue-500': 'FF3B82F6',
                'bg-sky-500': 'FF0EA5E9',
                'bg-purple-500': 'FFA855F7',
                'bg-indigo-500': 'FF6366F1',
                'bg-violet-500': 'FF8B5CF6',
                'bg-amber-500': 'FFF59E0B',
                'bg-orange-500': 'FFF97316',
                'bg-teal-500': 'FF14B8A6',
                'bg-cyan-500': 'FF06B6D4',
                'bg-rose-500': 'FFF43F5E',
                'bg-slate-500': 'FF64748B'
            };

            const logoB64 = await loadLogoBase64();
            // Header Card matching #poProfitSheet top banner
            ws.getRow(1).height = 24;
            ws.getRow(2).height = 20;
            ws.getRow(3).height = 18;
            ws.mergeCells('B1:C1');
            ws.getCell('B1').value = 'PT. CAHAYA TEKNIK INDUSTRI';
            ws.getCell('B1').font = { bold: true, size: 14, color: { argb: 'FF111827' } };
            ws.getCell('B1').alignment = { vertical: 'bottom', horizontal: 'left' };

            ws.mergeCells('B2:C2');
            ws.getCell('B2').value = 'Individual PO Profit & COGS Performance Statement';
            ws.getCell('B2').font = { size: 10, color: { argb: 'FF6B7280' } };
            ws.getCell('B2').alignment = { vertical: 'top', horizontal: 'left' };

            ws.getCell('D1').value = titleVal;
            ws.getCell('D1').font = { bold: true, size: 12, color: { argb: 'FFFF4D2E' } };
            ws.getCell('D1').alignment = { vertical: 'bottom', horizontal: 'right' };

            ws.getCell('D2').value = `${activeModalRow.customer || '-'}`;
            ws.getCell('D2').font = { size: 9, color: { argb: 'FF6B7280' } };
            ws.getCell('D2').alignment = { vertical: 'top', horizontal: 'right' };

            ws.getCell('D3').value = activeModalRow.poDate ? `PO Date: ${activeModalRow.poDate}` : '';
            ws.getCell('D3').font = { size: 9, color: { argb: 'FF6B7280' } };
            ws.getCell('D3').alignment = { vertical: 'top', horizontal: 'right' };

            for (let r = 1; r <= 3; r++) {
                for (let c = 1; c <= 4; c++) {
                    const cell = ws.getCell(r, c);
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
                    if (r === 1) cell.border = { ...cell.border, top: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
                    if (r === 3) cell.border = { ...cell.border, bottom: { style: 'medium', color: { argb: 'FF244082' } } };
                    if (c === 1) cell.border = { ...cell.border, left: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
                    if (c === 4) cell.border = { ...cell.border, right: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
                }
            }
            if (logoB64) {
                const imgId = wb.addImage({ base64: logoB64, extension: 'png' });
                ws.addImage(imgId, { tl: { col: 0.15, row: 0.15 }, ext: { width: 54, height: 54 } });
            }

            // Spacer + 3-Card KPI Strip (rows 5-6) mirroring modal KPI cards
            ws.addRow([]).height = 10;
            const kpiLblRow = ws.addRow(['HARGA JUAL (SELL AMOUNT)', 'TOTAL COGS & EXPENSES', `NET PROFIT (${(marginPct * 100).toFixed(1)}%)`, 'COST / MARGIN RATIO']);
            kpiLblRow.height = 18;
            const kpiValRow = ws.addRow([sellVal, totCost, netProfit, `${(costPct * 100).toFixed(1)}% Cost · ${(marginPct * 100).toFixed(1)}% Margin`]);
            kpiValRow.height = 28;

            const kpiBg = ['FFFFFFFF', 'FFFEF2F2', netProfit < 0 ? 'FFFEF2F2' : 'FFECFDF5', 'FFF8FAFC'];
            const kpiClr = ['FF111827', 'FFDC2626', netProfit < 0 ? 'FFDC2626' : 'FF16A34A', 'FF244082'];
            for (let c = 1; c <= 4; c++) {
                const lc = kpiLblRow.getCell(c);
                lc.font = { bold: true, size: 9, color: { argb: c === 3 ? 'FFFF4D2E' : 'FF6B7280' } };
                lc.alignment = { vertical: 'bottom', horizontal: 'left', indent: 1 };
                lc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: kpiBg[c - 1] } };
                lc.border = { top: boxBorder.top, left: boxBorder.left, right: boxBorder.right };

                const vc = kpiValRow.getCell(c);
                vc.font = { bold: true, size: c <= 3 ? 13 : 10, color: { argb: kpiClr[c - 1] } };
                vc.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
                if (c <= 3) vc.numFmt = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
                vc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: kpiBg[c - 1] } };
                vc.border = { bottom: boxBorder.bottom, left: boxBorder.left, right: boxBorder.right };
            }

            // Order Info & Item Description Strip
            ws.addRow([]).height = 10;
            const infoRows = [
                ['PO Number / Item', `${activeModalRow.poNumber || '-'} • Item ${activeModalRow.orderItem || '-'}`, 'Material / Part No', `${activeModalRow.materialNumber || '-'} / ${activeModalRow.partNumber || '-'}`],
                ['Description', activeModalRow.description || '-', 'Qty & Int (%)', `${parseFloat(activeModalRow.qty || 0) || 0} ${activeModalRow.unit || 'EA'} · Bank Int: ${document.getElementById('poModalIntPctInput')?.value || 0}%`]
            ];
            infoRows.forEach(ir => {
                const r = ws.addRow(ir);
                r.height = 20;
                r.getCell(1).font = { bold: true, size: 9, color: { argb: 'FF4B5563' } };
                r.getCell(2).font = { size: 9, color: { argb: 'FF111827' } };
                r.getCell(3).font = { bold: true, size: 9, color: { argb: 'FF4B5563' } };
                r.getCell(4).font = { size: 9, color: { argb: 'FF111827' } };
                r.eachCell(c => {
                    c.alignment = { vertical: 'middle', wrapText: true };
                    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
                    c.border = boxBorder;
                });
            });

            // Rincian Section Title + Header
            ws.addRow([]).height = 10;
            const secHdr = ws.addRow(['RINCIAN (ALL COGS & EXPENSES)', '', '', '']);
            ws.mergeCells(secHdr.number, 1, secHdr.number, 4);
            secHdr.height = 22;
            secHdr.getCell(1).font = { bold: true, size: 10, color: { argb: 'FF1F2937' } };
            secHdr.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
            secHdr.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            secHdr.getCell(1).border = boxBorder;

            const hdr = ws.addRow(['COMPONENT', 'CATEGORY / SOURCE', '% REV', 'AMOUNT (IDR)']);
            hdr.height = 24;
            hdr.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
            hdr.eachCell((c, idx) => {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF244082' } };
                c.alignment = { vertical: 'middle', horizontal: idx >= 3 ? 'right' : 'left', indent: idx < 3 ? 1 : 0 };
            });

            modalRincianLines.forEach((ln, idx) => {
                const amt = parseFloat(ln.amount || 0) || 0;
                const ratio = sellVal > 0 ? (amt / sellVal) : 0;
                const rr = ws.addRow([`●  ${ln.label || ''}`, ln.source || '', ratio, amt]);
                rr.height = 21;
                rr.getCell(1).font = { bold: true, size: 10, color: { argb: dotArgb[ln.color] ? 'FF1F2937' : 'FF1F2937' } };
                rr.getCell(2).font = { size: 9, color: { argb: 'FF6B7280' } };
                rr.getCell(3).font = { bold: true, size: 9, color: { argb: 'FF4B5563' } };
                rr.getCell(4).font = { bold: true, size: 10, color: { argb: 'FF111827' } };
                rr.getCell(3).numFmt = '0.0%';
                rr.getCell(4).numFmt = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
                const bg = idx % 2 === 1 ? 'FFF9FAFB' : 'FFFFFFFF';
                rr.eachCell((c, ci) => {
                    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
                    c.alignment = { vertical: 'middle', horizontal: ci >= 3 ? 'right' : 'left', indent: ci < 3 ? 1 : 0 };
                    c.border = { bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } }, left: { style: 'thin', color: { argb: 'FFF1F5F9' } }, right: { style: 'thin', color: { argb: 'FFF1F5F9' } } };
                });
            });

            const cogsSumRow = ws.addRow(['Total COGS & Expenses', 'All Rincian Components', costPct, totCost]);
            cogsSumRow.height = 22;
            cogsSumRow.font = { bold: true, size: 10, color: { argb: 'FF991B1B' } };
            cogsSumRow.getCell(3).numFmt = '0.0%';
            cogsSumRow.getCell(4).numFmt = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
            cogsSumRow.eachCell((c, ci) => {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
                c.alignment = { vertical: 'middle', horizontal: ci >= 3 ? 'right' : 'left', indent: ci < 3 ? 1 : 0 };
                c.border = { top: { style: 'thin', color: { argb: 'FFFECACA' } }, bottom: { style: 'thin', color: { argb: 'FFFECACA' } } };
            });

            const netRow = ws.addRow(['Net Profit (Harga Jual − Total Rincian)', 'Final PO Profit Performance', marginPct, netProfit]);
            netRow.height = 28;
            netRow.font = { bold: true, size: 11, color: { argb: netProfit < 0 ? 'FFDC2626' : 'FF15803D' } };
            netRow.getCell(3).numFmt = '0.0%';
            netRow.getCell(4).numFmt = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
            netRow.eachCell((c, ci) => {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: netProfit < 0 ? 'FFFEE2E2' : 'FFF0FDF4' } };
                c.alignment = { vertical: 'middle', horizontal: ci >= 3 ? 'right' : 'left', indent: ci < 3 ? 1 : 0 };
                c.border = { top: { style: 'medium', color: { argb: 'FF244082' } }, bottom: { style: 'double', color: { argb: 'FF244082' } } };
            });

            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `PO_${(activeModalRow.poNumber || 'Custom').replace(/[^a-zA-Z0-9_-]/g, '_')}_Profit_Report.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });

        const renderReportViews = () => {
            const rows = getFilteredRows();
            const cntEl = document.getElementById('reportRowCount');
            if (cntEl) cntEl.textContent = String(rows.length);

            let sumSell = 0, sumPur = 0, sumCogs = 0, sumNet = 0, cntProfit = 0, cntLoss = 0;
            rows.forEach(r => {
                sumSell += parseFloat(r.sellAmount || 0) || 0;
                sumPur += parseFloat(r.purchaseAmount || 0) || 0;
                sumCogs += parseFloat(r.totalCogsComponent || 0) || 0;
                const n = parseFloat(r.netProfit || 0) || 0;
                sumNet += n;
                if (n > 0.01) cntProfit++;
                else if (n < -0.01) cntLoss++;
            });

            const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
            setText('repSumSell', fmtMoney(sumSell));
            setText('repSumCogs', fmtMoney(sumCogs));
            setText('repSumPurchase', `Purchasing Total Price: ${fmtMoney(sumPur)}`);
            const sNetEl = document.getElementById('repSumNetProfit');
            if (sNetEl) {
                sNetEl.textContent = fmtMoney(sumNet);
                sNetEl.className = `mt-1 text-xl font-extrabold ${sumNet < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`;
            }
            const overallMargin = sumSell > 0 ? ((sumNet / sumSell) * 100).toFixed(1) : '0.0';
            setText('repSumMarginSub', `Overall Margin: ${overallMargin}%`);
            const badgesEl = document.getElementById('repSumHealthBadges');
            if (badgesEl) {
                badgesEl.innerHTML = `<span class="rounded-full bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300 px-2.5 py-0.5">${cntProfit} Profitable</span><span class="rounded-full bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300 px-2.5 py-0.5">${cntLoss} Loss</span>`;
            }
            setText('repSumFilteredLabel', `Across ${rows.length} PO Item${rows.length === 1 ? '' : 's'}`);

            const tbody = document.getElementById('reportTableBody');
            if (tbody) {
                if (!rows.length) {
                    tbody.innerHTML = '<tr><td colspan="22" class="py-8 text-center text-gray-400">No PO report records match your filter.</td></tr>';
                } else {
                    tbody.innerHTML = rows.map(r => {
                        const net = parseFloat(r.netProfit || 0) || 0;
                        const netCls = net < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400';
                        const mPct = (r.netMarginPct !== undefined) ? parseFloat(r.netMarginPct || 0) : ((parseFloat(r.sellAmount || 0) > 0) ? (net / parseFloat(r.sellAmount)) * 100 : 0);
                        const pStat = r.profitStatus || (net > 0.01 ? 'Profit' : (net < -0.01 ? 'Loss' : 'Break-Even'));
                        const rKey = escRep(makeRowKey(r));
                        return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/30 align-top">
                            <td class="px-3 py-2.5 whitespace-nowrap"><button type="button" data-analyze-key="${rKey}" class="px-2.5 py-1 rounded bg-brand-50 dark:bg-brand-500/10 text-brand-600 hover:bg-brand-100 font-bold text-[11px]">Open Report</button></td>
                            <td class="px-3 py-2.5 whitespace-nowrap">${renderStatusBadge(pStat, mPct)}</td>
                            <td class="px-3 py-2.5 font-bold text-gray-900 dark:text-white whitespace-nowrap">${escRep(r.poNumber)}</td>
                            <td class="px-3 py-2.5 whitespace-nowrap">${escRep(r.orderItem || '-')}</td>
                            <td class="px-3 py-2.5 whitespace-nowrap">${escRep(r.poDate || '-')}</td>
                            <td class="px-3 py-2.5 whitespace-nowrap">${escRep(r.materialNumber || '-')}</td>
                            <td class="px-3 py-2.5 whitespace-nowrap">${escRep(r.partNumber || '-')}</td>
                            <td class="px-3 py-2.5 min-w-[200px] whitespace-normal break-words leading-snug">${escRep(r.description || '-')}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${window.formatNum(r.qty || 0)}</td>
                            <td class="px-3 py-2.5 text-right font-semibold text-gray-900 dark:text-white whitespace-nowrap">${fmtMoney(r.sellAmount)}</td>
                            <td class="px-3 py-2.5 text-right font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">${fmtMoney(r.purchaseAmount)}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${fmtMoney(r.rawMaterialComponent)}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${fmtMoney(r.shareProfit)}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${fmtMoney(r.totalFeeUser1 || 0)}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${fmtMoney(r.totalFeeUser2 || 0)}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${fmtMoney(r.packingFee || 0)}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${fmtMoney(r.deliveryFee || 0)}</td>
                            <td class="px-3 py-2.5 text-right font-semibold text-gray-800 dark:text-gray-200 whitespace-nowrap">${fmtMoney(r.operationalExpenses)}</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${window.formatNum(r.bankInterestPct || 0)}%</td>
                            <td class="px-3 py-2.5 text-right whitespace-nowrap">${fmtMoney(r.bankInterestIdr)}</td>
                            <td class="px-3 py-2.5 text-right font-extrabold ${netCls} whitespace-nowrap">${fmtMoney(net)}</td>
                            <td class="px-3 py-2.5 text-right font-bold ${netCls} whitespace-nowrap">${mPct.toFixed(1)}%</td>
                        </tr>`;
                    }).join('');

                    tbody.querySelectorAll('[data-analyze-key]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            const key = btn.getAttribute('data-analyze-key') || '';
                            const found = reportRows.find(r => makeRowKey(r) === key);
                            if (found) openPoProfitModalForRecord(found);
                        });
                    });
                }
            }

            syncLauncherInputs();
        };

        const loadReportData = () => {
            fetch('/admin/api/manage_records.php?action=po_report', { credentials: 'same-origin', cache: 'no-store' })
            .then(r => r.json())
            .then(res => {
                reportRows = (res && res.success && Array.isArray(res.data)) ? res.data : [];
                renderReportViews();
            })
            .catch(() => {
                reportRows = [];
                renderReportViews();
            });
        };

        document.getElementById('reportInputPo')?.addEventListener('input', syncLauncherInputs);
        document.getElementById('reportSinglePoSelect')?.addEventListener('change', (e) => {
            const k = e.target.value || '';
            const found = reportRows.find(r => makeRowKey(r) === k);
            if (found) {
                const poEl = document.getElementById('reportInputPo');
                const itEl = document.getElementById('reportInputItem');
                if (poEl) poEl.value = found.poNumber || '';
                if (itEl) itEl.value = found.orderItem || '';
            }
        });
        document.getElementById('reportOpenModalBtn')?.addEventListener('click', () => {
            const poVal = String(document.getElementById('reportInputPo')?.value || '').trim();
            const itVal = String(document.getElementById('reportInputItem')?.value || '').trim();
            const selVal = String(document.getElementById('reportSinglePoSelect')?.value || '').trim();

            let match = null;
            if (poVal) {
                match = reportRows.find(r =>
                    String(r.poNumber || '').trim().toLowerCase() === poVal.toLowerCase() &&
                    (itVal === '' || String(r.orderItem || '').trim().toLowerCase() === itVal.toLowerCase())
                );
            } else if (selVal) {
                match = reportRows.find(r => makeRowKey(r) === selVal);
            }
            if (!match && !poVal) {
                return alert('Please enter a PO Number or pick one from the dropdown first.');
            }
            if (!match) {
                match = {
                    poNumber: poVal,
                    orderItem: itVal,
                    description: 'Custom / Improvised PO Report',
                    customer: '',
                    poDate: '',
                    materialNumber: '',
                    partNumber: '',
                    sellAmount: 0,
                    purchaseAmount: 0,
                    rawMaterialComponent: 0,
                    shareProfit: 0,
                    totalFeeUser1: 0,
                    totalFeeUser2: 0,
                    packingFee: 0,
                    deliveryFee: 0,
                    outflowOperational: 0,
                    operationalExpenses: 0,
                    officialMeetingFee: 0,
                    totalFee: 0,
                    bankInterestPct: 0,
                    notes: ''
                };
            }
            openPoProfitModalForRecord(match);
        });

        document.getElementById('reportSearchInput')?.addEventListener('input', renderReportViews);
        document.getElementById('reportRefreshBtn')?.addEventListener('click', loadReportData);
        document.getElementById('reportDownloadExcelBtn')?.addEventListener('click', async () => {
            if (!reportRows.length) return alert('No report rows available to download.');
            const ExcelJS = await ensureExcelJSLoaded();
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet('PO COGS & Net Profit');

            const headers = [
                'Status', 'PO Number', 'PO Item', 'Material Number', 'Part Number', 'Description', 'Qty', 'PO Date',
                'Customer', 'Sell Amount', 'Total Price', 'Raw Material Component', 'Share Profit',
                'Total Fee (User 1)', 'Total Fee (User 2)', 'Packing Fee', 'Delivery Fee', 'Operational COGS',
                'Bank Interest (%)', 'Bank Interest (IDR)', 'Net Profit', 'Margin (%)'
            ];
            ws.addRow(headers);
            const hdrRow = ws.getRow(1);
            hdrRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            hdrRow.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF244082' } }; });

            const rpColIdxs = [10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21];
            reportRows.forEach(r => {
                const net = parseFloat(r.netProfit || 0) || 0;
                const sell = parseFloat(r.sellAmount || 0) || 0;
                const mPct = (r.netMarginPct !== undefined) ? parseFloat(r.netMarginPct || 0) : (sell > 0 ? Math.round((net / sell) * 10000) / 100 : 0);
                const pStat = r.profitStatus || (net > 0.01 ? 'Profit' : (net < -0.01 ? 'Loss' : 'Break-Even'));
                const row = ws.addRow([
                    pStat,
                    r.poNumber || '',
                    r.orderItem || '',
                    r.materialNumber || '',
                    r.partNumber || '',
                    r.description || '',
                    parseFloat(r.qty || 0) || 0,
                    r.poDate || '',
                    r.customer || '',
                    sell,
                    parseFloat(r.purchaseAmount || 0) || 0,
                    parseFloat(r.rawMaterialComponent || 0) || 0,
                    parseFloat(r.shareProfit || 0) || 0,
                    parseFloat(r.totalFeeUser1 || 0) || 0,
                    parseFloat(r.totalFeeUser2 || 0) || 0,
                    parseFloat(r.packingFee || 0) || 0,
                    parseFloat(r.deliveryFee || 0) || 0,
                    parseFloat(r.operationalExpenses || 0) || 0,
                    parseFloat(r.bankInterestPct || 0) || 0,
                    parseFloat(r.bankInterestIdr || 0) || 0,
                    net,
                    mPct
                ]);
                rpColIdxs.forEach(ci => {
                    row.getCell(ci).numFmt = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
                });
                row.getCell(22).numFmt = '0.0"%"';
            });

            ws.columns.forEach((col, i) => { col.width = i === 5 ? 38 : (i >= 9 ? 20 : 16); });
            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `PO_COGS_Profit_Report_${new Date().toISOString().split('T')[0]}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });

        loadReportData();
    });
}