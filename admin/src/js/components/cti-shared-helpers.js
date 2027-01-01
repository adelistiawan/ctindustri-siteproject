// ==========================================
// 7. DELIVERY ORDER / PACKING LIST SHARED UTILS
// ==========================================

function initTomSelectClean(id, options = null, onChangeCallback = null, extraConfig = null) {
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

    if (extraConfig && typeof extraConfig === 'object') {
        Object.assign(config, extraConfig);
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
        window.addEventListener('beforeprint', () => {
            const activeVal = canvasSelect.value || 'a4-p';
            window.updateCanvasSize(activeVal);
        });
    }
});


export {
    initTomSelectClean,
    safeSetVal,
    getFormattedDeliveryDate,
    buildPoGroupsAndOptions,
    escapeHtml,
    updatePoChecklistTitle,
    getCheckedPoChecklistItems,
    ensurePoChecklistBox,
    renderPoChecklist,
    mergeUniqueCommaList,
    ensureExcelJSLoaded,
    createHeaderBannerBase64,
    createCroppedSignatureBase64
};
