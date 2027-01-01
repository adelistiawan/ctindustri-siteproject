/**
 * PO PDF Importer for Data Entry (form-layout.html)
 * Extracts header & multi-item line data from Ariba / SAP Business Network PO PDFs,
 * validates against Master Data & existing PO records, and auto-fills #formPO.
 */

const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const MONTH_MAP = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12",
};

const state = {
  fileName: "",
  header: null,
  lines: [],
  activeIndex: -1,
  existingPoDb: [],
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normStr(val) {
  return String(val ?? "").replace(/\s+/g, " ").trim();
}

function normLower(val) {
  return normStr(val).toLowerCase();
}

/**
 * Ensures pdf.js and its worker are loaded in the browser.
 */
function ensurePdfJsLoaded() {
  if (window.pdfjsLib) {
    if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
    }
    return Promise.resolve(window.pdfjsLib);
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PDFJS_CDN;
    script.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
        resolve(window.pdfjsLib);
      } else {
        reject(new Error("pdf.js failed to initialize."));
      }
    };
    script.onerror = () => reject(new Error("Failed to load pdf.js library from CDN."));
    document.head.appendChild(script);
  });
}

/**
 * Parses English/Ariba date strings ("12 Mar 2026", "2 May 2026", "12/03/2026") to ISO "YYYY-MM-DD".
 */
function parsePdfDateToIso(raw) {
  const clean = normStr(raw);
  if (!clean) return "";

  const mText = clean.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  if (mText) {
    const day = mText[1].padStart(2, "0");
    const mon = MONTH_MAP[mText[2].toLowerCase()];
    const year = mText[3];
    if (mon) return `${year}-${mon}-${day}`;
  }

  const mSlash = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (mSlash) {
    const day = mSlash[1].padStart(2, "0");
    const mon = mSlash[2].padStart(2, "0");
    const year = mSlash[3].length === 2 ? `20${mSlash[3]}` : mSlash[3];
    return `${year}-${mon}-${day}`;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  return "";
}

/**
 * Parses English-formatted Ariba PDF amounts/quantities ("Rp4,300,000.00 IDR", "50.000", "1,250.5").
 */
function parsePdfNumber(raw) {
  const s = normStr(raw)
    .replace(/Rp|IDR|USD|EUR|SGD/gi, "")
    .replace(/\([^)]*\)/g, "")
    .trim();
  if (!s) return NaN;

  // Match first numeric token (supports comma thousands + dot decimals, or plain decimals)
  const m = s.match(/-?\d{1,3}(?:,\d{3})*(?:\.\d+)?|-?\d+(?:\.\d+)?/);
  if (!m) return NaN;
  const num = parseFloat(m[0].replace(/,/g, ""));
  return Number.isNaN(num) ? NaN : num;
}

/**
 * Joins text fragments within the same visual PDF row while respecting horizontal gaps.
 */
function joinRowItems(items) {
  let out = "";
  let prevEnd = null;
  for (const it of items) {
    const txt = it.str;
    if (!txt) continue;
    if (prevEnd !== null) {
      const gap = it.x - prevEnd;
      if (gap > 1.5 && !out.endsWith(" ") && !txt.startsWith(" ")) {
        out += " ";
      }
    }
    out += txt;
    prevEnd = it.x + (it.w || 0);
  }
  return out.replace(/\s+/g, " ").trim();
}

/**
 * Extracts visually sorted rows (page asc, y desc, x asc) from a PDF ArrayBuffer.
 */
async function extractVisualRows(arrayBuffer) {
  const pdfjsLib = await ensurePdfJsLoaded();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const rows = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const content = await page.getTextContent();

    const rawItems = (content.items || [])
      .map((it) => ({
        str: it.str || "",
        x: it.transform ? it.transform[4] : 0,
        y: it.transform ? it.transform[5] : 0,
        w: it.width || 0,
        h: it.height || 0,
      }))
      .filter((it) => it.str.trim().length > 0);

    rawItems.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 3) return b.y - a.y;
      return a.x - b.x;
    });

    const pageLines = [];
    for (const item of rawItems) {
      const last = pageLines[pageLines.length - 1];
      if (last && Math.abs(last.y - item.y) <= 3.2) {
        last.items.push(item);
        last.y = (last.y + item.y) / 2;
      } else {
        pageLines.push({ page: pageNum, pageWidth: viewport.width, y: item.y, items: [item] });
      }
    }

    for (const line of pageLines) {
      line.items.sort((a, b) => a.x - b.x);
      line.text = joinRowItems(line.items);
      if (!/^PDF generated by\b/i.test(line.text)) {
        rows.push(line);
      }
    }
  }

  return rows;
}

/**
 * Joins items from a row within an X range [minX, maxX).
 */
function sliceRowByX(row, minX, maxX) {
  const filtered = row.items.filter((it) => {
    const cx = it.x + Math.min(it.w || 0, 12) * 0.25;
    return cx >= minX && cx < maxX;
  });
  return joinRowItems(filtered);
}

/**
 * Parses Transport Terms Information block from a slice of rows.
 */
function parseTransportBlock(blockRows) {
  const combined = blockRows.map((r) => r.text).join("\n");
  const result = {
    deliveryTerm: "",
    transportTerm: "",
    transportTermDescription: "",
    transportLocation: "",
  };

  const delivMatch = combined.match(/Delivery Terms:\s*([^\n]+)/i);
  if (delivMatch) result.deliveryTerm = normStr(delivMatch[1]);

  const transMatch = combined.match(/Transport Terms:\s*([^\n]+)/i);
  if (transMatch) {
    const rawTrans = normStr(transMatch[1]);
    const parenMatch = rawTrans.match(/^([A-Za-z0-9_-]+)\s*\((.+)\)\s*$/);
    if (parenMatch) {
      result.transportTerm = normStr(parenMatch[1]);
      result.transportTermDescription = normStr(parenMatch[2]);
    } else {
      result.transportTerm = rawTrans;
    }
  }

  const locMatch = combined.match(/Transport Location:\s*([^\n]+)/i);
  if (locMatch) result.transportLocation = normStr(locMatch[1]);

  return result;
}

/**
 * Parses header-level PO fields from Page 1 & document footer.
 */
function parseHeaderFields(rows) {
  const page1Rows = rows.filter((r) => r.page === 1);
  const fullText = rows.map((r) => r.text).join("\n");
  const page1Text = page1Rows.map((r) => r.text).join("\n");

  // 1. PO Number
  let poNumber = "";
  const poTitleMatch = fullText.match(/Purchase Order:\s*([A-Za-z0-9-]+)/i);
  if (poTitleMatch) {
    poNumber = normStr(poTitleMatch[1]);
  } else {
    const poBoxMatch = page1Text.match(/Purchase Order\s*(?:\([^)]+\))?\s*(\d{5,})/i);
    if (poBoxMatch) poNumber = normStr(poBoxMatch[1]);
  }

  // 2. Header Status (from top-right box "(Invoiced)")
  let headerStatus = "";
  for (let i = 0; i < Math.min(page1Rows.length, 15); i++) {
    const rightTxt = sliceRowByX(page1Rows[i], (page1Rows[i].pageWidth || 600) * 0.65, Infinity);
    const stMatch = rightTxt.match(/\(([A-Za-z][A-Za-z\s]{1,25})\)/);
    if (stMatch) {
      headerStatus = normStr(stMatch[1]);
      break;
    }
  }

  // 3. PO Date ("Order submitted on: Thursday 12 Mar 2026 ...")
  let poDateIso = "";
  const flatText = rows.map((r) => r.text).join(" ");
  const subMatch = flatText.match(
    /Order submitted on:\s*(?:[A-Za-z]+,?\s+)?(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i
  );
  if (subMatch) {
    poDateIso = parsePdfDateToIso(subMatch[1]);
  }

  // 4. Customer (From -> Customer column on Page 1)
  let customer = "";
  const custHeaderIdx = page1Rows.findIndex((r) => /\bCustomer\b/i.test(r.text) && !/Customer Part/i.test(r.text));
  if (custHeaderIdx !== -1) {
    const toRow = page1Rows.find((r) => /\bTo:\b/i.test(r.text));
    const toItem = toRow ? toRow.items.find((it) => /^To:/i.test(it.str.trim())) : null;
    const custMaxX = toItem ? toItem.x - 10 : 280;

    for (let i = custHeaderIdx + 1; i < Math.min(custHeaderIdx + 5, page1Rows.length); i++) {
      const colTxt = sliceRowByX(page1Rows[i], 0, custMaxX);
      if (colTxt && !/^(Jl\.|Phone:|Fax:|Indonesia)/i.test(colTxt)) {
        customer = colTxt;
        break;
      }
    }
  }
  if (!customer) {
    // Fallback: Bill To section
    const billIdx = rows.findIndex((r) => /\bBILL TO\b/i.test(r.text));
    if (billIdx !== -1 && rows[billIdx + 1]) {
      const billItem = rows[billIdx].items.find((it) => /BILL TO/i.test(it.str));
      const delivItem = rows[billIdx].items.find((it) => /DELIVER TO/i.test(it.str));
      const minX = billItem ? billItem.x - 15 : 180;
      const maxX = delivItem ? delivItem.x - 15 : 420;
      const cand = sliceRowByX(rows[billIdx + 1], minX, maxX);
      if (cand) customer = cand;
    }
  }

  // 5. Payment Term
  let paymentTerm = "";
  const payIdx = page1Rows.findIndex((r) => /^Payment Terms\b/i.test(r.text));
  if (payIdx !== -1) {
    const payChunk = [];
    for (let i = payIdx + 1; i < page1Rows.length; i++) {
      if (/^(Comments|Contact Information|Other Information)\b/i.test(page1Rows[i].text)) break;
      payChunk.push(page1Rows[i].text);
    }
    const payStr = payChunk.join(" ");
    const mDays = payStr.match(/within\s+(\d+)\s+days/i) || payStr.match(/\d+(?:\.\d+)?%\s+(\d+)/);
    if (mDays) paymentTerm = mDays[1];
    else paymentTerm = normStr(payStr);
  }

  // 6. CTI Quotation (from Comments -> Header Text)
  let ctiQuotation = "";
  const commentsIdx = page1Rows.findIndex((r) => /^Comments\b/i.test(r.text));
  if (commentsIdx !== -1) {
    let headerTextVal = "";
    for (let i = commentsIdx + 1; i < page1Rows.length; i++) {
      const row = page1Rows[i];
      if (/^(Contact Information|Supplier Address|Other Information|ATTACHMENTS|Transport Terms Information)\b/i.test(row.text)) {
        break;
      }
      const htItem = row.items.find((it) => /Header Text/i.test(it.str));
      if (htItem) {
        const rightOfLabel = sliceRowByX(row, htItem.x + (htItem.w || 50) + 2, Infinity).replace(/^[:\-\s]+/, "");
        if (rightOfLabel) {
          headerTextVal = rightOfLabel;
        } else if (
          page1Rows[i + 1] &&
          !/^(Contact Information|Supplier Address|Other Information)\b/i.test(page1Rows[i + 1].text)
        ) {
          headerTextVal = normStr(page1Rows[i + 1].text);
        }
        break;
      }
    }
    if (headerTextVal) {
      if (/^re-?order$/i.test(headerTextVal) || /^repeat\s*order$/i.test(headerTextVal)) {
        ctiQuotation = "Repeat Order";
      } else {
        ctiQuotation = headerTextVal;
      }
    }
  }

  // 7. Requisitioner Address
  let requisitionerAddress = "";
  const reqLabelIdx = page1Rows.findIndex((r) => /Requisitioner Address/i.test(r.text));
  if (reqLabelIdx !== -1) {
    const reqItem = page1Rows[reqLabelIdx].items.find((it) => /Requisitioner Address/i.test(it.str));
    const reqX = reqItem ? reqItem.x - 15 : 0;
    // Detect "Sales" column X if present nearby in Contact Information
    const salesRow = page1Rows.find((r, idx) => idx >= Math.max(0, reqLabelIdx - 8) && idx <= reqLabelIdx + 4 && r.items.some((it) => /^Sales$/i.test(it.str.trim())));
    const salesItem = salesRow ? salesRow.items.find((it) => /^Sales$/i.test(it.str.trim())) : null;
    const reqMaxX = salesItem ? salesItem.x - 15 : 320;

    for (let i = reqLabelIdx + 1; i < Math.min(reqLabelIdx + 5, page1Rows.length); i++) {
      const colTxt = sliceRowByX(page1Rows[i], reqX, reqMaxX);
      if (!colTxt) continue;
      if (/^(Email:|Phone:|Fax:|Buyer ID:|Other Information)/i.test(colTxt)) break;
      requisitionerAddress = colTxt;
      break;
    }
  }

  // 8. Company Code, Purchase Group, Purchase Organization (Page 1 Other Information)
  let companyCode = "";
  let purchaseGroup = "";
  let purchaseOrganization = "";
  const otherIdx = page1Rows.findIndex((r) => /^Other Information\b/i.test(r.text));
  if (otherIdx !== -1) {
    const otherChunk = [];
    for (let i = otherIdx + 1; i < page1Rows.length; i++) {
      if (/^(ATTACHMENTS|Transport Terms Information|SHIP ALL ITEMS TO)\b/i.test(page1Rows[i].text)) break;
      otherChunk.push(page1Rows[i].text);
    }
    const otherStr = otherChunk.join("\n");
    const ccMatch = otherStr.match(/Company Code:\s*([A-Za-z0-9_-]+)/i);
    const pgMatch = otherStr.match(/Purchase Group:\s*([A-Za-z0-9_-]+)/i);
    const poOrgMatch = otherStr.match(/Purchase Organization:\s*([A-Za-z0-9_-]+)/i);
    if (ccMatch) companyCode = normStr(ccMatch[1]);
    if (pgMatch) purchaseGroup = normStr(pgMatch[1]);
    if (poOrgMatch) purchaseOrganization = normStr(poOrgMatch[1]);
  }

  // 9. Default Header Transport Terms Information
  let transport = {
    deliveryTerm: "Transport Condition",
    transportTerm: "",
    transportTermDescription: "",
    transportLocation: "",
  };
  const transIdx = page1Rows.findIndex((r) => /^Transport Terms Information\b/i.test(r.text));
  if (transIdx !== -1) {
    const tRows = [];
    for (let i = transIdx + 1; i < page1Rows.length; i++) {
      if (/^(SHIP ALL ITEMS TO|Line #|Incoterms Information)\b/i.test(page1Rows[i].text)) break;
      tRows.push(page1Rows[i]);
    }
    const parsedT = parseTransportBlock(tRows);
    transport = {
      deliveryTerm: parsedT.deliveryTerm || "Transport Condition",
      transportTerm: parsedT.transportTerm,
      transportTermDescription: parsedT.transportTermDescription,
      transportLocation: parsedT.transportLocation,
    };
  }

  // Grand total (bottom of PO)
  let grandTotal = NaN;
  const grandMatch = fullText.match(/(?:Sub-total|Total Invoiced):\s*Rp\s*([\d,]+\.\d+|\d+)/i);
  if (grandMatch) {
    grandTotal = parsePdfNumber(grandMatch[1]);
  }

  return {
    poNumber,
    headerStatus,
    poDateIso,
    customer,
    paymentTerm,
    ctiQuotation,
    requisitionerAddress,
    companyCode,
    purchaseGroup,
    purchaseOrganization,
    transport,
    grandTotal,
  };
}

/**
 * Detects if rows[idx] (optionally combined with rows[idx + 1] for wrapped headers)
 * is a Line Items table header. Returns { headerItems, consumed } or null.
 */
function detectTableHeaderAt(rows, idx) {
  const r1 = rows[idx];
  if (!r1) return null;

  // Reject the smaller Schedule Lines sub-table header ("Schedule Line # ...")
  if (/\bSchedule\s+Line\s*#/i.test(r1.text)) return null;

  const r2 = rows[idx + 1];
  const canMergeR2 =
    r2 &&
    r2.page === r1.page &&
    Math.abs(r1.y - r2.y) <= 18 &&
    !/^\d{1,5}\b/.test(r2.text) &&
    !/\bSchedule\s+Line\s*#/i.test(r2.text);

  const checkMatch = (txt) => {
    const hasLine = /\bLine\s*#/i.test(txt);
    const hasPartOrDesc = /\bPart\s*#/i.test(txt) || /\bDescription\b/i.test(txt);
    const hasPriceOrQty = /\bUnit\s*Price\b/i.test(txt) || /\bSubtotal\b/i.test(txt) || /\bQty\b/i.test(txt);
    return hasLine && hasPartOrDesc && hasPriceOrQty;
  };

  if (checkMatch(r1.text)) {
    // Include r2 if r2 looks like wrapped header continuation (e.g. "Lines", "#")
    const r2HasHeaderWords =
      canMergeR2 && /\b(Lines|Description|#|Unit|Price)\b/i.test(r2.text) && !/\b(Rp|IDR|EA|Material)\b/i.test(r2.text);
    const headerItems = r2HasHeaderWords ? [...r1.items, ...r2.items] : [...r1.items];
    return { headerItems, consumed: r2HasHeaderWords ? 2 : 1 };
  }

  if (canMergeR2) {
    const mergedText = `${r1.text} ${r2.text}`;
    if (checkMatch(mergedText)) {
      return { headerItems: [...r1.items, ...r2.items], consumed: 2 };
    }
  }

  return null;
}

/**
 * Detects column X-boundaries from merged Line Items table header items.
 */
function buildTableColumns(headerItems) {
  const sorted = [...headerItems].sort((a, b) => a.x - b.x);
  const findX = (regex, minX, fallback) => {
    const it = sorted.find((item) => item.x >= minX && regex.test(item.str));
    return it ? it.x : fallback;
  };

  const lineX = findX(/^Line\b/i, 0, 30);
  const schedX = findX(/^(No\.?|Schedule)\b/i, lineX + 15, lineX + 35);
  const partX = findX(/^Part\b/i, schedX + 20, schedX + 45);
  const custPartX = findX(/^Customer\b/i, partX + 30, partX + 75);
  const typeX = findX(/^Type$/i, custPartX + 20, custPartX + 55);
  const qtyX = findX(/^Qty\b/i, typeX + 15, typeX + 55);
  const needByX = findX(/^Need\b/i, qtyX + 20, qtyX + 50);
  const unitPriceX = findX(/^Unit\b/i, needByX + 20, needByX + 50);
  const subtotalX = findX(/^Subtotal\b/i, unitPriceX + 20, unitPriceX + 65);

  return {
    line: { min: 0, max: schedX - 4 },
    sched: { min: schedX - 4, max: partX - 4 },
    part: { min: partX - 4, max: custPartX - 4 },
    custPart: { min: custPartX - 4, max: typeX - 4 },
    type: { min: typeX - 4, max: qtyX - 4 },
    qty: { min: qtyX - 10, max: needByX - 4 },
    needBy: { min: needByX - 6, max: unitPriceX - 6 },
    unitPrice: { min: unitPriceX - 6, max: subtotalX - 6 },
    subtotal: { min: subtotalX - 6, max: Infinity },
  };
}

const FOOTER_BOUNDARY_RE =
  /^(?:Sub-total:|Total Invoiced:|Order submitted on:|Received by SAP|This Purchase Order was sent|There are attachment)/i;

/**
 * Checks if a row starts a new PO Line Item in table mode.
 */
function isLineItemStartRow(row, cols, allRows, idx) {
  if (!cols) return false;
  if (FOOTER_BOUNDARY_RE.test(row.text) || /\b(?:Sub-total:|Total Invoiced:|Order submitted on:|GMT[+-])/i.test(row.text)) {
    return false;
  }

  const lineStr = sliceRowByX(row, cols.line.min, cols.line.max);
  if (!/^\d{1,5}$/.test(lineStr)) return false;
  if (parseInt(lineStr, 10) <= 0) return false;

  // Verify it has line-level Qty(Unit) or Need By date (prevents matching footer numbers like "00")
  const windowRows = [row, allRows[idx + 1], allRows[idx + 2]]
    .filter(Boolean)
    .filter((r) => r.page === row.page && Math.abs(r.y - row.y) <= 26);

  if (windowRows.some((r) => /\b(?:Sub-total:|Total Invoiced:|Order submitted on:|Received by SAP)/i.test(r.text))) {
    return false;
  }

  const windowText = windowRows.map((r) => sliceRowByX(r, cols.part.max, Infinity)).join(" ");
  const hasQtyUnit = /\d[\d,]*(?:\.\d+)?\s*\([A-Za-z0-9]+\)/.test(windowText);
  const hasNeedByDate = /\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b/i.test(windowText);
  return hasQtyUnit || hasNeedByDate;
}

/**
 * Maps a line's STATUS block text to a single status matching master_statuses conventions.
 */
function parseLineStatus(statusRows, lineQty, fallbackStatus) {
  const lines = statusRows.map((r) => r.text).filter(Boolean);
  if (lines.length === 0) return fallbackStatus || "New";

  const fullStatusText = lines.join("\n");
  const foundStatuses = [];

  for (const line of lines) {
    // Extract qty prefix if present (e.g. "50 Invoiced", "100.000 Confirmed As Is")
    const qtyMatch = line.match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/);
    const qtyVal = qtyMatch ? parseFloat(qtyMatch[1].replace(/,/g, "")) : NaN;
    const rest = qtyMatch ? qtyMatch[2] : line;

    if (/\bInvoiced\b/i.test(rest)) {
      if (!Number.isNaN(qtyVal) && !Number.isNaN(lineQty) && lineQty > 0 && qtyVal > 0 && qtyVal < lineQty - 0.001) {
        foundStatuses.push("Partial");
      } else {
        foundStatuses.push("Invoiced");
      }
    } else if (/\bCompleted\b/i.test(rest)) {
      foundStatuses.push("Completed");
    } else if (/\bShipped\b/i.test(rest)) {
      foundStatuses.push("Shipped");
    } else if (/\bReceived\b/i.test(rest)) {
      foundStatuses.push("Received");
    } else if (/\bConfirmed(?:\s+As\s+Is)?\b/i.test(rest)) {
      foundStatuses.push("Confirmed");
    } else if (/\bChanged\b/i.test(rest)) {
      foundStatuses.push("Changed");
    } else if (/\bPartial\b/i.test(rest)) {
      foundStatuses.push("Partial");
    } else if (/\bRejected\b/i.test(rest)) {
      foundStatuses.push("Rejected");
    } else if (/\bFailed\b/i.test(rest)) {
      foundStatuses.push("Failed");
    }
  }

  // Priority order from highest fulfillment state to earliest
  const priority = ["Completed", "Invoiced", "Partial", "Shipped", "Received", "Confirmed", "Changed", "Rejected", "Failed", "New"];
  for (const p of priority) {
    if (foundStatuses.includes(p)) return p;
  }

  if (/\bInvoiced\b/i.test(fullStatusText)) return "Invoiced";
  return fallbackStatus || "New";
}

/**
 * Joins wrapped Part Number lines cleanly (e.g. ["STUD-7", "/8INX7INLG"] -> "STUD-7/8INX7INLG").
 */
function joinWrappedPartNumber(parts) {
  let res = "";
  for (const seg of parts) {
    const s = normStr(seg);
    if (!s) continue;
    if (!res) {
      res = s;
    } else if (res.endsWith("-") || res.endsWith("/") || s.startsWith("-") || s.startsWith("/")) {
      res += s;
    } else {
      res += s;
    }
  }
  return res;
}

/**
 * Parses all PO line items from visually sorted PDF rows.
 */
function parsePoDocument(rows) {
  const header = parseHeaderFields(rows);
  const items = [];

  let activeTransport = { ...header.transport };
  let activeCols = null;
  let inTableMode = false;

  let i = 0;
  while (i < rows.length) {
    const row = rows[i];

    // Track per-item Transport Terms Information blocks (max ~8 rows so it never swallows items)
    if (/^Transport Terms Information\b/i.test(row.text)) {
      const tRows = [];
      let j = i + 1;
      while (
        j < rows.length &&
        j - i <= 8 &&
        !/^(?:SHIP ALL ITEMS TO|Line\s*#|Incoterms Information|Order submitted on:|Sub-total:|Total Invoiced:|STATUS\b|Control Keys\b)/i.test(rows[j].text) &&
        !detectTableHeaderAt(rows, j) &&
        !(inTableMode && isLineItemStartRow(rows[j], activeCols, rows, j))
      ) {
        tRows.push(rows[j]);
        j++;
      }
      const parsedT = parseTransportBlock(tRows);
      activeTransport = {
        deliveryTerm: parsedT.deliveryTerm || activeTransport.deliveryTerm || "Transport Condition",
        transportTerm: parsedT.transportTerm || activeTransport.transportTerm,
        transportTermDescription: parsedT.transportTermDescription || activeTransport.transportTermDescription,
        transportLocation: parsedT.transportLocation || activeTransport.transportLocation,
      };
      i = j;
      continue;
    }

    const headerMatch = detectTableHeaderAt(rows, i);
    if (headerMatch) {
      activeCols = buildTableColumns(headerMatch.headerItems);
      inTableMode = true;
      i += headerMatch.consumed;
      continue;
    }

    if (inTableMode && isLineItemStartRow(row, activeCols, rows, i)) {
      const startY = row.y;
      const startPage = row.page;
      const poItemNumber = sliceRowByX(row, activeCols.line.min, activeCols.line.max);

      const cellRows = [row];
      let j = i + 1;

      // Collect wrapped cell rows belonging to the main item row before description starts
      while (j < rows.length) {
        const nextRow = rows[j];
        if (nextRow.page !== startPage) break;
        if (Math.abs(nextRow.y - startY) > 32) break;
        if (/^(?:STATUS\b|Control Keys\b|Schedule Lines\b|Other Information\b|Incoterms Information\b|Transport Terms Information\b|Sub-total:|Total Invoiced:|Order submitted on:)/i.test(nextRow.text)) {
          break;
        }
        if (detectTableHeaderAt(rows, j) || isLineItemStartRow(nextRow, activeCols, rows, j)) break;

        // Detect full-width description line starting in Part column and extending past Customer Part column
        const rowMinX = Math.min(...nextRow.items.map((it) => it.x));
        const rowMaxX = Math.max(...nextRow.items.map((it) => it.x + (it.w || 0)));
        const rightCellsText = sliceRowByX(nextRow, activeCols.part.max, Infinity);
        const hasRightCellTokens = /\([A-Za-z0-9]+\)|Rp\s*[\d,]+|^(?:IDR|USD|EUR|SGD)$|\b20\d{2}\b/i.test(rightCellsText);
        const spansPastPartCol = rowMinX >= activeCols.part.min - 6 && rowMaxX > activeCols.custPart.min + 8;
        const looksLikeDescription =
          (spansPastPartCol && !hasRightCellTokens) ||
          (!hasRightCellTokens && nextRow.text.length > 25 && /[;:]/.test(nextRow.text));

        if (looksLikeDescription) break;

        cellRows.push(nextRow);
        j++;
      }

      const partSegments = [];
      const custPartSegments = [];

      for (const cr of cellRows) {
        const p = sliceRowByX(cr, activeCols.part.min, activeCols.part.max);
        const cp = sliceRowByX(cr, activeCols.custPart.min, activeCols.custPart.max);
        if (p) partSegments.push(p);
        if (cp) custPartSegments.push(cp);
      }

      let partNumber = joinWrappedPartNumber(partSegments);
      const customerPartNumber = custPartSegments.join("");

      // Extract right-side cells (Qty/Unit, Need By, Unit Price, Subtotal) robustly regardless of column alignment
      const rightItems = [];
      for (const cr of cellRows) {
        for (const it of cr.items) {
          if (it.x >= activeCols.type.min) {
            rightItems.push({ ...it, rowY: cr.y });
          }
        }
      }

      // 1) Find money amounts (Unit Price leftmost, Subtotal rightmost) by scanning X-sorted items
      const moneyCandidates = [];
      for (const it of rightItems) {
        const s = normStr(it.str);
        // Match currency values like "Rp4,300,000.00", "4,300,000.00", "Rp85,000.00 IDR"
        const matches = [...s.matchAll(/(?:Rp|IDR|USD|EUR|SGD)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+\.\d{2})\b/gi)];
        for (const m of matches) {
          // Exclude 3-decimal quantities like "50.000" or "100.000" (only 2-decimal currency or Rp-prefixed)
          const hasCurrencyPrefix = /^(?:Rp|IDR|USD|EUR|SGD)/i.test(m[0].trim());
          const numVal = parseFloat(m[1].replace(/,/g, ""));
          if (!Number.isNaN(numVal) && (hasCurrencyPrefix || /\.\d{2}$/.test(m[1]))) {
            moneyCandidates.push({ x: it.x, value: numVal });
          }
        }
      }
      moneyCandidates.sort((a, b) => a.x - b.x);

      let unitPrice = NaN;
      let subtotal = NaN;
      if (moneyCandidates.length >= 2) {
        unitPrice = moneyCandidates[0].value;
        subtotal = moneyCandidates[moneyCandidates.length - 1].value;
      } else if (moneyCandidates.length === 1) {
        if (moneyCandidates[0].x >= activeCols.subtotal.min - 25) {
          subtotal = moneyCandidates[0].value;
        } else {
          unitPrice = moneyCandidates[0].value;
        }
      }

      const firstMoneyX = moneyCandidates.length > 0 ? moneyCandidates[0].x : activeCols.unitPrice.min;

      // 2) Extract Qty & Unit from the Qty column (before Need By), stripping any date tokens
      const qtyColText = cellRows
        .map((cr) => sliceRowByX(cr, activeCols.qty.min, activeCols.needBy.min))
        .filter(Boolean)
        .join(" ");
      const qtyBandText = cellRows
        .map((cr) => sliceRowByX(cr, activeCols.type.min, Math.min(firstMoneyX - 2, activeCols.needBy.max)))
        .filter(Boolean)
        .join(" ")
        .replace(/\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b/gi, " ");

      const qtyUnitMatch =
        qtyColText.match(/(\d[\d,]*(?:\.\d+)?)\s*\(([A-Za-z0-9]+)\)/) ||
        qtyBandText.match(/(\d[\d,]*(?:\.\d+)?)\s*\(([A-Za-z0-9]+)\)/);
      let quantity = qtyUnitMatch ? parseFloat(qtyUnitMatch[1].replace(/,/g, "")) : NaN;
      let unit = qtyUnitMatch ? qtyUnitMatch[2].toUpperCase() : "";

      if (Number.isNaN(quantity)) {
        quantity = parsePdfNumber(qtyColText);
      }
      if (!unit) {
        const uMatch = qtyColText.match(/\(([A-Za-z0-9]+)\)/) || qtyBandText.match(/\(([A-Za-z0-9]+)\)/);
        unit = uMatch ? uMatch[1].toUpperCase() : "EA";
      }

      // 3) Extract Need By date from items between Qty and Unit Price
      const needByBandText = cellRows
        .map((cr) => {
          const filtered = cr.items.filter((it) => it.x >= activeCols.qty.min && it.x < firstMoneyX - 4);
          return joinRowItems(filtered);
        })
        .filter(Boolean)
        .join(" ")
        .replace(/(\d[\d,]*(?:\.\d+)?)\s*\([A-Za-z0-9]+\)/g, "")
        .replace(/\([A-Za-z0-9]+\)/g, "")
        .trim();

      let needByIso = parsePdfDateToIso(needByBandText);
      if (!needByIso) {
        // Fallback: search entire cellRows right side for a date pattern
        const allCellRight = cellRows
          .map((cr) => sliceRowByX(cr, activeCols.type.min, Infinity))
          .join(" ");
        needByIso = parsePdfDateToIso(allCellRight);
      }

      if (Number.isNaN(subtotal) && !Number.isNaN(unitPrice) && !Number.isNaN(quantity)) {
        subtotal = Math.round(unitPrice * quantity * 100) / 100;
      }

      // Collect description rows until STATUS / Control Keys / Other Information / next item
      const descLines = [];
      while (j < rows.length) {
        const r = rows[j];
        if (
          /^(?:STATUS\b|Control Keys\b|Schedule Lines\b|Other Information\b|Incoterms Information\b|Transport Terms Information\b|Sub-total:|Total Invoiced:|Order submitted on:|Received by SAP|This Purchase Order was sent)/i.test(
            r.text
          ) ||
          detectTableHeaderAt(rows, j) ||
          isLineItemStartRow(r, activeCols, rows, j)
        ) {
          break;
        }
        // Ignore stray "Material" / "Schedule Lines" header artifacts if any
        if (!/^(Schedule Lines|Material)$/i.test(r.text)) {
          descLines.push(r.text);
        }
        j++;
      }
      const description = normStr(descLines.join(" "));

      // Collect STATUS + Other Information blocks for this line item
      const statusRows = [];
      const otherInfoRows = [];
      let subSection = "";

      while (j < rows.length) {
        const r = rows[j];
        if (
          /^(?:Incoterms Information\b|Transport Terms Information\b|Sub-total:|Total Invoiced:|Order submitted on:|Received by SAP|This Purchase Order was sent)/i.test(
            r.text
          ) ||
          detectTableHeaderAt(rows, j) ||
          isLineItemStartRow(r, activeCols, rows, j)
        ) {
          break;
        }

        if (/^STATUS\b/i.test(r.text)) {
          subSection = "STATUS";
          j++;
          continue;
        }
        if (/^(Control Keys|Schedule Lines)\b/i.test(r.text)) {
          subSection = "OTHER";
          j++;
          continue;
        }
        if (/^Other Information\b/i.test(r.text)) {
          subSection = "OTHER_INFO";
          j++;
          continue;
        }

        if (subSection === "STATUS") {
          statusRows.push(r);
        } else if (subSection === "OTHER_INFO") {
          otherInfoRows.push(r);
        }
        j++;
      }

      // Use unwrapped partNo from Other Information if available (prevents table column wrap issues)
      const otherInfoText = otherInfoRows.map((r) => r.text).join("\n");
      const partNoMatch = otherInfoText.match(/partNo:\s*([^\n]+)/i);
      if (partNoMatch && normStr(partNoMatch[1])) {
        partNumber = normStr(partNoMatch[1]);
      }

      const lineStatus = parseLineStatus(statusRows, quantity, header.headerStatus || "New");

      items.push({
        index: items.length + 1,
        poNumber: header.poNumber,
        poItemNumber,
        poDateIso: header.poDateIso,
        ctiQuotation: header.ctiQuotation,
        customerPartNumber,
        partNumber,
        description,
        category: "", // Manual input per user requirement
        manufactures: "", // Manual input per user requirement
        customer: header.customer,
        requisitionerAddress: header.requisitionerAddress,
        paymentTerm: header.paymentTerm,
        purchaseGroup: header.purchaseGroup,
        purchaseOrganization: header.purchaseOrganization,
        companyCode: header.companyCode,
        deliveryTerm: activeTransport.deliveryTerm || "Transport Condition",
        transportTerm: activeTransport.transportTerm,
        transportTermDescription: activeTransport.transportTermDescription,
        transportLocation: activeTransport.transportLocation,
        needByIso,
        quantity: Number.isNaN(quantity) ? 0 : quantity,
        unit,
        unitPrice: Number.isNaN(unitPrice) ? 0 : unitPrice,
        subtotal: Number.isNaN(subtotal) ? 0 : subtotal,
        status: lineStatus,
        saved: false,
        warnings: [],
      });

      i = j;
      continue;
    }

    if (FOOTER_BOUNDARY_RE.test(row.text) || /\b(?:Sub-total:|Total Invoiced:|Order submitted on:)/i.test(row.text)) {
      inTableMode = false;
    }
    i++;
  }

  return { header, items };
}

/**
 * Sets a <select> value by matching option value or text case-insensitively.
 * Adds a temporary fallback option if missing from Master Data.
 */
function setSelectWithLookup(selectEl, targetVal, labelSuffix = "(From PDF)") {
  if (!selectEl) return { matched: false, value: "" };

  // Remove old PDF fallback options
  Array.from(selectEl.querySelectorAll('option[data-pdf-fallback="true"]')).forEach((o) => o.remove());

  const clean = normStr(targetVal);
  if (!clean) {
    selectEl.value = "";
    return { matched: true, value: "" };
  }

  const lower = clean.toLowerCase();
  const options = Array.from(selectEl.options);

  let found = options.find((o) => normLower(o.value) === lower);
  if (!found) {
    found = options.find((o) => {
      const txt = normLower(o.textContent);
      return txt === lower || txt.startsWith(`${lower} (`);
    });
  }

  if (found && found.value !== "") {
    selectEl.value = found.value;
    return { matched: true, value: found.value };
  }

  const opt = document.createElement("option");
  opt.value = clean;
  opt.textContent = `${clean} ${labelSuffix}`;
  opt.setAttribute("data-pdf-fallback", "true");
  selectEl.appendChild(opt);
  selectEl.value = clean;
  return { matched: false, value: clean };
}

/**
 * Sets a flatpickr date input using ISO "YYYY-MM-DD" so altInput displays DD/MM/YYYY.
 */
function setDateInputValue(inputEl, isoDate) {
  if (!inputEl) return;
  if (inputEl._flatpickr) {
    if (isoDate) {
      inputEl._flatpickr.setDate(isoDate, true, "Y-m-d");
    } else {
      inputEl._flatpickr.clear();
    }
  } else {
    inputEl.value = isoDate || "";
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

/**
 * Looks up a line item against Master Data and existing PO records, returning warnings.
 */
function evaluateLineWarnings(item) {
  const warnings = [];
  const ops = window.masterOperations || [];
  const uoms = window.masterUom || [];
  const statuses = window.masterPoStatuses || [];

  const coMatch = ops.filter((o) => normLower(o.company_code) === normLower(item.companyCode));
  if (item.companyCode && coMatch.length === 0) {
    warnings.push({
      type: "warn",
      text: `Company Code "${item.companyCode}" was not found in Master Operations — using PDF values.`,
    });
  } else if (coMatch.length > 0) {
    const masterCust = normStr(coMatch[0].customer);
    const masterOrg = normStr(coMatch[0].purchase_org);
    if (item.customer && masterCust && normLower(masterCust) !== normLower(item.customer)) {
      warnings.push({
        type: "warn",
        text: `Customer mismatch: Master Data has "${masterCust}", PDF has "${item.customer}".`,
        applyField: "poCustomer",
        applyValue: item.customer,
      });
    }
    if (item.purchaseOrganization && masterOrg && normLower(masterOrg) !== normLower(item.purchaseOrganization)) {
      warnings.push({
        type: "warn",
        text: `Purchase Organization mismatch: Master Data has "${masterOrg}", PDF has "${item.purchaseOrganization}".`,
        applyField: "poPurchOrg",
        applyValue: item.purchaseOrganization,
      });
    }
  }

  const grpMatch = ops.filter(
    (o) =>
      normLower(o.purchase_group) === normLower(item.purchaseGroup) &&
      (!item.companyCode || normLower(o.company_code) === normLower(item.companyCode))
  );
  if (item.purchaseGroup && grpMatch.length === 0) {
    warnings.push({
      type: "warn",
      text: `Purchase Group "${item.purchaseGroup}" was not found in Master Operations — using PDF values.`,
    });
  } else if (grpMatch.length > 0) {
    const masterReq = normStr(grpMatch[0].requisitioner_address);
    if (item.requisitionerAddress && masterReq && normLower(masterReq) !== normLower(item.requisitionerAddress)) {
      warnings.push({
        type: "warn",
        text: `Requisitioner Address mismatch: Master Data has "${masterReq}", PDF has "${item.requisitionerAddress}".`,
        applyField: "poRequisitioner",
        applyValue: item.requisitionerAddress,
      });
    }
  }

  const transMatch =
    ops.find(
      (o) =>
        normLower(o.transport_term) === normLower(item.transportTerm) &&
        normLower(o.purchase_group) === normLower(item.purchaseGroup) &&
        normLower(o.company_code) === normLower(item.companyCode)
    ) ||
    ops.find(
      (o) =>
        normLower(o.transport_term) === normLower(item.transportTerm) &&
        normLower(o.company_code) === normLower(item.companyCode)
    ) ||
    ops.find((o) => normLower(o.transport_term) === normLower(item.transportTerm));

  if (item.transportTerm && !transMatch) {
    warnings.push({
      type: "warn",
      text: `Transport Term "${item.transportTerm}" was not found in Master Operations — using PDF values.`,
    });
  } else if (transMatch) {
    const mDeliv = normStr(transMatch.delivery_term || "Transport Condition");
    const mDesc = normStr(transMatch.transport_term_desc);
    const mLoc = normStr(transMatch.transport_location);

    if (item.deliveryTerm && mDeliv && normLower(mDeliv) !== normLower(item.deliveryTerm)) {
      warnings.push({
        type: "warn",
        text: `Delivery Term mismatch: Master Data has "${mDeliv}", PDF has "${item.deliveryTerm}".`,
        applyField: "poDeliveryTerm",
        applyValue: item.deliveryTerm,
      });
    }
    if (item.transportTermDescription && mDesc && normLower(mDesc) !== normLower(item.transportTermDescription)) {
      warnings.push({
        type: "warn",
        text: `Transport Term Description mismatch: Master Data has "${mDesc}", PDF has "${item.transportTermDescription}".`,
        applyField: "poTransDesc",
        applyValue: item.transportTermDescription,
      });
    }
    if (item.transportLocation && mLoc && normLower(mLoc) !== normLower(item.transportLocation)) {
      warnings.push({
        type: "warn",
        text: `Transport Location mismatch: Master Data has "${mLoc}", PDF has "${item.transportLocation}".`,
        applyField: "poTransLoc",
        applyValue: item.transportLocation,
      });
    }
  }

  if (item.unit && uoms.length > 0 && !uoms.some((u) => normLower(u.code) === normLower(item.unit))) {
    warnings.push({
      type: "warn",
      text: `UoM "${item.unit}" is not in Master UoM — pre-filled from PDF.`,
    });
  }

  const fallbackStatuses = ["New", "Confirmed", "Received", "Changed", "Partial", "Shipped", "Invoiced", "Completed", "Rejected", "Failed"];
  const validStatusNames = statuses.length > 0 ? statuses.map((s) => s.name) : fallbackStatuses;
  if (item.status && !validStatusNames.some((s) => normLower(s) === normLower(item.status))) {
    warnings.push({
      type: "warn",
      text: `Status "${item.status}" is not in Master Statuses — pre-filled from PDF.`,
    });
  }

  // Math validation
  const expectedSub = Math.round(item.quantity * item.unitPrice * 100) / 100;
  if (item.subtotal > 0 && Math.abs(expectedSub - item.subtotal) > 1) {
    warnings.push({
      type: "warn",
      text: `Subtotal check: Qty (${item.quantity}) × Unit Price (${window.formatNum(item.unitPrice)}) = ${window.formatNum(expectedSub)}, but PDF Subtotal is ${window.formatNum(item.subtotal)}.`,
    });
  }

  // Duplicate check in existing purchase_orders
  const existingMatch = state.existingPoDb.find((rec) => {
    const samePo = normLower(rec.poNumber) === normLower(item.poNumber);
    const sameItemExact = normLower(rec.poItemNumber) === normLower(item.poItemNumber);
    const sameItemNum =
      !Number.isNaN(parseInt(rec.poItemNumber, 10)) &&
      !Number.isNaN(parseInt(item.poItemNumber, 10)) &&
      parseInt(rec.poItemNumber, 10) === parseInt(item.poItemNumber, 10);
    return samePo && (sameItemExact || sameItemNum);
  });

  if (existingMatch) {
    item.existsInDb = true;
    warnings.push({
      type: "db",
      text: `PO ${item.poNumber} Item ${item.poItemNumber} already exists in the database (ID #${existingMatch.id}, Status: ${existingMatch.status || "-"}). Saving will update that record instead of creating a new row.`,
    });
  } else {
    item.existsInDb = false;
  }

  // Manual selection reminders
  if (!item.category || !item.manufactures) {
    const missingManual = [];
    if (!item.category) missingManual.push("Category");
    if (!item.manufactures) missingManual.push("Manufactures");
    warnings.push({
      type: "manual",
      text: `Manual selection required: please choose ${missingManual.join(" and ")} before saving.`,
    });
  }

  item.warnings = warnings;
  return warnings;
}

/**
 * Renders the Verification & Warnings box for the currently loaded line item.
 */
function renderWarningsBox(warnings) {
  const box = document.getElementById("poPdfWarningsBox");
  if (!box) return;

  if (!warnings || warnings.length === 0) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  box.classList.remove("hidden");
  box.innerHTML = `
    <div class="font-bold mb-1.5 flex items-center gap-1.5">
      <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
      <span>Lookup &amp; Verification Notes</span>
    </div>
    <ul class="space-y-1.5 list-disc pl-5">
      ${warnings
        .map((w, idx) => {
          const btn = w.applyField
            ? ` <button type="button" data-apply-warn-idx="${idx}" class="ml-2 inline-flex items-center rounded bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-300 dark:bg-amber-500/30 dark:text-amber-200">Use PDF Value</button>`
            : "";
          return `<li><span>${escapeHtml(w.text)}</span>${btn}</li>`;
        })
        .join("")}
    </ul>
  `;

  box.querySelectorAll("[data-apply-warn-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.getAttribute("data-apply-warn-idx"), 10);
      const w = warnings[idx];
      if (!w || !w.applyField) return;
      const targetEl = document.getElementById(w.applyField);
      if (!targetEl) return;
      if (targetEl.tagName.toLowerCase() === "select") {
        setSelectWithLookup(targetEl, w.applyValue, "(PDF Override)");
      } else {
        targetEl.value = w.applyValue;
      }
      btn.textContent = "Applied ✓";
      btn.disabled = true;
    });
  });
}

/**
 * Renders the clickable line cards for all items extracted from the uploaded PO PDF.
 */
function renderLineCards() {
  const selectorBox = document.getElementById("poPdfLineSelectorBox");
  const cardsEl = document.getElementById("poPdfLineCards");
  const titleEl = document.getElementById("poPdfSummaryTitle");
  const counterEl = document.getElementById("poPdfSavedCounter");
  if (!selectorBox || !cardsEl) return;

  if (!state.lines.length) {
    selectorBox.classList.add("hidden");
    selectorBox.classList.remove("flex");
    cardsEl.innerHTML = "";
    return;
  }

  selectorBox.classList.remove("hidden");
  selectorBox.classList.add("flex");

  const savedCount = state.lines.filter((l) => l.saved).length;
  if (titleEl) {
    titleEl.textContent = `PO ${state.header?.poNumber || "-"} • ${state.lines.length} Line Item${state.lines.length > 1 ? "s" : ""}`;
  }
  if (counterEl) {
    counterEl.textContent = `${savedCount} / ${state.lines.length} Saved`;
    counterEl.className =
      savedCount === state.lines.length
        ? "inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-bold text-green-700 dark:bg-green-500/20 dark:text-green-400"
        : "inline-flex items-center rounded-full bg-gray-200 px-2.5 py-0.5 text-[11px] font-bold text-gray-700 dark:bg-gray-700 dark:text-gray-200";
  }

  cardsEl.innerHTML = state.lines
    .map((item, idx) => {
      const isActive = idx === state.activeIndex;
      const warnings = evaluateLineWarnings(item);
      const hasLookupWarn = warnings.some((w) => w.type === "warn" || w.type === "db");
      const shortDesc = item.description.length > 48 ? `${item.description.slice(0, 48)}...` : item.description;

      let borderClass = "border-gray-200 bg-white hover:border-brand-400 dark:border-gray-700 dark:bg-gray-900";
      if (isActive) {
        borderClass = "border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20 dark:border-brand-500 dark:bg-brand-500/10";
      } else if (item.saved) {
        borderClass = "border-green-300 bg-green-50/50 dark:border-green-500/40 dark:bg-green-500/10";
      }

      let stateBadge = `<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">Not Saved</span>`;
      if (item.saved) {
        stateBadge = `<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-400">Saved ✓</span>`;
      } else if (isActive) {
        stateBadge = `<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold bg-brand-500 text-white">Loaded</span>`;
      }

      const warnBadge = !item.saved && hasLookupWarn
        ? `<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">! Verify</span>`
        : "";

      return `
        <button type="button" data-po-line-idx="${idx}" class="text-left p-3 rounded-lg border transition-all cursor-pointer flex flex-col gap-1 ${borderClass}">
          <div class="flex items-center justify-between gap-2 w-full">
            <span class="text-xs font-bold text-gray-900 dark:text-white truncate">Line ${escapeHtml(item.poItemNumber)} • ${escapeHtml(item.partNumber || item.customerPartNumber || "-")}</span>
            <div class="flex items-center gap-1 shrink-0">${warnBadge}${stateBadge}</div>
          </div>
          <div class="text-[11px] text-gray-600 dark:text-gray-300 truncate w-full">${escapeHtml(shortDesc || "-")}</div>
          <div class="flex items-center justify-between gap-2 text-[11px] text-gray-500 dark:text-gray-400 w-full mt-0.5">
            <span>${escapeHtml(window.formatNum(item.quantity))} ${escapeHtml(item.unit)} • Rp ${escapeHtml(window.formatNum(item.subtotal))}</span>
            <span class="font-semibold text-gray-700 dark:text-gray-200">${escapeHtml(item.status)}</span>
          </div>
        </button>
      `;
    })
    .join("");

  cardsEl.querySelectorAll("[data-po-line-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.getAttribute("data-po-line-idx"), 10);
      loadLineIntoForm(idx);
    });
  });
}

/**
 * Saves current manual inputs (Category, Manufactures) on the active line before switching lines.
 */
function snapshotActiveManualInputs() {
  if (state.activeIndex < 0 || !state.lines[state.activeIndex]) return;
  const current = state.lines[state.activeIndex];
  const catEl = document.getElementById("poCategory");
  const mfgEl = document.getElementById("poManufactures");
  if (catEl) current.category = catEl.value || "";
  if (mfgEl) current.manufactures = mfgEl.value || "";
}

/**
 * Populates #formPO from the selected parsed PDF line item and triggers Master Data lookup/cascades.
 */
async function loadLineIntoForm(index) {
  const form = document.getElementById("formPO");
  if (!form || !state.lines[index]) return;

  if (state.activeIndex !== -1 && state.activeIndex !== index) {
    snapshotActiveManualInputs();
  }

  state.activeIndex = index;
  const item = state.lines[index];

  if (window.poMasterDataReadyPromise) {
    await window.poMasterDataReadyPromise.catch(() => {});
  }

  const setField = (name, val) => {
    const el = form.querySelector(`[name="${name}"]`);
    if (el) el.value = val ?? "";
  };

  setField("poNumber", item.poNumber);
  setField("poItemNumber", item.poItemNumber);
  setDateInputValue(form.querySelector('[name="poDate"]'), item.poDateIso);
  setField("ctiQuotation", item.ctiQuotation);
  setField("customerPartNumber", item.customerPartNumber);
  setField("partNumber", item.partNumber);
  setField("description", item.description);

  // Category & Manufactures remain manual input (only restored if user already picked them for this line)
  const catEl = document.getElementById("poCategory");
  const mfgEl = document.getElementById("poManufactures");
  if (catEl) catEl.value = item.category || "";
  if (mfgEl) mfgEl.value = item.manufactures || "";

  // Cascade Master Operations: Company Code -> Purchase Group -> Transport Term
  const coEl = document.getElementById("poCompanyCode");
  const custEl = document.getElementById("poCustomer");
  const orgEl = document.getElementById("poPurchOrg");
  const grpEl = document.getElementById("poPurchaseGroup");
  const reqEl = document.getElementById("poRequisitioner");
  const transEl = document.getElementById("poTransTerm");
  const delivEl = document.getElementById("poDeliveryTerm");
  const transDescEl = document.getElementById("poTransDesc");
  const transLocEl = document.getElementById("poTransLoc");

  const coRes = setSelectWithLookup(coEl, item.companyCode);
  if (coEl) coEl.dispatchEvent(new Event("change"));

  if (!coRes.matched || !(custEl && custEl.value)) {
    setSelectWithLookup(custEl, item.customer);
  }
  if (!coRes.matched || !(orgEl && orgEl.value)) {
    if (orgEl) orgEl.value = item.purchaseOrganization || "";
  }

  const grpRes = setSelectWithLookup(grpEl, item.purchaseGroup);
  if (grpEl) grpEl.dispatchEvent(new Event("change"));

  if (!grpRes.matched || !(reqEl && reqEl.value)) {
    if (reqEl) reqEl.value = item.requisitionerAddress || "";
  }

  const transRes = setSelectWithLookup(transEl, item.transportTerm);
  if (transEl) transEl.dispatchEvent(new Event("change"));

  if (!transRes.matched) {
    if (delivEl) delivEl.value = item.deliveryTerm || "Transport Condition";
    if (transDescEl) transDescEl.value = item.transportTermDescription || "";
    if (transLocEl) transLocEl.value = item.transportLocation || "";
  } else {
    if (delivEl && !delivEl.value && item.deliveryTerm) delivEl.value = item.deliveryTerm;
    if (transDescEl && !transDescEl.value && item.transportTermDescription) transDescEl.value = item.transportTermDescription;
    if (transLocEl && !transLocEl.value && item.transportLocation) transLocEl.value = item.transportLocation;
  }

  setDateInputValue(form.querySelector('[name="needBy"]'), item.needByIso);
  // Confirmed Date in ARIBA is entered manually by the user (not in PO PDF)
  setDateInputValue(form.querySelector('[name="confirmedDateAriba"]'), "");
  setField("paymentTerm", item.paymentTerm);

  const qtyEl = document.getElementById("poQty");
  const priceEl = document.getElementById("poPrice");
  const subEl = document.getElementById("poSubtotal");
  if (qtyEl) qtyEl.value = window.formatNum(item.quantity);
  setSelectWithLookup(document.getElementById("poUnit"), item.unit);
  if (priceEl) priceEl.value = window.formatNum(item.unitPrice);
  if (subEl) {
    const calcSub = item.subtotal || Math.round(item.quantity * item.unitPrice * 100) / 100;
    subEl.value = window.formatNum(Number(calcSub).toFixed(2));
  }

  setSelectWithLookup(document.getElementById("poStatus"), item.status);

  const warnings = evaluateLineWarnings(item);
  renderWarningsBox(warnings);
  renderLineCards();
}

/**
 * Clears uploaded PDF state and resets the PDF UI box.
 */
function resetPdfImporterState() {
  state.fileName = "";
  state.header = null;
  state.lines = [];
  state.activeIndex = -1;

  const fileInput = document.getElementById("poPdfFileInput");
  const clearBtn = document.getElementById("poPdfClearBtn");
  const dropLabel = document.getElementById("poPdfDropLabel");
  const warningsBox = document.getElementById("poPdfWarningsBox");

  if (fileInput) fileInput.value = "";
  if (clearBtn) clearBtn.classList.add("hidden");
  if (dropLabel) {
    dropLabel.innerHTML = 'Drag &amp; drop PO PDF here, or click <strong>Upload PO PDF</strong>';
  }
  if (warningsBox) {
    warningsBox.classList.add("hidden");
    warningsBox.innerHTML = "";
  }
  renderLineCards();
}

/**
 * Handles a selected/dropped PDF file.
 */
async function handlePdfFile(file) {
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
    if (typeof window.showFeedbackModal === "function") {
      window.showFeedbackModal({
        status: "warning",
        title: "Wrong File Type for PO Upload",
        subtitle: file.name,
        message: "Only PDF Purchase Order files (.pdf) can be uploaded here.",
        reasons: ["The selected file does not have a .pdf file extension."],
        tip: "Choose an Ariba or SAP Purchase Order PDF file to auto-fill this form."
      });
    } else {
      alert("Please upload a valid PDF file (.pdf).");
    }
    return;
  }

  const dropLabel = document.getElementById("poPdfDropLabel");
  const clearBtn = document.getElementById("poPdfClearBtn");
  if (dropLabel) {
    dropLabel.innerHTML = `<span class="font-semibold text-brand-500">Reading ${escapeHtml(file.name)}...</span>`;
  }

  try {
    const buffer = await file.arrayBuffer();
    const [rows] = await Promise.all([
      extractVisualRows(buffer),
      window.poMasterDataReadyPromise ? window.poMasterDataReadyPromise.catch(() => {}) : Promise.resolve(),
      fetch("/admin/api/manage_records.php?action=list&type=po", { credentials: "same-origin", cache: "no-store" })
        .then((r) => r.json())
        .then((res) => {
          state.existingPoDb = res && res.success && Array.isArray(res.data) ? res.data : [];
        })
        .catch(() => {
          state.existingPoDb = [];
        }),
    ]);

    const parsed = parsePoDocument(rows);
    if (!parsed.items || parsed.items.length === 0) {
      throw new Error("No PO line items could be detected in this PDF. Please verify it is an Ariba/SAP PO PDF.");
    }

    state.fileName = file.name;
    state.header = parsed.header;
    state.lines = parsed.items;
    state.activeIndex = -1;

    if (clearBtn) clearBtn.classList.remove("hidden");
    if (dropLabel) {
      dropLabel.innerHTML = `Loaded <strong>${escapeHtml(file.name)}</strong> — PO <strong>${escapeHtml(parsed.header.poNumber || "-")}</strong> (${parsed.items.length} line item${parsed.items.length > 1 ? "s" : ""})`;
    }

    if (parsed.items.length === 1) {
      await loadLineIntoForm(0);
    } else {
      renderLineCards();
      const warningsBox = document.getElementById("poPdfWarningsBox");
      if (warningsBox) {
        warningsBox.classList.remove("hidden");
        warningsBox.innerHTML = `<div class="font-semibold text-brand-600 dark:text-brand-400">Found ${parsed.items.length} items in PO ${escapeHtml(parsed.header.poNumber || "")}. Click any item card above to choose which line to load and save first.</div>`;
      }
    }
  } catch (err) {
    console.error("PO PDF parse error:", err);
    if (dropLabel) {
      dropLabel.innerHTML = `<span class="font-semibold text-red-600 dark:text-red-400">Failed to parse ${escapeHtml(file.name)}: ${escapeHtml(err.message)}</span>`;
    }
    if (typeof window.showFeedbackModal === "function") {
      window.showFeedbackModal({
        status: "error",
        title: "Could Not Read PO PDF",
        subtitle: file.name,
        message: "We could not extract Purchase Order items from this PDF file.",
        reasons: [err && err.message ? err.message : "The PDF format did not match an Ariba/SAP Purchase Order layout."],
        tip: "Make sure this is a selectable-text PO PDF exported from Ariba/SAP (not a scanned image PDF), or fill the PO form manually."
      });
    } else {
      alert(`Failed to parse PO PDF: ${err.message}`);
    }
  }
}

/**
 * Initializes PO PDF importer listeners on form-layout.html.
 */
export {
  parsePdfDateToIso,
  parsePdfNumber,
  parseLineStatus,
  parsePoDocument,
  evaluateLineWarnings,
};

export function initPoPdfImporter() {
  const formPO = document.getElementById("formPO");
  const fileInput = document.getElementById("poPdfFileInput");
  const uploadBtn = document.getElementById("poPdfUploadBtn");
  const clearBtn = document.getElementById("poPdfClearBtn");
  const dropZone = document.getElementById("poPdfDropZone");

  if (!formPO || !fileInput || !uploadBtn || !dropZone) return;

  uploadBtn.addEventListener("click", () => fileInput.click());
  dropZone.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handlePdfFile(file);
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("border-brand-500", "bg-brand-50/40");
  });
  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("border-brand-500", "bg-brand-50/40");
  });
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("border-brand-500", "bg-brand-50/40");
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handlePdfFile(file);
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      resetPdfImporterState();
    });
  }

  // Refresh manual-input reminder live when user picks Category or Manufactures
  const updateManualStatus = () => {
    if (state.activeIndex < 0 || !state.lines[state.activeIndex]) return;
    snapshotActiveManualInputs();
    const warnings = evaluateLineWarnings(state.lines[state.activeIndex]);
    renderWarningsBox(warnings);
  };
  const catEl = document.getElementById("poCategory");
  const mfgEl = document.getElementById("poManufactures");
  if (catEl) catEl.addEventListener("change", updateManualStatus);
  if (mfgEl) mfgEl.addEventListener("change", updateManualStatus);

  // Hook called after #formPO saves successfully
  window.onPoRecordSaved = function (savedRecord) {
    if (!state.lines.length || state.activeIndex < 0) return;

    const active = state.lines[state.activeIndex];
    if (
      active &&
      (!savedRecord ||
        (normLower(savedRecord.poNumber) === normLower(active.poNumber) &&
          normLower(savedRecord.poItemNumber) === normLower(active.poItemNumber)))
    ) {
      active.saved = true;
      active.existsInDb = true;
    }

    // Refresh existing PO DB list & UI state
    fetch("/admin/api/manage_records.php?action=list&type=po", { credentials: "same-origin", cache: "no-store" })
      .then((r) => r.json())
      .then((res) => {
        if (res && res.success && Array.isArray(res.data)) {
          state.existingPoDb = res.data;
        }
      })
      .catch(() => {})
      .finally(() => {
        const nextUnsavedIdx = state.lines.findIndex((l) => !l.saved);
        state.activeIndex = -1;
        renderLineCards();
        const warningsBox = document.getElementById("poPdfWarningsBox");
        if (warningsBox) {
          if (nextUnsavedIdx !== -1) {
            warningsBox.classList.remove("hidden");
            warningsBox.innerHTML = `<div class="font-semibold text-green-700 dark:text-green-400">Line saved! Click any remaining line above to load it into the form.</div>`;
          } else {
            warningsBox.classList.remove("hidden");
            warningsBox.innerHTML = `<div class="font-semibold text-green-700 dark:text-green-400">All ${state.lines.length} line items from PO ${escapeHtml(state.header?.poNumber || "")} have been saved!</div>`;
          }
        }
      });
  };
}
