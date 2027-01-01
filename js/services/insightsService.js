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
