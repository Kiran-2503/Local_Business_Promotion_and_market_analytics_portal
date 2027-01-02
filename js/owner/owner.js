import { supabase as db } from '../config/supabase.js';
import { initNavbar, animateCount } from '../utils/ui.js';
import { t } from '../utils/i18n.js';
import { requireAuth } from '../auth/auth.js';
import { getOwnerBusiness } from '../services/businessService.js';
import { el, whatsappLink } from '../services/discoverService.js';
import {
  getBusinessInventory,
  getInventoryStatus,
  upsertInventorySettings,
  adjustInventory,
  getProductMovements,
} from '../services/inventoryService.js';
import {
  IMAGE_MIME_TYPES,
  RECEIPT_MIME_TYPES,
  validateFile,
  uploadPublicImage,
  uploadPrivateReceipt,
  getReceiptSignedUrl,
  deleteOwnedFile,
} from '../services/storageService.js';

const PAGES = ['products', 'billing', 'sales', 'udhaar', 'expenses', 'day-summary', 'analytics', 'offers', 'qr'];
const PAGE_ICONS = {
  dashboard: 'layout-dashboard',
  products: 'package',
  billing: 'receipt',
  sales: 'file-text',
  udhaar: 'book-open',
  expenses: 'wallet',
  'day-summary': 'clipboard-list',
  analytics: 'bar-chart-3',
  offers: 'tag',
  qr: 'qr-code',
};

const L = (k) => t(`shop.${k}`);
const money = (n) => `₹${Number(n || 0).toFixed(2)}`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const istDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const root = document.getElementById('app');
const page = document.body.dataset.page;
let shop;
let ownerId;

async function run(query) {
  const { data, error } = await query;
  if (error) { alert(error.message); throw error; }
  return data;
}

function field(key, type = 'text', options) {
  const wrap = el('div', null, 'field');
  const input = el(options ? 'select' : 'input');
  if (options) input.append(...options.map(([value, label]) => new Option(label, value)));
  else input.type = type;
  if (type === 'number') { input.min = '0'; input.step = '0.01'; }
  const label = el('label', L(key));
  label.append(input);
  wrap.append(label);
  return { wrap, input };
}

function button(key, action, cls = 'btn btn-outline btn-sm') {
  const b = el('button', L(key), cls);
  b.type = 'button';
  b.onclick = async () => { b.disabled = true; try { await action(); } finally { b.disabled = false; } };
  return b;
}

function statCard(labelText, valueNum, formatter = (v) => String(Math.round(v)), tone = '') {
  const card = el('div', null, `stat-card ${tone}`.trim());
  const lbl = el('div', labelText, 'stat-label');
  const val = el('div', formatter(0), 'stat-value');
  card.append(lbl, val);
  animateCount(val, valueNum, formatter);
  return card;
}

function productThumb(url, altText) {
  const box = el('div', null, 'nl-product-thumb');
  if (url) {
    const img = el('img');
    img.src = url;
    img.alt = altText;
    box.append(img);
  } else {
    const icon = el('i');
    icon.setAttribute('data-lucide', 'package');
    icon.setAttribute('aria-hidden', 'true');
    box.append(icon);
  }
  return box;
}

const list = (items) => (items.length ? items : [el('p', L('empty'), 'card')]);
const mine = (table, columns = '*') => db.from(table).select(columns).eq('business_id', shop.id).order('created_at', { ascending: false });
const balance = (c) => c.credit_entries
  .filter((e) => e.bills?.status !== 'cancelled')
  .reduce((s, e) => s + (e.type === 'credit' ? 1 : -1) * Number(e.amount), 0);
const customers = () => run(mine('credit_customers', '*, credit_entries(*, bills(status))'));

const views = {
  async products() {
    const items = await run(mine('products'));
    let { map: invMap } = await getBusinessInventory(shop.id);
    const categories = [...new Set(items.map((p) => p.category).filter(Boolean))].sort();

    // Controls bar
    const controls = el('div', null, 'card');
    const grid = el('div', null, 'form-grid');
    const search = field('searchProducts', 'search');
    const catFilter = field('category', null, [['all', L('all')], ...categories.map((c) => [c, c])]);
    const sortBy = field('sort', null, [['name', L('name')], ['priceAsc', L('priceLowHigh')], ['priceDesc', L('priceHighLow')]]);
    grid.append(search.wrap, catFilter.wrap, sortBy.wrap);
    const addOpenBtn = button('addProduct', async () => addDlg.showModal(), 'btn btn-primary btn-sm');
    controls.append(grid, addOpenBtn);

    // Add Product Dialog
    const addDlg = el('dialog', null, 'app-dialog');
    const aName = field('name');
    const aCat = field('category');
    const aPrice = field('price', 'number');
    const aAvail = field('availability', null, [['available', L('available')], ['out_of_stock', L('outOfStock')]]);
    const aImg = field('image', 'file');
    aImg.input.accept = 'image/jpeg,image/png,image/webp';
    const aPreview = el('img');
    aPreview.hidden = true;
    aPreview.style.maxHeight = '110px';
    aPreview.style.borderRadius = '6px';
    const aErr = el('p', '');

    aImg.input.onchange = () => {
      aErr.textContent = '';
      const f = aImg.input.files?.[0];
      if (!f) { aPreview.hidden = true; return; }
      const check = validateFile(f, IMAGE_MIME_TYPES);
      if (!check.valid) {
        aImg.input.value = '';
        aPreview.hidden = true;
        aErr.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidImageType');
        return;
      }
      aPreview.src = URL.createObjectURL(f);
      aPreview.hidden = false;
    };

    const aSaveBtn = button('add', async () => {
      aErr.textContent = '';
      if (!aName.input.value.trim() || aPrice.input.value === '') return;
      let imageUrl = null;
      const f = aImg.input.files?.[0];
      if (f) {
        const { url, error } = await uploadPublicImage('product-images', ownerId, f);
        if (error) { aErr.textContent = error.message || L('uploadFailed'); return; }
        imageUrl = url;
      }
      await run(db.from('products').insert({
        business_id: shop.id,
        name: aName.input.value.trim(),
        category: aCat.input.value.trim() || null,
        price: Number(aPrice.input.value),
        availability: aAvail.input.value,
        image_url: imageUrl,
      }));
      addDlg.close();
      await draw();
    }, 'btn btn-primary btn-sm');
    const aCancelBtn = button('cancelEdit', async () => addDlg.close());
    const aActions = el('div', null, 'actions-row');
    aActions.append(aSaveBtn, aCancelBtn);
    addDlg.append(el('h2', L('addProduct'), 'card-title'), aErr, aName.wrap, aCat.wrap, aPrice.wrap, aAvail.wrap, aImg.wrap, aPreview, aActions);

    // Edit Product Dialog
    const editDlg = el('dialog', null, 'app-dialog');
    const eName = field('name');
    const eCat = field('category');
    const ePrice = field('price', 'number');
    const eAvail = field('availability', null, [['available', L('available')], ['out_of_stock', L('outOfStock')]]);
    let editingProd = null;
    const eSaveBtn = button('saveChanges', async () => {
      if (!editingProd || !eName.input.value.trim() || ePrice.input.value === '') return;
      await run(db.from('products').update({
        name: eName.input.value.trim(),
        category: eCat.input.value.trim() || null,
        price: Number(ePrice.input.value),
        availability: eAvail.input.value,
      }).eq('id', editingProd.id));
      editDlg.close();
      await draw();
    }, 'btn btn-primary btn-sm');
    const eCancelBtn = button('cancelEdit', async () => editDlg.close());
    const eActions = el('div', null, 'actions-row');
    eActions.append(eSaveBtn, eCancelBtn);
    editDlg.append(el('h2', L('editProduct'), 'card-title'), eName.wrap, eCat.wrap, ePrice.wrap, eAvail.wrap, eActions);

    // Image Dialog
    const imgDlg = el('dialog', null, 'app-dialog');
    const dlgPreview = el('img');
    dlgPreview.style.maxHeight = '160px';
    dlgPreview.style.borderRadius = '6px';
    const dlgFile = field('image', 'file');
    dlgFile.input.accept = 'image/jpeg,image/png,image/webp';
    const dlgErr = el('p', '');
    let imgProd = null;

    dlgFile.input.onchange = () => {
      dlgErr.textContent = '';
      const f = dlgFile.input.files?.[0];
      if (!f) return;
      const check = validateFile(f, IMAGE_MIME_TYPES);
      if (!check.valid) {
        dlgFile.input.value = '';
        dlgErr.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidImageType');
        return;
      }
      dlgPreview.src = URL.createObjectURL(f);
      dlgPreview.hidden = false;
    };

    const saveImgBtn = button('saveChanges', async () => {
      const f = dlgFile.input.files?.[0];
      if (!f || !imgProd) return;
      const { url, error } = await uploadPublicImage('product-images', ownerId, f);
      if (error) { dlgErr.textContent = error.message || L('uploadFailed'); return; }
      const oldUrl = imgProd.image_url;
      await run(db.from('products').update({ image_url: url }).eq('id', imgProd.id));
      if (oldUrl && oldUrl !== url) await deleteOwnedFile('product-images', ownerId, oldUrl);
      imgDlg.close();
      await draw();
    }, 'btn btn-primary btn-sm');

    const removeImgBtn = button('removeImage', async () => {
      if (!imgProd?.image_url) return;
      const oldUrl = imgProd.image_url;
      await run(db.from('products').update({ image_url: null }).eq('id', imgProd.id));
      await deleteOwnedFile('product-images', ownerId, oldUrl);
      imgDlg.close();
      await draw();
    }, 'btn btn-danger btn-sm');

    const closeImgBtn = button('cancelEdit', async () => imgDlg.close());
    const imgActions = el('div', null, 'actions-row');
    imgActions.append(saveImgBtn, removeImgBtn, closeImgBtn);
    imgDlg.append(el('h2', L('editImage'), 'card-title'), dlgErr, dlgPreview, dlgFile.wrap, imgActions);

    const gridWrap = el('div', null, 'nl-products-grid');
    const renderProducts = () => {
      const q = search.input.value.trim().toLowerCase();
      const cat = catFilter.input.value;
      const sort = sortBy.input.value;
      const filtered = items
        .filter((p) => (cat === 'all' || p.category === cat) && (!q || p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)))
        .sort((a, b) => sort === 'priceAsc' ? a.price - b.price : sort === 'priceDesc' ? b.price - a.price : a.name.localeCompare(b.name));

      if (!filtered.length) {
        gridWrap.replaceChildren(el('p', L('empty'), 'card'));
        return;
      }

      gridWrap.replaceChildren(...filtered.map((p) => {
        const card = el('article', null, 'nl-product-card');
        const thumb = productThumb(p.image_url, p.name);
        const title = el('h3', p.name);
        title.style.margin = '0';
        const price = el('div', money(p.price), 'nl-product-price');

        const badges = el('div', null, 'actions-row');
        badges.style.marginTop = '0';
        if (p.category) badges.append(el('span', p.category, 'badge'));

        const inv = invMap.get(p.id);
        const invStatus = getInventoryStatus(inv, p.availability);
        if (inv?.track_inventory) {
          const stClass = invStatus === 'out_of_stock' ? 'badge-rejected' : invStatus === 'low_stock' ? 'badge-pending' : 'badge-approved';
          const stLabel = invStatus === 'out_of_stock' ? L('outOfStock') : invStatus === 'low_stock' ? t('inventory.lowStock', 'Low Stock') : t('inventory.inStock', 'In Stock');
          badges.append(el('span', `${stLabel} (${inv.stock_quantity})`, `badge ${stClass}`));
        } else {
          const availKey = p.availability === 'out_of_stock' ? 'outOfStock' : 'available';
          badges.append(el('span', L(availKey), `badge ${p.availability === 'out_of_stock' ? 'badge-rejected' : 'badge-approved'}`));
          badges.append(el('span', t('inventory.notTracked', 'Not Tracked'), 'badge'));
        }
        if (!p.is_active) badges.append(el('span', L('inactive'), 'badge badge-pending'));

        const invMeta = inv?.track_inventory
          ? el('p', `${t('inventory.threshold', 'Low-stock')}: ${inv.low_stock_threshold}${inv.cost_price !== null ? ` • ${t('inventory.costPrice', 'Cost')}: ${money(inv.cost_price)}` : ''}`, 'field-hint')
          : null;

        const actions = el('div', null, 'actions-row');
        actions.style.marginTop = 'auto';
        const invBtn = el('button', t('inventory.manageBtn', 'Inventory'), 'btn btn-outline btn-sm');
        invBtn.type = 'button';
        invBtn.onclick = () => openInventoryModal(p);
        actions.append(
          invBtn,
          button('edit', async () => {
            editingProd = p;
            eName.input.value = p.name;
            eCat.input.value = p.category || '';
            ePrice.input.value = p.price;
            eAvail.input.value = p.availability || 'available';
            editDlg.showModal();
          }),
          button('editImage', async () => {
            imgProd = p;
            dlgFile.input.value = '';
            dlgErr.textContent = '';
            if (p.image_url) {
              dlgPreview.src = p.image_url;
              dlgPreview.alt = p.name;
              dlgPreview.hidden = false;
              removeImgBtn.hidden = false;
            } else {
              dlgPreview.hidden = true;
              removeImgBtn.hidden = true;
            }
            imgDlg.showModal();
          }),
          button(p.is_active ? 'deactivate' : 'activate', async () => {
            await run(db.from('products').update({ is_active: !p.is_active }).eq('id', p.id));
            await draw();
          })
        );

        card.append(thumb, title, price, badges);
        if (invMeta) card.append(invMeta);
        card.append(actions);
        return card;
      }));
      if (window.lucide) window.lucide.createIcons();
    };

    search.input.oninput = renderProducts;
    catFilter.input.onchange = renderProducts;
    sortBy.input.onchange = renderProducts;
    renderProducts();

    return [controls, addDlg, editDlg, imgDlg, gridWrap];
  },

  async billing() {
    const items = (await run(mine('products'))).filter((p) => p.is_active);
    let { map: invMap } = await getBusinessInventory(shop.id);
    const people = await customers();
    const categories = [...new Set(items.map((p) => p.category).filter(Boolean))].sort();
    const qtyMap = new Map();

    const search = field('searchProducts', 'search');
    const catFilter = field('category', null, [['all', L('all')], ...categories.map((c) => [c, c])]);
    const filterCard = el('div', null, 'card');
    const filterGrid = el('div', null, 'form-grid');
    filterGrid.append(search.wrap, catFilter.wrap);
    filterCard.append(filterGrid);

    const catalogGrid = el('div', null, 'nl-products-grid');
    const cartItemsEl = el('div', null, 'cards-stack');
    const subtotalEl = el('p', '');
    const discount = field('discount', 'number');
    const type = field('payment', null, [['paid', L('paid')], ['udhaar', L('udhaar')]]);
    const who = field('customer', null, [['', '-'], ...people.map((c) => [c.id, c.name])]);
    const totalEl = el('h2', '', 'card-title');
    const errEl = el('p', '');
    const result = el('div', null, 'actions-row');

    const updateTotals = () => {
      errEl.textContent = '';
      const sub = items.reduce((s, p) => s + Number(p.price) * (qtyMap.get(p.id) || 0), 0);
      const disc = Number(discount.input.value || 0);
      const grand = Math.max(0, sub - disc);
      subtotalEl.textContent = `${L('subtotal')}: ${money(sub)}`;
      totalEl.textContent = `${L('total')}: ${money(grand)}`;
      who.wrap.hidden = type.input.value !== 'udhaar';

      const chosen = items.filter((p) => (qtyMap.get(p.id) || 0) > 0);
      if (!chosen.length) {
        cartItemsEl.replaceChildren(el('p', L('cartEmpty'), 'field-hint'));
      } else {
        cartItemsEl.replaceChildren(...chosen.map((p) => {
          const q = qtyMap.get(p.id);
          const line = el('div', null, 'detail-item');
          line.style.flexDirection = 'row';
          line.style.justifyContent = 'space-between';
          line.style.alignItems = 'center';
          line.append(
            el('span', `${p.name} × ${q}`),
            el('strong', money(Number(p.price) * q))
          );
          return line;
        }));
      }
    };

    const renderCatalog = () => {
      const q = search.input.value.trim().toLowerCase();
      const cat = catFilter.input.value;
      const visible = items.filter((p) => (cat === 'all' || p.category === cat) && (!q || p.name.toLowerCase().includes(q)));
      if (!visible.length) {
        catalogGrid.replaceChildren(el('p', L('empty'), 'card'));
        return;
      }
      catalogGrid.replaceChildren(...visible.map((p) => {
        const card = el('article', null, 'nl-product-card');
        const qty = qtyMap.get(p.id) || 0;
        const inv = invMap.get(p.id);
        const isTracked = Boolean(inv?.track_inventory);
        const maxStock = isTracked ? Number(inv.stock_quantity || 0) : Infinity;
        const outOfStock = isTracked && maxStock <= 0;
        const ctrlWrap = el('div');

        if (outOfStock) {
          const oosBtn = el('button', L('outOfStock'), 'btn btn-outline btn-sm btn-block');
          oosBtn.type = 'button';
          oosBtn.disabled = true;
          ctrlWrap.append(oosBtn);
        } else if (qty === 0) {
          const addBtn = el('button', `+ ${L('add')}`, 'btn btn-primary btn-sm btn-block');
          addBtn.type = 'button';
          addBtn.onclick = () => { qtyMap.set(p.id, 1); renderCatalog(); updateTotals(); };
          ctrlWrap.append(addBtn);
        } else {
          const stepper = el('div', null, 'nl-qty-stepper');
          const minus = el('button', '−');
          minus.type = 'button';
          minus.onclick = () => {
            const next = (qtyMap.get(p.id) || 0) - 1;
            if (next <= 0) qtyMap.delete(p.id); else qtyMap.set(p.id, next);
            renderCatalog();
            updateTotals();
          };
          const count = el('span', String(qty));
          const plus = el('button', '+');
          plus.type = 'button';
          plus.disabled = isTracked && qty >= maxStock;
          plus.onclick = () => {
            if (isTracked && (qtyMap.get(p.id) || 0) >= maxStock) return;
            qtyMap.set(p.id, (qtyMap.get(p.id) || 0) + 1);
            renderCatalog();
            updateTotals();
          };
          stepper.append(minus, count, plus);
          ctrlWrap.append(stepper);
        }

        const stockHint = isTracked
          ? el('span', `${t('inventory.stockLabel', 'Stock')}: ${maxStock}`, `field-hint${outOfStock ? ' nl-text-danger' : ''}`)
          : null;

        card.append(
          productThumb(p.image_url, p.name),
          el('h3', p.name),
          el('div', money(p.price), 'nl-product-price')
        );
        if (stockHint) card.append(stockHint);
        card.append(ctrlWrap);
        return card;
      }));
      if (window.lucide) window.lucide.createIcons();
    };

    search.input.oninput = renderCatalog;
    catFilter.input.onchange = renderCatalog;
    discount.input.oninput = updateTotals;
    type.input.onchange = updateTotals;

    const saveBtn = button('save', async () => {
      errEl.textContent = '';
      const chosen = items.filter((p) => (qtyMap.get(p.id) || 0) > 0);
      if (!chosen.length) return;
      const sub = chosen.reduce((s, p) => s + Number(p.price) * qtyMap.get(p.id), 0);
      const disc = Number(discount.input.value || 0);
      if (disc > sub) { errEl.textContent = L('discountExceeds'); return; }
      if (type.input.value === 'udhaar' && !who.input.value) { errEl.textContent = L('selectUdhaarCustomer'); return; }

      const bill = await run(db.rpc('create_bill', {
        p_business_id: shop.id,
        p_items: chosen.map((p) => ({ product_id: p.id, quantity: qtyMap.get(p.id) })),
        p_discount: disc,
        p_payment_type: type.input.value,
        p_credit_customer_id: who.input.value || null,
      }));

      const text = [shop.name, bill.bill_number, ...chosen.map((p) => `${p.name} x ${qtyMap.get(p.id)}`), `${L('total')}: ${money(bill.total_amount)}`].join('\n');
      const send = el('a', L('send'), 'btn btn-primary btn-sm');
      send.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
      send.target = '_blank';
      const printLink = el('a', L('printBill'), 'btn btn-outline btn-sm');
      printLink.href = `bill.html?id=${encodeURIComponent(bill.id)}`;
      result.replaceChildren(el('span', `${L('saved')}: ${bill.bill_number}`, 'badge badge-approved'), printLink, send);

      qtyMap.clear();
      discount.input.value = '';
      renderCatalog();
      updateTotals();
    }, 'btn btn-primary btn-block');

    const leftCol = el('div', null, 'cards-stack');
    leftCol.append(filterCard, catalogGrid);

    const cartCard = el('aside', null, 'card nl-billing-cart');
    cartCard.append(
      el('h2', L('cart'), 'card-title'),
      cartItemsEl,
      subtotalEl,
      discount.wrap,
      type.wrap,
      who.wrap,
      totalEl,
      errEl,
      saveBtn,
      result
    );

    const layout = el('div', null, 'nl-billing-layout');
    layout.append(leftCol, cartCard);
    renderCatalog();
    updateTotals();
    return [layout];
  },

  async sales() {
    const bills = await run(mine('bills', '*, bill_items(*), credit_entries(credit_customers(name, phone))'));
    const statsRow = el('div', null, 'stats-grid');
    const search = field('searchSales', 'search');
    const from = field('from', 'date');
    const to = field('to', 'date');
    const payFilter = field('payment', null, [['all', L('all')], ['paid', L('paid')], ['udhaar', L('udhaar')]]);
    const sortOrder = field('sort', null, [['newest', L('newestFirst')], ['oldest', L('oldestFirst')]]);
    const countEl = el('p', '', 'field-hint');
    const tableWrap = el('div', null, 'nl-table-wrap');

    const controls = el('div', null, 'card');
    const grid = el('div', null, 'form-grid');
    grid.append(search.wrap, payFilter.wrap, from.wrap, to.wrap, sortOrder.wrap);
    const clearBtn = button('clearFilters', async () => {
      search.input.value = '';
      from.input.value = '';
      to.input.value = '';
      payFilter.input.value = 'all';
      sortOrder.input.value = 'newest';
      renderSales();
    });
    controls.append(grid, clearBtn);

    const renderSales = () => {
      const q = search.input.value.trim().toLowerCase();
      const pay = payFilter.input.value;
      const fromVal = from.input.value;
      const toVal = to.input.value;
      const asc = sortOrder.input.value === 'oldest';

      const filtered = bills
        .filter((b) => {
          if (pay !== 'all' && b.payment_type !== pay) return false;
          const day = istDay(b.created_at);
          if (fromVal && day < fromVal) return false;
          if (toVal && day > toVal) return false;
          if (q) {
            const cust = b.credit_entries?.[0]?.credit_customers;
            const hay = [b.bill_number, cust?.name, cust?.phone].filter(Boolean).map((v) => v.toLowerCase());
            if (!hay.some((v) => v.includes(q))) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          return asc ? diff : -diff;
        });

      const completed = filtered.filter((b) => b.status === 'completed');
      const cancelled = filtered.filter((b) => b.status === 'cancelled');
      const totalAmt = completed.reduce((s, b) => s + Number(b.total_amount), 0);
      statsRow.replaceChildren(
        statCard(L('totalSales'), totalAmt, money, 'nl-tile-secondary'),
        statCard(L('completed'), completed.length, (v) => String(Math.round(v)), 'nl-tile-accent'),
        statCard(L('cancelled'), cancelled.length, (v) => String(Math.round(v)), 'nl-tile-primary')
      );

      countEl.textContent = `${L('matchingBills')}: ${filtered.length}`;
      if (!filtered.length) {
        tableWrap.replaceChildren(el('p', L('empty'), 'loading-state'));
        return;
      }

      const table = el('table', null, 'nl-table');
      const thead = el('thead');
      const hr = el('tr');
      for (const h of [L('billNumber') || 'Bill No.', L('date'), L('customer'), L('payment'), L('total'), L('details')]) {
        hr.append(el('th', h));
      }
      thead.append(hr);
      const tbody = el('tbody');
      for (const b of filtered) {
        const tr = el('tr');
        const cust = b.credit_entries?.[0]?.credit_customers;
        const printLink = el('a', L('printBill'), 'btn btn-outline btn-sm');
        printLink.href = `bill.html?id=${encodeURIComponent(b.id)}`;
        const actCell = el('td');
        const actRow = el('div', null, 'actions-row');
        actRow.style.marginTop = '0';
        actRow.append(printLink);
        if (b.status === 'completed') {
          actRow.append(button('cancel', async () => {
            if (confirm(L('confirm'))) { await run(db.rpc('cancel_bill', { bill_id: b.id })); await draw(); }
          }, 'btn btn-danger btn-sm'));
        }
        actCell.append(actRow);

        const badge = el('span', L(b.status), `badge ${b.status === 'completed' ? 'badge-approved' : 'badge-rejected'}`);
        const numTd = el('td');
        numTd.append(el('strong', b.bill_number), document.createTextNode(' '), badge);

        tr.append(
          numTd,
          el('td', new Date(b.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })),
          el('td', cust ? `${cust.name}${cust.phone ? ` (${cust.phone})` : ''}` : '-'),
          el('td', L(b.payment_type)),
          el('td', money(b.total_amount), 'num'),
          actCell
        );
        tbody.append(tr);
      }
      table.append(thead, tbody);
      tableWrap.replaceChildren(table);
    };

    search.input.oninput = renderSales;
    from.input.onchange = renderSales;
    to.input.onchange = renderSales;
    payFilter.input.onchange = renderSales;
    sortOrder.input.onchange = renderSales;
    renderSales();

    return [statsRow, controls, countEl, tableWrap];
  },

  async udhaar() {
    const people = await customers();
    const totalDue = people.reduce((s, c) => s + Math.max(0, balance(c)), 0);
    const withDue = people.filter((c) => balance(c) > 0).length;

    const statsRow = el('div', null, 'stats-grid');
    statsRow.append(
      statCard(L('totalDue'), totalDue, money, 'nl-tile-primary'),
      statCard(L('customersCount'), people.length, (v) => String(Math.round(v)), 'nl-tile-secondary'),
      statCard(L('customersWithDue'), withDue, (v) => String(Math.round(v)), 'nl-tile-accent')
    );

    const addCard = el('div', null, 'card');
    const addGrid = el('div', null, 'form-grid');
    const name = field('name'), phone = field('phone', 'tel');
    addGrid.append(name.wrap, phone.wrap);
    addCard.append(addGrid, button('add', async () => {
      if (!name.input.value.trim()) return;
      await run(db.from('credit_customers').insert({ business_id: shop.id, name: name.input.value.trim(), phone: phone.input.value.trim() || null }));
      await draw();
    }, 'btn btn-primary btn-sm'));

    const search = field('searchCustomers', 'search');
    const searchCard = el('div', null, 'card');
    searchCard.append(search.wrap);

    // Amount entry dialog (replaces prompt)
    const entryDlg = el('dialog', null, 'app-dialog');
    const entryTitle = el('h2', '', 'card-title');
    const entryAmt = field('amount', 'number');
    let entryTarget = null;
    let entryType = 'credit';
    const entrySave = button('saveChanges', async () => {
      const val = Number(entryAmt.input.value);
      if (!(val > 0) || !entryTarget) return;
      await run(db.from('credit_entries').insert({ credit_customer_id: entryTarget.id, type: entryType, amount: val }));
      entryDlg.close();
      await draw();
    }, 'btn btn-primary btn-sm');
    const entryCancel = button('cancelEdit', async () => entryDlg.close());
    const entryActions = el('div', null, 'actions-row');
    entryActions.append(entrySave, entryCancel);
    entryDlg.append(entryTitle, entryAmt.wrap, entryActions);

    // Ledger history dialog
    const ledgerDlg = el('dialog', null, 'app-dialog');
    const ledgerTitle = el('h2', '', 'card-title');
    const ledgerBody = el('div', null, 'cards-stack');
    ledgerDlg.append(ledgerTitle, ledgerBody, button('cancelEdit', async () => ledgerDlg.close()));

    const listWrap = el('div', null, 'cards-stack');
    const renderCustomers = () => {
      const q = search.input.value.trim().toLowerCase();
      const filtered = people.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q));
      listWrap.replaceChildren(...list(filtered.map((c) => {
        const due = balance(c);
        const card = el('article', null, 'card');
        const head = el('div', null, 'app-card-header');
        const info = el('div');
        info.append(el('h3', c.name, 'card-title'), el('p', c.phone || '-', 'card-subtitle'));
        const badge = el('span', due > 0 ? `${L('due')}: ${money(due)}` : L('settled'), `badge ${due > 0 ? 'badge-rejected' : 'badge-approved'}`);
        head.append(info, badge);

        const actions = el('div', null, 'actions-row');
        actions.append(
          button('give', async () => {
            entryTarget = c; entryType = 'credit';
            entryTitle.textContent = `${L('give')} — ${c.name}`;
            entryAmt.input.value = '';
            entryDlg.showModal();
          }, 'btn btn-outline btn-sm'),
          button('receive', async () => {
            entryTarget = c; entryType = 'payment';
            entryTitle.textContent = `${L('receive')} — ${c.name}`;
            entryAmt.input.value = due > 0 ? String(due) : '';
            entryDlg.showModal();
          }, 'btn btn-primary btn-sm'),
          button('ledger', async () => {
            ledgerTitle.textContent = `${L('ledger')} — ${c.name}`;
            const entries = [...(c.credit_entries || [])]
              .filter((e) => e.bills?.status !== 'cancelled')
              .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            if (!entries.length) {
              ledgerBody.replaceChildren(el('p', L('noEntries')));
            } else {
              ledgerBody.replaceChildren(...entries.map((e) => {
                const rowItem = el('div', null, 'detail-item');
                rowItem.style.flexDirection = 'row';
                rowItem.style.justifyContent = 'space-between';
                rowItem.append(
                  el('span', `${istDay(e.created_at)} · ${L(e.type === 'credit' ? 'credit' : 'paymentEntry')}`),
                  el('strong', `${e.type === 'credit' ? '+' : '−'}${money(e.amount)}`)
                );
                return rowItem;
              }));
            }
            ledgerDlg.showModal();
          })
        );
        if (c.phone) {
          const remind = el('a', L('remind'), 'btn btn-outline btn-sm');
          remind.href = `${whatsappLink(c.phone)}?text=${encodeURIComponent(`${shop.name}: ${L('due')} ${money(due)}`)}`;
          remind.target = '_blank';
          actions.append(remind);
        }
        card.append(head, actions);
        return card;
      })));
    };

    search.input.oninput = renderCustomers;
    renderCustomers();
    return [statsRow, addCard, searchCard, entryDlg, ledgerDlg, listWrap];
  },

  async expenses() {
    const cats = ['rent', 'electricity', 'stock', 'transport', 'maintenance', 'other'];
    const items = await run(mine('expenses'));

    const statsRow = el('div', null, 'stats-grid');

    // Add Expense Card
    const addCard = el('div', null, 'card');
    const addGrid = el('div', null, 'form-grid');
    const title = field('title'), amount = field('amount', 'number'), date = field('date', 'date'), note = field('note');
    const category = field('category', null, cats.map((c) => [c, L(c)]));
    const receiptField = field('receipt', 'file');
    receiptField.input.accept = 'image/jpeg,image/png,image/webp,application/pdf';
    const receiptPreview = el('img');
    receiptPreview.hidden = true;
    receiptPreview.style.maxHeight = '100px';
    receiptPreview.style.borderRadius = '6px';
    date.input.value = today();
    const statusMsg = el('p', '');

    receiptField.input.onchange = () => {
      statusMsg.textContent = '';
      const f = receiptField.input.files?.[0];
      if (!f) { receiptPreview.hidden = true; return; }
      const check = validateFile(f, RECEIPT_MIME_TYPES);
      if (!check.valid) {
        receiptField.input.value = '';
        receiptPreview.hidden = true;
        statusMsg.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidReceiptType');
        return;
      }
      if (f.type.startsWith('image/')) {
        receiptPreview.src = URL.createObjectURL(f);
        receiptPreview.hidden = false;
      } else {
        receiptPreview.hidden = true;
      }
    };

    addGrid.append(title.wrap, category.wrap, amount.wrap, date.wrap, note.wrap, receiptField.wrap);
    addCard.append(addGrid, receiptPreview, statusMsg, button('add', async () => {
      statusMsg.textContent = '';
      const aVal = Number(amount.input.value);
      if (!title.input.value.trim() || !date.input.value || !(aVal > 0)) {
        statusMsg.textContent = L('checkExpense');
        return;
      }
      let receiptPath = null;
      const f = receiptField.input.files?.[0];
      if (f) {
        const { path, error } = await uploadPrivateReceipt(ownerId, f);
        if (error) { statusMsg.textContent = error.message || L('uploadFailed'); return; }
        receiptPath = path;
      }
      await run(db.from('expenses').insert({
        business_id: shop.id,
        title: title.input.value.trim(),
        category: category.input.value,
        amount: aVal,
        expense_date: date.input.value,
        description: note.input.value.trim() || null,
        receipt_url: receiptPath,
      }));
      await draw();
    }, 'btn btn-primary btn-sm'));

    // Filter Card
    const filterCard = el('div', null, 'card');
    const filterGrid = el('div', null, 'form-grid');
    const catFilter = field('category', null, [['all', L('all')], ...cats.map((c) => [c, L(c)])]);
    const fromFilter = field('from', 'date');
    const toFilter = field('to', 'date');
    filterGrid.append(catFilter.wrap, fromFilter.wrap, toFilter.wrap);
    filterCard.append(filterGrid);

    // Edit Dialog
    const dlg = el('dialog', null, 'app-dialog');
    const dlgTitle = el('h2', L('editExpense'), 'card-title');
    const dlgErr = el('p', '');
    const eTitle = field('title');
    const eCategory = field('category', null, cats.map((c) => [c, L(c)]));
    const eAmount = field('amount', 'number');
    const eDate = field('date', 'date');
    const eNote = field('note');
    const eReceipt = field('receipt', 'file');
    eReceipt.input.accept = 'image/jpeg,image/png,image/webp,application/pdf';
    const eRemoveReceiptBtn = el('button', L('removeReceipt'), 'btn btn-danger btn-sm');
    eRemoveReceiptBtn.type = 'button';
    let editingId = null;
    let existingReceiptPath = null;
    let receiptRemoved = false;
    let dirty = false;

    [eTitle.input, eCategory.input, eAmount.input, eDate.input, eNote.input, eReceipt.input].forEach((inp) => {
      inp.addEventListener('input', () => { dirty = true; });
      inp.addEventListener('change', () => { dirty = true; });
    });

    eReceipt.input.onchange = () => {
      dlgErr.textContent = '';
      const f = eReceipt.input.files?.[0];
      if (!f) return;
      const check = validateFile(f, RECEIPT_MIME_TYPES);
      if (!check.valid) {
        eReceipt.input.value = '';
        dlgErr.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidReceiptType');
        return;
      }
      receiptRemoved = false;
    };

    eRemoveReceiptBtn.onclick = () => {
      eReceipt.input.value = '';
      receiptRemoved = true;
      dirty = true;
      eRemoveReceiptBtn.hidden = true;
    };

    const saveBtn = el('button', L('saveChanges'), 'btn btn-primary btn-sm');
    saveBtn.type = 'button';
    saveBtn.onclick = async () => {
      const tVal = eTitle.input.value.trim();
      const aVal = Number(eAmount.input.value);
      const dVal = eDate.input.value;
      if (!tVal || !dVal || !(aVal > 0)) { dlgErr.textContent = L('checkExpense'); return; }
      saveBtn.disabled = true;
      saveBtn.textContent = L('saving');
      try {
        let nextReceipt = receiptRemoved ? null : existingReceiptPath;
        const newFile = eReceipt.input.files?.[0];
        if (newFile) {
          const { path, error } = await uploadPrivateReceipt(ownerId, newFile);
          if (error) { dlgErr.textContent = error.message || L('uploadFailed'); return; }
          nextReceipt = path;
        }
        await run(db.from('expenses').update({
          title: tVal,
          category: eCategory.input.value,
          amount: aVal,
          expense_date: dVal,
          description: eNote.input.value.trim() || null,
          receipt_url: nextReceipt,
        }).eq('id', editingId));
        if (existingReceiptPath && (newFile || receiptRemoved) && existingReceiptPath !== nextReceipt) {
          await deleteOwnedFile('receipts', ownerId, existingReceiptPath);
        }
        dirty = false;
        dlg.close();
        await draw();
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = L('saveChanges');
      }
    };

    const cancelBtn = el('button', L('cancelEdit'), 'btn btn-outline btn-sm');
    cancelBtn.type = 'button';
    cancelBtn.onclick = () => {
      if (dirty && !confirm(L('discardChanges'))) return;
      dirty = false;
      dlg.close();
    };
    const dlgActions = el('div', null, 'actions-row');
    dlgActions.append(saveBtn, cancelBtn);
    dlg.append(dlgTitle, dlgErr, eTitle.wrap, eCategory.wrap, eAmount.wrap, eDate.wrap, eNote.wrap, eReceipt.wrap, eRemoveReceiptBtn, dlgActions);

    const tableWrap = el('div', null, 'nl-table-wrap');
    const renderExpenses = () => {
      const cVal = catFilter.input.value;
      const fVal = fromFilter.input.value;
      const tVal = toFilter.input.value;
      const filtered = items.filter((x) =>
        (cVal === 'all' || x.category === cVal) &&
        (!fVal || x.expense_date >= fVal) &&
        (!tVal || x.expense_date <= tVal)
      );

      const totalExp = filtered.reduce((s, x) => s + Number(x.amount), 0);
      statsRow.replaceChildren(
        statCard(L('expenses'), totalExp, money, 'nl-tile-primary'),
        statCard(L('count'), filtered.length, (v) => String(Math.round(v)), 'nl-tile-accent')
      );

      if (!filtered.length) {
        tableWrap.replaceChildren(el('p', L('empty'), 'loading-state'));
        return;
      }

      const table = el('table', null, 'nl-table');
      const thead = el('thead');
      const hr = el('tr');
      for (const h of [L('date'), L('title'), L('category'), L('amount'), L('details')]) hr.append(el('th', h));
      thead.append(hr);
      const tbody = el('tbody');
      for (const x of filtered) {
        const tr = el('tr');
        const actTd = el('td');
        const actRow = el('div', null, 'actions-row');
        actRow.style.marginTop = '0';
        if (x.receipt_url) {
          actRow.append(button('viewReceipt', async () => {
            const { signedUrl, error } = await getReceiptSignedUrl(x.receipt_url);
            if (error || !signedUrl) { alert(error?.message || L('uploadFailed')); return; }
            window.open(signedUrl, '_blank', 'noopener');
          }));
        }
        actRow.append(
          button('edit', async () => {
            editingId = x.id;
            existingReceiptPath = x.receipt_url || null;
            receiptRemoved = false;
            eTitle.input.value = x.title || '';
            eCategory.input.value = x.category || 'other';
            eAmount.input.value = x.amount;
            eDate.input.value = x.expense_date || today();
            eNote.input.value = x.description || '';
            eReceipt.input.value = '';
            eRemoveReceiptBtn.hidden = !existingReceiptPath;
            dlgErr.textContent = '';
            dirty = false;
            dlg.showModal();
          }),
          button('delete', async () => {
            if (confirm(L('confirm'))) {
              await run(db.from('expenses').delete().eq('id', x.id));
              if (x.receipt_url) await deleteOwnedFile('receipts', ownerId, x.receipt_url);
              await draw();
            }
          }, 'btn btn-danger btn-sm')
        );
        actTd.append(actRow);
        tr.append(
          el('td', x.expense_date),
          el('td', `${x.title}${x.description ? ` (${x.description})` : ''}`),
          el('td', L(x.category)),
          el('td', money(x.amount), 'num'),
          actTd
        );
        tbody.append(tr);
      }
      table.append(thead, tbody);
      tableWrap.replaceChildren(table);
    };

    catFilter.input.onchange = renderExpenses;
    fromFilter.input.onchange = renderExpenses;
    toFilter.input.onchange = renderExpenses;
    renderExpenses();
    return [statsRow, addCard, filterCard, dlg, tableWrap];
  },

  async 'day-summary'() {
    const from = field('from', 'date'), to = field('to', 'date');
    from.input.value = to.input.value = today();

    const controls = el('div', null, 'card no-print');
    const presets = el('div', null, 'actions-row');
    presets.style.marginTop = '0';
    presets.style.marginBottom = 'var(--space-4)';

    const setPreset = (daysBack) => {
      const end = today();
      const d = new Date(`${end}T00:00:00+05:30`);
      d.setDate(d.getDate() - daysBack);
      from.input.value = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      to.input.value = end;
      show();
    };

    presets.append(
      button('today', async () => setPreset(0)),
      button('last7Days', async () => setPreset(6)),
      button('last30Days', async () => setPreset(29))
    );

    const rangeGrid = el('div', null, 'form-grid');
    rangeGrid.append(from.wrap, to.wrap);
    const reportBtn = button('generateReport', async () => window.print(), 'btn btn-primary btn-sm');
    const btnRow = el('div', null, 'actions-row');
    btnRow.append(button('show', async () => show()), reportBtn);
    controls.append(presets, rangeGrid, btnRow);

    const reportHeader = el('div', null, 'nl-report-header');
    const out = el('div', null, 'cards-stack');

    const show = async () => {
      const start = new Date(`${from.input.value}T00:00:00+05:30`), end = new Date(`${to.input.value}T23:59:59.999+05:30`);
      const inRange = (x) => new Date(x.created_at) >= start && new Date(x.created_at) <= end;
      const bills = (await run(mine('bills'))).filter((b) => b.status === 'completed' && inRange(b));
      const entries = (await customers()).flatMap((c) => c.credit_entries).filter((e) => e.bills?.status !== 'cancelled' && inRange(e));
      const spent = (await run(mine('expenses'))).filter((x) => x.expense_date >= from.input.value && x.expense_date <= to.input.value);
      const add = (rows, key = 'amount') => rows.reduce((s, r) => s + Number(r[key]), 0);
      const sales = add(bills, 'total_amount');
      const paidBills = bills.filter((b) => b.payment_type === 'paid');
      const udhaarBills = bills.filter((b) => b.payment_type === 'udhaar');
      const collected = add(entries.filter((e) => e.type === 'payment'));
      const totalExp = add(spent);

      reportHeader.replaceChildren(
        el('h2', `${shop.name} — ${L('reportTitle')}`),
        el('p', `${L('period')}: ${from.input.value} – ${to.input.value}`)
      );

      const grid1 = el('div', null, 'stats-grid');
      grid1.append(
        statCard(L('totalSales'), sales, money, 'nl-tile-secondary'),
        statCard(L('received'), add(paidBills, 'total_amount') + collected, money, 'nl-tile-accent'),
        statCard(L('expenses'), totalExp, money, 'nl-tile-primary'),
        statCard(L('profit'), sales - totalExp, money),
        statCard(L('given'), add(entries.filter((e) => e.type === 'credit')), money),
        statCard(L('collected'), collected, money),
        statCard(L('count'), bills.length, (v) => String(Math.round(v))),
        statCard(L('average'), bills.length ? sales / bills.length : 0, money)
      );

      const splitCard = el('div', null, 'card');
      const splitGrid = el('div', null, 'detail-grid');
      const pItem = el('div', null, 'detail-item');
      pItem.append(el('span', L('paidBills'), 'detail-label'), el('span', `${paidBills.length} · ${money(add(paidBills, 'total_amount'))}`, 'detail-value'));
      const uItem = el('div', null, 'detail-item');
      uItem.append(el('span', L('udhaarBills'), 'detail-label'), el('span', `${udhaarBills.length} · ${money(add(udhaarBills, 'total_amount'))}`, 'detail-value'));
      splitGrid.append(pItem, uItem);
      splitCard.append(splitGrid);

      out.replaceChildren(grid1, splitCard);
    };

    await show();
    return [controls, reportHeader, out];
  },

  async offers() {
    const items = await run(mine('offers'));
    const addCard = el('div', null, 'card');
    const addGrid = el('div', null, 'form-grid');
    const title = field('title'), details = field('details'), from = field('from', 'date'), to = field('to', 'date');
    from.input.value = to.input.value = today();
    addGrid.append(title.wrap, details.wrap, from.wrap, to.wrap);
    addCard.append(addGrid, button('add', async () => {
      if (!title.input.value.trim() || !from.input.value || to.input.value < from.input.value) { alert(L('checkOffer')); return; }
      await run(db.from('offers').insert({ business_id: shop.id, title: title.input.value.trim(), description: details.input.value.trim() || null, starts_on: from.input.value, ends_on: to.input.value }));
      await draw();
    }, 'btn btn-primary btn-sm'));

    const editDlg = el('dialog', null, 'app-dialog');
    const eTitle = field('title'), eDetails = field('details'), eFrom = field('from', 'date'), eTo = field('to', 'date');
    let editingOffer = null;
    const eSave = button('saveChanges', async () => {
      if (!editingOffer || !eTitle.input.value.trim() || !eFrom.input.value || eTo.input.value < eFrom.input.value) { alert(L('checkOffer')); return; }
      await run(db.from('offers').update({
        title: eTitle.input.value.trim(),
        description: eDetails.input.value.trim() || null,
        starts_on: eFrom.input.value,
        ends_on: eTo.input.value,
      }).eq('id', editingOffer.id));
      editDlg.close();
      await draw();
    }, 'btn btn-primary btn-sm');
    const eActions = el('div', null, 'actions-row');
    eActions.append(eSave, button('cancelEdit', async () => editDlg.close()));
    editDlg.append(el('h2', L('editOffer'), 'card-title'), eTitle.wrap, eDetails.wrap, eFrom.wrap, eTo.wrap, eActions);

    const gridWrap = el('div', null, 'form-grid');
    const nowDay = today();
    if (!items.length) {
      gridWrap.append(el('p', L('empty'), 'card'));
    } else {
      gridWrap.append(...items.map((o) => {
        const card = el('article', null, 'card');
        const head = el('div', null, 'app-card-header');
        const statusKey = o.ends_on < nowDay ? 'expired' : o.starts_on > nowDay ? 'scheduledOffer' : 'activeOffer';
        const badgeCls = statusKey === 'expired' ? 'badge-rejected' : statusKey === 'scheduledOffer' ? 'badge-pending' : 'badge-approved';
        head.append(el('h3', o.title, 'card-title'), el('span', L(statusKey), `badge ${badgeCls}`));
        const actions = el('div', null, 'actions-row');
        actions.append(
          button('edit', async () => {
            editingOffer = o;
            eTitle.input.value = o.title;
            eDetails.input.value = o.description || '';
            eFrom.input.value = o.starts_on;
            eTo.input.value = o.ends_on;
            editDlg.showModal();
          }),
          button('delete', async () => {
            if (confirm(L('confirm'))) { await run(db.from('offers').delete().eq('id', o.id)); await draw(); }
          }, 'btn btn-danger btn-sm')
        );
        card.append(head, el('p', o.description || '-', 'card-subtitle'), el('p', `${o.starts_on} – ${o.ends_on}`, 'field-hint'), actions);
        return card;
      }));
    }
    return [addCard, editDlg, gridWrap];
  },

  async qr() {
    if (shop.status !== 'approved') return [el('p', L('needApproval'), 'card nl-tile-accent')];
    const url = new URL(`../business.html?id=${shop.id}`, location.href).href;
    const poster = el('div', null, 'nl-qr-poster');
    const frame = el('div', null, 'nl-qr-frame');
    new QRCode(frame, { text: url, width: 240, height: 240 });

    const copyMsg = el('span', '');
    const copyBtn = el('button', L('copyLink'), 'btn btn-outline btn-sm');
    copyBtn.type = 'button';
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        copyMsg.textContent = L('linkCopied');
        setTimeout(() => { copyMsg.textContent = ''; }, 2000);
      } catch { /* ignore */ }
    };

    const actions = el('div', null, 'actions-row no-print');
    actions.style.justifyContent = 'center';
    actions.append(
      copyBtn,
      button('download', async () => {
        const a = el('a');
        a.href = frame.querySelector('canvas').toDataURL('image/png');
        a.download = 'shop-qr.png';
        a.click();
      }, 'btn btn-outline btn-sm'),
      button('print', async () => window.print(), 'btn btn-primary btn-sm')
    );

    poster.append(
      el('span', t('app.name'), 'badge'),
      el('h2', shop.name, 'card-title'),
      el('p', shop.locality || '', 'card-subtitle'),
      frame,
      el('p', L('scanInstruction')),
      el('p', url, 'field-hint'),
      copyMsg,
      actions
    );
    return [poster];
  },
};

async function draw() {
  const nav = el('div', null, 'nl-owner-nav no-print');
  nav.append(...['dashboard', ...PAGES].map((p) => {
    const a = el('a', null, `btn btn-sm ${p === page ? 'btn-primary' : 'btn-outline'}`);
    a.href = `${p}.html`;
    if (p === page) a.setAttribute('aria-current', 'page');
    const icon = el('i');
    icon.setAttribute('data-lucide', PAGE_ICONS[p] || 'circle');
    icon.setAttribute('aria-hidden', 'true');
    a.append(icon, el('span', L(p)));
    return a;
  }));

  const content = shop ? await views[page]() : [el('p', L('noShop'), 'card')];
  const stack = el('div', null, 'cards-stack');
  stack.append(...content);
  root.replaceChildren(nav, el('h1', L(page), 'card-title'), stack);
  if (window.lucide) window.lucide.createIcons();
}

await initNavbar('dashboard');
const auth = await requireAuth(['owner']);
if (auth?.profile) {
  ownerId = auth.user.id;
  shop = (await getOwnerBusiness(auth.user.id)).data;
  document.addEventListener('languagechange', draw);
  await draw();
}
