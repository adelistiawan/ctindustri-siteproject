import {
    initTomSelectClean,
    safeSetVal,
    getFormattedDeliveryDate,
    buildPoGroupsAndOptions,
    escapeHtml,
    renderPoChecklist,
    getCheckedPoChecklistItems,
    ensureExcelJSLoaded,
    createHeaderBannerBase64,
    createCroppedSignatureBase64
} from "./cti-shared-helpers";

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

    window.savedDosCache = [];
    window.getSavedDOs = function() {
        return Array.isArray(window.savedDosCache) ? window.savedDosCache : [];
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

    window.initSavedDODropdown = async function() {
        try {
            const resp = await fetch('/admin/api/manage_documents.php?action=get_dos', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const res = await resp.json();
            if (res && res.success && Array.isArray(res.data)) {
                window.savedDosCache = res.data;
            }
        } catch (err) {
            console.error('Failed to load Delivery Orders from database:', err);
        }

        const dos = window.getSavedDOs();
        const options = dos.map((d, index) => ({
            value: `saved:${index}`,
            text: `${d.presetName ? d.presetName + ' — ' : ''}DO: ${d.poNum || d.poNum2 || 'No PO'} (${d.date || 'No Date'})`
        }));

        window.doSavedSelectInstance = initTomSelectClean('doSavedSelect', options, function(val) {
            if (val === '' || val === null) {
                window.doCurrentPresetName = '';
                return;
            }
            if (String(val).startsWith('saved:')) {
                const idx = parseInt(String(val).slice(6), 10);
                const doc = window.getSavedDOs()[idx];
                if (doc) {
                    const resolvedPoNum = doc.poNum || doc.poNum2 || '';
                    const resolvedPoItem = doc.poItem1 || doc.poItem2 || '';
                    window.doCurrentPresetName = doc.presetName || (resolvedPoNum ? `DO-${resolvedPoNum}` : '');
                    safeSetVal('doPoNum', resolvedPoNum, true);
                    safeSetVal('doPoNum2', doc.poNum2 || resolvedPoNum, true);
                    safeSetVal('doPoItem1', resolvedPoItem, true);
                    safeSetVal('doPoItem2', doc.poItem2 || resolvedPoItem, true);
                    safeSetVal('doPoQty1', doc.poQty1 || '', true);
                    safeSetVal('doPoUom1', doc.poUom1 || '', true);
                    safeSetVal('doShipTo', doc.shipTo || '');
                    safeSetVal('doArea', doc.area || '');
                    safeSetVal('doDate', doc.date || '');
                    safeSetVal('doTruck', doc.truck || '');

                    document.getElementById('doItemsBody').innerHTML = '';
                    window.doRowCount = 0;
                    if (doc.items && doc.items.length > 0) {
                        doc.items.forEach(item => window.addDoItemRow(item));
                    } else {
                        window.addDoItemRow();
                    }
                }
            } else {
                window.doCurrentPresetName = String(val).trim();
            }
        }, {
            create: true,
            createOnBlur: true,
            persist: true,
            plugins: []
        });
    };

    window.saveDeliveryOrder = async function() {
        const poNum = document.getElementById('doPoNum').value || document.getElementById('doPoNum2')?.value || '';
        if (!poNum) return alert("Please enter a PO Number to save.");
        const doTs = window.doSavedSelectInstance;
        const rawTypedDo = (doTs?.control_input?.value || '').trim();
        const selectedDoVal = doTs ? String(doTs.getValue() || '').trim() : '';
        let presetName = rawTypedDo
            || (!selectedDoVal.startsWith('saved:') && selectedDoVal !== '' ? selectedDoVal : '')
            || (window.doCurrentPresetName || '').trim();
        if (!presetName) {
            const entered = window.prompt('Enter a custom preset name for this Delivery Order (or leave default):', `DO-${poNum}`);
            if (entered === null) return;
            presetName = entered.trim() || `DO-${poNum}`;
        }
        window.doCurrentPresetName = presetName;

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
            createdAt: new Date().toISOString(),
            presetName: presetName,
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
        const existingDoc = db.find(d => (d.presetName && d.presetName.toLowerCase() === presetName.toLowerCase()) || (!d.presetName && (d.poNum || '') === poNum && (d.date || '') === (doData.date || '')));
        let overwrite = false;
        let existingId = 0;
        if (existingDoc) {
            if (!confirm(`Delivery Order preset "${presetName}" already exists in the database. Overwrite?`)) return;
            overwrite = true;
            existingId = existingDoc.id || 0;
        }

        try {
            const resp = await fetch('/admin/api/manage_documents.php?action=save_do', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: existingId,
                    overwrite: overwrite,
                    preset_name: presetName,
                    do_number: poNum,
                    customer: doData.shipTo,
                    items: items,
                    doc: doData
                })
            });
            const res = await resp.json();
            if (res && res.success) {
                await window.initSavedDODropdown();
                alert("Delivery Order saved to database!");
            } else {
                alert("Database save failed: " + ((res && res.message) || 'Unknown server error'));
            }
        } catch (err) {
            alert("Database connection error while saving Delivery Order: " + (err.message || err));
        }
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
                { key: 'G', width: 7.5 },
                { key: 'H', width: 11.0 },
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
        window.doCurrentPresetName = '';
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
        if(window.doSavedSelectInstance) {
            window.doSavedSelectInstance.clear(true);
            if (window.doSavedSelectInstance.control_input) window.doSavedSelectInstance.control_input.value = '';
        }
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

    window.savedPlsCache = [];
    window.getSavedPLs = function() {
        return Array.isArray(window.savedPlsCache) ? window.savedPlsCache : [];
    };

    window.initSavedPLDropdown = async function() {
        try {
            const resp = await fetch('/admin/api/manage_documents.php?action=get_pls', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const res = await resp.json();
            if (res && res.success && Array.isArray(res.data)) {
                window.savedPlsCache = res.data;
            }
        } catch (err) {
            console.error('Failed to load Packing Lists from database:', err);
        }

        const pls = window.getSavedPLs();
        const options = pls.map((d, index) => ({
            value: `saved:${index}`,
            text: `${d.presetName ? d.presetName + ' — ' : ''}PL: ${d.plNum || 'No PL'} - PO: ${d.poNum || 'No PO'}`
        }));

        window.plSavedSelectInstance = initTomSelectClean('plSavedSelect', options, function(val) {
            if (val === '' || val === null) {
                window.plCurrentPresetName = '';
                return;
            }
            if (String(val).startsWith('saved:')) {
                const idx = parseInt(String(val).slice(6), 10);
                const doc = window.getSavedPLs()[idx];
                if (doc) {
                    window.plCurrentPresetName = doc.presetName || (doc.poNum ? `PL-${doc.plNum} (${doc.poNum})` : `PL-${doc.plNum || ''}`);
                    safeSetVal('plSlipNum', doc.plNum || '');
                    safeSetVal('plPoNum', doc.poNum || '');
                    safeSetVal('plPoItem', doc.poItem || '');
                    safeSetVal('plCityDate', doc.cityDate || '');
                    safeSetVal('plShipTo', doc.shipTo || '');

                    window.plImagesArray = doc.images || (doc.img ? [doc.img] : []);
                    window.renderPlImages();

                    document.getElementById('plItemsBody').innerHTML = '';
                    document.getElementById('plPackingBody').innerHTML = '';
                    window.plRowCount = 0;
                    window.plPackingCount = 0;

                    if (doc.items && doc.items.length > 0) doc.items.forEach(item => window.addPlItemRow(item));
                    else window.addPlItemRow();

                    if (doc.packing && doc.packing.length > 0) doc.packing.forEach(pack => window.addPlPackingRow(pack));
                    else window.addPlPackingRow();
                }
            } else {
                window.plCurrentPresetName = String(val).trim();
            }
        }, {
            create: true,
            createOnBlur: true,
            persist: true,
            plugins: []
        });
    };

    window.savePackingList = async function() {
        const plNum = document.getElementById('plSlipNum').value;
        if (!plNum) return alert("Please enter a PACKING SLIP No to save.");
        const poNumVal = document.getElementById('plPoNum') ? document.getElementById('plPoNum').value : '';
        const plTs = window.plSavedSelectInstance;
        const rawTypedPl = (plTs?.control_input?.value || '').trim();
        const selectedPlVal = plTs ? String(plTs.getValue() || '').trim() : '';
        let presetName = rawTypedPl
            || (!selectedPlVal.startsWith('saved:') && selectedPlVal !== '' ? selectedPlVal : '')
            || (window.plCurrentPresetName || '').trim();
        if (!presetName) {
            const suggested = poNumVal ? `PL-${plNum} (${poNumVal})` : `PL-${plNum}`;
            const entered = window.prompt('Enter a custom preset name for this Packing List (or leave default):', suggested);
            if (entered === null) return;
            presetName = entered.trim() || suggested;
        }
        window.plCurrentPresetName = presetName;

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
            createdAt: new Date().toISOString(),
            presetName: presetName,
            plNum: plNum,
            poNum: poNumVal,
            poItem: document.getElementById('plPoItem') ? document.getElementById('plPoItem').value : '',
            cityDate: document.getElementById('plCityDate') ? document.getElementById('plCityDate').value : '',
            shipTo: document.getElementById('plShipTo') ? document.getElementById('plShipTo').value : '',
            images: window.plImagesArray || [],
            items: items,
            packing: packing
        };

        const db = window.getSavedPLs();
        const existingDoc = db.find(d => (d.presetName && d.presetName.toLowerCase() === presetName.toLowerCase()) || (!d.presetName && (d.plNum || '') === plNum));
        let overwrite = false;
        let existingId = 0;
        if (existingDoc) {
            if (!confirm(`Packing List preset "${presetName}" already exists in the database. Overwrite?`)) return;
            overwrite = true;
            existingId = existingDoc.id || 0;
        }

        try {
            const resp = await fetch('/admin/api/manage_documents.php?action=save_pl', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: existingId,
                    overwrite: overwrite,
                    preset_name: presetName,
                    pl_number: plNum,
                    items: items,
                    boxes: packing,
                    doc: plData
                })
            });
            const res = await resp.json();
            if (res && res.success) {
                await window.initSavedPLDropdown();
                alert("Packing List saved to database!");
            } else {
                alert("Database save failed: " + ((res && res.message) || 'Unknown server error'));
            }
        } catch (err) {
            alert("Database connection error while saving Packing List: " + (err.message || err));
        }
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
        window.plCurrentPresetName = '';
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
        if(window.plSavedSelectInstance) {
            window.plSavedSelectInstance.clear(true);
            if (window.plSavedSelectInstance.control_input) window.plSavedSelectInstance.control_input.value = '';
        }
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
    window._usersCache = [];

    window.renderUsers = function() {
        const mainContainer = document.getElementById('tableContainer') || document.querySelector('.overflow-x-auto');
        const userContainer = document.getElementById('userContainer');
        const masterContainer = document.getElementById('masterDataContainer');
        const creditContainer = document.getElementById('creditContainer');

        if (mainContainer) mainContainer.classList.add('hidden');
        if (masterContainer) masterContainer.classList.add('hidden');
        if (creditContainer) creditContainer.classList.add('hidden');
        if (userContainer) userContainer.classList.remove('hidden');

        const tbody = document.getElementById('userTbody');
        if (!tbody) return;

        fetch('/admin/api/get_users.php', { credentials: 'same-origin', cache: 'no-store' })
        .then(response => response.json())
        .then(data => {
            if (data.success && Array.isArray(data.users) && data.users.length > 0) {
                window._usersCache = data.users;
                tbody.innerHTML = data.users.map(u => {
                    const safeName = String(u.username || '').replace(/'/g, "\\'");
                    let roleClass = u.role === 'Administrator' ? 'bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-400' : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
                    const mustChangeBadge = Number(u.must_change_password) === 1
                        ? `<span class="ml-2 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Password Change Pending</span>`
                        : '';
                    return `<tr class="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                        <td class="px-5 py-4 font-bold text-gray-900 dark:text-white border-r border-gray-100 dark:border-gray-800">${u.username}${mustChangeBadge}</td>
                        <td class="px-5 py-4 border-r border-gray-100 dark:border-gray-800"><span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${roleClass}">${u.role || 'User'}</span></td>
                        <td class="px-5 py-4 border-r border-gray-100 dark:border-gray-800 font-medium">${u.validity_date || 'Forever'}</td>
                        <td class="px-5 py-4 text-right">
                            <button onclick="window.openUserModal('edit', '${safeName}')" class="text-blue-500 font-bold hover:text-blue-700 mr-3 px-3 py-1.5 bg-blue-50 dark:bg-blue-500/10 rounded transition-colors">Edit</button>
                            ${u.username !== 'Hexille' ? `<button onclick="window.confirmDelete('${safeName}', 'user')" class="text-red-500 font-bold hover:text-red-700 px-3 py-1.5 bg-red-50 dark:bg-red-500/10 rounded transition-colors">Delete</button>` : `<span class="text-gray-400 text-xs italic font-medium px-3">Protected</span>`}
                        </td>
                    </tr>`;
                }).join('');
            } else {
                window._usersCache = [];
                tbody.innerHTML = `<tr><td colspan="4" class="px-5 py-8 text-center text-gray-500">No users found.</td></tr>`;
            }
        });
    };

    window.toggleUserModalPass = function() {
        const passInput = document.getElementById('uPass');
        const btn = document.getElementById('uTogglePassBtn');
        if (!passInput || !btn) return;
        const nextType = passInput.type === 'password' ? 'text' : 'password';
        passInput.type = nextType;
        btn.innerText = nextType === 'text' ? 'Hide' : 'Show';
    };

    window.generateTempUserPassword = function() {
        const passInput = document.getElementById('uPass');
        const btn = document.getElementById('uTogglePassBtn');
        const reqCheck = document.getElementById('uRequirePassChange');
        if (!passInput) return;
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
        let generated = '';
        if (window.crypto && window.crypto.getRandomValues) {
            const bytes = new Uint32Array(12);
            window.crypto.getRandomValues(bytes);
            for (let i = 0; i < bytes.length; i++) generated += chars[bytes[i] % chars.length];
        } else {
            for (let i = 0; i < 12; i++) generated += chars[Math.floor(Math.random() * chars.length)];
        }
        passInput.value = generated;
        passInput.type = 'text';
        if (btn) btn.innerText = 'Hide';
        if (reqCheck) reqCheck.checked = true;
    };

    window.openUserModal = function(mode, username = '') {
        const title = document.getElementById('userModalTitle');
        const modeInput = document.getElementById('uModalMode');
        const nameInput = document.getElementById('uName'), roleInput = document.getElementById('uRole'), dateInput = document.getElementById('uDate'), origInput = document.getElementById('uOriginalName');
        const passInput = document.getElementById('uPass'), passHint = document.getElementById('uPassHint'), reqCheck = document.getElementById('uRequirePassChange'), toggleBtn = document.getElementById('uTogglePassBtn');
        document.getElementById('userForm').reset();
        if (passInput) { passInput.type = 'password'; passInput.required = false; }
        if (toggleBtn) toggleBtn.innerText = 'Show';

        const userRecord = (window._usersCache || []).find(u => u.username === username);

        if(mode === 'add') {
            title.innerText = 'Add New User';
            if (modeInput) modeInput.value = 'add';
            origInput.value = ''; nameInput.readOnly = false;
            nameInput.classList.remove('bg-gray-50', 'dark:bg-gray-800', 'cursor-not-allowed');
            if (passInput) passInput.required = true;
            if (passHint) passHint.innerText = '(Required for new user)';
            if (reqCheck) { reqCheck.checked = true; reqCheck.dataset.userTouched = ''; }
        } else {
            title.innerText = 'Edit User Config';
            if (modeInput) modeInput.value = 'edit';
            origInput.value = username; nameInput.value = username; nameInput.readOnly = true;
            nameInput.classList.add('bg-gray-50', 'dark:bg-gray-800', 'cursor-not-allowed');
            roleInput.value = (userRecord && userRecord.role) ? userRecord.role : 'User';
            dateInput.value = (userRecord && userRecord.validity_date) ? userRecord.validity_date : '';
            if (passHint) passHint.innerText = '(Leave blank to keep current)';
            if (reqCheck) {
                reqCheck.checked = userRecord ? Number(userRecord.must_change_password) === 1 : false;
                reqCheck.dataset.userTouched = '';
                reqCheck.onchange = () => { reqCheck.dataset.userTouched = '1'; };
            }
            if (passInput) {
                passInput.oninput = () => {
                    if (reqCheck && !reqCheck.dataset.userTouched && passInput.value.trim().length > 0) {
                        reqCheck.checked = true;
                    }
                };
            }
        }
        window.showModal('userModal');
    };

    window.saveUser = function(e) {
        e.preventDefault();
        const modeVal = (document.getElementById('uModalMode') && document.getElementById('uModalMode').value) || 'edit';
        const newName = document.getElementById('uName').value.trim();
        const role = document.getElementById('uRole').value, vDate = document.getElementById('uDate').value, pass = document.getElementById('uPass').value;
        const reqChange = !!(document.getElementById('uRequirePassChange') && document.getElementById('uRequirePassChange').checked);
        if(!newName) return alert("Username required");
        if(modeVal === 'add' && !pass) return alert("Password is required.");

        fetch('/admin/api/save_user.php', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                mode: modeVal,
                username: newName,
                password: pass,
                role: role,
                validity_date: vDate,
                must_change_password: reqChange ? 1 : 0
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
            credentials: 'same-origin',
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

