import { Type } from '@google/genai';

const WRITE_TOOLS = new Set([
  'create_product',
  'update_product',
  'create_offer',
  'record_expense',
  'approve_business',
  'reject_business',
  'update_support_message_status',
]);

export function isWriteTool(name) {
  return WRITE_TOOLS.has(name);
}

const CUSTOMER_DECLARATIONS = [
  {
    name: 'search_businesses',
    description: 'Search approved local businesses by name, locality, or category.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Search term for shop name or description' },
        locality: { type: Type.STRING, description: 'Locality or area name' },
        category: { type: Type.STRING, description: 'Category name' },
      },
    },
  },
  {
    name: 'search_products',
    description: 'Search active products and services across approved businesses.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Product name or keyword' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_business_details',
    description: 'Get full details, hours, products, and active offers for a specific approved business.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        business_id: { type: Type.STRING, description: 'UUID of the business' },
      },
      required: ['business_id'],
    },
  },
  {
    name: 'get_business_offers',
    description: 'List currently active offers across approved businesses or for a specific business.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        business_id: { type: Type.STRING, description: 'Optional business UUID' },
      },
    },
  },
  {
    name: 'find_products_in_budget',
    description: 'Find active products from approved businesses within a maximum INR budget.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        max_price: { type: Type.NUMBER, description: 'Maximum price in INR (> 0)' },
        query: { type: Type.STRING, description: 'Optional product keyword' },
        locality: { type: Type.STRING, description: 'Optional locality filter' },
      },
      required: ['max_price'],
    },
  },
  {
    name: 'get_top_rated_businesses',
    description: 'Get approved local businesses ranked by customer review ratings.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        locality: { type: Type.STRING, description: 'Optional locality filter' },
        limit: { type: Type.NUMBER, description: 'Max businesses to return (default 5)' },
      },
    },
  },
];

const OWNER_DECLARATIONS = [
  {
    name: 'get_today_sales',
    description: "Get today's completed sales, bill count, and expenses for the owner's business (Asia/Kolkata).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_sales_summary',
    description: 'Get sales, expenses, and estimated profit summary for the last N days (default 7, max 90).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Number of days to summarize (1 to 90)' },
      },
    },
  },
  {
    name: 'get_expense_summary',
    description: 'Get expense totals grouped by category for the last N days (default 30).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Number of days (1 to 90)' },
      },
    },
  },
  {
    name: 'get_low_stock_products',
    description: 'List active products that are marked out_of_stock.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_popular_products',
    description: 'Get top-selling products by quantity and revenue from completed bills.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.NUMBER, description: 'Max products to return (default 5)' },
      },
    },
  },
  {
    name: 'get_udhaar_summary',
    description: 'Get total outstanding Udhaar balance and top credit customers.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'create_product',
    description: 'Propose adding a new product to the owner catalogue. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Product name' },
        price: { type: Type.NUMBER, description: 'Price in INR (>= 0)' },
        category: { type: Type.STRING, description: 'Optional product category' },
        description: { type: Type.STRING, description: 'Optional description' },
        availability: { type: Type.STRING, description: 'available or out_of_stock' },
      },
      required: ['name', 'price'],
    },
  },
  {
    name: 'update_product',
    description: 'Propose updating an existing product price or availability. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_id: { type: Type.STRING, description: 'UUID of the product' },
        price: { type: Type.NUMBER, description: 'New price in INR' },
        availability: { type: Type.STRING, description: 'available or out_of_stock' },
      },
      required: ['product_id'],
    },
  },
  {
    name: 'create_offer',
    description: 'Propose creating a promotional offer for the owner business. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Offer title' },
        description: { type: Type.STRING, description: 'Offer details' },
        starts_on: { type: Type.STRING, description: 'Start date YYYY-MM-DD' },
        ends_on: { type: Type.STRING, description: 'End date YYYY-MM-DD' },
      },
      required: ['title', 'starts_on', 'ends_on'],
    },
  },
  {
    name: 'record_expense',
    description: 'Propose recording a business expense. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Expense title' },
        category: { type: Type.STRING, description: 'One of: rent, electricity, stock, transport, maintenance, other' },
        amount: { type: Type.NUMBER, description: 'Amount in INR (> 0)' },
        expense_date: { type: Type.STRING, description: 'Date YYYY-MM-DD (defaults to today)' },
        description: { type: Type.STRING, description: 'Optional notes' },
      },
      required: ['title', 'category', 'amount'],
    },
  },
  {
    name: 'get_sales_comparison',
    description: 'Compare current vs previous period sales, bill count, average bill value, expenses, and growth percentage for daily, weekly, or monthly periods.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: { type: Type.STRING, description: 'One of: daily, weekly, monthly (default weekly)' },
      },
    },
  },
  {
    name: 'get_payment_breakdown',
    description: 'Get paid vs udhaar (credit) breakdown with amounts, bill counts, and percentages for the last N days (default 30).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Number of days (1 to 90, default 30)' },
      },
    },
  },
  {
    name: 'get_udhaar_ageing',
    description: 'Get Udhaar credit ageing analysis (0-7, 8-30, 31-60, 60+ days) using actual unpaid credit-entry dates, plus credit added vs collected.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Period in days for added vs collected comparison (default 30)' },
      },
    },
  },
  {
    name: 'get_product_intelligence',
    description: 'Get top-selling, low-selling, zero-sales, and out-of-stock products for the last N days (default 30).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Number of days (1 to 90, default 30)' },
        limit: { type: Type.NUMBER, description: 'Max products per list (default 5)' },
      },
    },
  },
  {
    name: 'get_business_intelligence_report',
    description: 'Generate a comprehensive business intelligence report combining sales comparison, paid vs udhaar breakdown, product intelligence, and Udhaar ageing.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: { type: Type.STRING, description: 'One of: daily, weekly, monthly (default weekly)' },
      },
    },
  },
  {
    name: 'get_inventory_valuation_and_reorder',
    description: 'Get total inventory valuation (cost basis), low-stock/out-of-stock products, and reorder suggestions based on recent sales velocity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Sales lookback days for demand estimate (default 30)' },
      },
    },
  },
  {
    name: 'get_supplier_purchase_intelligence',
    description: 'Get supplier-wise purchase totals, amounts paid, outstanding balances, and purchase counts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Lookback days (default 30, max 90)' },
      },
    },
  },
  {
    name: 'get_expiry_and_loss_intelligence',
    description: 'Get expiring-soon (30 days) and expired product batches, plus damaged/expired stock losses.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Loss lookback days (default 30)' },
      },
    },
  },
];

const ADMIN_DECLARATIONS = [
  {
    name: 'get_platform_summary',
    description: 'Get platform-wide user, business, application, and review counts.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_pending_applications',
    description: 'List pending business applications awaiting admin review.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_recent_reports',
    description: 'List recent customer reviews for moderation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.NUMBER, description: 'Max reviews to return (default 10)' },
      },
    },
  },
  {
    name: 'approve_business',
    description: 'Propose approving a pending business application. Requires admin confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        business_id: { type: Type.STRING, description: 'UUID of the business' },
      },
      required: ['business_id'],
    },
  },
  {
    name: 'reject_business',
    description: 'Propose rejecting a pending business application with a reason. Requires admin confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        business_id: { type: Type.STRING, description: 'UUID of the business' },
        reason: { type: Type.STRING, description: 'Rejection reason' },
      },
      required: ['business_id', 'reason'],
    },
  },
  {
    name: 'get_support_messages_summary',
    description: 'List Contact & Support messages and counts by status (new, in_progress, resolved).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: { type: Type.STRING, description: 'Optional filter: new, in_progress, or resolved' },
        limit: { type: Type.NUMBER, description: 'Max messages to return (default 10)' },
      },
    },
  },
  {
    name: 'update_support_message_status',
    description: 'Propose updating a support message status (in_progress or resolved). Requires admin confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        message_id: { type: Type.STRING, description: 'UUID of the support message' },
        status: { type: Type.STRING, description: 'New status: in_progress or resolved' },
      },
      required: ['message_id', 'status'],
    },
  },
];

export function getToolsForRole(role) {
  if (role === 'owner') return OWNER_DECLARATIONS;
  if (role === 'admin') return ADMIN_DECLARATIONS;
  return CUSTOMER_DECLARATIONS;
}

function istToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function istDateDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function summarizeWriteAction(tool, args) {
  switch (tool) {
    case 'create_product':
      return `Add product "${args.name}" at ₹${Number(args.price || 0).toFixed(2)}`;
    case 'update_product':
      return `Update product ${args.product_id}`;
    case 'create_offer':
      return `Create offer "${args.title}" (${args.starts_on} to ${args.ends_on})`;
    case 'record_expense':
      return `Record ${args.category} expense "${args.title}" of ₹${Number(args.amount || 0).toFixed(2)}`;
    case 'approve_business':
      return `Approve business application ${args.business_id}`;
    case 'reject_business':
      return `Reject business application ${args.business_id}: ${args.reason}`;
    case 'update_support_message_status':
      return `Mark support message ${args.message_id} as "${args.status}"`;
    default:
      return `Execute ${tool}`;
  }
}

export async function executeTool(tool, args = {}, ctx) {
  const { supabase, role, businessId } = ctx;
  const allowed = new Set(getToolsForRole(role).map((t) => t.name));
  if (!allowed.has(tool)) {
    return { error: `Tool "${tool}" is not permitted for role "${role}".` };
  }

  // CUSTOMER TOOLS
  if (tool === 'search_businesses') {
    const { data, error } = await supabase
      .from('businesses')
      .select('id, name, description, locality, address, phone, whatsapp_number, categories(name)')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(40);
    if (error) return { error: error.message };
    const q = (args.query || '').trim().toLowerCase();
    const loc = (args.locality || '').trim().toLowerCase();
    const cat = (args.category || '').trim().toLowerCase();
    const filtered = (data || []).filter((b) => {
      if (loc && !(b.locality || '').toLowerCase().includes(loc)) return false;
      if (cat && !(b.categories?.name || '').toLowerCase().includes(cat)) return false;
      if (q && !`${b.name} ${b.description || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return { businesses: filtered.slice(0, 10) };
  }

  if (tool === 'search_products') {
    const q = String(args.query || '').trim();
    if (!q) return { error: 'query is required' };
    const { data, error } = await supabase
      .from('products')
      .select('id, name, price, category, availability, business_id, businesses!inner(id, name, locality, status)')
      .eq('is_active', true)
      .eq('businesses.status', 'approved')
      .ilike('name', `%${q}%`)
      .limit(15);
    if (error) return { error: error.message };
    return { products: data || [] };
  }

  if (tool === 'get_business_details') {
    const { data, error } = await supabase
      .from('businesses')
      .select('id, name, description, locality, address, phone, whatsapp_number, categories(name), products(id, name, price, availability, is_active), offers(title, description, starts_on, ends_on)')
      .eq('id', args.business_id)
      .eq('status', 'approved')
      .maybeSingle();
    if (error) return { error: error.message };
    if (!data) return { error: 'Business not found or not approved.' };
    return { business: data };
  }

  if (tool === 'get_business_offers') {
    const today = istToday();
    let query = supabase
      .from('offers')
      .select('id, title, description, starts_on, ends_on, business_id, businesses!inner(name, locality, status)')
      .eq('businesses.status', 'approved')
      .lte('starts_on', today)
      .gte('ends_on', today)
      .limit(15);
    if (args.business_id) query = query.eq('business_id', args.business_id);
    const { data, error } = await query;
    if (error) return { error: error.message };
    return { offers: data || [] };
  }

  // OWNER TOOLS (strictly scoped to server-derived businessId)
  if (role === 'owner') {
    if (!businessId) return { error: 'No registered business found for your account.' };

    if (tool === 'get_today_sales') {
      const today = istToday();
      const [billsRes, expRes] = await Promise.all([
        supabase
          .from('bills')
          .select('id, bill_number, total_amount, payment_type, status, created_at')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('expenses')
          .select('amount, expense_date')
          .eq('business_id', businessId)
          .eq('expense_date', today),
      ]);
      if (billsRes.error) return { error: billsRes.error.message };
      const todayBills = (billsRes.data || []).filter((b) => {
        const d = new Date(b.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        return d === today && b.status === 'completed';
      });
      const totalSales = todayBills.reduce((s, b) => s + Number(b.total_amount || 0), 0);
      const totalExpenses = (expRes.data || []).reduce((s, e) => s + Number(e.amount || 0), 0);
      return {
        date: today,
        bill_count: todayBills.length,
        total_sales: totalSales,
        total_expenses: totalExpenses,
        estimated_net: totalSales - totalExpenses,
      };
    }

    if (tool === 'get_sales_summary') {
      const days = Math.min(90, Math.max(1, Number(args.days || 7)));
      const fromDate = istDateDaysAgo(days - 1);
      const [billsRes, expRes] = await Promise.all([
        supabase
          .from('bills')
          .select('total_amount, payment_type, status, created_at')
          .eq('business_id', businessId)
          .eq('status', 'completed')
          .limit(500),
        supabase
          .from('expenses')
          .select('amount, expense_date')
          .eq('business_id', businessId)
          .gte('expense_date', fromDate),
      ]);
      if (billsRes.error) return { error: billsRes.error.message };
      const bills = (billsRes.data || []).filter((b) => {
        const d = new Date(b.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        return d >= fromDate;
      });
      const totalSales = bills.reduce((s, b) => s + Number(b.total_amount || 0), 0);
      const totalExpenses = (expRes.data || []).reduce((s, e) => s + Number(e.amount || 0), 0);
      return {
        days,
        from_date: fromDate,
        completed_bills: bills.length,
        total_sales: totalSales,
        total_expenses: totalExpenses,
        estimated_profit: totalSales - totalExpenses,
      };
    }

    if (tool === 'get_expense_summary') {
      const days = Math.min(90, Math.max(1, Number(args.days || 30)));
      const fromDate = istDateDaysAgo(days - 1);
      const { data, error } = await supabase
        .from('expenses')
        .select('category, amount')
        .eq('business_id', businessId)
        .gte('expense_date', fromDate);
      if (error) return { error: error.message };
      const byCategory = {};
      let total = 0;
      for (const e of data || []) {
        const amt = Number(e.amount || 0);
        total += amt;
        byCategory[e.category] = (byCategory[e.category] || 0) + amt;
      }
      return { days, total_expenses: total, by_category: byCategory };
    }

    if (tool === 'get_low_stock_products') {
      const [prodRes, invRes] = await Promise.all([
        supabase
          .from('products')
          .select('id, name, category, price, availability')
          .eq('business_id', businessId)
          .eq('is_active', true),
        supabase
          .from('product_inventory')
          .select('product_id, track_inventory, stock_quantity, low_stock_threshold')
          .eq('business_id', businessId)
          .eq('track_inventory', true),
      ]);
      if (prodRes.error) return { error: prodRes.error.message };

      const invMap = new Map((invRes.data || []).map((r) => [r.product_id, r]));
      const lowStock = [];
      const outOfStock = [];

      for (const p of prodRes.data || []) {
        const inv = invMap.get(p.id);
        if (inv) {
          const qty = Number(inv.stock_quantity || 0);
          const thr = Number(inv.low_stock_threshold ?? 5);
          if (qty <= 0) outOfStock.push({ ...p, stock_quantity: qty });
          else if (qty <= thr) lowStock.push({ ...p, stock_quantity: qty, low_stock_threshold: thr });
        } else if (p.availability !== 'available') {
          outOfStock.push(p);
        }
      }
      return { low_stock_products: lowStock, out_of_stock_products: outOfStock };
    }

    if (tool === 'get_popular_products') {
      const limit = Math.min(20, Math.max(1, Number(args.limit || 5)));
      const { data, error } = await supabase
        .from('bill_items')
        .select('product_name, quantity, line_total, bills!inner(business_id, status)')
        .eq('bills.business_id', businessId)
        .eq('bills.status', 'completed')
        .limit(500);
      if (error) return { error: error.message };
      const map = new Map();
      for (const item of data || []) {
        const prev = map.get(item.product_name) || { name: item.product_name, qty: 0, revenue: 0 };
        prev.qty += Number(item.quantity || 0);
        prev.revenue += Number(item.line_total || 0);
        map.set(item.product_name, prev);
      }
      const top = [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, limit);
      return { top_products: top };
    }

    if (tool === 'get_udhaar_summary') {
      const { data, error } = await supabase
        .from('credit_customers')
        .select('id, customer_name, phone, balance')
        .eq('business_id', businessId)
        .gt('balance', 0)
        .order('balance', { ascending: false });
      if (error) return { error: error.message };
      const total = (data || []).reduce((s, c) => s + Number(c.balance || 0), 0);
      return { total_outstanding: total, customers_count: (data || []).length, top_customers: (data || []).slice(0, 10) };
    }

    if (tool === 'create_product') {
      const price = Number(args.price);
      if (!args.name || Number.isNaN(price) || price < 0) return { error: 'Valid name and price >= 0 required.' };
      const availability = args.availability === 'out_of_stock' ? 'out_of_stock' : 'available';
      const { data, error } = await supabase
        .from('products')
        .insert({
          business_id: businessId,
          name: String(args.name).trim(),
          price,
          category: args.category ? String(args.category).trim() : null,
          description: args.description ? String(args.description).trim() : null,
          availability,
          is_active: true,
        })
        .select('id, name, price, availability')
        .single();
      if (error) return { error: error.message };
      return { created_product: data };
    }

    if (tool === 'update_product') {
      const updates = {};
      if (args.price !== undefined) {
        const p = Number(args.price);
        if (Number.isNaN(p) || p < 0) return { error: 'Invalid price.' };
        updates.price = p;
      }
      if (args.availability === 'available' || args.availability === 'out_of_stock') {
        updates.availability = args.availability;
      }
      if (!Object.keys(updates).length) return { error: 'No valid fields to update.' };
      const { data, error } = await supabase
        .from('products')
        .update(updates)
        .eq('id', args.product_id)
        .eq('business_id', businessId)
        .select('id, name, price, availability')
        .single();
      if (error) return { error: error.message };
      return { updated_product: data };
    }

    if (tool === 'create_offer') {
      if (!args.title || !args.starts_on || !args.ends_on) return { error: 'title, starts_on, ends_on are required.' };
      const { data, error } = await supabase
        .from('offers')
        .insert({
          business_id: businessId,
          title: String(args.title).trim(),
          description: args.description ? String(args.description).trim() : null,
          starts_on: args.starts_on,
          ends_on: args.ends_on,
        })
        .select('id, title, starts_on, ends_on')
        .single();
      if (error) return { error: error.message };
      return { created_offer: data };
    }

    if (tool === 'record_expense') {
      const validCats = ['rent', 'electricity', 'stock', 'transport', 'maintenance', 'other'];
      const amt = Number(args.amount);
      if (!args.title || !validCats.includes(args.category) || Number.isNaN(amt) || amt <= 0) {
        return { error: 'Valid title, category, and amount > 0 required.' };
      }
      const { data, error } = await supabase
        .from('expenses')
        .insert({
          business_id: businessId,
          title: String(args.title).trim(),
          category: args.category,
          amount: amt,
          expense_date: args.expense_date || istToday(),
          description: args.description ? String(args.description).trim() : null,
        })
        .select('id, title, category, amount, expense_date')
        .single();
      if (error) return { error: error.message };
      return { recorded_expense: data };
    }
  }

  // ADMIN TOOLS
  if (role === 'admin') {
    if (tool === 'get_platform_summary') {
      const [profilesRes, bizRes] = await Promise.all([
        supabase.from('profiles').select('role'),
        supabase.from('businesses').select('status'),
      ]);
      if (profilesRes.error) return { error: profilesRes.error.message };
      if (bizRes.error) return { error: bizRes.error.message };
      const users = profilesRes.data || [];
      const businesses = bizRes.data || [];
      return {
        total_users: users.length,
        customers: users.filter((u) => u.role === 'customer').length,
        owners: users.filter((u) => u.role === 'owner').length,
        total_businesses: businesses.length,
        pending: businesses.filter((b) => b.status === 'pending').length,
        approved: businesses.filter((b) => b.status === 'approved').length,
        rejected: businesses.filter((b) => b.status === 'rejected').length,
      };
    }

    if (tool === 'get_pending_applications') {
      const { data, error } = await supabase
        .from('businesses')
        .select('id, name, owner_name, locality, phone, created_at, categories(name)')
        .eq('status', 'pending')
        .order('created_at', { ascending: true });
      if (error) return { error: error.message };
      return { pending_applications: data || [] };
    }

    if (tool === 'get_recent_reports') {
      const limit = Math.min(30, Math.max(1, Number(args.limit || 10)));
      const { data, error } = await supabase
        .from('reviews')
        .select('id, reviewer_name, rating, comment, is_hidden, created_at, businesses(name)')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return { error: error.message };
      return { reviews: data || [] };
    }

    if (tool === 'approve_business') {
      const { data, error } = await supabase
        .from('businesses')
        .update({ status: 'approved', rejection_reason: null })
        .eq('id', args.business_id)
        .select('id, name, status')
        .single();
      if (error) return { error: error.message };
      return { approved_business: data };
    }

    if (tool === 'reject_business') {
      if (!args.reason || !String(args.reason).trim()) return { error: 'Rejection reason is required.' };
      const { data, error } = await supabase
        .from('businesses')
        .update({ status: 'rejected', rejection_reason: String(args.reason).trim() })
        .eq('id', args.business_id)
        .select('id, name, status, rejection_reason')
        .single();
      if (error) return { error: error.message };
      return { rejected_business: data };
    }
  }

  if (tool === 'get_sales_comparison') {
    const period = ['daily', 'weekly', 'monthly'].includes(args.period) ? args.period : 'weekly';
    const days = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
    const currStart = istDateDaysAgo(days - 1);
    const prevStart = istDateDaysAgo(days * 2 - 1);

    const [billsRes, expRes] = await Promise.all([
      supabase
        .from('bills')
        .select('total_amount, status, created_at')
        .eq('business_id', businessId)
        .eq('status', 'completed')
        .gte('created_at', `${prevStart}T00:00:00+05:30`),
      supabase
        .from('expenses')
        .select('amount, expense_date')
        .eq('business_id', businessId)
        .gte('expense_date', prevStart),
    ]);
    if (billsRes.error) return { error: billsRes.error.message };
    if (expRes.error) return { error: expRes.error.message };

    const currBills = [];
    const prevBills = [];
    for (const b of billsRes.data || []) {
      const d = new Date(b.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (d >= currStart) currBills.push({ ...b, ist_date: d });
      else prevBills.push(b);
    }

    const currSales = currBills.reduce((s, b) => s + Number(b.total_amount), 0);
    const prevSales = prevBills.reduce((s, b) => s + Number(b.total_amount), 0);
    const currExp = (expRes.data || []).filter((e) => e.expense_date >= currStart).reduce((s, e) => s + Number(e.amount), 0);
    const prevExp = (expRes.data || []).filter((e) => e.expense_date < currStart).reduce((s, e) => s + Number(e.amount), 0);

    const growthPct = prevSales > 0 ? Number((((currSales - prevSales) / prevSales) * 100).toFixed(1)) : null;
    const dailyMap = new Map();
    for (const b of currBills) {
      const cur = dailyMap.get(b.ist_date) || { date: b.ist_date, sales: 0, bills: 0 };
      cur.sales += Number(b.total_amount);
      cur.bills += 1;
      dailyMap.set(b.ist_date, cur);
    }

    return {
      period,
      days,
      current: {
        start_date: currStart,
        total_sales: currSales,
        bill_count: currBills.length,
        avg_bill_value: currBills.length ? Number((currSales / currBills.length).toFixed(2)) : 0,
        total_expenses: currExp,
        estimated_profit: currSales - currExp,
      },
      previous: {
        start_date: prevStart,
        total_sales: prevSales,
        bill_count: prevBills.length,
        avg_bill_value: prevBills.length ? Number((prevSales / prevBills.length).toFixed(2)) : 0,
        total_expenses: prevExp,
        estimated_profit: prevSales - prevExp,
      },
      revenue_growth_pct: growthPct,
      daily_trend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  if (tool === 'get_payment_breakdown') {
    const days = Math.min(Math.max(Number(args.days) || 30, 1), 90);
    const fromDate = istDateDaysAgo(days - 1);
    const { data, error } = await supabase
      .from('bills')
      .select('payment_type, total_amount')
      .eq('business_id', businessId)
      .eq('status', 'completed')
      .gte('created_at', `${fromDate}T00:00:00+05:30`);
    if (error) return { error: error.message };

    let paidAmt = 0;
    let paidCount = 0;
    let udhaarAmt = 0;
    let udhaarCount = 0;
    for (const b of data || []) {
      const amt = Number(b.total_amount);
      if (b.payment_type === 'udhaar') {
        udhaarAmt += amt;
        udhaarCount += 1;
      } else {
        paidAmt += amt;
        paidCount += 1;
      }
    }
    const total = paidAmt + udhaarAmt;
    return {
      days,
      note: 'Breakdown by bills.payment_type (paid vs udhaar credit).',
      total_sales: total,
      total_bills: paidCount + udhaarCount,
      paid: {
        amount: paidAmt,
        bill_count: paidCount,
        percentage: total > 0 ? Number(((paidAmt / total) * 100).toFixed(1)) : 0,
      },
      udhaar: {
        amount: udhaarAmt,
        bill_count: udhaarCount,
        percentage: total > 0 ? Number(((udhaarAmt / total) * 100).toFixed(1)) : 0,
      },
    };
  }

  if (tool === 'get_udhaar_ageing') {
    const days = Math.min(Math.max(Number(args.days) || 30, 1), 90);
    const fromDate = istDateDaysAgo(days - 1);
    const { data: customers, error } = await supabase
      .from('credit_customers')
      .select('id, name, phone, credit_entries(type, amount, created_at, bills(status))')
      .eq('business_id', businessId);
    if (error) return { error: error.message };

    const nowMs = Date.now();
    const buckets = { '0-7': 0, '8-30': 0, '31-60': 0, '60+': 0 };
    let totalOutstanding = 0;
    let periodCreditAdded = 0;
    let periodCollected = 0;
    const customerList = [];

    for (const c of customers || []) {
      const valid = (c.credit_entries || [])
        .filter((e) => !e.bills || e.bills.status !== 'cancelled')
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

      const credits = [];
      let totalPayments = 0;
      for (const e of valid) {
        const amt = Number(e.amount);
        const inPeriod = new Date(e.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) >= fromDate;
        if (e.type === 'credit') {
          credits.push({ remaining: amt, created_at: e.created_at });
          if (inPeriod) periodCreditAdded += amt;
        } else if (e.type === 'payment') {
          totalPayments += amt;
          if (inPeriod) periodCollected += amt;
        }
      }

      // FIFO allocate payments to oldest credit entries
      let payLeft = totalPayments;
      const custBuckets = { '0-7': 0, '8-30': 0, '31-60': 0, '60+': 0 };
      let custBalance = 0;
      for (const cr of credits) {
        if (payLeft > 0) {
          const applied = Math.min(cr.remaining, payLeft);
          cr.remaining -= applied;
          payLeft -= applied;
        }
        if (cr.remaining > 0) {
          const ageDays = Math.floor((nowMs - new Date(cr.created_at).getTime()) / 86_400_000);
          const bucket = ageDays <= 7 ? '0-7' : ageDays <= 30 ? '8-30' : ageDays <= 60 ? '31-60' : '60+';
          buckets[bucket] += cr.remaining;
          custBuckets[bucket] += cr.remaining;
          custBalance += cr.remaining;
        }
      }

      if (custBalance > 0) {
        totalOutstanding += custBalance;
        customerList.push({
          name: c.name,
          phone: c.phone,
          balance: Number(custBalance.toFixed(2)),
          ageing: custBuckets,
          overdue_30_plus: Number((custBuckets['31-60'] + custBuckets['60+']).toFixed(2)),
        });
      }
    }

    customerList.sort((a, b) => b.balance - a.balance);
    return {
      period_days: days,
      total_outstanding: Number(totalOutstanding.toFixed(2)),
      period_credit_added: Number(periodCreditAdded.toFixed(2)),
      period_collected: Number(periodCollected.toFixed(2)),
      ageing_buckets: {
        days_0_7: Number(buckets['0-7'].toFixed(2)),
        days_8_30: Number(buckets['8-30'].toFixed(2)),
        days_31_60: Number(buckets['31-60'].toFixed(2)),
        days_60_plus: Number(buckets['60+'].toFixed(2)),
      },
      customers_with_balance: customerList.slice(0, 15),
    };
  }

  if (tool === 'get_product_intelligence') {
    const days = Math.min(Math.max(Number(args.days) || 30, 1), 90);
    const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 20);
    const fromDate = istDateDaysAgo(days - 1);

    const [prodRes, itemsRes] = await Promise.all([
      supabase
        .from('products')
        .select('id, name, price, category, availability, is_active')
        .eq('business_id', businessId)
        .eq('is_active', true),
      supabase
        .from('bill_items')
        .select('product_id, item_name, quantity, line_total, bills!inner(business_id, status, created_at)')
        .eq('bills.business_id', businessId)
        .eq('bills.status', 'completed')
        .gte('bills.created_at', `${fromDate}T00:00:00+05:30`),
    ]);
    if (prodRes.error) return { error: prodRes.error.message };
    if (itemsRes.error) return { error: itemsRes.error.message };

    const salesByProdId = new Map();
    for (const item of itemsRes.data || []) {
      if (!item.product_id) continue;
      const cur = salesByProdId.get(item.product_id) || { quantity: 0, revenue: 0 };
      cur.quantity += Number(item.quantity);
      cur.revenue += Number(item.line_total);
      salesByProdId.set(item.product_id, cur);
    }

    const withSales = [];
    const zeroSales = [];
    const outOfStock = [];
    for (const p of prodRes.data || []) {
      if (p.availability === 'out_of_stock') {
        outOfStock.push({ name: p.name, category: p.category, price: Number(p.price) });
      }
      const s = salesByProdId.get(p.id);
      if (!s || s.quantity === 0) {
        zeroSales.push({ name: p.name, category: p.category, price: Number(p.price), availability: p.availability });
      } else {
        withSales.push({ name: p.name, category: p.category, quantity_sold: s.quantity, revenue: Number(s.revenue.toFixed(2)) });
      }
    }

    withSales.sort((a, b) => b.revenue - a.revenue);
    const lowSelling = [...withSales].sort((a, b) => a.quantity_sold - b.quantity_sold).slice(0, limit);

    return {
      days,
      total_active_products: (prodRes.data || []).length,
      top_selling_products: withSales.slice(0, limit),
      low_selling_products: lowSelling,
      zero_sales_products: zeroSales.slice(0, limit),
      out_of_stock_products: outOfStock,
    };
  }

  if (tool === 'get_business_intelligence_report') {
    const period = ['daily', 'weekly', 'monthly'].includes(args.period) ? args.period : 'weekly';
    const days = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
    const [salesComparison, paymentBreakdown, udhaarAgeing, productIntelligence] = await Promise.all([
      executeTool('get_sales_comparison', { period }, ctx),
      executeTool('get_payment_breakdown', { days }, ctx),
      executeTool('get_udhaar_ageing', { days }, ctx),
      executeTool('get_product_intelligence', { days, limit: 5 }, ctx),
    ]);
    return {
      period,
      sales_comparison: salesComparison,
      payment_breakdown: paymentBreakdown,
      udhaar_ageing: udhaarAgeing,
      product_intelligence: productIntelligence,
    };
  }

  if (tool === 'find_products_in_budget') {
    const maxPrice = Number(args.max_price);
    if (Number.isNaN(maxPrice) || maxPrice <= 0) return { error: 'Valid max_price > 0 is required.' };
    const q = String(args.query || '').trim().toLowerCase();
    const loc = String(args.locality || '').trim().toLowerCase();
    const { data, error } = await supabase
      .from('products')
      .select('id, name, price, category, availability, businesses!inner(id, name, locality, status)')
      .eq('is_active', true)
      .eq('businesses.status', 'approved')
      .lte('price', maxPrice)
      .order('price', { ascending: true })
      .limit(40);
    if (error) return { error: error.message };
    const filtered = (data || []).filter((p) => {
      if (q && !`${p.name} ${p.category || ''}`.toLowerCase().includes(q)) return false;
      if (loc && !(p.businesses?.locality || '').toLowerCase().includes(loc)) return false;
      return true;
    });
    return { max_price: maxPrice, products: filtered.slice(0, 15) };
  }

  if (tool === 'get_top_rated_businesses') {
    const loc = String(args.locality || '').trim().toLowerCase();
    const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 15);
    const { data, error } = await supabase
      .from('businesses')
      .select('id, name, locality, categories(name), reviews(rating, is_hidden)')
      .eq('status', 'approved')
      .limit(50);
    if (error) return { error: error.message };
    const ranked = (data || [])
      .filter((b) => !loc || (b.locality || '').toLowerCase().includes(loc))
      .map((b) => {
        const visible = (b.reviews || []).filter((r) => !r.is_hidden);
        const avg = visible.length ? Number((visible.reduce((s, r) => s + r.rating, 0) / visible.length).toFixed(2)) : 0;
        return { id: b.id, name: b.name, locality: b.locality, category: b.categories?.name || null, avg_rating: avg, review_count: visible.length };
      })
      .sort((a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count)
      .slice(0, limit);
    return { businesses: ranked };
  }

  if (tool === 'get_support_messages_summary') {
    const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 25);
    const statusFilter = ['new', 'in_progress', 'resolved'].includes(args.status) ? args.status : null;
    const { data: allRows, error: countErr } = await supabase.from('support_messages').select('status');
    if (countErr) return { error: countErr.message };
    const counts = { new: 0, in_progress: 0, resolved: 0 };
    for (const r of allRows || []) {
      if (counts[r.status] !== undefined) counts[r.status] += 1;
    }
    let q = supabase
      .from('support_messages')
      .select('id, name, email, topic, message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (statusFilter) q = q.eq('status', statusFilter);
    const { data, error } = await q;
    if (error) return { error: error.message };
    return { counts, messages: data || [] };
  }

  if (tool === 'update_support_message_status') {
    const status = args.status;
    if (!['in_progress', 'resolved'].includes(status)) {
      return { error: 'Status must be in_progress or resolved.' };
    }
    const { data, error } = await supabase
      .from('support_messages')
      .update({ status })
      .eq('id', args.message_id)
      .select('id, topic, status')
      .single();
    if (error) return { error: error.message };
    return { updated: data };
  }

  if (tool === 'get_inventory_valuation_and_reorder') {
    const days = Math.min(Math.max(Number(args.days) || 30, 1), 90);
    const fromDate = istDateDaysAgo(days - 1);
    const [invRes, itemsRes] = await Promise.all([
      supabase
        .from('product_inventory')
        .select('product_id, track_inventory, stock_quantity, low_stock_threshold, cost_price, products(name, price)')
        .eq('business_id', businessId)
        .eq('track_inventory', true),
      supabase
        .from('bill_items')
        .select('product_id, quantity, bills!inner(business_id, status, created_at)')
        .eq('bills.business_id', businessId)
        .eq('bills.status', 'completed')
        .gte('bills.created_at', `${fromDate}T00:00:00+05:30`),
    ]);
    if (invRes.error) return { error: invRes.error.message };

    const soldMap = new Map();
    for (const it of itemsRes.data || []) {
      if (!it.product_id) continue;
      soldMap.set(it.product_id, (soldMap.get(it.product_id) || 0) + Number(it.quantity || 0));
    }

    let totalValuation = 0;
    let missingCostCount = 0;
    const reorderList = [];
    for (const r of invRes.data || []) {
      const qty = Number(r.stock_quantity || 0);
      const thr = Number(r.low_stock_threshold ?? 5);
      if (r.cost_price !== null && r.cost_price !== undefined) {
        totalValuation += qty * Number(r.cost_price);
      } else {
        missingCostCount += 1;
      }
      if (qty <= thr) {
        const sold = soldMap.get(r.product_id) || 0;
        const dailyAvg = sold / days;
        const suggested = Math.max(Math.ceil(thr * 2 - qty), Math.ceil(dailyAvg * 14));
        reorderList.push({
          name: r.products?.name || 'Product',
          current_stock: qty,
          low_stock_threshold: thr,
          sold_last_n_days: sold,
          suggested_reorder_qty: Math.max(1, suggested),
        });
      }
    }

    return {
      lookback_days: days,
      tracked_products: (invRes.data || []).length,
      total_stock_valuation: Number(totalValuation.toFixed(2)),
      products_missing_cost_price: missingCostCount,
      reorder_recommendations: reorderList.slice(0, 15),
      assumption: `Suggested reorder quantity targets 14 days of demand at ${days}-day average velocity or 2x low-stock threshold.`,
    };
  }

  if (tool === 'get_supplier_purchase_intelligence') {
    const days = Math.min(Math.max(Number(args.days) || 30, 1), 90);
    const fromDate = istDateDaysAgo(days - 1);
    const { data, error } = await supabase
      .from('purchases')
      .select('id, supplier_id, total_amount, amount_paid, status, purchase_date, suppliers(name)')
      .eq('business_id', businessId)
      .neq('status', 'cancelled')
      .gte('purchase_date', fromDate);
    if (error) return { error: error.message };

    const bySup = new Map();
    let totalPurchases = 0;
    let totalPaid = 0;
    for (const p of data || []) {
      const tot = Number(p.total_amount || 0);
      const paid = Number(p.amount_paid || 0);
      totalPurchases += tot;
      totalPaid += paid;
      const cur = bySup.get(p.supplier_id) || {
        supplier_name: p.suppliers?.name || 'Supplier',
        purchase_count: 0,
        total_amount: 0,
        amount_paid: 0,
        outstanding: 0,
      };
      cur.purchase_count += 1;
      cur.total_amount += tot;
      cur.amount_paid += paid;
      cur.outstanding = Number((cur.total_amount - cur.amount_paid).toFixed(2));
      bySup.set(p.supplier_id, cur);
    }

    return {
      days,
      total_purchase_value: Number(totalPurchases.toFixed(2)),
      total_paid: Number(totalPaid.toFixed(2)),
      total_outstanding: Number(Math.max(0, totalPurchases - totalPaid).toFixed(2)),
      suppliers: Array.from(bySup.values()).sort((a, b) => b.outstanding - a.outstanding),
    };
  }

  if (tool === 'get_expiry_and_loss_intelligence') {
    const days = Math.min(Math.max(Number(args.days) || 30, 1), 90);
    const fromDate = istDateDaysAgo(days - 1);
    const today = istToday();
    const in30 = new Date(Date.now() + 30 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const [batchRes, lossRes] = await Promise.all([
      supabase
        .from('product_batches')
        .select('batch_number, remaining_quantity, expiry_date, products(name)')
        .eq('business_id', businessId)
        .gt('remaining_quantity', 0)
        .not('expiry_date', 'is', null)
        .lte('expiry_date', in30)
        .order('expiry_date', { ascending: true }),
      supabase
        .from('inventory_movements')
        .select('movement_type, quantity_delta, note, created_at, products(name)')
        .eq('business_id', businessId)
        .in('movement_type', ['damage', 'expiry'])
        .gte('created_at', `${fromDate}T00:00:00+05:30`)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);
    if (batchRes.error) return { error: batchRes.error.message };

    const expired = [];
    const expiringSoon = [];
    for (const b of batchRes.data || []) {
      const item = { product: b.products?.name || '', batch: b.batch_number, remaining: b.remaining_quantity, expiry_date: b.expiry_date };
      if (b.expiry_date < today) expired.push(item);
      else expiringSoon.push(item);
    }

    return {
      expired_batches: expired,
      expiring_within_30_days: expiringSoon,
      recent_losses: lossRes.data || [],
    };
  }

  return { error: 'Unhandled tool.' };
}
