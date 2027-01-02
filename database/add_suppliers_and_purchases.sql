-- ============================================================================
-- NammaLocal B3: Suppliers, Purchases, Payments & Atomic Inventory Integration
-- Run this in the Supabase SQL Editor after add_inventory_foundation.sql
-- ============================================================================

-- 1. Suppliers
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  contact_person text,
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint suppliers_id_business_unique unique (id, business_id)
);

create index if not exists suppliers_business_idx on public.suppliers (business_id, is_active);
alter table public.suppliers enable row level security;

revoke all on public.suppliers from public, anon, authenticated;
grant select, insert, update on public.suppliers to authenticated;

drop policy if exists "suppliers_select_own" on public.suppliers;
create policy "suppliers_select_own" on public.suppliers for select to authenticated
  using ((select private.owns_business(business_id)));

drop policy if exists "suppliers_insert_own" on public.suppliers;
create policy "suppliers_insert_own" on public.suppliers for insert to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "suppliers_update_own" on public.suppliers;
create policy "suppliers_update_own" on public.suppliers for update to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

-- 2. Purchases
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  purchase_number text not null,
  invoice_number text,
  purchase_date date not null default (timezone('Asia/Kolkata', now()))::date,
  subtotal numeric(10,2) not null check (subtotal >= 0),
  additional_charges numeric(10,2) not null default 0 check (additional_charges >= 0),
  total_amount numeric(10,2) not null check (total_amount >= 0),
  amount_paid numeric(10,2) not null default 0 check (amount_paid >= 0),
  status text not null default 'draft' check (status in ('draft', 'received', 'cancelled')),
  inventory_processed boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  constraint purchases_business_number_unique unique (business_id, purchase_number),
  constraint purchases_supplier_business_fkey
    foreign key (supplier_id, business_id) references public.suppliers (id, business_id) on delete restrict
);

create index if not exists purchases_business_date_idx on public.purchases (business_id, purchase_date desc);
alter table public.purchases enable row level security;

revoke all on public.purchases from public, anon, authenticated;
grant select on public.purchases to authenticated;

drop policy if exists "purchases_select_own" on public.purchases;
create policy "purchases_select_own" on public.purchases for select to authenticated
  using ((select private.owns_business(business_id)));

-- 3. Purchase Items
create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  item_name text not null,
  quantity numeric(10,2) not null check (quantity > 0),
  unit_cost numeric(10,2) not null check (unit_cost >= 0),
  discount numeric(10,2) not null default 0 check (discount >= 0),
  line_total numeric(10,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  constraint purchase_items_product_business_fkey
    foreign key (product_id, business_id) references public.products (id, business_id) on delete restrict
);

create index if not exists purchase_items_purchase_idx on public.purchase_items (purchase_id);
alter table public.purchase_items enable row level security;

revoke all on public.purchase_items from public, anon, authenticated;
grant select on public.purchase_items to authenticated;

drop policy if exists "purchase_items_select_own" on public.purchase_items;
create policy "purchase_items_select_own" on public.purchase_items for select to authenticated
  using ((select private.owns_business(business_id)));

-- 4. Supplier Payments
create table if not exists public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  purchase_id uuid not null references public.purchases (id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  payment_date date not null default (timezone('Asia/Kolkata', now()))::date,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists supplier_payments_business_idx on public.supplier_payments (business_id, payment_date desc);
alter table public.supplier_payments enable row level security;

revoke all on public.supplier_payments from public, anon, authenticated;
grant select on public.supplier_payments to authenticated;

drop policy if exists "supplier_payments_select_own" on public.supplier_payments;
create policy "supplier_payments_select_own" on public.supplier_payments for select to authenticated
  using ((select private.owns_business(business_id)));

-- 5. Internal helper to apply received purchase to inventory (weighted-average cost)
create or replace function private.apply_purchase_inventory(p_purchase_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.purchases;
  v_req record;
  v_inv public.product_inventory;
  v_old_qty numeric(10,2);
  v_old_cost numeric(10,2);
  v_new_qty numeric(10,2);
  v_new_cost numeric(10,2);
begin
  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found or v_purchase.inventory_processed then
    return;
  end if;

  for v_req in
    select
      pi.product_id,
      sum(pi.quantity) as total_qty,
      sum(pi.line_total) as total_cost
    from public.purchase_items pi
    where pi.purchase_id = p_purchase_id
    group by pi.product_id
    order by pi.product_id
  loop
    insert into public.product_inventory (product_id, business_id, track_inventory, stock_quantity)
    values (v_req.product_id, v_purchase.business_id, true, 0)
    on conflict (product_id) do nothing;

    select * into v_inv
    from public.product_inventory
    where product_id = v_req.product_id
      and business_id = v_purchase.business_id
    for update;

    v_old_qty := greatest(0, coalesce(v_inv.stock_quantity, 0));
    v_old_cost := coalesce(v_inv.cost_price, 0);
    v_new_qty := v_old_qty + v_req.total_qty;
    v_new_cost := case
      when v_new_qty > 0 then round(((v_old_qty * v_old_cost) + v_req.total_cost) / v_new_qty, 2)
      else v_old_cost
    end;

    update public.product_inventory
    set track_inventory = true,
        stock_quantity = v_new_qty,
        cost_price = v_new_cost,
        updated_at = now()
    where product_id = v_req.product_id;

    update public.products
    set availability = case when v_new_qty <= 0 then 'out_of_stock' else 'available' end
    where id = v_req.product_id;

    insert into public.inventory_movements (
      business_id, product_id, movement_type, quantity_delta, reference_id, note
    )
    values (
      v_purchase.business_id,
      v_req.product_id,
      'purchase',
      v_req.total_qty,
      v_purchase.id,
      'Purchase ' || v_purchase.purchase_number
    );
  end loop;

  update public.purchases
  set status = 'received',
      inventory_processed = true
  where id = p_purchase_id;
end;
$$;

-- 6. RPC: create_purchase
create or replace function public.create_purchase(
  p_business_id uuid,
  p_supplier_id uuid,
  p_purchase_date date,
  p_invoice_number text,
  p_additional_charges numeric(10,2) default 0,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb,
  p_receive_now boolean default true
)
returns public.purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_business public.businesses;
  v_item jsonb;
  v_product_id uuid;
  v_product public.products;
  v_qty numeric(10,2);
  v_unit_cost numeric(10,2);
  v_disc numeric(10,2);
  v_line numeric(10,2);
  v_subtotal numeric(10,2) := 0;
  v_charges numeric(10,2) := greatest(0, coalesce(p_additional_charges, 0));
  v_next_seq integer;
  v_num text;
  v_purchase public.purchases;
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;

  select * into v_business from public.businesses where id = p_business_id for update;
  if not found or v_business.owner_id <> v_uid then
    raise exception 'You do not own this business.';
  end if;

  if not exists (
    select 1 from public.suppliers s where s.id = p_supplier_id and s.business_id = p_business_id
  ) then
    raise exception 'Supplier not found for this business.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Purchase must contain at least one item.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_qty := (v_item ->> 'quantity')::numeric(10,2);
    v_unit_cost := (v_item ->> 'unit_cost')::numeric(10,2);
    v_disc := greatest(0, coalesce((v_item ->> 'discount')::numeric(10,2), 0));

    if v_qty is null or v_qty <= 0 then raise exception 'Item quantity must be > 0.'; end if;
    if v_unit_cost is null or v_unit_cost < 0 then raise exception 'Item unit_cost must be >= 0.'; end if;

    select * into v_product from public.products where id = v_product_id and business_id = p_business_id;
    if not found then raise exception 'Product does not belong to this business.'; end if;

    v_line := greatest(0, round(v_qty * v_unit_cost, 2) - v_disc);
    v_subtotal := v_subtotal + v_line;
  end loop;

  select coalesce(max(substring(p.purchase_number from '^PO-(\d+)$')::integer), 0) + 1
  into v_next_seq
  from public.purchases p
  where p.business_id = p_business_id;

  v_num := 'PO-' || lpad(v_next_seq::text, 4, '0');

  insert into public.purchases (
    business_id, supplier_id, purchase_number, invoice_number, purchase_date,
    subtotal, additional_charges, total_amount, status, inventory_processed, notes
  )
  values (
    p_business_id, p_supplier_id, v_num, nullif(trim(coalesce(p_invoice_number, '')), ''),
    coalesce(p_purchase_date, (timezone('Asia/Kolkata', now()))::date),
    v_subtotal, v_charges, v_subtotal + v_charges, 'draft', false, nullif(trim(coalesce(p_notes, '')), '')
  )
  returning * into v_purchase;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_qty := (v_item ->> 'quantity')::numeric(10,2);
    v_unit_cost := (v_item ->> 'unit_cost')::numeric(10,2);
    v_disc := greatest(0, coalesce((v_item ->> 'discount')::numeric(10,2), 0));
    select * into v_product from public.products where id = v_product_id;
    v_line := greatest(0, round(v_qty * v_unit_cost, 2) - v_disc);

    insert into public.purchase_items (
      purchase_id, business_id, product_id, item_name, quantity, unit_cost, discount, line_total
    )
    values (v_purchase.id, p_business_id, v_product_id, v_product.name, v_qty, v_unit_cost, v_disc, v_line);
  end loop;

  if p_receive_now then
    perform private.apply_purchase_inventory(v_purchase.id);
    select * into v_purchase from public.purchases where id = v_purchase.id;
  end if;

  return v_purchase;
end;
$$;

-- 7. RPC: receive_purchase
create or replace function public.receive_purchase(p_purchase_id uuid)
returns public.purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase public.purchases;
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  select p.* into v_purchase
  from public.purchases p
  join public.businesses b on b.id = p.business_id
  where p.id = p_purchase_id and b.owner_id = v_uid
  for update of p;

  if not found then raise exception 'Purchase not found or access denied.'; end if;
  if v_purchase.status <> 'draft' then raise exception 'Only draft purchases can be received.'; end if;

  perform private.apply_purchase_inventory(v_purchase.id);
  select * into v_purchase from public.purchases where id = v_purchase.id;
  return v_purchase;
end;
$$;

-- 8. RPC: cancel_purchase
create or replace function public.cancel_purchase(p_purchase_id uuid)
returns public.purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase public.purchases;
  v_req record;
  v_inv public.product_inventory;
  v_new_qty numeric(10,2);
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  select p.* into v_purchase
  from public.purchases p
  join public.businesses b on b.id = p.business_id
  where p.id = p_purchase_id and b.owner_id = v_uid
  for update of p;

  if not found then raise exception 'Purchase not found or access denied.'; end if;
  if v_purchase.status = 'cancelled' then raise exception 'Purchase is already cancelled.'; end if;

  if v_purchase.inventory_processed then
    for v_req in
      select pi.product_id, sum(pi.quantity) as total_qty
      from public.purchase_items pi
      where pi.purchase_id = v_purchase.id
      group by pi.product_id
      order by pi.product_id
    loop
      select * into v_inv
      from public.product_inventory
      where product_id = v_req.product_id and business_id = v_purchase.business_id
      for update;

      if found then
        v_new_qty := greatest(0, v_inv.stock_quantity - v_req.total_qty);
        update public.product_inventory
        set stock_quantity = v_new_qty, updated_at = now()
        where product_id = v_req.product_id;

        if v_inv.track_inventory then
          update public.products
          set availability = case when v_new_qty <= 0 then 'out_of_stock' else 'available' end
          where id = v_req.product_id;
        end if;

        insert into public.inventory_movements (
          business_id, product_id, movement_type, quantity_delta, reference_id, note
        )
        values (
          v_purchase.business_id, v_req.product_id, 'purchase_cancel', -v_req.total_qty,
          v_purchase.id, 'Cancelled Purchase ' || v_purchase.purchase_number
        );
      end if;
    end loop;
  end if;

  update public.purchases
  set status = 'cancelled'
  where id = v_purchase.id
  returning * into v_purchase;

  return v_purchase;
end;
$$;

-- 9. RPC: record_supplier_payment
create or replace function public.record_supplier_payment(
  p_purchase_id uuid,
  p_amount numeric(10,2),
  p_payment_date date default null,
  p_note text default null
)
returns public.supplier_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase public.purchases;
  v_payment public.supplier_payments;
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Payment amount must be > 0.'; end if;

  select p.* into v_purchase
  from public.purchases p
  join public.businesses b on b.id = p.business_id
  where p.id = p_purchase_id and b.owner_id = v_uid
  for update of p;

  if not found then raise exception 'Purchase not found or access denied.'; end if;
  if v_purchase.status = 'cancelled' then raise exception 'Cannot record payment for a cancelled purchase.'; end if;
  if v_purchase.amount_paid + p_amount > v_purchase.total_amount then
    raise exception 'Payment exceeds remaining balance.';
  end if;

  insert into public.supplier_payments (
    business_id, supplier_id, purchase_id, amount, payment_date, note
  )
  values (
    v_purchase.business_id, v_purchase.supplier_id, v_purchase.id, p_amount,
    coalesce(p_payment_date, (timezone('Asia/Kolkata', now()))::date),
    nullif(trim(coalesce(p_note, '')), '')
  )
  returning * into v_payment;

  update public.purchases
  set amount_paid = amount_paid + p_amount
  where id = v_purchase.id;

  return v_payment;
end;
$$;

revoke all on function private.apply_purchase_inventory(uuid) from public, anon, authenticated;
revoke all on function public.create_purchase(uuid, uuid, date, text, numeric, text, jsonb, boolean) from public, anon;
revoke all on function public.receive_purchase(uuid) from public, anon;
revoke all on function public.cancel_purchase(uuid) from public, anon;
revoke all on function public.record_supplier_payment(uuid, numeric, date, text) from public, anon;

grant execute on function public.create_purchase(uuid, uuid, date, text, numeric, text, jsonb, boolean) to authenticated;
grant execute on function public.receive_purchase(uuid) to authenticated;
grant execute on function public.cancel_purchase(uuid) to authenticated;
grant execute on function public.record_supplier_payment(uuid, numeric, date, text) to authenticated;
