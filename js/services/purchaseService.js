import { supabase } from '../config/supabase.js';

export async function getSuppliers(businessId) {
  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .eq('business_id', businessId)
    .order('name', { ascending: true });
  return { data: data || [], error: error || null };
}

export async function saveSupplier({ id, businessId, payload }) {
  if (id) {
    const { data, error } = await supabase
      .from('suppliers')
      .update(payload)
      .eq('id', id)
      .eq('business_id', businessId)
      .select()
      .single();
    return { data, error: error || null };
  }
  const { data, error } = await supabase
    .from('suppliers')
    .insert({ business_id: businessId, ...payload })
    .select()
    .single();
  return { data, error: error || null };
}

export async function getPurchases(businessId) {
  const { data, error } = await supabase
    .from('purchases')
    .select('*, suppliers(id, name), purchase_items(*)')
    .eq('business_id', businessId)
    .order('purchase_date', { ascending: false })
    .order('created_at', { ascending: false });
  return { data: data || [], error: error || null };
}

export async function getSupplierPayments(businessId) {
  const { data, error } = await supabase
    .from('supplier_payments')
    .select('*, suppliers(name), purchases(purchase_number)')
    .eq('business_id', businessId)
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false });
  return { data: data || [], error: error || null };
}

export async function createPurchase({
  businessId,
  supplierId,
  purchaseDate,
  invoiceNumber,
  additionalCharges,
  notes,
  items,
  receiveNow,
}) {
  const { data, error } = await supabase.rpc('create_purchase', {
    p_business_id: businessId,
    p_supplier_id: supplierId,
    p_purchase_date: purchaseDate,
    p_invoice_number: invoiceNumber || null,
    p_additional_charges: Number(additionalCharges || 0),
    p_notes: notes || null,
    p_items: items,
    p_receive_now: Boolean(receiveNow),
  });
  return { data, error: error || null };
}

export async function receivePurchase(purchaseId) {
  const { data, error } = await supabase.rpc('receive_purchase', { p_purchase_id: purchaseId });
  return { data, error: error || null };
}

export async function cancelPurchase(purchaseId) {
  const { data, error } = await supabase.rpc('cancel_purchase', { p_purchase_id: purchaseId });
  return { data, error: error || null };
}

export async function recordSupplierPayment({ purchaseId, amount, paymentDate, note }) {
  const { data, error } = await supabase.rpc('record_supplier_payment', {
    p_purchase_id: purchaseId,
    p_amount: Number(amount),
    p_payment_date: paymentDate || null,
    p_note: note || null,
  });
  return { data, error: error || null };
}
