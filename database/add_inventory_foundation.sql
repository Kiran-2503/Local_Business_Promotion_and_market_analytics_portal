-- ============================================================================
-- NammaLocal B1: Quantity-Based Inventory Foundation & Atomic Billing
-- Run this in the Supabase SQL Editor
-- ============================================================================

-- 1. Composite unique key on products so child inventory tables cannot mismatch business_id
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_id_business_unique'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_id_business_unique unique (id, business_id);
  end if;
end $$;

-- 2. Private Product Inventory Table (Owner-only via RLS; zero anon/customer access)
create table if not exists public.product_inventory (
  product_id uuid primary key references public.products (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  track_inventory boolean not null default false,
  stock_quantity numeric(10,2) not null default 0 check (stock_quantity >= 0),
  low_stock_threshold numeric(10,2) not null default 5 check (low_stock_threshold >= 0),
  cost_price numeric(10,2) check (cost_price is null or cost_price >= 0),
  updated_at timestamptz not null default now(),
  constraint product_inventory_product_business_fkey
    foreign key (product_id, business_id)
    references public.products (id, business_id)
    on delete cascade
);

create index if not exists product_inventory_business_idx
  on public.product_inventory (business_id);

alter table public.product_inventory enable row level security;

revoke all on public.product_inventory from public, anon, authenticated;
grant select, insert, update on public.product_inventory to authenticated;

drop policy if exists "product_inventory_select_own" on public.product_inventory;
create policy "product_inventory_select_own"
  on public.product_inventory for select
  to authenticated
  using ((select private.owns_business(business_id)));

drop policy if exists "product_inventory_insert_own" on public.product_inventory;
create policy "product_inventory_insert_own"
  on public.product_inventory for insert
  to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "product_inventory_update_own" on public.product_inventory;
create policy "product_inventory_update_own"
  on public.product_inventory for update
  to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

-- 3. Immutable Inventory Movement Ledger (Owner-only SELECT/INSERT; no UPDATE/DELETE)
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  movement_type text not null check (
    movement_type in (
      'sale',
      'sale_cancel',
      'purchase',
      'purchase_cancel',
      'adjustment',
      'return',
      'damage',
      'expiry'
    )
  ),
  quantity_delta numeric(10,2) not null check (quantity_delta <> 0),
  reference_id uuid,
  note text,
  created_at timestamptz not null default now(),
  constraint inventory_movements_product_business_fkey
    foreign key (product_id, business_id)
    references public.products (id, business_id)
    on delete cascade
);

create index if not exists inventory_movements_business_created_idx
  on public.inventory_movements (business_id, created_at desc);

create index if not exists inventory_movements_product_created_idx
  on public.inventory_movements (product_id, created_at desc);

alter table public.inventory_movements enable row level security;

revoke all on public.inventory_movements from public, anon, authenticated;
grant select, insert on public.inventory_movements to authenticated;

drop policy if exists "inventory_movements_select_own" on public.inventory_movements;
create policy "inventory_movements_select_own"
  on public.inventory_movements for select
  to authenticated
  using ((select private.owns_business(business_id)));

drop policy if exists "inventory_movements_insert_own" on public.inventory_movements;
create policy "inventory_movements_insert_own"
  on public.inventory_movements for insert
  to authenticated
  with check ((select private.owns_business(business_id)));

-- 4. Historical Bill Protection Flag
alter table public.bills
  add column if not exists inventory_processed boolean not null default false;

-- 5. Atomic create_bill() with deterministic product_inventory locking & deduction
create or replace function public.create_bill(
  p_business_id uuid,
  p_items jsonb,
  p_discount numeric(10,2) default 0,
  p_payment_type text default 'paid',
  p_credit_customer_id uuid default null
)
returns public.bills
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
  v_inv public.product_inventory;
  v_req record;
  v_item_name text;
  v_quantity numeric(10,2);
  v_unit_price numeric(10,2);
  v_line_total numeric(10,2);
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := coalesce(p_discount, 0);
  v_total_amount numeric(10,2);
  v_next_seq integer;
  v_bill_number text;
  v_bill public.bills;
  v_new_stock numeric(10,2);
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  -- Lock business row to verify ownership and serialize bill numbering
  select *
  into v_business
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found then
    raise exception 'Business not found.';
  end if;

  if v_business.owner_id <> v_uid then
    raise exception 'You do not own this business.';
  end if;

  if p_payment_type not in ('paid', 'udhaar') then
    raise exception 'Invalid payment_type: %. Must be paid or udhaar.', p_payment_type;
  end if;

  if v_discount < 0 then
    raise exception 'Discount cannot be negative.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Bill must contain at least one item.';
  end if;

  if p_payment_type = 'udhaar' then
    if p_credit_customer_id is null then
      raise exception 'A credit customer is required for udhaar bills.';
    end if;

    if not exists (
      select 1
      from public.credit_customers cc
      where cc.id = p_credit_customer_id
        and cc.business_id = p_business_id
    ) then
      raise exception 'Credit customer not found for this business.';
    end if;
  end if;

  -- Validate items and compute subtotal
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(trim(coalesce(v_item ->> 'product_id', '')), '')::uuid;
    v_quantity := (v_item ->> 'quantity')::numeric(10,2);

    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Each item quantity must be greater than zero.';
    end if;

    if v_product_id is not null then
      select *
      into v_product
      from public.products p
      where p.id = v_product_id
        and p.business_id = p_business_id;

      if not found then
        raise exception 'Product % does not belong to this business.', v_product_id;
      end if;

      v_unit_price := v_product.price;
    else
      v_item_name := trim(coalesce(v_item ->> 'item_name', ''));
      if v_item_name = '' then
        raise exception 'Custom bill items must include item_name.';
      end if;

      v_unit_price := (v_item ->> 'unit_price')::numeric(10,2);
      if v_unit_price is null or v_unit_price < 0 then
        raise exception 'Each custom item must have a non-negative unit_price.';
      end if;
    end if;

    v_subtotal := v_subtotal + round(v_quantity * v_unit_price, 2);
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount (%) cannot exceed subtotal (%).', v_discount, v_subtotal;
  end if;

  v_total_amount := v_subtotal - v_discount;

  -- Generate sequential bill number per business (e.g. BILL-0001)
  select coalesce(max(substring(b.bill_number from '^BILL-(\d+)$')::integer), 0) + 1
  into v_next_seq
  from public.bills b
  where b.business_id = p_business_id;

  v_bill_number := 'BILL-' || lpad(v_next_seq::text, 4, '0');

  insert into public.bills (
    business_id,
    created_by,
    bill_number,
    subtotal,
    discount,
    total_amount,
    payment_type,
    status,
    inventory_processed
  )
  values (
    p_business_id,
    v_uid,
    v_bill_number,
    v_subtotal,
    v_discount,
    v_total_amount,
    p_payment_type,
    'completed',
    false
  )
  returning * into v_bill;

  -- Insert bill line items
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(trim(coalesce(v_item ->> 'product_id', '')), '')::uuid;
    v_quantity := (v_item ->> 'quantity')::numeric(10,2);

    if v_product_id is not null then
      select *
      into v_product
      from public.products p
      where p.id = v_product_id
        and p.business_id = p_business_id;

      v_item_name := coalesce(nullif(trim(coalesce(v_item ->> 'item_name', '')), ''), v_product.name);
      v_unit_price := v_product.price;
    else
      v_item_name := trim(coalesce(v_item ->> 'item_name', ''));
      v_unit_price := (v_item ->> 'unit_price')::numeric(10,2);
    end if;

    v_line_total := round(v_quantity * v_unit_price, 2);

    insert into public.bill_items (
      bill_id,
      product_id,
      item_name,
      quantity,
      unit_price,
      line_total
    )
    values (
      v_bill.id,
      v_product_id,
      v_item_name,
      v_quantity,
      v_unit_price,
      v_line_total
    );
  end loop;

  -- Aggregate quantities per product_id and lock in deterministic order
  for v_req in
    select
      nullif(trim(coalesce(el ->> 'product_id', '')), '')::uuid as product_id,
      sum((el ->> 'quantity')::numeric(10,2)) as total_qty
    from jsonb_array_elements(p_items) as el
    where nullif(trim(coalesce(el ->> 'product_id', '')), '') is not null
    group by 1
    order by 1
  loop
    select *
    into v_inv
    from public.product_inventory pi
    where pi.product_id = v_req.product_id
      and pi.business_id = p_business_id
    for update;

    if found and v_inv.track_inventory then
      if v_inv.stock_quantity < v_req.total_qty then
        raise exception 'Insufficient stock for product % (available: %, requested: %).',
          v_req.product_id, v_inv.stock_quantity, v_req.total_qty;
      end if;

      v_new_stock := v_inv.stock_quantity - v_req.total_qty;

      update public.product_inventory
      set stock_quantity = v_new_stock,
          updated_at = now()
      where product_id = v_req.product_id;

      update public.products
      set availability = case when v_new_stock <= 0 then 'out_of_stock' else 'available' end
      where id = v_req.product_id;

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
        v_req.product_id,
        'sale',
        -v_req.total_qty,
        v_bill.id,
        'Bill ' || v_bill.bill_number
      );
    end if;
  end loop;

  update public.bills
  set inventory_processed = true
  where id = v_bill.id
  returning * into v_bill;

  -- Record udhaar credit entry atomically if payment_type = 'udhaar'
  if p_payment_type = 'udhaar' and v_total_amount > 0 then
    insert into public.credit_entries (
      credit_customer_id,
      bill_id,
      type,
      amount
    )
    values (
      p_credit_customer_id,
      v_bill.id,
      'credit',
      v_total_amount
    );
  end if;

  return v_bill;
end;
$$;

-- 6. Atomic cancel_bill() restoring stock only when inventory_processed = TRUE
create or replace function public.cancel_bill(bill_id uuid)
returns public.bills
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_bill public.bills;
  v_req record;
  v_inv public.product_inventory;
  v_new_stock numeric(10,2);
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select bl.*
  into v_bill
  from public.bills bl
  join public.businesses b on b.id = bl.business_id
  where bl.id = cancel_bill.bill_id
    and b.owner_id = v_uid
  for update of bl;

  if not found then
    raise exception 'Bill not found or access denied.';
  end if;

  if v_bill.status = 'cancelled' then
    raise exception 'Bill is already cancelled.';
  end if;

  if v_bill.inventory_processed then
    for v_req in
      select bi.product_id, sum(bi.quantity) as total_qty
      from public.bill_items bi
      where bi.bill_id = v_bill.id
        and bi.product_id is not null
      group by bi.product_id
      order by bi.product_id
    loop
      select *
      into v_inv
      from public.product_inventory pi
      where pi.product_id = v_req.product_id
        and pi.business_id = v_bill.business_id
      for update;

      if found and v_inv.track_inventory then
        v_new_stock := v_inv.stock_quantity + v_req.total_qty;

        update public.product_inventory
        set stock_quantity = v_new_stock,
            updated_at = now()
        where product_id = v_req.product_id;

        update public.products
        set availability = case when v_new_stock <= 0 then 'out_of_stock' else 'available' end
        where id = v_req.product_id;

        insert into public.inventory_movements (
          business_id,
          product_id,
          movement_type,
          quantity_delta,
          reference_id,
          note
        )
        values (
          v_bill.business_id,
          v_req.product_id,
          'sale_cancel',
          v_req.total_qty,
          v_bill.id,
          'Cancelled Bill ' || v_bill.bill_number
        );
      end if;
    end loop;
  end if;

  update public.bills
  set status = 'cancelled'
  where id = v_bill.id
  returning * into v_bill;

  return v_bill;
end;
$$;

revoke all on function public.create_bill(uuid, jsonb, numeric, text, uuid) from public, anon;
revoke all on function public.cancel_bill(uuid) from public, anon;
grant execute on function public.create_bill(uuid, jsonb, numeric, text, uuid) to authenticated;
grant execute on function public.cancel_bill(uuid) to authenticated;
