import { supabase } from '../config/supabase.js';
import { t } from '../utils/i18n.js';

const SELECT = '*, categories(name), business_hours(*), products(*), offers(*), reviews(*)';
const approved = () => supabase.from('businesses').select(SELECT).eq('status', 'approved');

export const getShops = () => approved().order('created_at', { ascending: false });
export const getShop = (id) => approved().eq('id', id).maybeSingle();

export function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function isOpen(hours = []) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const mins = now.getHours() * 60 + now.getMinutes();
  const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const row = (d) => hours.find((h) => h.day === d && !h.is_closed && h.opens_at && h.closes_at);
  const today = row(now.getDay());
  const prev = row((now.getDay() + 6) % 7);
  if (prev && toMin(prev.closes_at) < toMin(prev.opens_at) && mins < toMin(prev.closes_at)) return true;
  if (!today) return false;
  const o = toMin(today.opens_at), c = toMin(today.closes_at);
  return c < o ? mins >= o : mins >= o && mins < c;
}

export function summary(shop) {
  const open = isOpen(shop.business_hours);
  const seen = (shop.reviews || []).filter((r) => !r.is_hidden);
  const rating = seen.length
    ? `★ ${(seen.reduce((s, r) => s + r.rating, 0) / seen.length).toFixed(1)} (${seen.length})`
    : t('explore.noRating');
  const line = el('p');
  line.append(el('span', t(open ? 'explore.open' : 'explore.closed'), `badge ${open ? 'badge-approved' : 'badge-pending'}`), ` ${rating}`);
  return line;
}

export function whatsappLink(number = '') {
  const digits = String(number).replace(/\D/g, '');
  return `https://wa.me/${digits.length === 10 ? '91' : ''}${digits}`;
}

export async function getMarketplaceData(locality = '') {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const loc = String(locality || '').trim();

  let bizQuery = supabase
    .from('businesses')
    .select('id, name, locality, image_url, categories(id, name), business_hours(*), reviews(rating, is_hidden)')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(12);

  if (loc) {
    bizQuery = bizQuery.ilike('locality', `%${loc}%`);
  }

  const [catRes, bizRes, prodRes, offerRes] = await Promise.all([
    supabase.from('categories').select('id, name').eq('is_active', true).order('name', { ascending: true }),
    bizQuery,
    supabase
      .from('products')
      .select('id, name, price, image_url, availability, created_at, businesses!inner(id, name, locality, status)')
      .eq('is_active', true)
      .eq('businesses.status', 'approved')
      .order('created_at', { ascending: false })
      .limit(12),
    supabase
      .from('offers')
      .select('id, title, description, starts_on, ends_on, businesses!inner(id, name, locality, status)')
      .eq('businesses.status', 'approved')
      .lte('starts_on', today)
      .gte('ends_on', today)
      .order('ends_on', { ascending: true })
      .limit(8),
  ]);

  const error = catRes.error || bizRes.error || prodRes.error || offerRes.error || null;
  return {
    categories: catRes.data || [],
    businesses: bizRes.data || [],
    products: prodRes.data || [],
    offers: offerRes.data || [],
    error,
  };
}
