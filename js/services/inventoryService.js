import { supabase } from '../config/supabase.js';

export async function getBusinessInventory(businessId) {
  if (!businessId) return { map: new Map(), list: [], error: null };
  const { data, error } = await supabase
    .from('product_inventory')
    .select('product_id, business_id, track_inventory, stock_quantity, low_stock_threshold, cost_price, updated_at')
    .eq('business_id', businessId);

  const list = data || [];
  const map = new Map(list.map((r) => [r.product_id, r]));
  return { map, list, error: error || null };
}

export function getInventoryStatus(inv, fallbackAvailability = 'available') {
  if (!inv || !inv.track_inventory) {
    return fallbackAvailability === 'out_of_stock' ? 'not_tracked_oos' : 'not_tracked';
  }
  const qty = Number(inv.stock_quantity || 0);
  const thr = Number(inv.low_stock_threshold ?? 5);
  if (qty <= 0) return 'out_of_stock';
  if (qty <= thr) return 'low_stock';
  return 'in_stock';
}

export async function upsertInventorySettings({
  productId,
  businessId,
  trackInventory,
  stockQuantity,
  lowStockThreshold,
  costPrice,
}) {
  const qty = Math.max(0, Number(stockQuantity || 0));
  const thr = Math.max(0, Number(lowStockThreshold ?? 5));
  const cost = costPrice === '' || costPrice === null || costPrice === undefined
    ? null
    : Math.max(0, Number(costPrice));

  const { data, error } = await supabase
    .from('product_inventory')
    .upsert(
      {
        product_id: productId,
        business_id: businessId,
        track_inventory: Boolean(trackInventory),
        stock_quantity: qty,
        low_stock_threshold: thr,
        cost_price: cost,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'product_id' }
    )
    .select()
    .single();

  if (error) return { data: null, error };

  if (trackInventory) {
    await supabase
      .from('products')
      .update({ availability: qty <= 0 ? 'out_of_stock' : 'available' })
      .eq('id', productId)
      .eq('business_id', businessId);
  }

  return { data, error: null };
}

export async function adjustInventory({ businessId, productId, delta, note }) {
  const { data, error } = await supabase.rpc('adjust_product_inventory', {
    p_business_id: businessId,
    p_product_id: productId,
    p_delta: Number(delta),
    p_note: String(note || '').trim(),
  });
  return { data, error: error || null };
}

export async function getProductMovements(businessId, productId, limit = 25) {
  const { data, error } = await supabase
    .from('inventory_movements')
    .select('id, movement_type, quantity_delta, reference_id, note, created_at')
    .eq('business_id', businessId)
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return { data: data || [], error: error || null };
}

export async function getProductBatches(businessId) {
  const { data, error } = await supabase
    .from('product_batches')
    .select('*, products(name)')
    .eq('business_id', businessId)
    .order('expiry_date', { ascending: true, nullsFirst: false });
  return { data: data || [], error: error || null };
}

export async function createProductBatch({
  businessId,
  productId,
  batchNumber,
  quantity,
  purchaseDate,
  mfgDate,
  expiryDate,
  unitCost,
}) {
  const { data, error } = await supabase
    .from('product_batches')
    .insert({
      business_id: businessId,
      product_id: productId,
      batch_number: String(batchNumber || '').trim(),
      quantity: Number(quantity),
      remaining_quantity: Number(quantity),
      purchase_date: purchaseDate,
      mfg_date: mfgDate || null,
      expiry_date: expiryDate || null,
      unit_cost: unitCost !== '' && unitCost !== null ? Number(unitCost) : null,
    })
    .select()
    .single();
  return { data, error: error || null };
}

export async function recordStockLoss({ businessId, productId, lossType, quantity, batchId, note }) {
  const { data, error } = await supabase.rpc('record_stock_loss', {
    p_business_id: businessId,
    p_product_id: productId,
    p_loss_type: lossType,
    p_quantity: Number(quantity),
    p_batch_id: batchId || null,
    p_note: note || null,
  });
  return { data, error: error || null };
}

export async function recordProductReturn({ billId, billItemId, quantity, reason, isSellable }) {
  const { data, error } = await supabase.rpc('record_product_return', {
    p_bill_id: billId,
    p_bill_item_id: billItemId,
    p_quantity: Number(quantity),
    p_reason: String(reason || '').trim(),
    p_is_sellable: Boolean(isSellable),
  });
  return { data, error: error || null };
}
