-- ============================================================================
-- NammaLocal B2: Atomic Stock Adjustment RPC
-- Run this in the Supabase SQL Editor after add_inventory_foundation.sql
-- ============================================================================

create or replace function public.adjust_product_inventory(
  p_business_id uuid,
  p_product_id uuid,
  p_delta numeric(10,2),
  p_note text
)
returns public.product_inventory
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_note text := trim(coalesce(p_note, ''));
  v_inv public.product_inventory;
  v_new_stock numeric(10,2);
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if not exists (
    select 1 from public.businesses b
    where b.id = p_business_id and b.owner_id = v_uid
  ) then
    raise exception 'You do not own this business.';
  end if;

  if p_delta is null or p_delta = 0 then
    raise exception 'Adjustment quantity cannot be zero.';
  end if;

  if v_note = '' then
    raise exception 'A reason/note is required for manual stock adjustments.';
  end if;

  select *
  into v_inv
  from public.product_inventory pi
  where pi.product_id = p_product_id
    and pi.business_id = p_business_id
  for update;

  if not found then
    raise exception 'Inventory record not found for this product.';
  end if;

  v_new_stock := v_inv.stock_quantity + p_delta;
  if v_new_stock < 0 then
    raise exception 'Stock cannot become negative (current: %, delta: %).', v_inv.stock_quantity, p_delta;
  end if;

  update public.product_inventory
  set stock_quantity = v_new_stock,
      updated_at = now()
  where product_id = p_product_id
  returning * into v_inv;

  if v_inv.track_inventory then
    update public.products
    set availability = case when v_new_stock <= 0 then 'out_of_stock' else 'available' end
    where id = p_product_id;
  end if;

  insert into public.inventory_movements (
    business_id,
    product_id,
    movement_type,
    quantity_delta,
    reference_id,
    note
  )
  values (
    p_business_id,
    p_product_id,
    'adjustment',
    p_delta,
    null,
    v_note
  );

  return v_inv;
end;
$$;

revoke all on function public.adjust_product_inventory(uuid, uuid, numeric, text) from public, anon;
grant execute on function public.adjust_product_inventory(uuid, uuid, numeric, text) to authenticated;
