-- ============================================================================
-- NammaLocal B4: SKUs, Barcodes, Batches, Expiry, Losses & Customer Returns
-- Run this in the Supabase SQL Editor after add_inventory_foundation.sql
-- ============================================================================

-- 1. Optional SKU, Barcode, Brand, Unit on products
alter table public.products
  add column if not exists sku text,
  add column if not exists barcode text,
  add column if not exists brand text,
  add column if not exists unit text default 'pcs';

create unique index if not exists products_business_sku_unique
  on public.products (business_id, lower(sku))
  where sku is not null and trim(sku) <> '';

create unique index if not exists products_business_barcode_unique
  on public.products (business_id, barcode)
  where barcode is not null and trim(barcode) <> '';

-- 2. Product Batches (Owner-only via RLS)
create table if not exists public.product_batches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  batch_number text not null check (char_length(trim(batch_number)) > 0),
  quantity numeric(10,2) not null check (quantity > 0),
  remaining_quantity numeric(10,2) not null check (remaining_quantity >= 0),
  purchase_date date not null default (timezone('Asia/Kolkata', now()))::date,
  mfg_date date,
  expiry_date date,
  unit_cost numeric(10,2) check (unit_cost is null or unit_cost >= 0),
  created_at timestamptz not null default now(),
  constraint product_batches_product_business_fkey
    foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade,
  constraint product_batches_unique unique (business_id, product_id, batch_number)
);

create index if not exists product_batches_expiry_idx
  on public.product_batches (business_id, expiry_date);

alter table public.product_batches enable row level security;
revoke all on public.product_batches from public, anon, authenticated;
grant select, insert, update on public.product_batches to authenticated;

drop policy if exists "product_batches_select_own" on public.product_batches;
create policy "product_batches_select_own" on public.product_batches for select to authenticated
  using ((select private.owns_business(business_id)));

drop policy if exists "product_batches_insert_own" on public.product_batches;
create policy "product_batches_insert_own" on public.product_batches for insert to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "product_batches_update_own" on public.product_batches;
create policy "product_batches_update_own" on public.product_batches for update to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

-- 3. Product Returns (Owner-only via RLS)
create table if not exists public.product_returns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  bill_id uuid not null references public.bills (id) on delete restrict,
  bill_item_id uuid not null references public.bill_items (id) on delete restrict,
  product_id uuid references public.products (id) on delete set null,
  quantity numeric(10,2) not null check (quantity > 0),
  reason text not null check (char_length(trim(reason)) > 0),
  is_sellable boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists product_returns_bill_idx on public.product_returns (bill_id);
alter table public.product_returns enable row level security;
revoke all on public.product_returns from public, anon, authenticated;
grant select on public.product_returns to authenticated;

drop policy if exists "product_returns_select_own" on public.product_returns;
create policy "product_returns_select_own" on public.product_returns for select to authenticated
  using ((select private.owns_business(business_id)));

-- 4. RPC: record_stock_loss (damage / expiry / lost adjustment)
create or replace function public.record_stock_loss(
  p_business_id uuid,
  p_product_id uuid,
  p_loss_type text,
  p_quantity numeric(10,2),
  p_batch_id uuid default null,
  p_note text default null
)
returns public.product_inventory
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.product_inventory;
  v_batch public.product_batches;
  v_new_stock numeric(10,2);
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  if not exists (
    select 1 from public.businesses b where b.id = p_business_id and b.owner_id = v_uid
  ) then
    raise exception 'You do not own this business.';
  end if;

  if p_loss_type not in ('damage', 'expiry', 'adjustment') then
    raise exception 'Invalid loss type. Must be damage, expiry, or adjustment.';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be > 0.';
  end if;

  select * into v_inv
  from public.product_inventory
  where product_id = p_product_id and business_id = p_business_id
  for update;

  if not found then raise exception 'Inventory record not found for this product.'; end if;
  if v_inv.stock_quantity < p_quantity then
    raise exception 'Insufficient stock (available: %, requested: %).', v_inv.stock_quantity, p_quantity;
  end if;

  if p_batch_id is not null then
    select * into v_batch
    from public.product_batches
    where id = p_batch_id and business_id = p_business_id and product_id = p_product_id
    for update;
    if not found then raise exception 'Batch not found.'; end if;
    if v_batch.remaining_quantity < p_quantity then
      raise exception 'Insufficient batch quantity.';
    end if;
    update public.product_batches
    set remaining_quantity = remaining_quantity - p_quantity
    where id = p_batch_id;
  end if;

  v_new_stock := v_inv.stock_quantity - p_quantity;
  update public.product_inventory
  set stock_quantity = v_new_stock, updated_at = now()
  where product_id = p_product_id
  returning * into v_inv;

  if v_inv.track_inventory then
    update public.products
    set availability = case when v_new_stock <= 0 then 'out_of_stock' else 'available' end
    where id = p_product_id;
  end if;

  insert into public.inventory_movements (
    business_id, product_id, movement_type, quantity_delta, reference_id, note
  )
  values (
    p_business_id, p_product_id, p_loss_type, -p_quantity, p_batch_id,
    coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Stock ' || p_loss_type)
  );

  return v_inv;
end;
$$;

-- 5. RPC: record_product_return
create or replace function public.record_product_return(
  p_bill_id uuid,
  p_bill_item_id uuid,
  p_quantity numeric(10,2),
  p_reason text,
  p_is_sellable boolean default false
)
returns public.product_returns
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_bill public.bills;
  v_item public.bill_items;
  v_returned numeric(10,2);
  v_inv public.product_inventory;
  v_new_stock numeric(10,2);
  v_ret public.product_returns;
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Return quantity must be > 0.'; end if;
  if trim(coalesce(p_reason, '')) = '' then raise exception 'Return reason is required.'; end if;

  select bl.* into v_bill
  from public.bills bl
  join public.businesses b on b.id = bl.business_id
  where bl.id = p_bill_id and b.owner_id = v_uid
  for update of bl;

  if not found then raise exception 'Bill not found or access denied.'; end if;
  if v_bill.status <> 'completed' then raise exception 'Only completed bills can have returns.'; end if;

  select * into v_item
  from public.bill_items
  where id = p_bill_item_id and bill_id = p_bill_id;
  if not found then raise exception 'Bill item not found.'; end if;

  select coalesce(sum(pr.quantity), 0) into v_returned
  from public.product_returns pr
  where pr.bill_item_id = p_bill_item_id;

  if v_returned + p_quantity > v_item.quantity then
    raise exception 'Return quantity exceeds sold quantity (sold: %, already returned: %).', v_item.quantity, v_returned;
  end if;

  insert into public.product_returns (
    business_id, bill_id, bill_item_id, product_id, quantity, reason, is_sellable
  )
  values (
    v_bill.business_id, p_bill_id, p_bill_item_id, v_item.product_id, p_quantity, trim(p_reason), coalesce(p_is_sellable, false)
  )
  returning * into v_ret;

  if p_is_sellable and v_item.product_id is not null then
    select * into v_inv
    from public.product_inventory
    where product_id = v_item.product_id and business_id = v_bill.business_id
    for update;

    if found and v_inv.track_inventory then
      v_new_stock := v_inv.stock_quantity + p_quantity;
      update public.product_inventory
      set stock_quantity = v_new_stock, updated_at = now()
      where product_id = v_item.product_id;

      update public.products
      set availability = case when v_new_stock <= 0 then 'out_of_stock' else 'available' end
      where id = v_item.product_id;

      insert into public.inventory_movements (
        business_id, product_id, movement_type, quantity_delta, reference_id, note
      )
      values (
        v_bill.business_id, v_item.product_id, 'return', p_quantity, v_ret.id,
        'Customer return: ' || trim(p_reason)
      );
    end if;
  end if;

  return v_ret;
end;
$$;

revoke all on function public.record_stock_loss(uuid, uuid, text, numeric, uuid, text) from public, anon;
revoke all on function public.record_product_return(uuid, uuid, numeric, text, boolean) from public, anon;
grant execute on function public.record_stock_loss(uuid, uuid, text, numeric, uuid, text) to authenticated;
grant execute on function public.record_product_return(uuid, uuid, numeric, text, boolean) to authenticated;
