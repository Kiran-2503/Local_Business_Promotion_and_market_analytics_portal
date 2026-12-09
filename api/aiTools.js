import { Type } from '@google/genai';

const WRITE_TOOLS = new Set([
  'create_product',
  'update_product',
  'create_offer',
  'record_expense',
  'approve_business',
  'reject_business',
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
      const { data, error } = await supabase
        .from('products')
        .select('id, name, category, price, availability')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .neq('availability', 'available');
      if (error) return { error: error.message };
      return { out_of_stock_products: data || [] };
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

  return { error: 'Unhandled tool.' };
}
