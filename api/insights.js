import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import { executeTool } from './aiTools.js';

function istToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

async function generateBriefingText({ lang, businessName, todaySales, biReport }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const fallback = lang === 'kn'
    ? `${businessName}: ಇಂದಿನ ಮಾರಾಟ ₹${todaySales.total_sales || 0} (${todaySales.bill_count || 0} ಬಿಲ್‌ಗಳು). ವಾರದ ಒಟ್ಟು ಮಾರಾಟ ₹${biReport.sales_comparison?.current?.total_sales || 0}.`
    : `${businessName}: Today's sales ₹${todaySales.total_sales || 0} (${todaySales.bill_count || 0} bills). 7-day sales ₹${biReport.sales_comparison?.current?.total_sales || 0}.`;

  if (!apiKey) return fallback;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const langInstruction = lang === 'kn'
      ? 'Write a concise 2-3 sentence daily business briefing in Kannada (ಕನ್ನಡ).'
      : 'Write a concise 2-3 sentence daily business briefing in English.';

    const prompt = [
      langInstruction,
      'Use INR (₹). Only state numbers present in the JSON below. Never invent figures.',
      `Business: ${businessName}`,
      `Data: ${JSON.stringify({ todaySales, biReport })}`,
    ].join('\n');

    const response = await ai.models.generateContent({ model, contents: prompt });
    return (response.text || '').trim() || fallback;
  } catch {
    return fallback;
  }
}

async function buildOwnerInsights(ctx, lang, today) {
  if (!ctx.businessId) return [];

  const [todaySales, biReport] = await Promise.all([
    executeTool('get_today_sales', {}, ctx),
    executeTool('get_business_intelligence_report', { period: 'weekly' }, ctx),
  ]);

  if (todaySales.error || biReport.error) return [];

  const insights = [];
  const salesComp = biReport.sales_comparison || {};
  const prodIntel = biReport.product_intelligence || {};
  const udhaar = biReport.udhaar_ageing || {};

  const briefingText = await generateBriefingText({
    lang,
    businessName: ctx.businessName || 'Your Shop',
    todaySales,
    biReport,
  });

  insights.push({
    user_id: ctx.userId,
    business_id: ctx.businessId,
    role: 'owner',
    category: 'daily_briefing',
    severity: 'info',
    title: lang === 'kn' ? 'ದೈನಂದಿನ ವ್ಯಾಪಾರ ಸಾರಾಂಶ' : 'Daily Business Briefing',
    summary: briefingText,
    action_url: 'owner/analytics.html',
    dedupe_key: `daily_briefing:${today}`,
  });

  const outCount = (prodIntel.out_of_stock_products || []).length;
  if (outCount > 0) {
    insights.push({
      user_id: ctx.userId,
      business_id: ctx.businessId,
      role: 'owner',
      category: 'stock_alert',
      severity: 'warning',
      title: lang === 'kn' ? 'ಸ್ಟಾಕ್ ಖಾಲಿಯಾಗಿದೆ' : 'Out-of-Stock Products',
      summary: lang === 'kn'
        ? `${outCount} ಉತ್ಪನ್ನಗಳು ಸ್ಟಾಕ್‌ನಲ್ಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.`
        : `${outCount} active product(s) are marked out of stock.`,
      action_url: 'owner/products.html',
      dedupe_key: `stock_alert:${today}`,
    });
  }

  const growth = salesComp.revenue_growth_pct;
  if (typeof growth === 'number' && growth <= -20) {
    insights.push({
      user_id: ctx.userId,
      business_id: ctx.businessId,
      role: 'owner',
      category: 'sales_trend',
      severity: 'warning',
      title: lang === 'kn' ? 'ಮಾರಾಟ ಇಳಿಕೆ ಎಚ್ಚರಿಕೆ' : 'Sales Drop Detected',
      summary: lang === 'kn'
        ? `ಕಳೆದ ವಾರಕ್ಕೆ ಹೋಲಿಸಿದರೆ ಮಾರಾಟ ${Math.abs(growth)}% ಕಡಿಮೆಯಾಗಿದೆ.`
        : `Weekly revenue is down ${Math.abs(growth)}% compared to the previous 7 days.`,
      action_url: 'owner/analytics.html',
      dedupe_key: `sales_trend:${today}`,
    });
  } else if (typeof growth === 'number' && growth >= 20) {
    insights.push({
      user_id: ctx.userId,
      business_id: ctx.businessId,
      role: 'owner',
      category: 'sales_trend',
      severity: 'info',
      title: lang === 'kn' ? 'ಮಾರಾಟ ಹೆಚ್ಚಳ' : 'Strong Sales Growth',
      summary: lang === 'kn'
        ? `ಕಳೆದ ವಾರಕ್ಕೆ ಹೋಲಿಸಿದರೆ ಮಾರಾಟ ${growth}% ಹೆಚ್ಚಾಗಿದೆ.`
        : `Weekly revenue is up ${growth}% compared to the previous 7 days.`,
      action_url: 'owner/analytics.html',
      dedupe_key: `sales_trend:${today}`,
    });
  }

  const currExp = salesComp.current?.total_expenses || 0;
  const prevExp = salesComp.previous?.total_expenses || 0;
  if (prevExp > 0 && currExp > prevExp * 1.25) {
    const spikePct = Math.round(((currExp - prevExp) / prevExp) * 100);
    insights.push({
      user_id: ctx.userId,
      business_id: ctx.businessId,
      role: 'owner',
      category: 'expense_alert',
      severity: 'warning',
      title: lang === 'kn' ? 'ಖರ್ಚು ಹೆಚ್ಚಳ ಎಚ್ಚರಿಕೆ' : 'Expense Increase Alert',
      summary: lang === 'kn'
        ? `ಈ ವಾರದ ಖರ್ಚು ₹${currExp} (${spikePct}% ಹೆಚ್ಚಳ).`
        : `Weekly expenses rose ${spikePct}% to ₹${currExp} vs ₹${prevExp} previously.`,
      action_url: 'owner/expenses.html',
      dedupe_key: `expense_alert:${today}`,
    });
  }

  const overdue30 = (udhaar.ageing_buckets?.days_31_60 || 0) + (udhaar.ageing_buckets?.days_60_plus || 0);
  if (overdue30 > 0) {
    const isCritical = (udhaar.ageing_buckets?.days_60_plus || 0) > 0;
    insights.push({
      user_id: ctx.userId,
      business_id: ctx.businessId,
      role: 'owner',
      category: 'udhaar_alert',
      severity: isCritical ? 'critical' : 'warning',
      title: lang === 'kn' ? 'ಬಾಕಿ ಉದಾರ್ ಎಚ್ಚರಿಕೆ' : 'Overdue Udhaar Balance',
      summary: lang === 'kn'
        ? `30+ ದಿನಗಳಿಂದ ₹${overdue30} ಉದಾರ್ ಬಾಕಿ ಇದೆ.`
        : `₹${overdue30} in Udhaar has been pending for 30+ days.`,
      action_url: 'owner/udhaar.html',
      dedupe_key: `udhaar_alert:${today}`,
    });
  }

  return insights;
}

async function buildAdminInsights(ctx, lang, today) {
  const [summary, supportRes] = await Promise.all([
    executeTool('get_platform_summary', {}, ctx),
    ctx.supabase.from('support_messages').select('id', { count: 'exact', head: true }).eq('status', 'new'),
  ]);

  const insights = [];
  if (!summary.error && (summary.pending_businesses || 0) > 0) {
    insights.push({
      user_id: ctx.userId,
      business_id: null,
      role: 'admin',
      category: 'admin_alert',
      severity: 'warning',
      title: lang === 'kn' ? 'ಬಾಕಿ ವ್ಯಾಪಾರ ಅರ್ಜಿಗಳು' : 'Pending Business Applications',
      summary: lang === 'kn'
        ? `${summary.pending_businesses} ವ್ಯಾಪಾರ ಅರ್ಜಿಗಳು ಅನುಮೋದನೆಗಾಗಿ ಬಾಕಿ ಇವೆ.`
        : `${summary.pending_businesses} business application(s) are awaiting review.`,
      action_url: 'admin/applications.html',
      dedupe_key: `admin_pending:${today}`,
    });
  }

  if (!supportRes.error && (supportRes.count || 0) > 0) {
    insights.push({
      user_id: ctx.userId,
      business_id: null,
      role: 'admin',
      category: 'admin_alert',
      severity: 'info',
      title: lang === 'kn' ? 'ಹೊಸ ಬೆಂಬಲ ಸಂದೇಶಗಳು' : 'New Support Messages',
      summary: lang === 'kn'
        ? `${supportRes.count} ಹೊಸ ಬೆಂಬಲ ಸಂದೇಶಗಳು ಬಂದಿವೆ.`
        : `${supportRes.count} new support message(s) need attention.`,
      action_url: 'admin/dashboard.html',
      dedupe_key: `admin_support:${today}`,
    });
  }

  return insights;
}

async function buildCustomerInsights(ctx, lang, today) {
  const res = await executeTool('get_business_offers', {}, ctx);
  const offers = res.offers || [];
  if (!offers.length) return [];

  const top = offers[0];
  const shopName = top.businesses?.name || 'Local Shop';
  return [
    {
      user_id: ctx.userId,
      business_id: null,
      role: 'customer',
      category: 'customer_discovery',
      severity: 'info',
      title: lang === 'kn' ? 'ಇಂದಿನ ಸ್ಥಳೀಯ ಆಫರ್‌ಗಳು' : "Today's Local Offers",
      summary: lang === 'kn'
        ? `${offers.length} ಸಕ್ರಿಯ ಆಫರ್‌ಗಳು ಲಭ್ಯವಿವೆ — ${shopName}: ${top.title}`
        : `${offers.length} active offer(s) nearby — ${shopName}: ${top.title}`,
      action_url: 'explore.html',
      dedupe_key: `customer_offers:${today}`,
    },
  ];
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'PATCH') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Missing authentication token.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || 'https://cgxvcsjisfobbpbtjxbh.supabase.co';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_Hwea08gJQezE_IaG3laGdg__WpR-hCE';

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user) {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }

  const user = userData.user;

  if (req.method === 'PATCH') {
    const body = req.body || {};
    let q = supabase.from('ai_insights').update({ is_read: true }).eq('user_id', user.id);
    if (body.id) {
      q = q.eq('id', body.id);
    } else if (!body.markAll) {
      return res.status(400).json({ error: 'Provide id or markAll.' });
    }
    const { error } = await q;
    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ ok: true });
  }

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', user.id)
    .single();

  if (profErr || !profile) {
    return res.status(403).json({ error: 'User profile not found.' });
  }

  let businessId = null;
  let businessName = null;
  if (profile.role === 'owner') {
    const { data: biz } = await supabase
      .from('businesses')
      .select('id, name')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    businessId = biz?.id || null;
    businessName = biz?.name || null;
  }

  const lang = req.query?.lang === 'kn' ? 'kn' : 'en';
  const today = istToday();
  const ctx = { supabase, role: profile.role, userId: user.id, businessId, businessName };

  // Check if today's insights have already been evaluated for this user
  const { data: existingToday } = await supabase
    .from('ai_insights')
    .select('id')
    .eq('user_id', user.id)
    .like('dedupe_key', `%:${today}`)
    .limit(1);

  if (!existingToday || existingToday.length === 0) {
    let generated = [];
    if (profile.role === 'owner') generated = await buildOwnerInsights(ctx, lang, today);
    else if (profile.role === 'admin') generated = await buildAdminInsights(ctx, lang, today);
    else generated = await buildCustomerInsights(ctx, lang, today);

    if (generated.length > 0) {
      await supabase
        .from('ai_insights')
        .upsert(generated, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
    }
  }

  const { data: insights, error: listErr } = await supabase
    .from('ai_insights')
    .select('id, category, severity, title, summary, action_url, is_read, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(20);

  if (listErr) return res.status(400).json({ error: listErr.message });

  const unreadCount = (insights || []).filter((i) => !i.is_read).length;
  return res.status(200).json({ insights: insights || [], unreadCount });
}
