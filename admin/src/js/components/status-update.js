// ==========================================
// 8. QUICK STATUS & PAYMENT UPDATE PAGE
// ==========================================
if (document.getElementById('suPoForm')) {
    document.addEventListener('DOMContentLoaded', () => {
        if (typeof flatpickr === 'function') {
            flatpickr('#suPurDateFinished, #suPurActualFinished, #suInvstTransferDate, #suInvstNewPelunasan', {
                dateFormat: 'Y-m-d',
                altInput: true,
                altFormat: 'd/m/Y',
                allowInput: true
            });
        }

        const payNominalInput = document.getElementById('suPurPayNominal');
        if (payNominalInput) {
            payNominalInput.addEventListener('input', function() {
                let cursor = this.selectionStart, oldLen = this.value.length;
                let val = this.value.replace(/[^0-9,]/g, '').split(',');
                if (val.length > 2) val = [val[0], val.slice(1).join('')];
                if (val[0]) val[0] = val[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
                this.value = val.join(',');
                let newLen = this.value.length;
                if (typeof cursor === 'number') this.setSelectionRange(cursor + (newLen - oldLen), cursor + (newLen - oldLen));
            });
        }

        const populateSelect = (id, opts) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.innerHTML = '<option value="">Select Status</option>' + opts.map(o => `<option value="${o}">${o}</option>`).join('');
        };

        fetch('/admin/api/manage_master.php?action=get_all', { credentials: 'same-origin', cache: 'no-store' })
        .then(r => r.json())
        .then(res => {
            const poOpts = (res.poStatuses && res.poStatuses.length) ? res.poStatuses.map(s => s.name) : ['New', 'Confirmed', 'Received', 'Changed', 'Partial', 'Shipped', 'Invoiced', 'Completed', 'Rejected', 'Failed'];
            const invOpts = (res.invStatuses && res.invStatuses.length) ? res.invStatuses.map(s => s.name) : ['Invoiced', 'Unpaid', 'Paid', 'Partial', 'Overdue', 'Pending Approval', 'Rejected', 'Canceled'];
            const invstOpts = (res.investorStatuses && res.investorStatuses.length) ? res.investorStatuses.map(s => s.name) : ['Lunas', 'Belum Lunas', 'Diperpanjang'];
            populateSelect('suPoStatus', poOpts);
            populateSelect('suInvStatus', invOpts);
            populateSelect('suInvstStatus', invstOpts);
        })
        .catch(() => {
            populateSelect('suPoStatus', ['New', 'Confirmed', 'Received', 'Changed', 'Partial', 'Shipped', 'Invoiced', 'Completed', 'Rejected', 'Failed']);
            populateSelect('suInvStatus', ['Invoiced', 'Unpaid', 'Paid', 'Partial', 'Overdue', 'Pending Approval', 'Rejected', 'Canceled']);
            populateSelect('suInvstStatus', ['Lunas', 'Belum Lunas', 'Diperpanjang']);
        });

        // Populate helper datalists
        fetch('/admin/api/manage_records.php?action=list&type=po', { credentials: 'same-origin', cache: 'no-store' })
        .then(r => r.json()).then(res => {
            const dl = document.getElementById('suPoDatalist');
            if (dl && res.success) {
                const uniq = [...new Set((res.data || []).map(p => p.poNumber).filter(Boolean))];
                dl.innerHTML = uniq.map(v => `<option value="${v}"></option>`).join('');
            }
        }).catch(() => {});

        fetch('/admin/api/manage_records.php?action=list&type=invoice', { credentials: 'same-origin', cache: 'no-store' })
        .then(r => r.json()).then(res => {
            const dl = document.getElementById('suInvDatalist');
            if (dl && res.success) {
                const uniq = [...new Set((res.data || []).map(i => i.invoiceNumber).filter(Boolean))];
                dl.innerHTML = uniq.map(v => `<option value="${v}"></option>`).join('');
            }
        }).catch(() => {});

        fetch('/admin/api/manage_records.php?action=list&type=investor', { credentials: 'same-origin', cache: 'no-store' })
        .then(r => r.json()).then(res => {
            const dl = document.getElementById('suInvstDatalist');
            if (dl && res.success) {
                const uniq = [...new Set((res.data || []).map(v => v.noSahamRegister).filter(Boolean))];
                dl.innerHTML = uniq.map(v => `<option value="${v}"></option>`).join('');
            }
        }).catch(() => {});

        const showSuSuccess = async (msg) => {
            const msgEl = document.getElementById('successModalMessage');
            if (msgEl) msgEl.innerText = msg;
            await window.showModal('successModal');
        };

        const showSuError = (title, message, reasons = [], tip = '') => {
            window.showFeedbackModal({ status: 'error', title, message, reasons, tip });
        };

        // 1. PO Status Lookup & Submit
        document.getElementById('suPoLookupBtn')?.addEventListener('click', () => {
            const poNum = document.getElementById('suPoNumber').value.trim();
            const poItem = document.getElementById('suPoItem').value.trim();
            const box = document.getElementById('suPoPreview');
            if (!poNum) return showSuError('PO Number Required', 'Please enter a PO Number to look up.');
            fetch(`/admin/api/manage_records.php?action=quick_lookup&type=po&poNumber=${encodeURIComponent(poNum)}&poItem=${encodeURIComponent(poItem)}`, { credentials: 'same-origin', cache: 'no-store' })
            .then(r => r.json())
            .then(res => {
                const recs = res.records || [];
                box.classList.remove('hidden');
                if (!recs.length) {
                    box.innerHTML = `<span class="text-red-600 font-semibold">No matching PO found for "${poNum}"${poItem ? ` (Item ${poItem})` : ''}.</span>`;
                    return;
                }
                const first = recs[0];
                if (!poItem && first.poItemNumber) document.getElementById('suPoItem').value = first.poItemNumber;
                if (first.status) document.getElementById('suPoStatus').value = first.status;
                box.innerHTML = recs.map(r => `
                  <div class="p-2 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                    <div><strong>PO ${r.poNumber} • Item ${r.poItemNumber}</strong> — Current Status: <span class="font-bold text-brand-500">${r.status || '-'}</span></div>
                    <div class="text-gray-500">${r.customer || ''} • ${r.description || ''}</div>
                  </div>
                `).join('');
            });
        });

        document.getElementById('suPoForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const poNumber = document.getElementById('suPoNumber').value.trim();
            const poItem = document.getElementById('suPoItem').value.trim();
            const status = document.getElementById('suPoStatus').value;
            fetch('/admin/api/manage_records.php?action=quick_update&type=po', {
                method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ poNumber, poItem, status })
            }).then(r => r.json()).then(res => {
                if (res.success) {
                    showSuSuccess(res.message);
                    document.getElementById('suPoLookupBtn')?.click();
                } else {
                    showSuError('Could Not Update PO Status', res.message || 'Update failed.', res.reasons || [], res.tip || '');
                }
            }).catch(() => showSuError('Connection Error', 'Unable to update PO status.'));
        });

        // 2. Invoice Status Lookup & Submit
        document.getElementById('suInvLookupBtn')?.addEventListener('click', () => {
            const invoiceNumber = document.getElementById('suInvNumber').value.trim();
            const orderItem = document.getElementById('suInvItem').value.trim();
            const box = document.getElementById('suInvPreview');
            if (!invoiceNumber) return showSuError('Invoice Number Required', 'Please enter an Invoice Number to look up.');
            fetch(`/admin/api/manage_records.php?action=quick_lookup&type=invoice&invoiceNumber=${encodeURIComponent(invoiceNumber)}&orderItem=${encodeURIComponent(orderItem)}`, { credentials: 'same-origin', cache: 'no-store' })
            .then(r => r.json())
            .then(res => {
                const recs = res.records || [];
                box.classList.remove('hidden');
                if (!recs.length) {
                    box.innerHTML = `<span class="text-red-600 font-semibold">No matching Invoice found.</span>`;
                    return;
                }
                const first = recs[0];
                if (!orderItem) document.getElementById('suInvItem').value = first.itemNumber || first.orderItem || '10';
                if (first.status) document.getElementById('suInvStatus').value = first.status;
                box.innerHTML = recs.map(r => `
                  <div class="p-2 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                    <div><strong>Invoice ${r.invoiceNumber} • Item ${r.itemNumber || r.orderItem}</strong> — Status: <span class="font-bold text-brand-500">${r.status || '-'}</span></div>
                    <div class="text-gray-500">PO: ${r.purchaseOrderNumber || '-'} • Total: Rp ${window.formatNum(r.total || 0)} • ${r.billTo || ''}</div>
                  </div>
                `).join('');
            });
        });

        document.getElementById('suInvForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const payload = {
                invoiceNumber: document.getElementById('suInvNumber').value.trim(),
                orderItem: document.getElementById('suInvItem').value.trim(),
                status: document.getElementById('suInvStatus').value,
                autoUpdateCredit: document.getElementById('suInvAutoCredit').value,
                creditCategory: document.getElementById('suInvCreditCategory').value,
                creditDirection: document.getElementById('suInvCreditDirection').value
            };
            fetch('/admin/api/manage_records.php?action=quick_update&type=invoice', {
                method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }).then(r => r.json()).then(res => {
                if (res.success) {
                    let msg = res.message;
                    if (res.po_synced && res.synced_po_status) msg += ` PO synced to "${res.synced_po_status}".`;
                    if (res.credit_updated && res.credit_updated.category) msg += ` Credit (${res.credit_updated.category}) updated.`;
                    if (Array.isArray(res.credit_reversed) && res.credit_reversed.length > 0) {
                        const revCats = res.credit_reversed.map(c => c.category).join(', ');
                        msg += ` Prior credit reversed on ${revCats}.`;
                    }
                    showSuSuccess(msg);
                    document.getElementById('suInvLookupBtn')?.click();
                } else {
                    showSuError('Could Not Update Invoice', res.message || 'Update failed.', res.reasons || [], res.tip || '');
                }
            }).catch(() => showSuError('Connection Error', 'Unable to update Invoice status.'));
        });

        const loadSuProofs = (recordType, recId, refKey, containerId) => {
            const el = document.getElementById(containerId);
            if (!el) return;
            el.innerHTML = '<span class="text-gray-400">Checking existing transfer receipts...</span>';
            fetch(`/admin/api/upload_proof.php?action=list&record_type=${encodeURIComponent(recordType)}&record_id=${encodeURIComponent(recId || 0)}&reference_key=${encodeURIComponent(refKey || '')}`, { credentials: 'same-origin', cache: 'no-store' })
            .then(r => r.json())
            .then(res => {
                const list = (res && res.success && Array.isArray(res.data)) ? res.data : [];
                if (!list.length) {
                    el.innerHTML = '<span class="text-gray-400">No transfer receipts uploaded yet.</span>';
                    return;
                }
                el.innerHTML = list.map(p => `<div class="flex items-center justify-between gap-2 rounded border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 bg-white dark:bg-gray-900">
                    <a href="${String(p.file_path || '').replace(/"/g, '&quot;')}" target="_blank" rel="noopener" class="font-semibold text-brand-600 hover:underline truncate">${String(p.file_name || '')}</a>
                    <span class="text-[10px] text-gray-400 shrink-0">${p.created_at || ''}</span>
                </div>`).join('');
            }).catch(() => { el.innerHTML = ''; });
        };

        const uploadSuProofFiles = async (fileInputId, recordType, recId, refKey, notes) => {
            const inputEl = document.getElementById(fileInputId);
            if (!inputEl || !inputEl.files || inputEl.files.length === 0) return null;
            const fd = new FormData();
            fd.append('record_type', recordType);
            fd.append('record_id', String(recId || 0));
            fd.append('reference_key', String(refKey || ''));
            fd.append('notes', notes || '');
            Array.from(inputEl.files).forEach(f => fd.append('files[]', f));
            const r = await fetch('/admin/api/upload_proof.php?action=upload', { method: 'POST', credentials: 'same-origin', body: fd });
            const res = await r.json();
            if (res && res.success) {
                inputEl.value = '';
            }
            return res;
        };

        // 3. Purchasing Payment & Status Lookup & Submit
        let activeSuPurRecord = null;
        const suPurTransChk = document.getElementById('suPurAlreadyTransferred');
        const suPurFacilityBox = document.getElementById('suPurCreditFacilityBox');
        const suPurDirectLoanFacilities = document.getElementById('suPurDirectLoanFacilities');
        const suPurFundRadios = Array.from(document.querySelectorAll('#suPurForm input[name="suPurFundingSource"]'));
        const suPurTransferHint = document.getElementById('suPurTransferHint');
        const suPurCreditCbs = Array.from(document.querySelectorAll('#suPurForm input[name="suPurCreditCategory"]'));

        const syncSuPurTransferUi = () => {
            if (!suPurTransChk || !suPurFacilityBox) return;
            const checked = suPurTransChk.checked;
            suPurFacilityBox.classList.toggle('hidden', !checked);
            if (!checked) {
                suPurCreditCbs.forEach(cb => { cb.checked = false; });
                if (suPurDirectLoanFacilities) suPurDirectLoanFacilities.classList.add('hidden');
                if (suPurTransferHint) suPurTransferHint.textContent = 'Leave unchecked if payment has not been transferred (will not auto-post to Outflow Cash, or removes linked auto Outflow Cash if unchecked).';
                return;
            }
            const fundMode = suPurFundRadios.find(r => r.checked)?.value || 'CASH_POOL';
            const showFacilities = fundMode === 'DIRECT_LOAN';
            if (suPurDirectLoanFacilities) suPurDirectLoanFacilities.classList.toggle('hidden', !showFacilities);
            if (!showFacilities) {
                suPurCreditCbs.forEach(cb => { cb.checked = false; });
                if (suPurTransferHint) suPurTransferHint.textContent = 'Cash Pool mode: auto-posts Regular Expense to Outflow Cash without touching Bank Loan limits.';
            } else {
                const picked = suPurCreditCbs.find(c => c.checked)?.value || '';
                if (suPurTransferHint) suPurTransferHint.textContent = picked ? `Direct Loan mode: auto-posts Bank Loan Used via ${picked} and increases Used Credit.` : 'Direct Loan mode: pick one Credit Facility below (Plafond, SCF, or Rekening Koran).';
            }
        };
        if (suPurTransChk) {
            suPurTransChk.addEventListener('change', syncSuPurTransferUi);
            suPurFundRadios.forEach(r => r.addEventListener('change', syncSuPurTransferUi));
            suPurCreditCbs.forEach(cb => {
                cb.addEventListener('change', () => {
                    if (cb.checked) suPurCreditCbs.forEach(other => { if (other !== cb) other.checked = false; });
                    syncSuPurTransferUi();
                });
            });
            syncSuPurTransferUi();
        }

        document.getElementById('suPurLookupBtn')?.addEventListener('click', () => {
            const poNumber = document.getElementById('suPurPoNumber').value.trim();
            const orderItem = document.getElementById('suPurOrderItem').value.trim();
            const box = document.getElementById('suPurPreview');
            if (!poNumber) return showSuError('PO Number Required', 'Please enter a PO Number to look up Purchasing Data.');
            fetch(`/admin/api/manage_records.php?action=quick_lookup&type=purchasing&poNumber=${encodeURIComponent(poNumber)}&orderItem=${encodeURIComponent(orderItem)}`, { credentials: 'same-origin', cache: 'no-store' })
            .then(r => r.json())
            .then(res => {
                const recs = res.records || [];
                box.classList.remove('hidden');
                if (!recs.length) {
                    activeSuPurRecord = null;
                    document.getElementById('suPurId').value = '';
                    box.innerHTML = `<span class="text-red-600 font-semibold">No Purchasing Data found for PO "${poNumber}"${orderItem ? ` (Item ${orderItem})` : ''}.</span>`;
                    return;
                }
                activeSuPurRecord = recs[0];
                document.getElementById('suPurId').value = activeSuPurRecord.id;
                if (!orderItem && activeSuPurRecord.orderItem) document.getElementById('suPurOrderItem').value = activeSuPurRecord.orderItem;
                document.getElementById('suPurPayNominal').value = window.formatNum(activeSuPurRecord.paymentAmount || 0);
                const dfEl = document.getElementById('suPurDateFinished');
                if (dfEl) {
                    if (dfEl._flatpickr) dfEl._flatpickr.setDate(activeSuPurRecord.dateFinished || '', false);
                    else dfEl.value = activeSuPurRecord.dateFinished || '';
                }
                if (suPurTransChk) {
                    suPurTransChk.checked = activeSuPurRecord.alreadyTransferred === 1 || activeSuPurRecord.alreadyTransferred === '1' || activeSuPurRecord.alreadyTransferred === true;
                    const fs = String(activeSuPurRecord.fundingSource || (activeSuPurRecord.creditCategory ? 'DIRECT_LOAN' : 'CASH_POOL')).toUpperCase();
                    suPurFundRadios.forEach(r => { r.checked = (r.value === (fs === 'DIRECT_LOAN' ? 'DIRECT_LOAN' : 'CASH_POOL')); });
                    const cc = String(activeSuPurRecord.creditCategory || '');
                    suPurCreditCbs.forEach(cb => { cb.checked = (cb.value === cc); });
                    syncSuPurTransferUi();
                }

                const unitPrice = parseFloat(activeSuPurRecord.purchasePrice || 0);
                const price = (parseFloat(activeSuPurRecord.totalPrice || 0) > 0) ? parseFloat(activeSuPurRecord.totalPrice) : unitPrice;
                const needPay = (parseFloat(activeSuPurRecord.totalCogs || 0) > 0) ? parseFloat(activeSuPurRecord.totalCogs) : (price + (parseFloat(activeSuPurRecord.totalFee || 0) || 0));
                const paid = parseFloat(activeSuPurRecord.paymentAmount || 0);
                const rem = Math.max(0, needPay - paid);
                box.innerHTML = recs.map(r => `
                  <div class="p-2 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                    <div><strong>PO ${r.poNumber} • Item ${r.orderItem}</strong> • Mat: ${r.materialNumber || '-'}</div>
                    <div class="text-gray-600 dark:text-gray-300 mt-0.5">Unit Price: <strong>Rp ${window.formatNum(unitPrice)}</strong> • Total Price: <strong>Rp ${window.formatNum(price)}</strong> • Total Need to be Paid: <strong>Rp ${window.formatNum(needPay)}</strong> • Payment Settled: <strong>Rp ${window.formatNum(paid)}</strong> • Remaining Due: <strong class="text-brand-500">Rp ${window.formatNum(rem)}</strong></div>
                  </div>
                `).join('');
                const refPair = `${activeSuPurRecord.poNumber}${activeSuPurRecord.orderItem ? '-' + activeSuPurRecord.orderItem : ''}`;
                loadSuProofs('purchasing', activeSuPurRecord.id, refPair, 'suPurProofList');
            });
        });

        document.getElementById('suPurBtnDp50')?.addEventListener('click', () => {
            if (!activeSuPurRecord) return showSuError('Check Record First', 'Click "Check Existing Purchasing Data" first to load the Total Price.');
            const totPr = (parseFloat(activeSuPurRecord.totalPrice || 0) > 0) ? parseFloat(activeSuPurRecord.totalPrice) : parseFloat(activeSuPurRecord.purchasePrice || 0);
            document.getElementById('suPurPayMode').value = 'replace';
            document.getElementById('suPurPayNominal').value = window.formatNum((totPr * 0.5).toFixed(2));
        });
        document.getElementById('suPurBtnFull100')?.addEventListener('click', () => {
            if (!activeSuPurRecord) return showSuError('Check Record First', 'Click "Check Existing Purchasing Data" first to load Total Need to be Paid.');
            const totPr = (parseFloat(activeSuPurRecord.totalPrice || 0) > 0) ? parseFloat(activeSuPurRecord.totalPrice) : parseFloat(activeSuPurRecord.purchasePrice || 0);
            const needPay = (parseFloat(activeSuPurRecord.totalCogs || 0) > 0) ? parseFloat(activeSuPurRecord.totalCogs) : (totPr + (parseFloat(activeSuPurRecord.totalFee || 0) || 0));
            document.getElementById('suPurPayMode').value = 'replace';
            document.getElementById('suPurPayNominal').value = window.formatNum(needPay);
        });
        document.getElementById('suPurBtnRemaining')?.addEventListener('click', () => {
            if (!activeSuPurRecord) return showSuError('Check Record First', 'Click "Check Existing Purchasing Data" first.');
            const totPr = (parseFloat(activeSuPurRecord.totalPrice || 0) > 0) ? parseFloat(activeSuPurRecord.totalPrice) : parseFloat(activeSuPurRecord.purchasePrice || 0);
            const needPay = (parseFloat(activeSuPurRecord.totalCogs || 0) > 0) ? parseFloat(activeSuPurRecord.totalCogs) : (totPr + (parseFloat(activeSuPurRecord.totalFee || 0) || 0));
            const rem = Math.max(0, needPay - parseFloat(activeSuPurRecord.paymentAmount || 0));
            document.getElementById('suPurPayMode').value = 'add';
            document.getElementById('suPurPayNominal').value = window.formatNum(rem);
        });

        document.getElementById('suPurForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const poNumVal = document.getElementById('suPurPoNumber').value.trim();
            const poItemVal = document.getElementById('suPurOrderItem').value.trim();
            const isTransferred = !!(suPurTransChk && suPurTransChk.checked);
            const fundMode = suPurFundRadios.find(r => r.checked)?.value || 'CASH_POOL';
            const pickedCat = suPurCreditCbs.find(c => c.checked)?.value || '';
            if (isTransferred && fundMode === 'DIRECT_LOAN' && !pickedCat) {
                return showSuError('Select Credit Facility', 'Please select a Credit Facility (Plafond, SCF, or Rekening Koran) when Direct Loan funding is checked.');
            }
            const payload = {
                id: document.getElementById('suPurId').value || undefined,
                poNumber: poNumVal,
                poItem: poItemVal,
                paymentMode: document.getElementById('suPurPayMode').value,
                paymentAmount: window.parseNum(document.getElementById('suPurPayNominal').value),
                dateFinished: document.getElementById('suPurDateFinished')?.value || '',
                actualFinished: document.getElementById('suPurActualFinished').value,
                alreadyTransferred: isTransferred ? '1' : '0',
                fundingSource: isTransferred ? fundMode : '',
                creditCategory: (isTransferred && fundMode === 'DIRECT_LOAN') ? pickedCat : ''
            };
            fetch('/admin/api/manage_records.php?action=quick_update&type=purchasing', {
                method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }).then(r => r.json()).then(async (res) => {
                if (res.success) {
                    let msg = res.message;
                    const recId = res.recordId || payload.id || 0;
                    const refPair = `${poNumVal}${poItemVal ? '-' + poItemVal : ''}`;
                    try {
                        const upRes = await uploadSuProofFiles('suPurProofFile', 'purchasing', recId, refPair, `Status Update (${payload.paymentMode})`);
                        if (upRes && upRes.success) msg += ' Transfer receipt uploaded.';
                    } catch (e) {}
                    if (Array.isArray(res.credit_reversed) && res.credit_reversed.length > 0) {
                        const revCats = res.credit_reversed.map(c => `${c.category} (Rp ${window.formatNum(c.amount || 0)})`).join(', ');
                        msg += ` Prior credit reversed: ${revCats}.`;
                    }
                    if (res.auto_expense && res.auto_expense.action === 'created') msg += ' Outflow Cash auto-posted.';
                    else if (res.auto_expense && res.auto_expense.action === 'updated') msg += ' Linked Outflow Cash updated.';
                    else if (res.auto_expense && res.auto_expense.action === 'removed') msg += ' Linked auto Outflow Cash removed and reversed.';
                    if (res.credit_updated && res.credit_updated.category) msg += ` Credit (${res.credit_updated.category}) updated.`;
                    await showSuSuccess(msg);
                    document.getElementById('suPurLookupBtn')?.click();
                } else {
                    showSuError('Could Not Update Purchasing Data', res.message || 'Update failed.', res.reasons || [], res.tip || '');
                }
            }).catch(() => showSuError('Connection Error', 'Unable to update Purchasing Data.'));
        });

        // 4. Investor Status Lookup, Extend Rollover Toggle & Submit
        const syncInvstExtendBox = () => {
            const st = document.getElementById('suInvstStatus')?.value || '';
            const box = document.getElementById('suInvstExtendBox');
            const newReg = document.getElementById('suInvstNewReg');
            const newPel = document.getElementById('suInvstNewPelunasan');
            const isExtend = /extend|diperpanjang/i.test(st);
            if (box) box.classList.toggle('hidden', !isExtend);
            if (newReg) newReg.required = isExtend;
            if (newPel) newPel.required = isExtend;
        };
        document.getElementById('suInvstStatus')?.addEventListener('change', syncInvstExtendBox);

        document.getElementById('suInvstLookupBtn')?.addEventListener('click', () => {
            const noSahamRegister = document.getElementById('suInvstReg').value.trim();
            const box = document.getElementById('suInvstPreview');
            if (!noSahamRegister) return showSuError('No Saham/Register Required', 'Please enter a No Saham/Register to look up.');
            fetch(`/admin/api/manage_records.php?action=quick_lookup&type=investor&noSahamRegister=${encodeURIComponent(noSahamRegister)}`, { credentials: 'same-origin', cache: 'no-store' })
            .then(r => r.json())
            .then(res => {
                const recs = res.records || [];
                box.classList.remove('hidden');
                if (!recs.length) {
                    document.getElementById('suInvstId').value = '';
                    box.innerHTML = `<span class="text-red-600 font-semibold">No Investor record found for "${noSahamRegister}".</span>`;
                    return;
                }
                const first = recs[0];
                document.getElementById('suInvstId').value = first.id;
                if (first.statusPengembalian) {
                    document.getElementById('suInvstStatus').value = first.statusPengembalian;
                    syncInvstExtendBox();
                }
                box.innerHTML = recs.map(r => `
                  <div class="p-2 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                    <div><strong>${r.namaInvestor}</strong> • ${r.noSahamRegister} — Status: <span class="font-bold text-brand-500">${r.statusPengembalian || '-'}</span></div>
                    <div class="text-gray-500">Total: Rp ${window.formatNum(r.total || 0)} • Pelunasan: ${r.tanggalPelunasan || '-'}</div>
                  </div>
                `).join('');
                loadSuProofs('investor', first.id, first.noSahamRegister, 'suInvstProofList');
            });
        });

        document.getElementById('suInvestorForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const regVal = document.getElementById('suInvstReg').value.trim();
            const statusVal = document.getElementById('suInvstStatus').value;
            const isExtend = /extend|diperpanjang/i.test(statusVal);
            const payload = {
                id: document.getElementById('suInvstId').value || undefined,
                noSahamRegister: regVal,
                statusPengembalian: statusVal,
                tanggalTransfer: document.getElementById('suInvstTransferDate').value,
                newNoSahamRegister: isExtend ? (document.getElementById('suInvstNewReg')?.value.trim() || '') : '',
                newTanggalPelunasan: isExtend ? (document.getElementById('suInvstNewPelunasan')?.value || '') : ''
            };
            fetch('/admin/api/manage_records.php?action=quick_update&type=investor', {
                method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }).then(r => r.json()).then(async (res) => {
                if (res.success) {
                    let msg = res.message;
                    const recId = res.recordId || payload.id || 0;
                    try {
                        const upRes = await uploadSuProofFiles('suInvstProofFile', 'investor', recId, regVal, `Investor Status: ${statusVal}`);
                        if (upRes && upRes.success) msg += ' Transfer receipt uploaded.';
                    } catch (e) {}
                    if (isExtend) {
                        const newRegEl = document.getElementById('suInvstNewReg');
                        if (newRegEl) newRegEl.value = '';
                        const newPelEl = document.getElementById('suInvstNewPelunasan');
                        if (newPelEl && newPelEl._flatpickr) newPelEl._flatpickr.clear();
                        else if (newPelEl) newPelEl.value = '';
                    }
                    await showSuSuccess(msg);
                    document.getElementById('suInvstLookupBtn')?.click();
                } else {
                    showSuError('Could Not Update Investor Status', res.message || 'Update failed.', res.reasons || [], res.tip || '');
                }
            }).catch(() => showSuError('Connection Error', 'Unable to update Investor status.'));
        });
    });
}

