import { supabase } from '../config/supabase.js';
import { t } from '../utils/i18n.js';
import { el, whatsappLink } from './discoverService.js';

export function enquiry(shop) {
  const box = el('div');
  const items = (shop.products || []).filter((p) => p.is_active && p.availability === 'available');
  if (!items.length) return box;

  const headingWrap = el('div', null, 'app-card-header');
  const headingLeft = el('div', null, 'nl-shop-meta-row');
  const bagIcon = el('i');
  bagIcon.setAttribute('data-lucide', 'shopping-bag');
  bagIcon.setAttribute('aria-hidden', 'true');
  const heading = el('h2', t('visit.enquiry'), 'card-title');
  heading.style.marginBottom = '0';
  heading.style.fontSize = 'var(--text-xl)';
  headingLeft.append(bagIcon, heading);
  headingWrap.append(headingLeft);

  const list = el('div', null, 'nl-enquiry-list');
  const counts = new Map();

  const summaryEl = el('p', '', 'field-hint');
  summaryEl.style.margin = '0 0 var(--space-3)';

  function updateSummary() {
    let totalQty = 0;
    let totalAmt = 0;
    for (const p of items) {
      const q = counts.get(p.id) || 0;
      totalQty += q;
      totalAmt += q * Number(p.price || 0);
    }
    summaryEl.textContent = totalQty > 0
      ? `${totalQty} ${t('shop.qty', 'Qty')} · ₹${totalAmt.toFixed(2)}`
      : t('visit.pick');
  }

  for (const p of items) {
    counts.set(p.id, 0);
    const row = el('div', null, 'nl-enquiry-item');

    const info = el('div', null, 'nl-enquiry-info');
    const thumb = el('div', null, 'nl-enquiry-thumb');
    if (p.image_url) {
      const img = el('img');
      img.src = p.image_url;
      img.alt = p.name;
      thumb.append(img);
    } else {
      const ic = el('i');
      ic.setAttribute('data-lucide', 'package');
      ic.setAttribute('aria-hidden', 'true');
      thumb.append(ic);
    }

    const text = el('div', null, 'nl-enquiry-text');
    text.append(el('strong', p.name), el('span', `₹${Number(p.price || 0).toFixed(2)}`, 'field-hint'));
    info.append(thumb, text);

    const stepper = el('div', null, 'nl-qty-stepper');
    const minus = el('button', '−');
    minus.type = 'button';
    minus.setAttribute('aria-label', `Decrease ${p.name}`);
    const qtySpan = el('span', '0');
    const plus = el('button', '+');
    plus.type = 'button';
    plus.setAttribute('aria-label', `Increase ${p.name}`);

    const setQty = (next) => {
      const val = Math.max(0, next);
      counts.set(p.id, val);
      qtySpan.textContent = String(val);
      row.classList.toggle('is-selected', val > 0);
      updateSummary();
    };

    minus.addEventListener('click', () => setQty((counts.get(p.id) || 0) - 1));
    plus.addEventListener('click', () => setQty((counts.get(p.id) || 0) + 1));

    stepper.append(minus, qtySpan, plus);
    row.append(info, stepper);
    list.append(row);
  }

  updateSummary();

  const send = el('button', null, 'btn btn-primary btn-block');
  send.type = 'button';
  const sendIcon = el('i');
  sendIcon.setAttribute('data-lucide', 'message-circle');
  sendIcon.setAttribute('aria-hidden', 'true');
  send.append(sendIcon, el('span', t('visit.send')));
  send.onclick = () => {
    const lines = items
      .filter((p) => (counts.get(p.id) || 0) > 0)
      .map((p) => `${p.name} x ${counts.get(p.id)}`);
    if (!lines.length) {
      alert(t('visit.pick'));
      return;
    }
    const text = encodeURIComponent([t('visit.hello'), ...lines].join('\n'));
    window.open(`${whatsappLink(shop.whatsapp_number)}?text=${text}`, '_blank', 'noopener');
  };

  box.append(headingWrap, list, summaryEl, send);
  return box;
}

export function reviewForm(shop, auth) {
  const box = el('div');
  const h2 = el('h3', t('visit.write'), 'card-title');
  h2.style.fontSize = 'var(--text-lg)';
  h2.style.marginBottom = 'var(--space-3)';
  box.append(h2);

  if (auth?.profile?.role !== 'customer') {
    const a = el('a', t('visit.login'), 'btn btn-outline btn-sm');
    a.href = 'login.html';
    box.append(auth?.session ? el('p', t('visit.onlyCustomer'), 'field-hint') : a);
    return box;
  }

  const own = (shop.reviews || []).find((r) => r.customer_id === auth.user.id);
  let selectedRating = own ? Number(own.rating) : 5;
  let hoverRating = 0;

  const pickerField = el('div', null, 'field');
  const picker = el('div', null, 'nl-star-picker');
  picker.setAttribute('role', 'radiogroup');
  picker.setAttribute('aria-label', t('visit.write'));

  const ratingLabel = el('span', `${selectedRating} / 5 ★`, 'nl-star-value');
  const starBtns = [];

  function paintStars() {
    const activeLimit = hoverRating || selectedRating;
    starBtns.forEach((btn, idx) => {
      const val = idx + 1;
      btn.classList.toggle('is-active', val <= selectedRating);
      btn.classList.toggle('is-hover', hoverRating > 0 && val <= activeLimit);
      btn.setAttribute('aria-checked', String(val === selectedRating));
    });
    ratingLabel.textContent = `${activeLimit} / 5 ★`;
  }

  for (let i = 1; i <= 5; i += 1) {
    const btn = el('button', null, 'nl-star-btn');
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-label', `${i} ★`);
    const ic = el('i');
    ic.setAttribute('data-lucide', 'star');
    ic.setAttribute('aria-hidden', 'true');
    btn.append(ic);

    btn.addEventListener('mouseenter', () => {
      hoverRating = i;
      paintStars();
    });
    btn.addEventListener('focus', () => {
      hoverRating = i;
      paintStars();
    });
    btn.addEventListener('click', () => {
      selectedRating = i;
      hoverRating = 0;
      paintStars();
    });

    starBtns.push(btn);
    picker.append(btn);
  }

  picker.addEventListener('mouseleave', () => {
    hoverRating = 0;
    paintStars();
  });
  picker.addEventListener('blur', () => {
    hoverRating = 0;
    paintStars();
  }, true);

  picker.append(ratingLabel);
  pickerField.append(picker);
  paintStars();

  const comment = el('textarea');
  comment.rows = 3;
  comment.setAttribute('aria-label', t('visit.write'));
  if (own) {
    comment.value = own.comment || '';
  }

  const commentField = el('div', null, 'field');
  commentField.append(comment);

  const save = el('button', t('visit.save'), 'btn btn-primary btn-sm');
  save.type = 'button';
  save.onclick = async () => {
    save.disabled = true;
    const values = {
      reviewer_name: auth.profile.full_name || 'Customer',
      rating: selectedRating,
      comment: comment.value.trim() || null,
    };
    const { error } = own
      ? await supabase.from('reviews').update(values).eq('id', own.id)
      : await supabase.from('reviews').insert({ ...values, business_id: shop.id, customer_id: auth.user.id });
    if (error) {
      alert(error.message);
      save.disabled = false;
      return;
    }
    location.reload();
  };

  box.append(pickerField, commentField, save);
  return box;
}
