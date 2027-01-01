/**
 * Invoice cXML Importer for Data Entry (form-layout.html -> Invoice tab)
 * Parses Ariba cXML InvoiceDetailRequest files, supports multi-item selection,
 * validates against Master Data / existing records, and auto-fills #formInvoice.
 */

const state = {
  fileName: "",
  items: [],
  activeIndex: -1,
  existingInvDb: [],
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normLower(val) {
  return String(val ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Parses an Ariba cXML InvoiceDetailRequest XML string into normalized item records.
 */
export function parseInvoiceCxml(xmlText, fileName = "") {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "text/xml");
  if (xmlDoc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("Invalid XML format structure");
  }

  const getAttr = (node, attr) => (node ? node.getAttribute(attr) || "" : "");
  const getVal = (node) => (node ? node.textContent.trim() : "");

  const header = xmlDoc.querySelector("InvoiceDetailRequestHeader");
  if (!header) throw new Error("Missing InvoiceDetailRequestHeader");

  const invoiceNumber = getAttr(header, "invoiceID");
  const invoiceDateRaw = getAttr(header, "invoiceDate");
  const invoiceDateObj = new Date(invoiceDateRaw);
  if (Number.isNaN(invoiceDateObj.getTime())) {
    throw new Error("Invalid invoiceDate in cXML header");
  }
  const invoiceDate = invoiceDateObj.toISOString().split("T")[0];

  const addDays = (dateObj, days) => {
    const d = new Date(dateObj);
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  };

  const pTerm = xmlDoc.querySelector("PaymentTerm");
  const payDays = pTerm ? parseInt(getAttr(pTerm, "payInNumberOfDays") || "0", 10) : 0;

  const sched45 = addDays(invoiceDateObj, 45);
  const sched60 = addDays(invoiceDateObj, 60);

  const billToNode = Array.from(xmlDoc.querySelectorAll("InvoicePartner Contact")).find(
    (c) => getAttr(c, "role") === "billTo"
  );
  const billTo = billToNode ? getVal(billToNode.querySelector("Name")) : "";

  const orderNode = xmlDoc.querySelector("OrderReference");
  const poNumber = getAttr(orderNode, "orderID");

  const summaryNode = xmlDoc.querySelector("InvoiceDetailSummary");
  const taxDetail = summaryNode ? summaryNode.querySelector("TaxDetail") : null;
  const taxCategory = getAttr(taxDetail, "category");
  const taxRateRaw = getAttr(taxDetail, "percentageRate");
  const taxRatePct = taxRateRaw ? parseFloat(taxRateRaw) : 0; // e.g. 11 for 11%
  const taxRateDecimal = taxRatePct / 100;
  const taxDesc = taxDetail ? getVal(taxDetail.querySelector("Description")) : "";

  const totalRaw = summaryNode ? getVal(summaryNode.querySelector("GrossAmount Money")) : "0";
  const headerTotalNum = parseFloat(totalRaw) || 0;

  const dynamicDueDate = headerTotalNum >= 500000000 ? sched60 : sched45;

  const commentsNode = xmlDoc.querySelector("Comments");
  const commentsText = commentsNode ? commentsNode.textContent.toLowerCase() : "";
  const isCanceled = fileName.toLowerCase().includes("cancel") || commentsText.includes("cancel");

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
    daysPastDue = String(Math.max(0, diffDays));
  }

  const items = [];
  const itemNodes = xmlDoc.querySelectorAll("InvoiceDetailItem");
  itemNodes.forEach((item) => {
    const itemNumber = getAttr(item, "invoiceLineNumber");
    const qtyNum = parseFloat(getAttr(item, "quantity")) || 0;
    const uom = getVal(item.querySelector("UnitOfMeasure")) || "EA";
    const unitPriceNum = parseFloat(getVal(item.querySelector("UnitPrice Money"))) || 0;
    const subtotalNum = parseFloat(getVal(item.querySelector("SubtotalAmount Money"))) || 0;

    const lineTaxAmountNum = subtotalNum * taxRateDecimal;
    const lineTotalNum = subtotalNum + lineTaxAmountNum;

    const ref = item.querySelector("InvoiceDetailItemReference");
    const orderItem = getAttr(ref, "lineNumber");
    const partNo = ref ? getVal(ref.querySelector("SupplierPartID")) : "";
    const matNo = ref ? getVal(ref.querySelector("BuyerPartID")) : "";
    const desc = ref ? getVal(ref.querySelector("Description")) : "";

    items.push({
      purchaseOrderNumber: poNumber,
      orderItem,
      invoiceNumber,
      itemNumber,
      invoiceDate,
      dueDate: dynamicDueDate,
      schedulePayment45: sched45,
      schedulePayment60: sched60,
      daysPastDue,
      paymentTerms: payDays ? String(payDays) : "",
      billTo,
      partNo,
      materialNumber: matNo,
      description: desc,
      qty: qtyNum,
      unit: uom,
      unitPrice: unitPriceNum,
      subtotal: subtotalNum,
      taxCategory,
      taxDescription: taxDesc,
      taxRate: taxRatePct,
      taxableAmount: subtotalNum,
      taxAmount: lineTaxAmountNum,
      total: lineTotalNum,
      status,
      saved: false,
    });
  });

  if (items.length === 0) {
    throw new Error("No valid items found in cXML.");
  }

  return items;
}

function setSelectWithLookup(selectEl, targetVal) {
  if (!selectEl) return true;
  Array.from(selectEl.querySelectorAll('option[data-pdf-fallback="true"]')).forEach((o) => o.remove());
  const clean = String(targetVal ?? "").trim();
  if (!clean) {
    selectEl.value = "";
    return true;
  }

  const lower = clean.toLowerCase();
  const options = Array.from(selectEl.options);
  const found =
    options.find((o) => normLower(o.value) === lower) ||
    options.find((o) => normLower(o.textContent) === lower);

  if (found && found.value !== "") {
    selectEl.value = found.value;
    return true;
  }

  const opt = document.createElement("option");
  opt.value = clean;
  opt.textContent = `${clean} (From cXML)`;
  opt.setAttribute("data-pdf-fallback", "true");
  selectEl.appendChild(opt);
  selectEl.value = clean;
  return false;
}

function setDateInputValue(inputEl, isoDate) {
  if (!inputEl) return;
  if (inputEl._flatpickr) {
    if (isoDate) inputEl._flatpickr.setDate(isoDate, true, "Y-m-d");
    else inputEl._flatpickr.clear();
  } else {
    inputEl.value = isoDate || "";
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

function evaluateCxmlWarnings(item) {
  const warnings = [];
  const uoms = window.masterUom || [];
  const statuses = window.masterInvStatuses || [];

  if (item.unit && uoms.length > 0 && !uoms.some((u) => normLower(u.code) === normLower(item.unit))) {
    warnings.push(`UoM "${item.unit}" is not in Master UoM — pre-filled from cXML.`);
  }
  if (item.status && statuses.length > 0 && !statuses.some((s) => normLower(s.name) === normLower(item.status))) {
    warnings.push(`Status "${item.status}" is not in Master Invoice Statuses — pre-filled from cXML.`);
  }

  const existingMatch = state.existingInvDb.find(
    (inv) =>
      normLower(inv.invoiceNumber) === normLower(item.invoiceNumber) &&
      normLower(inv.itemNumber) === normLower(item.itemNumber)
  );
  if (existingMatch) {
    warnings.push(
      `Invoice ${item.invoiceNumber} Item ${item.itemNumber} already exists in database (ID #${existingMatch.id}). Saving will update that record.`
    );
  }

  return warnings;
}

function renderWarningsBox(warnings, customHtml = "") {
  const box = document.getElementById("invCxmlWarningsBox");
  if (!box) return;

  if (customHtml) {
    box.classList.remove("hidden");
    box.innerHTML = customHtml;
    return;
  }

  if (!warnings || warnings.length === 0) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  box.classList.remove("hidden");
  box.innerHTML = `
    <div class="font-bold mb-1">Verification Notes</div>
    <ul class="list-disc pl-5 space-y-1">
      ${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}
    </ul>
  `;
}

function renderLineCards() {
  const selectorBox = document.getElementById("invCxmlLineSelectorBox");
  const cardsEl = document.getElementById("invCxmlLineCards");
  const titleEl = document.getElementById("invCxmlSummaryTitle");
  const counterEl = document.getElementById("invCxmlSavedCounter");
  if (!selectorBox || !cardsEl) return;

  if (!state.items.length) {
    selectorBox.classList.add("hidden");
    selectorBox.classList.remove("flex");
    cardsEl.innerHTML = "";
    return;
  }

  selectorBox.classList.remove("hidden");
  selectorBox.classList.add("flex");

  const savedCount = state.items.filter((it) => it.saved).length;
  const invNum = state.items[0]?.invoiceNumber || "-";
  if (titleEl) {
    titleEl.textContent = `Invoice ${invNum} • ${state.items.length} Line Item${state.items.length > 1 ? "s" : ""}`;
  }
  if (counterEl) {
    counterEl.textContent = `${savedCount} / ${state.items.length} Saved`;
    counterEl.className =
      savedCount === state.items.length
        ? "inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-bold text-green-700 dark:bg-green-500/20 dark:text-green-400"
        : "inline-flex items-center rounded-full bg-gray-200 px-2.5 py-0.5 text-[11px] font-bold text-gray-700 dark:bg-gray-700 dark:text-gray-200";
  }

  cardsEl.innerHTML = state.items
    .map((item, idx) => {
      const isActive = idx === state.activeIndex;
      const warnings = evaluateCxmlWarnings(item);
      const shortDesc = item.description.length > 46 ? `${item.description.slice(0, 46)}...` : item.description;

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

      const warnBadge =
        !item.saved && warnings.length > 0
          ? `<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">! Verify</span>`
          : "";

      return `
        <button type="button" data-inv-cxml-idx="${idx}" class="text-left p-3 rounded-lg border transition-all cursor-pointer flex flex-col gap-1 ${borderClass}">
          <div class="flex items-center justify-between gap-2 w-full">
            <span class="text-xs font-bold text-gray-900 dark:text-white truncate">Item ${escapeHtml(item.itemNumber)} (Order ${escapeHtml(item.orderItem || "-")}) • ${escapeHtml(item.partNo || item.materialNumber || "-")}</span>
            <div class="flex items-center gap-1 shrink-0">${warnBadge}${stateBadge}</div>
          </div>
          <div class="text-[11px] text-gray-600 dark:text-gray-300 truncate w-full">${escapeHtml(shortDesc || "-")}</div>
          <div class="flex items-center justify-between gap-2 text-[11px] text-gray-500 dark:text-gray-400 w-full mt-0.5">
            <span>${escapeHtml(window.formatNum(item.qty))} ${escapeHtml(item.unit)} • Rp ${escapeHtml(window.formatNum(Math.round(item.total)))}</span>
            <span class="font-semibold text-gray-700 dark:text-gray-200">${escapeHtml(item.status)}</span>
          </div>
        </button>
      `;
    })
    .join("");

  cardsEl.querySelectorAll("[data-inv-cxml-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.getAttribute("data-inv-cxml-idx"), 10);
      loadCxmlItemIntoForm(idx);
    });
  });
}

async function loadCxmlItemIntoForm(index) {
  const form = document.getElementById("formInvoice");
  const item = state.items[index];
  if (!form || !item) return;

  if (window.poMasterDataReadyPromise) {
    await window.poMasterDataReadyPromise.catch(() => {});
  }

  state.activeIndex = index;

  // Hide PO checklist box if open from manual PO selection
  const invPoChecklistBox = document.getElementById("invPoChecklistBox");
  if (invPoChecklistBox) {
    invPoChecklistBox.classList.add("hidden");
    invPoChecklistBox.classList.remove("flex");
  }

  const poEl = document.getElementById("invPoNumber");
  if (poEl) {
    if (poEl.tomselect) {
      if (item.purchaseOrderNumber && !poEl.tomselect.options[item.purchaseOrderNumber]) {
        poEl.tomselect.addOption({ value: item.purchaseOrderNumber, text: item.purchaseOrderNumber });
      }
      poEl.tomselect.setValue(item.purchaseOrderNumber || "", true);
    } else {
      poEl.value = item.purchaseOrderNumber || "";
    }
  }

  const setField = (name, val) => {
    const el = form.querySelector(`[name="${name}"]`);
    if (el) el.value = val ?? "";
  };

  setField("orderItem", item.orderItem);
  setField("invoiceNumber", item.invoiceNumber);
  setField("itemNumber", item.itemNumber);
  setDateInputValue(document.getElementById("invDate"), item.invoiceDate);
  setDateInputValue(document.getElementById("invDueDate"), item.dueDate);
  setField("schedulePayment45", item.schedulePayment45);
  setField("schedulePayment60", item.schedulePayment60);
  setField("daysPastDue", item.daysPastDue);
  setField("paymentTerms", item.paymentTerms);
  setField("billTo", item.billTo);
  setField("partNo", item.partNo);
  setField("materialNumber", item.materialNumber);
  setField("description", item.description);

  const qtyEl = document.getElementById("invQty");
  const priceEl = document.getElementById("invPrice");
  const taxRateEl = document.getElementById("invTaxRate");
  if (qtyEl) qtyEl.value = window.formatNum(item.qty);
  setSelectWithLookup(document.getElementById("invUnit"), item.unit);
  if (priceEl) priceEl.value = window.formatNum(item.unitPrice);

  setField("taxCategory", item.taxCategory);
  setField("taxDescription", item.taxDescription);
  if (taxRateEl) taxRateEl.value = window.formatNum(item.taxRate);

  setSelectWithLookup(document.getElementById("invStatus"), item.status);

  if (typeof window.calcInv === "function") {
    window.calcInv();
  }
  if (typeof window.updateInvPoSyncHint === "function") {
    window.updateInvPoSyncHint();
  }

  renderLineCards();
  renderWarningsBox(evaluateCxmlWarnings(item));
}

function resetCxmlImporterState() {
  state.fileName = "";
  state.items = [];
  state.activeIndex = -1;

  const fileInput = document.getElementById("invCxmlFileInput");
  const clearBtn = document.getElementById("invCxmlClearBtn");
  const dropLabel = document.getElementById("invCxmlDropLabel");

  if (fileInput) fileInput.value = "";
  if (clearBtn) clearBtn.classList.add("hidden");
  if (dropLabel) {
    dropLabel.innerHTML = 'Drag &amp; drop Ariba cXML file here, or click <strong>Upload Invoice cXML</strong>';
  }
  renderLineCards();
  renderWarningsBox([]);
}

async function handleCxmlFile(file) {
  if (!file) return;
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["xml", "cxml", "txt"].includes(ext)) {
    if (typeof window.showFeedbackModal === "function") {
      window.showFeedbackModal({
        status: "warning",
        title: "Wrong File Type for Invoice cXML",
        subtitle: file.name,
        message: "Only Ariba cXML files (.xml, .cxml, or .txt) can be uploaded in Data Entry.",
        reasons: [`Selected file ends with ".${ext}".`],
        tip: "For Excel/CSV spreadsheets, upload them from Database Records → Invoices → Import File instead."
      });
    } else {
      alert("Please upload a valid Ariba cXML file (.xml, .cxml, .txt).");
    }
    return;
  }

  const dropLabel = document.getElementById("invCxmlDropLabel");
  const clearBtn = document.getElementById("invCxmlClearBtn");
  if (dropLabel) {
    dropLabel.innerHTML = `<span class="font-semibold text-brand-500">Reading ${escapeHtml(file.name)}...</span>`;
  }

  try {
    const [xmlText] = await Promise.all([
      file.text(),
      window.poMasterDataReadyPromise ? window.poMasterDataReadyPromise.catch(() => {}) : Promise.resolve(),
      fetch("/admin/api/manage_records.php?action=list&type=invoice", { credentials: "same-origin", cache: "no-store" })
        .then((r) => r.json())
        .then((res) => {
          state.existingInvDb = res && res.success && Array.isArray(res.data) ? res.data : [];
        })
        .catch(() => {
          state.existingInvDb = [];
        }),
    ]);

    if (ext === "txt" && !xmlText.trim().startsWith("<")) {
      throw new Error("Text file does not appear to be valid XML.");
    }

    const items = parseInvoiceCxml(xmlText, file.name);
    state.fileName = file.name;
    state.items = items;
    state.activeIndex = -1;

    if (clearBtn) clearBtn.classList.remove("hidden");
    if (dropLabel) {
      dropLabel.innerHTML = `Loaded <strong>${escapeHtml(file.name)}</strong> — Invoice <strong>${escapeHtml(items[0]?.invoiceNumber || "-")}</strong> (${items.length} line item${items.length > 1 ? "s" : ""})`;
    }

    if (items.length === 1) {
      await loadCxmlItemIntoForm(0);
    } else {
      renderLineCards();
      renderWarningsBox(
        [],
        `<div class="font-semibold text-brand-600 dark:text-brand-400">Found ${items.length} items in Invoice ${escapeHtml(items[0]?.invoiceNumber || "")}. Click any item card above to choose which item to fill and save first.</div>`
      );
    }
  } catch (err) {
    console.error("Invoice cXML parse error:", err);
    if (dropLabel) {
      dropLabel.innerHTML = `<span class="font-semibold text-red-600 dark:text-red-400">Failed to parse ${escapeHtml(file.name)}: ${escapeHtml(err.message)}</span>`;
    }
    if (typeof window.showFeedbackModal === "function") {
      window.showFeedbackModal({
        status: "error",
        title: "Could Not Read Invoice cXML File",
        subtitle: file.name,
        message: "We could not extract Invoice details from this cXML file.",
        reasons: [err && err.message ? err.message : "The file did not contain valid Ariba Invoice cXML tags."],
        tip: "Make sure you downloaded the Invoice Detail cXML/XML file from Ariba, or enter the invoice details manually below."
      });
    } else {
      alert(`Failed to parse cXML file: ${err.message}`);
    }
  }
}

export function initInvCxmlImporter() {
  const formInv = document.getElementById("formInvoice");
  const fileInput = document.getElementById("invCxmlFileInput");
  const uploadBtn = document.getElementById("invCxmlUploadBtn");
  const clearBtn = document.getElementById("invCxmlClearBtn");
  const dropZone = document.getElementById("invCxmlDropZone");

  if (!formInv || !fileInput || !uploadBtn || !dropZone) return;

  uploadBtn.addEventListener("click", () => fileInput.click());
  dropZone.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleCxmlFile(file);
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
    if (file) handleCxmlFile(file);
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      resetCxmlImporterState();
    });
  }

  window.onInvoiceRecordSaved = function (savedRecord) {
    if (!state.items.length || state.activeIndex < 0) return;

    const active = state.items[state.activeIndex];
    if (
      active &&
      (!savedRecord ||
        (normLower(savedRecord.invoiceNumber) === normLower(active.invoiceNumber) &&
          normLower(savedRecord.itemNumber) === normLower(active.itemNumber)))
    ) {
      active.saved = true;
    }

    fetch("/admin/api/manage_records.php?action=list&type=invoice", { credentials: "same-origin", cache: "no-store" })
      .then((r) => r.json())
      .then((res) => {
        if (res && res.success && Array.isArray(res.data)) {
          state.existingInvDb = res.data;
        }
      })
      .catch(() => {})
      .finally(() => {
        const nextUnsavedIdx = state.items.findIndex((it) => !it.saved);
        state.activeIndex = -1;
        renderLineCards();
        if (nextUnsavedIdx !== -1) {
          renderWarningsBox(
            [],
            `<div class="font-semibold text-green-700 dark:text-green-400">Item saved! Click any remaining item above to fill and save next.</div>`
          );
        } else {
          renderWarningsBox(
            [],
            `<div class="font-semibold text-green-700 dark:text-green-400">All ${state.items.length} items from Invoice ${escapeHtml(state.items[0]?.invoiceNumber || "")} have been saved!</div>`
          );
        }
      });
  };
}
