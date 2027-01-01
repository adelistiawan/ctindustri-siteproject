import flatpickr from "flatpickr";
import { initPoPdfImporter } from "./po-pdf-importer";
import { initInvCxmlImporter } from "./inv-cxml-importer";
import { buildPoGroupsAndOptions, escapeHtml } from "./cti-shared-helpers";
if (typeof window !== "undefined" && !window.flatpickr) window.flatpickr = flatpickr;

// ==========================================
// 3. FORM ENTRY & MASTER DATA
// ==========================================
if (document.getElementById('formPO') || document.getElementById('formInvoice') || document.getElementById('formPurchasing') || document.getElementById('formInvestor')) {
    window.masterOperations = [];
    window.masterCategories = [];
    window.masterManufactures = [];
    window.masterUom = [];
    window.masterPoStatuses = [];
    window.masterInvStatuses = [];
    window.masterInvestorStatuses = [];

    window.updateDropdown = function(id, optionsData, selectedValue = '') {
        const el = document.getElementById(id);
        if (!el) return;
        
        const rawPlaceholder = el.getAttribute('placeholder') || 'Select';
        const placeholder = rawPlaceholder.replace(/--/g, '').trim() || 'Select';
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
        const typeMap = {
            cti_po_db: 'po',
            cti_purchasing_db: 'purchasing',
            cti_investor_db: 'investor',
            cti_expenses_db: 'expenses',
            cti_inflow_db: 'inflow',
            cti_invoice_db: 'invoice'
        };
        const type = typeMap[dbName] || 'invoice';

        // FormData omits disabled fields like #poCustomer; preserve its auto-filled value on save
        if (type === 'po' && !dataRecord.customer) {
            const custEl = document.getElementById('poCustomer');
            if (custEl && custEl.value) dataRecord.customer = custEl.value;
        }

        const numericFields = ['quantity', 'unitPrice', 'subtotal', 'qty', 'taxRate', 'taxableAmount', 'taxAmount', 'total', 'customPaidAmount', 'purchasePrice', 'totalPrice', 'ppnPct', 'ppnIdr', 'paymentAmount', 'feePerEa', 'totalFeeUser1', 'feePerUnitUser2', 'totalFeeUser2', 'subtotalFee', 'packingFee', 'deliveryFee', 'officialMeetingFee', 'totalFee', 'totalCogs', 'nominal', 'shareProfit', 'profit', 'amount'];
        numericFields.forEach(field => {
            if (dataRecord[field]) dataRecord[field] = window.parseNum(dataRecord[field]).toString();
        });
        if (type === 'invoice') {
            const autoUpdEl = document.getElementById('invAutoUpdateCredit');
            const isAutoUpd = autoUpdEl && autoUpdEl.value === 'yes';
            const invWapuEl = document.getElementById('invTaxWapu');
            const invDeductEl = document.getElementById('invDeductPpn');
            dataRecord.taxMode = (isAutoUpd && invWapuEl && invWapuEl.checked) ? 'WAPU' : 'NON_WAPU';
            dataRecord.deductPpn = (isAutoUpd && dataRecord.taxMode === 'WAPU' && invDeductEl && invDeductEl.checked) ? '1' : '0';
            if (!isAutoUpd) {
                delete dataRecord.customPaidAmount;
            }
        }
        if (type === 'purchasing') {
            const purWapuEl = document.getElementById('purTaxWapu');
            dataRecord.taxMode = (purWapuEl && purWapuEl.checked) ? 'WAPU' : 'NON_WAPU';
            if (dataRecord.taxMode !== 'WAPU') {
                dataRecord.ppnPct = '0';
                dataRecord.ppnIdr = '0';
            }
            const purTransEl = document.getElementById('purAlreadyTransferred');
            const isTransferred = !!(purTransEl && purTransEl.checked);
            dataRecord.alreadyTransferred = isTransferred ? '1' : '0';
            const checkedFund = form.querySelector('input[name="fundingSource"]:checked')?.value || 'CASH_POOL';
            dataRecord.fundingSource = isTransferred ? checkedFund : '';
            const checkedCreditCb = form.querySelector('.pur-credit-cb[name="creditCategory"]:checked');
            dataRecord.creditCategory = (isTransferred && checkedFund === 'DIRECT_LOAN' && checkedCreditCb) ? checkedCreditCb.value : '';
            if (isTransferred && checkedFund === 'DIRECT_LOAN' && !dataRecord.creditCategory) {
                window.showFeedbackModal({
                    status: 'warning',
                    title: 'Select Credit Facility',
                    subtitle: 'Purchasing Data',
                    message: 'Please select a Credit Facility (Plafond, SCF, or Rekening Koran) when Direct Loan funding is selected.',
                    reasons: ['Direct Loan auto-posts Bank Loan Used to Outflow Cash and increments Used Credit.']
                });
                return;
            }
        }

        const action = await window.showModal('saveModal');
        if (action === 'btnSaveCancel') return;

        const labelMap = { po: 'Purchase Orders', invoice: 'Invoices', purchasing: 'Purchasing Data', investor: 'Investor', expenses: 'Outflow Cash', inflow: 'Inflow Cash' };
        const tabLabel = labelMap[type] || 'Database';

        fetch(`/admin/api/manage_records.php?action=save&type=${type}`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dataRecord)
        })
        .then(async res => {
            const raw = await res.text();
            let data;
            try {
                data = JSON.parse(raw);
            } catch (e) {
                throw new Error('The server returned an unexpected response while saving your entry.');
            }
            return data;
        })
        .then(async (data) => {
            if (data.success) {
                let msg = data.overwritten
                    ? `Existing record in ${tabLabel} matched and was overwritten.`
                    : `Data successfully saved to ${tabLabel}.`;
                if (type === 'invoice' && data.po_synced && data.synced_po_status) {
                    msg += ` Matching PO status updated to "${data.synced_po_status}".`;
                }
                if (data.credit_updated && data.credit_updated.category) {
                    const verb = data.credit_updated.direction === 'release' ? 'restored on' : 'deducted from';
                    msg += ` Credit ${verb} ${data.credit_updated.category} (Rp ${window.formatNum(data.credit_updated.amount)}).`;
                }
                if (data.auto_expense && data.auto_expense.action === 'created') {
                    msg += ` Outflow Cash auto-posted.`;
                } else if (data.auto_expense && data.auto_expense.action === 'updated') {
                    msg += ` Linked Outflow Cash updated.`;
                } else if (data.auto_expense && data.auto_expense.action === 'removed') {
                    msg += ` Linked auto Outflow Cash removed and reversed.`;
                }
                const receiptInputMap = {
                    purchasing: { fileId: 'purReceiptFile', noteId: 'purReceiptNotes', refKey: dataRecord.poNumber ? `${dataRecord.poNumber}${dataRecord.orderItem ? '-' + dataRecord.orderItem : ''}` : '' },
                    investor:   { fileId: 'invstReceiptFile', noteId: 'invstReceiptNotes', refKey: dataRecord.noSahamRegister || '' },
                    expenses:   { fileId: 'expReceiptFile', noteId: 'expReceiptNotes', refKey: String(data.id || '') },
                    inflow:     { fileId: 'inflowReceiptFile', noteId: 'inflowReceiptNotes', refKey: data.id ? `INF-${data.id}` : '' }
                };
                const rcCfg = receiptInputMap[type];
                if (rcCfg) {
                    const rcFileEl = document.getElementById(rcCfg.fileId);
                    if (rcFileEl && rcFileEl.files && rcFileEl.files.length > 0) {
                        try {
                            const rcFd = new FormData();
                            rcFd.append('record_type', type);
                            rcFd.append('record_id', String(data.id || 0));
                            rcFd.append('reference_key', rcCfg.refKey || '');
                            rcFd.append('notes', document.getElementById(rcCfg.noteId)?.value || '');
                            Array.from(rcFileEl.files).forEach(f => rcFd.append('files[]', f));
                            const upResp = await fetch('/admin/api/upload_proof.php?action=upload', { method: 'POST', credentials: 'same-origin', body: rcFd });
                            const upJson = await upResp.json();
                            if (upJson && upJson.success) {
                                msg += ' Transfer receipt uploaded.';
                            } else {
                                msg += ` (Receipt upload warning: ${(upJson && upJson.message) || 'failed'})`;
                            }
                        } catch (upErr) {
                            msg += ' (Receipt upload failed — you can attach it in Database Records.)';
                        }
                    }
                }
                document.getElementById('successModalMessage').innerText = msg;
                await window.showModal('successModal');
                form.reset();
                form.querySelectorAll('.cti-datepicker').forEach(el => {
                    if (el._flatpickr) el._flatpickr.clear();
                });
                form.querySelectorAll('option[data-pdf-fallback="true"], option[data-po-fallback="true"]').forEach(opt => opt.remove());
                const invPoEl = document.getElementById('invPoNumber');
                if (invPoEl && invPoEl.tomselect) invPoEl.tomselect.clear(true);
                const purPoEl = document.getElementById('purPoNumber');
                if (purPoEl && purPoEl.tomselect) purPoEl.tomselect.clear(true);
                const purTransChk = document.getElementById('purAlreadyTransferred');
                if (purTransChk) purTransChk.dispatchEvent(new Event('change'));
                const expPoEl = document.getElementById('expensePoNumber');
                if (expPoEl && expPoEl.tomselect) expPoEl.tomselect.clear(true);
                const expOutflowEl = document.getElementById('expOutflowType');
                if (expOutflowEl) expOutflowEl.dispatchEvent(new Event('change'));
                const infPoEl = document.getElementById('inflowPoNumber');
                if (infPoEl && infPoEl.tomselect) infPoEl.tomselect.clear(true);
                const infTypeEl = document.getElementById('inflowType');
                if (infTypeEl) infTypeEl.dispatchEvent(new Event('change'));
                const hintEl = document.getElementById('invPoSyncHint');
                if (hintEl) hintEl.classList.add('hidden');
                const invQtyLim = document.getElementById('invQtyLimitTxt');
                if (invQtyLim) invQtyLim.innerText = '';
                const purHint = document.getElementById('purPaymentProgressHint');
                if (purHint) purHint.classList.add('hidden');
                if (type === 'po' && typeof window.onPoRecordSaved === 'function') {
                    window.onPoRecordSaved(dataRecord);
                }
                if (type === 'invoice') {
                    if (typeof window.onInvoiceRecordSaved === 'function') window.onInvoiceRecordSaved(dataRecord);
                    if (typeof window.onInvPoItemSaved === 'function') window.onInvPoItemSaved(dataRecord);
                }
                if (type === 'purchasing' && typeof window.onPurPoItemSaved === 'function') {
                    window.onPurPoItemSaved(dataRecord);
                }
            } else {
                window.showFeedbackModal({
                    status: 'error',
                    title: 'Could Not Save Entry',
                    subtitle: tabLabel,
                    message: data.message || 'The record could not be saved.',
                    reasons: Array.isArray(data.reasons) && data.reasons.length ? data.reasons : ['Please check that all required fields and numbers/dates are entered correctly.'],
                    tip: data.tip || 'Review the fields in your form and try submitting again.'
                });
            }
        })
        .catch(err => {
            console.error('Error saving record:', err);
            window.showFeedbackModal({
                status: 'error',
                title: 'Could Not Save Entry',
                subtitle: tabLabel,
                message: (err && err.message) ? err.message : 'Unable to reach the server while saving.',
                reasons: ['Please check your internet connection and make sure you are still signed in.'],
                tip: 'If the problem persists after refreshing the page, contact your administrator.'
            });
        });
    };

    document.addEventListener('DOMContentLoaded', () => {
        window.updateDropdown('expenseStatus', ['Operasional', 'Hutang', 'Investasi', 'Pembelian Material'].map(n => ({ value: n, text: n })));
        window.poMasterDataReadyPromise = fetch('/admin/api/manage_master.php?action=get_all', { credentials: 'same-origin', cache: 'no-store' })
        .then(r => r.json())
        .then(res => {
            if (!res.success) return;
            window.masterOperations = res.operations || [];
            window.masterCategories = res.categories || [];
            window.masterManufactures = res.manufactures || [];
            window.masterUom = res.uom || [];
            window.masterPoStatuses = res.poStatuses || [];
            window.masterInvStatuses = res.invStatuses || [];
            window.masterInvestorStatuses = res.investorStatuses || [];
            window.masterExpenseStatuses = res.expenseStatuses || [];

            window.updateDropdown('poCategory', window.masterCategories.map(c => ({value: c.name, text: c.name})));
            window.updateDropdown('poManufactures', window.masterManufactures.map(m => ({value: m.name, text: m.name})));
            window.updateDropdown('purManufacture', window.masterManufactures.map(m => ({value: m.name, text: m.name})));
            
            const uomOptions = window.masterUom.map(u => ({value: u.code, text: `${u.code} (${u.description || u.code})`}));
            window.updateDropdown('poUnit', uomOptions);
            window.updateDropdown('invUnit', window.masterUom.map(u => ({value: u.code, text: u.code})));
            window.updateDropdown('purUom', uomOptions);
            
            const poStatusList = window.masterPoStatuses.length > 0
                ? window.masterPoStatuses.map(s => ({ value: s.name, text: s.name }))
                : ['New', 'Confirmed', 'Received', 'Changed', 'Partial', 'Shipped', 'Invoiced', 'Completed', 'Rejected', 'Failed'].map(n => ({ value: n, text: n }));
            const invStatusList = window.masterInvStatuses.length > 0
                ? window.masterInvStatuses.map(s => ({ value: s.name, text: s.name }))
                : ['Invoiced', 'Unpaid', 'Paid', 'Partial', 'Overdue', 'Pending Approval', 'Rejected', 'Canceled'].map(n => ({ value: n, text: n }));
            const investorStatusList = window.masterInvestorStatuses.length > 0
                ? window.masterInvestorStatuses.map(s => ({ value: s.name, text: s.name }))
                : ['Lunas', 'Belum Lunas', 'Diperpanjang'].map(n => ({ value: n, text: n }));
            const expenseStatusList = window.masterExpenseStatuses.length > 0
                ? window.masterExpenseStatuses.map(s => ({ value: s.name, text: s.name }))
                : ['Operasional', 'Hutang', 'Investasi', 'Pembelian Material'].map(n => ({ value: n, text: n }));

            window.updateDropdown('poStatus', poStatusList);
            window.updateDropdown('invStatus', invStatusList);
            window.updateDropdown('investorStatus', investorStatusList);
            window.updateDropdown('expenseStatus', expenseStatusList);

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

        const formPOEl = document.getElementById('formPO');
        if (formPOEl) {
            formPOEl.addEventListener('reset', () => {
                setTimeout(() => {
                    formPOEl.querySelectorAll('.cti-datepicker').forEach(el => {
                        if (el._flatpickr) el._flatpickr.clear();
                    });
                    formPOEl.querySelectorAll('option[data-pdf-fallback="true"]').forEach(opt => opt.remove());
                }, 0);
            });
            initPoPdfImporter();
        }

        const formInvEl = document.getElementById('formInvoice');
        let invCustomPaidManual = false;
        const syncInvCreditTaxUi = (forceRefillAmount = false) => {
            const autoEl = document.getElementById('invAutoUpdateCredit');
            const taxBox = document.getElementById('invTaxCreditOptions');
            const wapuChk = document.getElementById('invTaxWapu');
            const nonWapuChk = document.getElementById('invTaxNonWapu');
            const deductWrap = document.getElementById('invDeductPpnWrap');
            const deductChk = document.getElementById('invDeductPpn');
            const customEl = document.getElementById('invCustomPaidAmount');
            const subEl = document.getElementById('invSubtotal');
            const totEl = document.getElementById('invTotal');
            if (!autoEl || !taxBox) return;
            const isYes = autoEl.value === 'yes';
            taxBox.classList.toggle('hidden', !isYes);
            if (!isYes) return;
            const isWapu = !!(wapuChk && wapuChk.checked);
            if (deductWrap) deductWrap.classList.toggle('hidden', !isWapu);
            if (!isWapu && deductChk) deductChk.checked = false;
            if (customEl) {
                if (isWapu && deductChk && deductChk.checked) {
                    customEl.value = subEl?.value || '0';
                    invCustomPaidManual = false;
                } else if (forceRefillAmount || !invCustomPaidManual || !customEl.value) {
                    customEl.value = totEl?.value || subEl?.value || '';
                }
            }
        };
        if (formInvEl) {
            const autoEl = document.getElementById('invAutoUpdateCredit');
            const wapuChk = document.getElementById('invTaxWapu');
            const nonWapuChk = document.getElementById('invTaxNonWapu');
            const deductChk = document.getElementById('invDeductPpn');
            const customEl = document.getElementById('invCustomPaidAmount');
            if (autoEl) autoEl.addEventListener('change', () => { invCustomPaidManual = false; syncInvCreditTaxUi(true); });
            if (nonWapuChk) nonWapuChk.addEventListener('change', () => {
                if (nonWapuChk.checked && wapuChk) wapuChk.checked = false;
                else if (!nonWapuChk.checked && wapuChk && !wapuChk.checked) nonWapuChk.checked = true;
                invCustomPaidManual = false;
                syncInvCreditTaxUi(true);
            });
            if (wapuChk) wapuChk.addEventListener('change', () => {
                if (wapuChk.checked && nonWapuChk) nonWapuChk.checked = false;
                else if (!wapuChk.checked && nonWapuChk && !nonWapuChk.checked) nonWapuChk.checked = true;
                syncInvCreditTaxUi(false);
            });
            if (deductChk) deductChk.addEventListener('change', () => {
                invCustomPaidManual = false;
                syncInvCreditTaxUi(true);
            });
            if (customEl) customEl.addEventListener('input', () => { invCustomPaidManual = true; });
            syncInvCreditTaxUi(false);

            formInvEl.addEventListener('reset', () => {
                setTimeout(() => {
                    formInvEl.querySelectorAll('.cti-datepicker').forEach(el => {
                        if (el._flatpickr) el._flatpickr.clear();
                    });
                    formInvEl.querySelectorAll('option[data-pdf-fallback="true"]').forEach(opt => opt.remove());
                    const invQtyLim = document.getElementById('invQtyLimitTxt');
                    if (invQtyLim) invQtyLim.innerText = '';
                    invCustomPaidManual = false;
                    if (nonWapuChk) nonWapuChk.checked = true;
                    if (wapuChk) wapuChk.checked = false;
                    if (deductChk) deductChk.checked = false;
                    if (customEl) customEl.value = '';
                    syncInvCreditTaxUi(false);
                }, 0);
            });
            initInvCxmlImporter();
        }

        const formInvstEl = document.getElementById('formInvestor');
        if (formInvstEl) {
            const invstNomEl = document.getElementById('investorNominal');
            const invstPctEl = document.getElementById('investorShareProfit');
            const invstProfEl = document.getElementById('investorProfit');
            const invstTotEl = document.getElementById('investorTotal');

            const calcInvestor = (fromProfitEdit = false) => {
                if (!invstNomEl || !invstTotEl) return;
                const nom = window.parseNum(invstNomEl.value);
                const pct = window.parseNum(invstPctEl?.value);
                let prof = window.parseNum(invstProfEl?.value);

                if (!fromProfitEdit && invstProfEl && pct > 0) {
                    prof = Math.round(nom * (pct / 100) * 100) / 100;
                    invstProfEl.value = window.formatNum(prof);
                }
                const tot = Math.round((nom + prof) * 100) / 100;
                invstTotEl.value = window.formatNum(tot);
            };

            if (invstNomEl) invstNomEl.addEventListener('input', () => calcInvestor(false));
            if (invstPctEl) invstPctEl.addEventListener('input', () => calcInvestor(false));
            if (invstProfEl) invstProfEl.addEventListener('input', () => calcInvestor(true));

            formInvstEl.addEventListener('reset', () => {
                setTimeout(() => {
                    formInvstEl.querySelectorAll('.cti-datepicker').forEach(el => {
                        if (el._flatpickr) el._flatpickr.clear();
                    });
                }, 0);
            });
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
          syncInvCreditTaxUi(false);
        };
        window.calcInv = calcInv;
        const elInvQty = document.getElementById('invQty'), elInvPrice = document.getElementById('invPrice'), elInvTaxRate = document.getElementById('invTaxRate');
        if(elInvQty) elInvQty.addEventListener('input', calcInv); 
        if(elInvPrice) elInvPrice.addEventListener('input', calcInv); 
        if(elInvTaxRate) elInvTaxRate.addEventListener('input', calcInv);

        const calcInvDates = () => {
          const invDateEl = document.getElementById('invDate');
          const dueDateEl = document.getElementById('invDueDate');
          const sched45El = document.getElementById('invSched45');
          const sched60El = document.getElementById('invSched60');
          const pastDueEl = document.getElementById('invPastDue');
          const statusEl = document.getElementById('invStatus');

          const toIso = (val) => {
              const s = String(val || '').trim();
              if (!s) return '';
              if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
              const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
              if (m) {
                  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
                  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
              }
              return '';
          };
          const addDaysIso = (isoStr, days) => {
              const parts = isoStr.split('-').map(Number);
              if (parts.length !== 3) return '';
              const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
              return d.toISOString().split('T')[0];
          };

          const invIso = toIso(invDateEl?.value);
          if (invIso) {
              if (sched45El) sched45El.value = addDaysIso(invIso, 45);
              if (sched60El) sched60El.value = addDaysIso(invIso, 60);
          }

          const dueIso = toIso(dueDateEl?.value);
          const statusNorm = String(statusEl?.value || '').trim().toLowerCase();
          if (pastDueEl) {
              if (dueIso && statusNorm !== 'paid' && statusNorm !== 'canceled') {
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  const dueD = new Date(`${dueIso}T00:00:00`);
                  const diffDays = Math.ceil((today.getTime() - dueD.getTime()) / 86400000);
                  pastDueEl.value = String(Math.max(0, diffDays));
              } else if (statusNorm === 'paid' || statusNorm === 'canceled') {
                  pastDueEl.value = '';
              }
          }
        };
        const elInvDate = document.getElementById('invDate'), elInvDueDate = document.getElementById('invDueDate'), elInvStatus = document.getElementById('invStatus');
        if (elInvDate) elInvDate.addEventListener('change', calcInvDates);
        if (elInvDueDate) elInvDueDate.addEventListener('change', calcInvDates);
        if (elInvStatus) elInvStatus.addEventListener('change', calcInvDates);

        let invPoSelect = document.getElementById('invPoNumber');
        let purPoSelect = document.getElementById('purPoNumber');
        let expensePoSelect = document.getElementById('expensePoNumber');
        let inflowPoSelect = document.getElementById('inflowPoNumber');
        if (invPoSelect || purPoSelect || expensePoSelect || inflowPoSelect) {
            fetch('/admin/api/manage_records.php?action=list&type=po', { credentials: 'same-origin', cache: 'no-store' })
            .then(res => res.json())
            .then(data => {
                const poDb = data.success ? data.data : [];
                window.invPoDb = poDb;

                const { groupedByPo, options } = buildPoGroupsAndOptions(poDb);

                let datalist = document.getElementById('poDatalist');
                if (!datalist) {
                    datalist = document.createElement('datalist');
                    datalist.id = 'poDatalist';
                    document.body.appendChild(datalist);
                }
                datalist.innerHTML = options.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.text)}</option>`).join('');

                const initPoRefControl = (el, placeholderText, onSelectPo) => {
                    if (!el) return null;
                    if (typeof TomSelect !== 'undefined') {
                        el.className = '';
                        const ts = new TomSelect(el, {
                            create: true,
                            createOnBlur: true,
                            persist: false,
                            allowEmptyOption: true,
                            placeholder: placeholderText,
                            options,
                            valueField: 'value',
                            labelField: 'text',
                            searchField: ['text', 'value'],
                            onChange: (val) => onSelectPo(val)
                        });
                        return el;
                    }
                    if (el.tagName.toLowerCase() === 'select') {
                        const inputEl = document.createElement('input');
                        inputEl.type = 'text';
                        Array.from(el.attributes).forEach(attr => inputEl.setAttribute(attr.name, attr.value));
                        inputEl.setAttribute('list', 'poDatalist');
                        if (!inputEl.placeholder) inputEl.placeholder = placeholderText;
                        el.parentNode.replaceChild(inputEl, el);
                        inputEl.addEventListener('change', () => onSelectPo(inputEl.value));
                        return inputEl;
                    }
                    el.setAttribute('list', 'poDatalist');
                    el.addEventListener('change', () => onSelectPo(el.value));
                    return el;
                };

                const renderMultiPoItemSelector = (boxId, titleId, listId, poNum, items, activeIdx, onPickItem) => {
                    const box = document.getElementById(boxId);
                    const titleEl = document.getElementById(titleId);
                    const listEl = document.getElementById(listId);
                    if (!box || !listEl) return;

                    if (!items || items.length <= 1) {
                        box.classList.add('hidden');
                        box.classList.remove('flex');
                        listEl.innerHTML = '';
                        return;
                    }

                    box.classList.remove('hidden');
                    box.classList.add('flex');
                    const savedCount = items.filter(it => it._savedInForm).length;
                    if (titleEl) {
                        titleEl.textContent = `PO ${poNum} Items (${savedCount}/${items.length} saved):`;
                    }

                    listEl.innerHTML = items.map((po, idx) => {
                        const itm = po.poItemNumber || po.po_item_number || String(idx + 1);
                        const mat = po.customerPartNumber || po.customer_part_number || po.partNumber || '';
                        const desc = (po.description || '').replace(/\s+/g, ' ').trim();
                        const shortDesc = desc.length > 42 ? desc.slice(0, 42) + '...' : desc;
                        const qtyRaw = po.quantity || po.qty || '';
                        const qty = window.formatNum(qtyRaw) || qtyRaw;
                        const uom = po.unit || po.uom || '';
                        const isActive = idx === activeIdx;

                        let cardCls = 'border-gray-200 bg-white hover:border-brand-400 dark:border-gray-700 dark:bg-gray-900';
                        let badge = `<span class="rounded px-1.5 py-0.5 text-[10px] font-bold bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">Not Saved</span>`;
                        if (po._savedInForm) {
                            cardCls = 'border-green-300 bg-green-50/50 dark:border-green-500/40 dark:bg-green-500/10';
                            badge = `<span class="rounded px-1.5 py-0.5 text-[10px] font-bold bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-400">Saved ✓</span>`;
                        } else if (isActive) {
                            cardCls = 'border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20 dark:border-brand-500 dark:bg-brand-500/10';
                            badge = `<span class="rounded px-1.5 py-0.5 text-[10px] font-bold bg-brand-500 text-white">Loaded</span>`;
                        }

                        return `
                          <button type="button" data-po-item-idx="${idx}" class="text-left p-2.5 rounded-lg border transition-all cursor-pointer flex flex-col gap-1 ${cardCls}">
                            <div class="flex items-center justify-between gap-2 w-full">
                              <span class="font-bold text-gray-800 dark:text-gray-100 truncate">Item ${escapeHtml(itm)}${mat ? ' • ' + escapeHtml(mat) : ''}</span>
                              ${badge}
                            </div>
                            <div class="text-[10px] text-gray-500 dark:text-gray-300 truncate w-full">${escapeHtml(shortDesc)}${qty ? ' (' + escapeHtml(qty) + ' ' + escapeHtml(uom) + ')' : ''}</div>
                          </button>
                        `;
                    }).join('');

                    listEl.querySelectorAll('[data-po-item-idx]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            const idx = parseInt(btn.getAttribute('data-po-item-idx'), 10);
                            onPickItem(idx);
                        });
                    });
                };

                if (invPoSelect) {
                    let activeInvPoItems = [];
                    let activeInvPoIdx = -1;
                    let activeInvPoNum = '';

                    const applyInvPoRecord = (selectedPo) => {
                        const qtyInput = document.getElementById('invQty'), qtyLimitTxt = document.getElementById('invQtyLimitTxt'), invUnit = document.getElementById('invUnit');
                        if (!selectedPo) return;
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
                    };

                    const previewPoTargetStatus = (invStatus) => {
                        const norm = String(invStatus || '').trim().toLowerCase();
                        if (norm === 'paid') return 'Paid / Completed';
                        if (['invoiced', 'unpaid', 'overdue', 'pending approval'].includes(norm)) return 'Invoiced';
                        if (norm === 'partial') return 'Partial';
                        return '';
                    };

                    const updateInvPoSyncHint = () => {
                        const hintEl = document.getElementById('invPoSyncHint');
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
                    window.updateInvPoSyncHint = updateInvPoSyncHint;

                    const pickInvPoItem = (idx) => {
                        if (!activeInvPoItems[idx]) return;
                        activeInvPoIdx = idx;
                        applyInvPoRecord(activeInvPoItems[idx]);
                        renderMultiPoItemSelector('invPoChecklistBox', 'invPoChecklistTitle', 'invPoChecklistItems', activeInvPoNum, activeInvPoItems, activeInvPoIdx, pickInvPoItem);
                        updateInvPoSyncHint();
                    };

                    const handleInvPoChange = (rawVal) => {
                        const val = String(rawVal || '').trim();
                        const exactPair = poDb.find(p => `${p.poNumber}-${p.poItemNumber}` === val);
                        if (exactPair) {
                            activeInvPoNum = exactPair.poNumber;
                            activeInvPoItems = [exactPair];
                            activeInvPoIdx = 0;
                            if (invPoSelect.tomselect) invPoSelect.tomselect.setValue(exactPair.poNumber, true);
                            else invPoSelect.value = exactPair.poNumber;
                            applyInvPoRecord(exactPair);
                            renderMultiPoItemSelector('invPoChecklistBox', 'invPoChecklistTitle', 'invPoChecklistItems', activeInvPoNum, [], -1, pickInvPoItem);
                            updateInvPoSyncHint();
                            return;
                        }

                        const items = (groupedByPo.get(val) || poDb.filter(p => (p.poNumber || '').trim() === val)).map(it => ({ ...it, _savedInForm: false }));
                        activeInvPoNum = val;
                        activeInvPoItems = items;
                        activeInvPoIdx = -1;

                        if (items.length === 1) {
                            activeInvPoIdx = 0;
                            applyInvPoRecord(items[0]);
                            renderMultiPoItemSelector('invPoChecklistBox', 'invPoChecklistTitle', 'invPoChecklistItems', val, items, 0, pickInvPoItem);
                        } else if (items.length > 1) {
                            renderMultiPoItemSelector('invPoChecklistBox', 'invPoChecklistTitle', 'invPoChecklistItems', val, items, -1, pickInvPoItem);
                        } else {
                            renderMultiPoItemSelector('invPoChecklistBox', 'invPoChecklistTitle', 'invPoChecklistItems', val, [], -1, pickInvPoItem);
                        }
                        updateInvPoSyncHint();
                    };

                    invPoSelect = initPoRefControl(invPoSelect, 'Select or type PO Number...', handleInvPoChange);

                    let hintEl = document.getElementById('invPoSyncHint');
                    if (!hintEl && invPoSelect && invPoSelect.parentNode) {
                        hintEl = document.createElement('p');
                        hintEl.id = 'invPoSyncHint';
                        hintEl.className = 'hidden mt-1.5 text-xs font-medium leading-snug';
                        invPoSelect.parentNode.appendChild(hintEl);
                    }

                    if (invPoSelect) {
                        invPoSelect.addEventListener('input', updateInvPoSyncHint);
                    }
                    const orderItemEl = document.getElementById('invOrderItem');
                    if (orderItemEl) orderItemEl.addEventListener('input', updateInvPoSyncHint);
                    const invStatusEl = document.getElementById('invStatus');
                    if (invStatusEl) invStatusEl.addEventListener('change', updateInvPoSyncHint);

                    window.onInvPoItemSaved = function(savedRecord) {
                        if (!activeInvPoItems.length || activeInvPoIdx < 0) return;
                        activeInvPoItems[activeInvPoIdx]._savedInForm = true;
                        activeInvPoIdx = -1;
                        if (activeInvPoItems.length > 1) {
                            if (invPoSelect && invPoSelect.tomselect) invPoSelect.tomselect.setValue(activeInvPoNum, true);
                            else if (invPoSelect) invPoSelect.value = activeInvPoNum;
                            renderMultiPoItemSelector('invPoChecklistBox', 'invPoChecklistTitle', 'invPoChecklistItems', activeInvPoNum, activeInvPoItems, -1, pickInvPoItem);
                        }
                    };
                }

                if (purPoSelect) {
                    let activePurPoItems = [];
                    let activePurPoIdx = -1;
                    let activePurPoNum = '';

                    const setSelectWithFallback = (el, val) => {
                        if (!el || !val) return;
                        const exists = Array.from(el.options || []).some(o => o.value === val);
                        if (!exists) {
                            const opt = document.createElement('option');
                            opt.value = val;
                            opt.textContent = val;
                            opt.setAttribute('data-po-fallback', 'true');
                            el.appendChild(opt);
                        }
                        el.value = val;
                    };

                    const applyPurPoRecord = (selectedPo) => {
                        if (!selectedPo) return;
                        if (document.getElementById('purOrderItem')) document.getElementById('purOrderItem').value = selectedPo.poItemNumber || '';
                        if (document.getElementById('purMaterialNumber')) document.getElementById('purMaterialNumber').value = selectedPo.customerPartNumber || '';
                        if (document.getElementById('purPartNumber')) document.getElementById('purPartNumber').value = selectedPo.partNumber || '';
                        if (document.getElementById('purDescription')) document.getElementById('purDescription').value = selectedPo.description || '';
                        if (selectedPo.manufactures) setSelectWithFallback(document.getElementById('purManufacture'), selectedPo.manufactures);
                        if (selectedPo.unit) setSelectWithFallback(document.getElementById('purUom'), selectedPo.unit);
                        if (document.getElementById('purQty') && selectedPo.quantity) document.getElementById('purQty').value = window.formatNum(selectedPo.quantity);
                        if (window.calcPurchasing) window.calcPurchasing();
                    };

                    const pickPurPoItem = (idx) => {
                        if (!activePurPoItems[idx]) return;
                        activePurPoIdx = idx;
                        applyPurPoRecord(activePurPoItems[idx]);
                        renderMultiPoItemSelector('purPoChecklistBox', 'purPoChecklistTitle', 'purPoChecklistItems', activePurPoNum, activePurPoItems, activePurPoIdx, pickPurPoItem);
                    };

                    const handlePurPoChange = (rawVal) => {
                        const val = String(rawVal || '').trim();
                        const exactPair = poDb.find(p => `${p.poNumber}-${p.poItemNumber}` === val);
                        if (exactPair) {
                            activePurPoNum = exactPair.poNumber;
                            activePurPoItems = [exactPair];
                            activePurPoIdx = 0;
                            if (purPoSelect.tomselect) purPoSelect.tomselect.setValue(exactPair.poNumber, true);
                            else purPoSelect.value = exactPair.poNumber;
                            applyPurPoRecord(exactPair);
                            renderMultiPoItemSelector('purPoChecklistBox', 'purPoChecklistTitle', 'purPoChecklistItems', activePurPoNum, [], -1, pickPurPoItem);
                            return;
                        }

                        const items = (groupedByPo.get(val) || poDb.filter(p => (p.poNumber || '').trim() === val)).map(it => ({ ...it, _savedInForm: false }));
                        activePurPoNum = val;
                        activePurPoItems = items;
                        activePurPoIdx = -1;

                        if (items.length === 1) {
                            activePurPoIdx = 0;
                            applyPurPoRecord(items[0]);
                            renderMultiPoItemSelector('purPoChecklistBox', 'purPoChecklistTitle', 'purPoChecklistItems', val, items, 0, pickPurPoItem);
                        } else if (items.length > 1) {
                            renderMultiPoItemSelector('purPoChecklistBox', 'purPoChecklistTitle', 'purPoChecklistItems', val, items, -1, pickPurPoItem);
                        } else {
                            renderMultiPoItemSelector('purPoChecklistBox', 'purPoChecklistTitle', 'purPoChecklistItems', val, [], -1, pickPurPoItem);
                        }
                    };

                    purPoSelect = initPoRefControl(purPoSelect, 'Search PO or type PO Number...', handlePurPoChange);

                    window.onPurPoItemSaved = function(savedRecord) {
                        if (!activePurPoItems.length || activePurPoIdx < 0) return;
                        activePurPoItems[activePurPoIdx]._savedInForm = true;
                        activePurPoIdx = -1;
                        if (activePurPoItems.length > 1) {
                            if (purPoSelect && purPoSelect.tomselect) purPoSelect.tomselect.setValue(activePurPoNum, true);
                            else if (purPoSelect) purPoSelect.value = activePurPoNum;
                            renderMultiPoItemSelector('purPoChecklistBox', 'purPoChecklistTitle', 'purPoChecklistItems', activePurPoNum, activePurPoItems, -1, pickPurPoItem);
                        }
                    };
                }

                if (expensePoSelect) {
                    let activeExpPoItems = [];
                    let activeExpPoNum = '';

                    const pickExpPoItem = (idx) => {
                        const chosen = activeExpPoItems[idx];
                        if (!chosen) return;
                        const poItemEl = document.getElementById('expensePoItem');
                        if (poItemEl) poItemEl.value = chosen.poItemNumber || '';
                        renderMultiPoItemSelector('expensePoChecklistBox', 'expensePoChecklistTitle', 'expensePoChecklistItems', activeExpPoNum, activeExpPoItems, idx, pickExpPoItem);
                    };

                    const updateExpensePoItemDatalist = (items) => {
                        const dl = document.getElementById('expensePoItemDatalist');
                        if (!dl) return;
                        dl.innerHTML = (items || []).map(p => {
                            const itm = (p.poItemNumber || '').trim();
                            if (!itm) return '';
                            const label = [p.partNumber || p.customerPartNumber || '', (p.description || '').slice(0, 35)].filter(Boolean).join(' - ');
                            return `<option value="${escapeHtml(itm)}">${escapeHtml(label)}</option>`;
                        }).join('');
                    };

                    const handleExpPoChange = (rawVal) => {
                        const val = String(rawVal || '').trim();
                        const exactPair = poDb.find(p => `${p.poNumber}-${p.poItemNumber}` === val);
                        if (exactPair) {
                            activeExpPoNum = exactPair.poNumber;
                            activeExpPoItems = [exactPair];
                            if (expensePoSelect.tomselect) expensePoSelect.tomselect.setValue(exactPair.poNumber, true);
                            else expensePoSelect.value = exactPair.poNumber;
                            updateExpensePoItemDatalist([exactPair]);
                            const poItemEl = document.getElementById('expensePoItem');
                            if (poItemEl) poItemEl.value = exactPair.poItemNumber || '';
                            renderMultiPoItemSelector('expensePoChecklistBox', 'expensePoChecklistTitle', 'expensePoChecklistItems', activeExpPoNum, [], -1, pickExpPoItem);
                            return;
                        }

                        const items = (groupedByPo.get(val) || poDb.filter(p => (p.poNumber || '').trim() === val)).map(it => ({ ...it, _savedInForm: false }));
                        activeExpPoNum = val;
                        activeExpPoItems = items;
                        updateExpensePoItemDatalist(items);
                        const poItemEl = document.getElementById('expensePoItem');
                        if (items.length === 1) {
                            if (poItemEl) poItemEl.value = items[0].poItemNumber || '';
                            renderMultiPoItemSelector('expensePoChecklistBox', 'expensePoChecklistTitle', 'expensePoChecklistItems', val, items, 0, pickExpPoItem);
                        } else if (items.length > 1) {
                            if (poItemEl && !poItemEl.value) poItemEl.value = '';
                            renderMultiPoItemSelector('expensePoChecklistBox', 'expensePoChecklistTitle', 'expensePoChecklistItems', val, items, -1, pickExpPoItem);
                        } else {
                            renderMultiPoItemSelector('expensePoChecklistBox', 'expensePoChecklistTitle', 'expensePoChecklistItems', val, [], -1, pickExpPoItem);
                        }
                    };

                    expensePoSelect = initPoRefControl(expensePoSelect, 'Search PO or type manually...', handleExpPoChange);
                    const expOutflowEl = document.getElementById('expOutflowType');
                    const expCreditCatEl = document.getElementById('expCreditCategory');
                    const expOutflowHintEl = document.getElementById('expOutflowHint');
                    const syncExpOutflowUi = () => {
                        if (!expOutflowEl || !expCreditCatEl) return;
                        const mode = expOutflowEl.value || 'REGULAR_EXPENSE';
                        if (mode === 'REGULAR_EXPENSE') {
                            expCreditCatEl.disabled = true;
                            expCreditCatEl.value = '';
                            if (expOutflowHintEl) expOutflowHintEl.innerHTML = '<strong>Regular Expense:</strong> Adds Amount to Total Deductions (-) only; Bank Loan Used stays unchanged.';
                        } else {
                            expCreditCatEl.disabled = false;
                            if (!expCreditCatEl.value) expCreditCatEl.value = 'SCF';
                            if (expOutflowHintEl) {
                                expOutflowHintEl.innerHTML = mode === 'BANK_LOAN_USED'
                                    ? '<strong>Bank Loan Used:</strong> Adds Amount to Total Deductions (-) and increases Bank Loan Used (+Amount) on the selected Credit Facility.'
                                    : '<strong>Bank Loan Paid:</strong> Adds Amount to Total Deductions (-) and repays Bank Loan Used (-Amount) on the selected Credit Facility.';
                            }
                        }
                    };
                    if (expOutflowEl) {
                        expOutflowEl.addEventListener('change', syncExpOutflowUi);
                        syncExpOutflowUi();
                    }
                    const formExp = document.getElementById('formExpenses');
                    if (formExp) {
                        formExp.addEventListener('reset', () => {
                            activeExpPoItems = [];
                            activeExpPoNum = '';
                            updateExpensePoItemDatalist([]);
                            if (expensePoSelect && expensePoSelect.tomselect) expensePoSelect.tomselect.clear(true);
                            renderMultiPoItemSelector('expensePoChecklistBox', 'expensePoChecklistTitle', 'expensePoChecklistItems', '', [], -1, pickExpPoItem);
                            setTimeout(syncExpOutflowUi, 0);
                        });
                    }
                }

                if (inflowPoSelect) {
                    let activeInfPoItems = [];
                    let activeInfPoNum = '';

                    const pickInfPoItem = (idx) => {
                        const chosen = activeInfPoItems[idx];
                        if (!chosen) return;
                        const poItemEl = document.getElementById('inflowPoItem');
                        if (poItemEl) poItemEl.value = chosen.poItemNumber || '';
                        renderMultiPoItemSelector('inflowPoChecklistBox', 'inflowPoChecklistTitle', 'inflowPoChecklistItems', activeInfPoNum, activeInfPoItems, idx, pickInfPoItem);
                    };

                    const updateInflowPoItemDatalist = (items) => {
                        const dl = document.getElementById('inflowPoItemDatalist');
                        if (!dl) return;
                        dl.innerHTML = (items || []).map(p => {
                            const itm = (p.poItemNumber || '').trim();
                            if (!itm) return '';
                            const label = [p.partNumber || p.customerPartNumber || '', (p.description || '').slice(0, 35)].filter(Boolean).join(' - ');
                            return `<option value="${escapeHtml(itm)}">${escapeHtml(label)}</option>`;
                        }).join('');
                    };

                    const handleInfPoChange = (rawVal) => {
                        const val = String(rawVal || '').trim();
                        const exactPair = poDb.find(p => `${p.poNumber}-${p.poItemNumber}` === val);
                        if (exactPair) {
                            activeInfPoNum = exactPair.poNumber;
                            activeInfPoItems = [exactPair];
                            if (inflowPoSelect.tomselect) inflowPoSelect.tomselect.setValue(exactPair.poNumber, true);
                            else inflowPoSelect.value = exactPair.poNumber;
                            updateInflowPoItemDatalist([exactPair]);
                            const poItemEl = document.getElementById('inflowPoItem');
                            if (poItemEl) poItemEl.value = exactPair.poItemNumber || '';
                            renderMultiPoItemSelector('inflowPoChecklistBox', 'inflowPoChecklistTitle', 'inflowPoChecklistItems', activeInfPoNum, [], -1, pickInfPoItem);
                            return;
                        }

                        const items = (groupedByPo.get(val) || poDb.filter(p => (p.poNumber || '').trim() === val)).map(it => ({ ...it, _savedInForm: false }));
                        activeInfPoNum = val;
                        activeInfPoItems = items;
                        updateInflowPoItemDatalist(items);
                        const poItemEl = document.getElementById('inflowPoItem');
                        if (items.length === 1) {
                            if (poItemEl) poItemEl.value = items[0].poItemNumber || '';
                            renderMultiPoItemSelector('inflowPoChecklistBox', 'inflowPoChecklistTitle', 'inflowPoChecklistItems', val, items, 0, pickInfPoItem);
                        } else if (items.length > 1) {
                            if (poItemEl && !poItemEl.value) poItemEl.value = '';
                            renderMultiPoItemSelector('inflowPoChecklistBox', 'inflowPoChecklistTitle', 'inflowPoChecklistItems', val, items, -1, pickInfPoItem);
                        } else {
                            renderMultiPoItemSelector('inflowPoChecklistBox', 'inflowPoChecklistTitle', 'inflowPoChecklistItems', val, [], -1, pickInfPoItem);
                        }
                    };

                    inflowPoSelect = initPoRefControl(inflowPoSelect, 'Search PO or type manually...', handleInfPoChange);
                    const infTypeEl = document.getElementById('inflowType');
                    const infCreditCatEl = document.getElementById('inflowCreditCategory');
                    const infTypeHintEl = document.getElementById('inflowTypeHint');
                    const syncInfTypeUi = () => {
                        if (!infTypeEl || !infCreditCatEl) return;
                        const mode = infTypeEl.value || 'INVESTOR_CASH';
                        if (mode === 'INVESTOR_CASH') {
                            infCreditCatEl.disabled = true;
                            infCreditCatEl.value = '';
                            if (infTypeHintEl) infTypeHintEl.innerHTML = '<strong>Investor Cash:</strong> Adds Amount to Total Inflow Cash &amp; Investor Inflow; Bank Loan Used stays unchanged.';
                        } else {
                            infCreditCatEl.disabled = false;
                            if (!infCreditCatEl.value) infCreditCatEl.value = 'SCF';
                            if (infTypeHintEl) infTypeHintEl.innerHTML = '<strong>Loan / SCF / Plafond Drawdown:</strong> Adds Amount to Total Inflow Cash AND increases Bank Loan Used (+Amount) on the selected Credit Facility.';
                        }
                    };
                    if (infTypeEl) {
                        infTypeEl.addEventListener('change', syncInfTypeUi);
                        syncInfTypeUi();
                    }
                    document.getElementById('formInflow')?.addEventListener('reset', () => {
                        activeInfPoItems = [];
                        activeInfPoNum = '';
                        updateInflowPoItemDatalist([]);
                        if (inflowPoSelect && inflowPoSelect.tomselect) inflowPoSelect.tomselect.clear(true);
                        renderMultiPoItemSelector('inflowPoChecklistBox', 'inflowPoChecklistTitle', 'inflowPoChecklistItems', '', [], -1, pickInfPoItem);
                        setTimeout(syncInfTypeUi, 0);
                    });
                }
            });
        }

        // Purchasing Data Live Calculations
        const calcPurchasing = (fromTotalPriceInput = false) => {
            const qtyEl = document.getElementById('purQty');
            const feeEaEl = document.getElementById('purFeePerEa');
            const totFee1El = document.getElementById('purTotalFeeUser1');
            const fee2EaEl = document.getElementById('purFeePerUnitUser2');
            const totFee2El = document.getElementById('purTotalFeeUser2');
            const packEl = document.getElementById('purPackingFee');
            const delivEl = document.getElementById('purDeliveryFee');
            const meetEl = document.getElementById('purOfficialMeetingFee');
            const totFeeEl = document.getElementById('purTotalFee');
            const totCogsEl = document.getElementById('purTotalCogs');
            const dateFinEl = document.getElementById('purDateFinished');
            const actFinEl = document.getElementById('purActualFinished');
            const agingEl = document.getElementById('purAgingDelivery');
            const priceEl = document.getElementById('purPurchasePrice');
            const totPriceEl = document.getElementById('purTotalPrice');
            const purTaxWapuEl = document.getElementById('purTaxWapu');
            const purTaxNonWapuEl = document.getElementById('purTaxNonWapu');
            const purPpnBoxEl = document.getElementById('purPpnFieldsBox');
            const purPpnPctEl = document.getElementById('purPpnPct');
            const purPpnIdrEl = document.getElementById('purPpnIdr');
            const payEl = document.getElementById('purPaymentAmount');
            const payHintEl = document.getElementById('purPaymentProgressHint');

            const qtyVal = window.parseNum(qtyEl?.value);
            const unitPriceVal = window.parseNum(priceEl?.value);
            if (!fromTotalPriceInput && totPriceEl && (qtyEl || priceEl)) {
                const autoTot = Math.round((qtyVal > 0 ? unitPriceVal * qtyVal : unitPriceVal) * 100) / 100;
                if (unitPriceVal > 0) {
                    totPriceEl.value = window.formatNum(autoTot.toFixed(2));
                }
            }
            const totalPriceVal = window.parseNum(totPriceEl?.value) || (qtyVal > 0 ? unitPriceVal * qtyVal : unitPriceVal);
            const isPurWapu = !!(purTaxWapuEl && purTaxWapuEl.checked);
            if (purPpnBoxEl) purPpnBoxEl.classList.toggle('hidden', !isPurWapu);
            const ppnPctVal = isPurWapu ? Math.max(0, window.parseNum(purPpnPctEl?.value)) : 0;
            const ppnIdrVal = isPurWapu ? Math.round(totalPriceVal * (ppnPctVal / 100) * 100) / 100 : 0;
            if (purPpnIdrEl) purPpnIdrEl.value = isPurWapu ? window.formatNum(ppnIdrVal.toFixed(2)) : '0';

            const fee1Val = window.parseNum(feeEaEl?.value);
            const fee2Val = window.parseNum(fee2EaEl?.value);
            const packVal = window.parseNum(packEl?.value);
            const delivVal = window.parseNum(delivEl?.value);
            const meetVal = window.parseNum(meetEl?.value);
            const totFee1 = Math.round(fee1Val * qtyVal * 100) / 100;
            const totFee2 = Math.round(fee2Val * qtyVal * 100) / 100;
            const totFee = Math.round((totFee1 + totFee2 + packVal + delivVal + meetVal) * 100) / 100;

            if (totFee1El && qtyEl && feeEaEl) totFee1El.value = window.formatNum(totFee1.toFixed(2));
            if (totFee2El && qtyEl && fee2EaEl) totFee2El.value = window.formatNum(totFee2.toFixed(2));
            if (totFeeEl) totFeeEl.value = window.formatNum(totFee.toFixed(2));
            const totalNeedToBePaid = Math.round(((totalPriceVal > 0 ? totalPriceVal : window.parseNum(payEl?.value)) + ppnIdrVal + totFee) * 100) / 100;
            if (totCogsEl) {
                totCogsEl.value = window.formatNum(totalNeedToBePaid.toFixed(2));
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

            if (payHintEl && payEl) {
                const paid = window.parseNum(payEl.value);
                if (totalNeedToBePaid > 0) {
                    const pct = Math.round((paid / totalNeedToBePaid) * 100);
                    const remaining = Math.max(0, totalNeedToBePaid - paid);
                    payHintEl.classList.remove('hidden');
                    if (pct >= 100) {
                        payHintEl.className = 'mt-1 text-xs font-semibold text-green-600 dark:text-green-400';
                        payHintEl.textContent = '100% Settled in Full';
                    } else {
                        payHintEl.className = 'mt-1 text-xs font-semibold text-orange-600 dark:text-orange-400';
                        payHintEl.textContent = `${pct}% Settled (DP) — Remaining Due: Rp ${window.formatNum(remaining.toFixed(2))}`;
                    }
                } else {
                    payHintEl.classList.add('hidden');
                }
            }
        };
        window.calcPurchasing = calcPurchasing;

        window.setPurchasingPaymentPct = function(pct) {
            const totCogsEl = document.getElementById('purTotalCogs');
            const totPriceEl = document.getElementById('purTotalPrice');
            const priceEl = document.getElementById('purPurchasePrice');
            const payEl = document.getElementById('purPaymentAmount');
            if (!payEl) return;
            const totNeed = (pct >= 1 ? window.parseNum(totCogsEl?.value) : 0) || window.parseNum(totPriceEl?.value) || window.parseNum(priceEl?.value);
            if (totNeed <= 0) return alert('Please enter Unit Price / Total Price first.');
            const amt = Math.round(totNeed * pct * 100) / 100;
            payEl.value = window.formatNum(amt);
            calcPurchasing(true);
        };

        ['purQty', 'purFeePerEa', 'purFeePerUnitUser2', 'purPackingFee', 'purDeliveryFee', 'purOfficialMeetingFee', 'purPurchasePrice', 'purPaymentAmount'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('input', () => calcPurchasing(false));
        });
        document.getElementById('purTotalPrice')?.addEventListener('input', () => calcPurchasing(true));
        document.getElementById('purPpnPct')?.addEventListener('input', () => calcPurchasing(true));
        const purTaxNonWapuBtn = document.getElementById('purTaxNonWapu');
        const purTaxWapuBtn = document.getElementById('purTaxWapu');
        if (purTaxNonWapuBtn) purTaxNonWapuBtn.addEventListener('change', () => {
            if (purTaxNonWapuBtn.checked && purTaxWapuBtn) purTaxWapuBtn.checked = false;
            else if (!purTaxNonWapuBtn.checked && purTaxWapuBtn && !purTaxWapuBtn.checked) purTaxNonWapuBtn.checked = true;
            calcPurchasing(true);
        });
        if (purTaxWapuBtn) purTaxWapuBtn.addEventListener('change', () => {
            if (purTaxWapuBtn.checked && purTaxNonWapuBtn) purTaxNonWapuBtn.checked = false;
            else if (!purTaxWapuBtn.checked && purTaxNonWapuBtn && !purTaxNonWapuBtn.checked) purTaxWapuBtn.checked = true;
            calcPurchasing(true);
        });
        ['purDateFinished', 'purActualFinished'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('change', calcPurchasing);
                el.addEventListener('input', calcPurchasing);
            }
        });

        // Purchasing "Already Transferred Payment" + Funding Source (Cash Pool vs Direct Loan)
        const purTransferChk = document.getElementById('purAlreadyTransferred');
        const purFacilityBox = document.getElementById('purCreditFacilityBox');
        const purDirectLoanFacilities = document.getElementById('purDirectLoanFacilities');
        const purFundRadios = Array.from(document.querySelectorAll('#formPurchasing input[name="fundingSource"]'));
        const purTransferHint = document.getElementById('purTransferHint');
        const purCreditCheckboxes = Array.from(document.querySelectorAll('#formPurchasing .pur-credit-cb[name="creditCategory"]'));
        const syncPurTransferUi = () => {
            if (!purTransferChk || !purFacilityBox) return;
            const checked = purTransferChk.checked;
            purFacilityBox.classList.toggle('hidden', !checked);
            if (!checked) {
                purCreditCheckboxes.forEach(cb => { cb.checked = false; });
                if (purDirectLoanFacilities) purDirectLoanFacilities.classList.add('hidden');
                if (purTransferHint) {
                    purTransferHint.textContent = 'Leave unchecked if payment has not been transferred (will not auto-post to Outflow Cash).';
                }
                return;
            }
            const fundMode = purFundRadios.find(r => r.checked)?.value || 'CASH_POOL';
            const isDirect = fundMode === 'DIRECT_LOAN';
            if (purDirectLoanFacilities) purDirectLoanFacilities.classList.toggle('hidden', !isDirect);
            if (!isDirect) {
                purCreditCheckboxes.forEach(cb => { cb.checked = false; });
                if (purTransferHint) {
                    purTransferHint.textContent = 'Cash Pool: Auto-posts Total Payment Amount to Outflow Cash as Regular Expense (Total Deductions increases; Bank Loan Used stays unchanged).';
                }
                return;
            }
            const activeCat = purCreditCheckboxes.find(cb => cb.checked)?.value || '';
            if (purTransferHint) {
                purTransferHint.textContent = activeCat
                    ? `Direct Loan (${activeCat}): Auto-posts Total Payment Amount to Outflow Cash as Bank Loan Used ("Memakai credit bank ke ${activeCat}").`
                    : 'Direct Loan selected — pick a Credit Facility below (Plafond, SCF, or Rekening Koran).';
            }
        };
        if (purTransferChk) purTransferChk.addEventListener('change', syncPurTransferUi);
        purFundRadios.forEach(r => r.addEventListener('change', syncPurTransferUi));
        purCreditCheckboxes.forEach(cb => {
            cb.addEventListener('change', () => {
                if (cb.checked) {
                    purCreditCheckboxes.forEach(other => {
                        if (other !== cb) other.checked = false;
                    });
                }
                syncPurTransferUi();
            });
        });
        document.getElementById('formPurchasing')?.addEventListener('reset', () => {
            setTimeout(() => {
                if (purTaxNonWapuBtn) purTaxNonWapuBtn.checked = true;
                if (purTaxWapuBtn) purTaxWapuBtn.checked = false;
                document.getElementById('purPpnFieldsBox')?.classList.add('hidden');
                syncPurTransferUi();
                const purPoEl = document.getElementById('purPoNumber');
                if (purPoEl && purPoEl.tomselect) purPoEl.tomselect.clear(true);
                document.getElementById('purPaymentProgressHint')?.classList.add('hidden');
            }, 0);
        });
    });
}

