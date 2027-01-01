/**
 * Multi-Sheet Excel Batch Importer for Purchasing Data.
 * Merges data across sheets:
 *   - PO Ariba
 *   - Harga beli Harga Jual
 *   - Pembelian Part
 *   - Delivery_Invoice
 *   - Total Semua Biaya
 *   - Biaya Fee
 */

function normText(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim();
}

function normKey(v) {
  return normText(v).toLowerCase();
}

function cleanRecipient(v) {
  const s = normText(v);
  if (!s) return '';
  const low = s.toLowerCase();
  if (low === '0' || low === 'n/a' || low === 'na' || low === '-') return '';
  return s;
}

function makePoItemKey(po, item) {
  const p = normKey(po);
  const i = normKey(item);
  if (!p) return '';
  return `${p}||${i}`;
}

function makePoItemMatKey(po, item, mat) {
  const p = normKey(po);
  const i = normKey(item);
  const m = normKey(mat);
  if (!p || !m) return '';
  return `${p}||${i}||${m}`;
}

function splitPoItemPair(pairStr) {
  const s = normText(pairStr);
  if (!s) return { po: '', item: '' };
  const idx = s.lastIndexOf('-');
  if (idx <= 0) return { po: s, item: '' };
  return { po: s.slice(0, idx).trim(), item: s.slice(idx + 1).trim() };
}

function excelSerialToIso(serial) {
  const n = Number(serial);
  if (!Number.isFinite(n) || n < 25000 || n > 90000) return '';
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(n) * 86400000;
  const d = new Date(utcMs);
  if (isNaN(d.getTime())) return '';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseCellDate(cell, XLSX) {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') return '';
  if (cell.t === 'n') {
    if (XLSX && XLSX.SSF && typeof XLSX.SSF.parse_date_code === 'function') {
      if (cell.v < 25000 || cell.v > 90000) return '';
      const dc = XLSX.SSF.parse_date_code(cell.v);
      if (dc && dc.y >= 1970 && dc.y <= 2150 && dc.m >= 1 && dc.d >= 1) {
        return `${String(dc.y).padStart(4, '0')}-${String(dc.m).padStart(2, '0')}-${String(dc.d).padStart(2, '0')}`;
      }
    }
    return excelSerialToIso(cell.v);
  }
  const raw = normText(cell.w || cell.v || '');
  if (!raw) return '';
  const low = raw.toLowerCase();
  if (low === 'n/a' || low === 'na' || low === '-' || low === '0' || low.includes('lupa')) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  if (/^\d{5}$/.test(raw)) return excelSerialToIso(Number(raw));
  return raw;
}

function parseCellNumber(cell) {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') return '';
  if (cell.t === 'n') {
    return Number.isFinite(cell.v) ? String(cell.v) : '';
  }
  let s = String(cell.w !== undefined ? cell.w : cell.v).replace(/[RpIDR*\s]/gi, '').trim();
  if (!s || s === '-' || s.toLowerCase() === 'n/a' || s.toLowerCase() === 'na') return '';
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    return s.replace(/,/g, '');
  }
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(/,/g, '.');
  } else {
    const parts = s.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      s = s.replace(/\./g, '');
    }
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? String(n) : '';
}

function parseCellCode(cell) {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') return '';
  if (cell.t === 'n') {
    return String(cell.v).trim();
  }
  return normText(cell.v !== undefined ? cell.v : cell.w);
}

function parseCellText(cell) {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') return '';
  return normText(cell.w !== undefined && cell.t !== 'n' ? cell.w : (cell.w || cell.v));
}

function findSheetByName(workbook, targetNames) {
  const candidates = Array.isArray(targetNames) ? targetNames : [targetNames];
  for (const cand of candidates) {
    const cNorm = cand.trim().toLowerCase();
    for (const sName of workbook.SheetNames || []) {
      if (sName.trim().toLowerCase() === cNorm) {
        return { sheetName: sName, sheet: workbook.Sheets[sName] };
      }
    }
  }
  return null;
}

function colIndexFromLetter(letter) {
  let idx = 0;
  const s = String(letter || '').toUpperCase();
  for (let i = 0; i < s.length; i++) {
    idx = idx * 26 + (s.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function readSheetMeta(sheet, XLSX, expectedHeaders = []) {
  if (!sheet || !sheet['!ref']) return null;
  const range = XLSX.utils.decode_range(sheet['!ref']);
  const maxScan = Math.min(range.e.r, range.s.r + 10);
  let headerRowIdx = range.s.r;
  let bestHeaders = [];
  let bestScore = -1;

  for (let r = range.s.r; r <= maxScan; r++) {
    const rowHeaders = [];
    let nonEmpty = 0;
    let matchCount = 0;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      const h = cell ? normText(cell.w || cell.v || '') : '';
      rowHeaders.push(h);
      if (h) nonEmpty++;
      if (expectedHeaders.length > 0 && expectedHeaders.includes(h.toLowerCase())) {
        matchCount++;
      }
    }
    const score = matchCount * 100 + nonEmpty;
    if (score > bestScore && nonEmpty > 0) {
      bestScore = score;
      headerRowIdx = r;
      bestHeaders = rowHeaders;
    }
  }

  return { sheet, range, headerRowIdx, headers: bestHeaders };
}

function findCol(meta, headerNames, fallbackColLetter = '', occurrence = 1) {
  if (!meta) return -1;
  const names = (Array.isArray(headerNames) ? headerNames : [headerNames]).map(n => n.trim().toLowerCase());
  let seen = 0;
  for (let i = 0; i < meta.headers.length; i++) {
    const h = (meta.headers[i] || '').toLowerCase();
    if (names.includes(h)) {
      seen++;
      if (seen === occurrence) return meta.range.s.c + i;
    }
  }
  if (occurrence > 1 && seen > 0) {
    // Fallback to last matching occurrence if fewer than expected
    for (let i = meta.headers.length - 1; i >= 0; i--) {
      if (names.includes((meta.headers[i] || '').toLowerCase())) {
        return meta.range.s.c + i;
      }
    }
  }
  if (fallbackColLetter) {
    return colIndexFromLetter(fallbackColLetter);
  }
  return -1;
}

function getCellAt(meta, r, c) {
  if (!meta || c < 0) return null;
  return meta.sheet[XLSX.utils.encode_cell({ r, c })] || null;
}

function cellAddr(XLSX, r, c) {
  return XLSX.utils.encode_cell({ r, c });
}

export function isPurchasingMultiSheetWorkbook(workbook) {
  if (!workbook || !Array.isArray(workbook.SheetNames)) return false;
  const normalized = new Set(workbook.SheetNames.map(s => String(s || '').trim().toLowerCase()));
  if (!normalized.has('po ariba')) return false;
  const extras = ['harga beli harga jual', 'pembelian part', 'delivery_invoice', 'total semua biaya', 'biaya fee'];
  return extras.some(name => normalized.has(name));
}

export function parsePurchasingMultiSheetWorkbook(workbook, XLSX) {
  const poAribaFound = findSheetByName(workbook, 'PO Ariba');
  if (!poAribaFound) {
    return { error: true, message: 'Sheet "PO Ariba" was not found in this workbook.' };
  }

  const poMeta = readSheetMeta(poAribaFound.sheet, XLSX, ['po number', 'item number', 'material number', 'part number']);
  if (!poMeta) {
    return { error: true, message: 'Sheet "PO Ariba" is empty.' };
  }

  // Optional supporting sheets
  const hargaFound = findSheetByName(workbook, ['Harga beli Harga Jual', 'Harga Beli Harga Jual']);
  const beliFound = findSheetByName(workbook, ['Pembelian Part  ', 'Pembelian Part']);
  const delivFound = findSheetByName(workbook, ['Delivery_Invoice', 'Delivery Invoice']);
  const tsbFound = findSheetByName(workbook, ['Total Semua Biaya']);
  const feeFound = findSheetByName(workbook, ['Biaya Fee']);

  const hargaMeta = hargaFound ? readSheetMeta(hargaFound.sheet, XLSX, ['mn', 'pn', 'finish', 'day', 'harga beli/ea', 'principle', 'account']) : null;
  const beliMeta = beliFound ? readSheetMeta(beliFound.sheet, XLSX, ['po number', 'item number', 'total beli', 'actual selesai']) : null;
  const delivMeta = delivFound ? readSheetMeta(delivFound.sheet, XLSX, ['po', 'item', 'tempat pengiriman po']) : null;
  const tsbMeta = tsbFound ? readSheetMeta(tsbFound.sheet, XLSX, ['po number', 'item number', 'biaya packing', 'total semua biaya']) : null;
  const feeMeta = feeFound ? readSheetMeta(feeFound.sheet, XLSX, ['po', 'item', 'fee 1/ea rp', 'total fee']) : null;

  const getC = (meta, r, c) => (meta && c >= 0 ? meta.sheet[cellAddr(XLSX, r, c)] || null : null);

  // 1. Index "Harga beli Harga Jual" by Material+Part pair first, then Material Number (Col A) and fallback Part Number (Col B)
  const hargaByMnPn = new Map();
  const hargaByMn = new Map();
  const hargaByPn = new Map();
  if (hargaMeta) {
    const cMn = findCol(hargaMeta, ['mn', 'material number'], 'A');
    const cPn = findCol(hargaMeta, ['pn', 'part number'], 'B');
    const cFin = findCol(hargaMeta, ['finish'], 'D');
    const cDay = findCol(hargaMeta, ['day', 'uot'], 'E');
    const cPrice = findCol(hargaMeta, ['harga beli/ea'], 'F');
    const cPrinc = findCol(hargaMeta, ['principle', 'manufacture'], 'G');
    const cAcc = findCol(hargaMeta, ['account'], 'H');

    for (let r = hargaMeta.headerRowIdx + 1; r <= hargaMeta.range.e.r; r++) {
      const mn = parseCellCode(getC(hargaMeta, r, cMn));
      const pn = parseCellCode(getC(hargaMeta, r, cPn));
      if (!mn && !pn) continue;
      const entry = {
        leadTime: parseCellText(getC(hargaMeta, r, cFin)),
        uot: parseCellText(getC(hargaMeta, r, cDay)),
        purchasePrice: parseCellNumber(getC(hargaMeta, r, cPrice)),
        manufacture: parseCellText(getC(hargaMeta, r, cPrinc)),
        account: parseCellText(getC(hargaMeta, r, cAcc))
      };
      if (mn && pn && !hargaByMnPn.has(`${normKey(mn)}||${normKey(pn)}`)) {
        hargaByMnPn.set(`${normKey(mn)}||${normKey(pn)}`, entry);
      }
      if (mn && !hargaByMn.has(normKey(mn))) hargaByMn.set(normKey(mn), entry);
      if (pn && !hargaByPn.has(normKey(pn))) hargaByPn.set(normKey(pn), entry);
    }
  }

  // 2. Index "Pembelian Part  " by po|item|mat and po|item
  const beliByMat = new Map();
  const beliByPoItem = new Map();
  if (beliMeta) {
    const cPo = findCol(beliMeta, ['po number', 'po'], 'A');
    const cItem = findCol(beliMeta, ['item number', 'order item'], 'B');
    const cPair = findCol(beliMeta, ['po & item number'], 'C');
    const cMat = findCol(beliMeta, ['material number'], 'D');
    const cPrice = findCol(beliMeta, ['harga beli/ea'], 'I');
    const cPay = findCol(beliMeta, ['total beli', 'payment amount'], 'J');
    const cPayDate = findCol(beliMeta, ['pembelian tgl', 'payment date', 'tgl pembelian'], 'K');
    const cDateFin = findCol(beliMeta, ['tgl selesai/janji prinsiple', 'date finished'], 'L');
    const cActFin = findCol(beliMeta, ['actual selesai', 'actual finished'], 'M');

    for (let r = beliMeta.headerRowIdx + 1; r <= beliMeta.range.e.r; r++) {
      let po = parseCellCode(getC(beliMeta, r, cPo));
      let item = parseCellCode(getC(beliMeta, r, cItem));
      if (!po && cPair >= 0) {
        const sp = splitPoItemPair(parseCellCode(getC(beliMeta, r, cPair)));
        po = sp.po;
        if (!item) item = sp.item;
      }
      if (!po) continue;
      const mat = parseCellCode(getC(beliMeta, r, cMat));
      const entry = {
        purchasePrice: parseCellNumber(getC(beliMeta, r, cPrice)),
        paymentAmount: parseCellNumber(getC(beliMeta, r, cPay)),
        paymentDate: parseCellDate(getC(beliMeta, r, cPayDate), XLSX),
        dateFinished: parseCellDate(getC(beliMeta, r, cDateFin), XLSX),
        actualFinished: parseCellDate(getC(beliMeta, r, cActFin), XLSX)
      };
      const mk = makePoItemMatKey(po, item, mat);
      const pk = makePoItemKey(po, item);
      if (mk && !beliByMat.has(mk)) beliByMat.set(mk, entry);
      if (pk && !beliByPoItem.has(pk)) beliByPoItem.set(pk, entry);
    }
  }

  // 3. Index "Delivery_Invoice" by po|item
  const delivByPoItem = new Map();
  if (delivMeta) {
    const cPo = findCol(delivMeta, ['po', 'po number'], 'B');
    const cItem = findCol(delivMeta, ['item', 'order item', 'item number'], 'C');
    const cPair = findCol(delivMeta, ['po item', 'po & item number'], 'D');
    const cDest = findCol(delivMeta, ['tempat pengiriman po', 'delivered to'], 'Q');

    for (let r = delivMeta.headerRowIdx + 1; r <= delivMeta.range.e.r; r++) {
      let po = parseCellCode(getC(delivMeta, r, cPo));
      let item = parseCellCode(getC(delivMeta, r, cItem));
      if (!po && cPair >= 0) {
        const sp = splitPoItemPair(parseCellCode(getC(delivMeta, r, cPair)));
        po = sp.po;
        if (!item) item = sp.item;
      }
      if (!po) continue;
      const dest = parseCellText(getC(delivMeta, r, cDest));
      const pk = makePoItemKey(po, item);
      if (pk && dest && !delivByPoItem.has(pk)) {
        delivByPoItem.set(pk, dest);
      }
    }
  }

  // 4. Index "Total Semua Biaya" by po|item|mat and po|item
  const tsbByMat = new Map();
  const tsbByPoItem = new Map();
  if (tsbMeta) {
    const cPo = findCol(tsbMeta, ['po number', 'po'], 'A');
    const cItem = findCol(tsbMeta, ['item number', 'order item'], 'B');
    const cPair = findCol(tsbMeta, ['po & item number'], 'C');
    const cMat = findCol(tsbMeta, ['material number'], 'D');
    const cPack = findCol(tsbMeta, ['biaya packing'], 'J');
    const cPackTo = findCol(tsbMeta, ['biaya packing diterima'], 'K');
    const cDeliv = findCol(tsbMeta, ['biaya delivery'], 'L');
    const cDelivTo = findCol(tsbMeta, ['biaya delivery diterima'], 'M');
    const cMeeting = findCol(tsbMeta, ['biaya meeting po/meeting rfq', 'official meeting fee'], 'O');
    const cTotalCogs = findCol(tsbMeta, ['total semua biaya'], 'Q');

    for (let r = tsbMeta.headerRowIdx + 1; r <= tsbMeta.range.e.r; r++) {
      let po = parseCellCode(getC(tsbMeta, r, cPo));
      let item = parseCellCode(getC(tsbMeta, r, cItem));
      if (!po && cPair >= 0) {
        const sp = splitPoItemPair(parseCellCode(getC(tsbMeta, r, cPair)));
        po = sp.po;
        if (!item) item = sp.item;
      }
      if (!po) continue;
      const mat = parseCellCode(getC(tsbMeta, r, cMat));
      const entry = {
        packingFee: parseCellNumber(getC(tsbMeta, r, cPack)),
        packingFeeTo: cleanRecipient(parseCellText(getC(tsbMeta, r, cPackTo))),
        deliveryFee: parseCellNumber(getC(tsbMeta, r, cDeliv)),
        deliveryFeeTo: cleanRecipient(parseCellText(getC(tsbMeta, r, cDelivTo))),
        officialMeetingFee: parseCellNumber(getC(tsbMeta, r, cMeeting)),
        totalCogs: parseCellNumber(getC(tsbMeta, r, cTotalCogs))
      };
      const mk = makePoItemMatKey(po, item, mat);
      const pk = makePoItemKey(po, item);
      if (mk && !tsbByMat.has(mk)) tsbByMat.set(mk, entry);
      if (pk && !tsbByPoItem.has(pk)) tsbByPoItem.set(pk, entry);
    }
  }

  // 5. Index "Biaya Fee" by po|item|mat and po|item
  const feeByMat = new Map();
  const feeByPoItem = new Map();
  if (feeMeta) {
    const cPo = findCol(feeMeta, ['po', 'po number'], 'A');
    const cItem = findCol(feeMeta, ['item', 'item number', 'order item'], 'B');
    const cPair = findCol(feeMeta, ['po & item', 'po & item number'], 'C');
    const cMat = findCol(feeMeta, ['mn', 'material number'], 'D');
    const cFee1Ea = findCol(feeMeta, ['fee 1/ea rp', 'fee/unit (user 1)'], 'M');
    const cFee1Tot = findCol(feeMeta, ['total fee 1 rp', 'total fee (user 1)'], 'N');
    const cFee1To = findCol(feeMeta, ['fee 1 paid to namne', 'fee 1 paid to name', 'paid fee to (user 1)'], 'O');
    const cDate1 = findCol(feeMeta, ['tgl bayar / transf', 'date fee payment (user 1)', 'payment fee date'], 'P', 1);
    const cFee2Ea = findCol(feeMeta, ['fee 2/ea rp', 'total fee 2/ea rp', 'fee/unit (user 2)'], 'R');
    const cFee2Tot = findCol(feeMeta, ['total fee 2 rp', 'total fee (user 2)'], 'S');
    const cFee2To = findCol(feeMeta, ['fee 2 paid to namne', 'fee 2 paid to name', 'paid fee to (user 2)'], 'T');
    const cDate2 = findCol(feeMeta, ['tgl bayar / transf', 'date fee payment (user 2)'], 'U', 2);
    const cTotFee = findCol(feeMeta, ['total fee'], 'W');

    for (let r = feeMeta.headerRowIdx + 1; r <= feeMeta.range.e.r; r++) {
      let po = parseCellCode(getC(feeMeta, r, cPo));
      let item = parseCellCode(getC(feeMeta, r, cItem));
      if (!po && cPair >= 0) {
        const sp = splitPoItemPair(parseCellCode(getC(feeMeta, r, cPair)));
        po = sp.po;
        if (!item) item = sp.item;
      }
      if (!po) continue;
      const mat = parseCellCode(getC(feeMeta, r, cMat));
      const dU = parseCellDate(getC(feeMeta, r, cDate2), XLSX);
      const dP = parseCellDate(getC(feeMeta, r, cDate1), XLSX);
      const entry = {
        feePerEa: parseCellNumber(getC(feeMeta, r, cFee1Ea)),
        totalFeeUser1: parseCellNumber(getC(feeMeta, r, cFee1Tot)),
        paidFeeToUser1: cleanRecipient(parseCellText(getC(feeMeta, r, cFee1To))),
        paymentFeeDate: dP || '',
        feePerUnitUser2: parseCellNumber(getC(feeMeta, r, cFee2Ea)),
        totalFeeUser2: parseCellNumber(getC(feeMeta, r, cFee2Tot)),
        paidFeeToUser2: cleanRecipient(parseCellText(getC(feeMeta, r, cFee2To))),
        dateFeePaymentUser2: dU || '',
        totalFee: parseCellNumber(getC(feeMeta, r, cTotFee))
      };
      const mk = makePoItemMatKey(po, item, mat);
      const pk = makePoItemKey(po, item);
      if (mk && !feeByMat.has(mk)) feeByMat.set(mk, entry);
      if (pk && !feeByPoItem.has(pk)) feeByPoItem.set(pk, entry);
    }
  }

  // 6. Iterate base rows from "PO Ariba" and join across all sheets
  const cPo = findCol(poMeta, ['po number'], 'A');
  const cItem = findCol(poMeta, ['item number', 'order item'], 'B');
  const cMat = findCol(poMeta, ['material number'], 'H');
  const cPart = findCol(poMeta, ['part number'], 'I');
  const cDesc = findCol(poMeta, ['description items', 'material description', 'description'], 'J');
  const cQty = findCol(poMeta, ['qty', 'quantity'], 'K');
  const cUom = findCol(poMeta, ['oem', 'uom', 'unit of measure'], 'L');

  const rows = [];
  for (let r = poMeta.headerRowIdx + 1; r <= poMeta.range.e.r; r++) {
    const poNumber = parseCellCode(getC(poMeta, r, cPo));
    const orderItem = parseCellCode(getC(poMeta, r, cItem));
    const materialNumber = parseCellCode(getC(poMeta, r, cMat));
    const partNumber = parseCellCode(getC(poMeta, r, cPart));
    const description = parseCellText(getC(poMeta, r, cDesc));
    if (!poNumber && !materialNumber && !description) continue;

    const qty = parseCellNumber(getC(poMeta, r, cQty)) || '0';
    const uom = parseCellText(getC(poMeta, r, cUom));

    const mk = makePoItemMatKey(poNumber, orderItem, materialNumber);
    const pk = makePoItemKey(poNumber, orderItem);

    const harga = (materialNumber && partNumber && hargaByMnPn.get(`${normKey(materialNumber)}||${normKey(partNumber)}`))
      || (materialNumber && hargaByMn.get(normKey(materialNumber)))
      || (partNumber && hargaByPn.get(normKey(partNumber)))
      || {};
    const beli = (mk && beliByMat.get(mk)) || (pk && beliByPoItem.get(pk)) || {};
    const deliveredTo = (pk && delivByPoItem.get(pk)) || '';
    const tsb = (mk && tsbByMat.get(mk)) || (pk && tsbByPoItem.get(pk)) || {};
    const fee = (mk && feeByMat.get(mk)) || (pk && feeByPoItem.get(pk)) || {};

    const purchasePrice = harga.purchasePrice || beli.purchasePrice || '0';
    const totalPrice = (parseFloat(purchasePrice || 0) > 0 && parseFloat(qty || 0) > 0)
      ? String(Math.round(parseFloat(purchasePrice) * parseFloat(qty) * 100) / 100)
      : purchasePrice;
    const paymentAmount = beli.paymentAmount || '0';
    const paymentDate = beli.paymentDate || '';
    const dateFinished = beli.dateFinished || '';
    const actualFinished = beli.actualFinished || '';

    let agingDelivery = '';
    if (dateFinished && actualFinished) {
      const t1 = Date.parse(dateFinished);
      const t2 = Date.parse(actualFinished);
      if (!isNaN(t1) && !isNaN(t2)) {
        agingDelivery = String(Math.round((t1 - t2) / 86400000));
      }
    }

    rows.push({
      _excelRow: r + 1,
      'PO Number': poNumber,
      'Order Item': orderItem,
      'Material Number': materialNumber,
      'Part Number': partNumber,
      'Material Description': description,
      'Qty': qty,
      'UoM': uom,
      'Lead Time': harga.leadTime || '',
      'UoT': harga.uot || '',
      'Purchase Price': purchasePrice,
      'Total Price': totalPrice,
      'Payment Amount': paymentAmount,
      'Payment Date': paymentDate,
      'Manufacture': harga.manufacture || '',
      'Account': harga.account || '',
      'Delivered To': deliveredTo,
      'Date Finished': dateFinished,
      'Actual Finished': actualFinished,
      'Aging Delivery': agingDelivery,
      'Fee/Unit (User 1)': fee.feePerEa || '0',
      'Total Fee (User 1)': fee.totalFeeUser1 || '0',
      'Paid Fee to (User 1)': fee.paidFeeToUser1 || '',
      'Date Fee Payment (User 1)': fee.paymentFeeDate || '',
      'Fee/Unit (User 2)': fee.feePerUnitUser2 || '0',
      'Total Fee (User 2)': fee.totalFeeUser2 || '0',
      'Paid Fee to (User 2)': fee.paidFeeToUser2 || '',
      'Date Fee Payment (User 2)': fee.dateFeePaymentUser2 || '',
      'Packing Fee': tsb.packingFee || '0',
      'Packing Fee to': tsb.packingFeeTo || '',
      'Delivery Fee': tsb.deliveryFee || '0',
      'Delivery Fee to': tsb.deliveryFeeTo || '',
      'Official Meeting Fee': tsb.officialMeetingFee || '0',
      'Total Fee': fee.totalFee || '0',
      'Total COGS': tsb.totalCogs || ''
    });
  }

  return {
    error: false,
    sheetName: 'Multi-Sheet (PO Ariba + Pembelian + Biaya)',
    headerRow: poMeta.headerRowIdx + 1,
    rows
  };
}
