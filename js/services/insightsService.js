import { resolvePage } from '../auth/auth.js';
import { getLang } from '../utils/i18n.js';

export async function fetchInsights(token) {
  if (!token) return { insights: [], unreadCount: 0, error: 'Not authenticated' };
  try {
    const url = `${resolvePage('api/insights')}?lang=${encodeURIComponent(getLang())}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) return { insights: [], unreadCount: 0, error: data.error || 'Failed to load insights' };
    return { insights: data.insights || [], unreadCount: data.unreadCount || 0, error: null };
  } catch (err) {
    return { insights: [], unreadCount: 0, error: err?.message || 'Network error' };
  }
}

export async function markInsightRead(token, id) {
  if (!token || !id) return { ok: false };
  try {
    const res = await fetch(resolvePage('api/insights'), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function markAllInsightsRead(token) {
  if (!token) return { ok: false };
  try {
    const res = await fetch(resolvePage('api/insights'), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ markAll: true }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function fetchSalesInsights(token) {
  if (!token) return { empty: false, markdown: '', error: 'Not authenticated' };
  try {
    const res = await fetch(resolvePage('api/insights'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: 'sales', lang: getLang() }),
    });
    const data = await res.json();
    if (!res.ok) return { empty: false, markdown: '', error: data.error || 'Failed to generate insights' };
    return { empty: Boolean(data.empty), markdown: data.markdown || '', error: null };
  } catch (err) {
    return { empty: false, markdown: '', error: err?.message || 'Network error' };
  }
}

export async function fetchAnalyticsInsights(token) {
  if (!token) return { empty: false, markdown: '', error: 'Not authenticated' };
  try {
    const res = await fetch(resolvePage('api/insights'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: 'analytics', lang: getLang() }),
    });
    const data = await res.json();
    if (!res.ok) return { empty: false, markdown: '', error: data.error || 'Failed to generate insights' };
    return { empty: Boolean(data.empty), markdown: data.markdown || '', error: null };
  } catch (err) {
    return { empty: false, markdown: '', error: err?.message || 'Network error' };
  }
}

export async function fetchBusinessSummaryInsights(token) {
  if (!token) return { empty: false, markdown: '', generatedAt: null, error: 'Not authenticated' };
  try {
    const res = await fetch(resolvePage('api/insights'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: 'business_summary', lang: getLang() }),
    });
    const data = await res.json();
    if (!res.ok) return { empty: false, markdown: '', generatedAt: null, error: data.error || 'Failed to generate report' };
    return { empty: Boolean(data.empty), markdown: data.markdown || '', generatedAt: data.generatedAt || null, error: null };
  } catch (err) {
    return { empty: false, markdown: '', generatedAt: null, error: err?.message || 'Network error' };
  }
}

export async function fetchExpenseInsights(token) {
  if (!token) return { empty: false, markdown: '', error: 'Not authenticated' };
  try {
    const res = await fetch(resolvePage('api/insights'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: 'expenses', lang: getLang() }),
    });
    const data = await res.json();
    if (!res.ok) return { empty: false, markdown: '', error: data.error || 'Failed to generate expense insights' };
    return { empty: Boolean(data.empty), markdown: data.markdown || '', error: null };
  } catch (err) {
    return { empty: false, markdown: '', error: err?.message || 'Network error' };
  }
}

export async function fetchOffersInsights(token) {
  if (!token) return { empty: false, markdown: '', suggestions: [], error: 'Not authenticated' };
  try {
    const res = await fetch(resolvePage('api/insights'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: 'offers', lang: getLang() }),
    });
    const data = await res.json();
    if (!res.ok) return { empty: false, markdown: '', suggestions: [], error: data.error || 'Failed to generate suggestions' };
    return {
      empty: Boolean(data.empty),
      markdown: data.markdown || '',
      suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
      error: null,
    };
  } catch (err) {
    return { empty: false, markdown: '', suggestions: [], error: err?.message || 'Network error' };
  }
}
