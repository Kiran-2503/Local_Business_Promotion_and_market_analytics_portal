-- ============================================================================
-- Phase 3: Proactive AI Insights & Alerts Table, RLS, and Least-Privilege GRANTs
-- Run this in the Supabase SQL Editor
-- ============================================================================

create table if not exists public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete cascade,
  role text not null check (role in ('customer', 'owner', 'admin')),
  category text not null check (
    category in (
      'daily_briefing',
      'stock_alert',
      'sales_trend',
      'expense_alert',
      'udhaar_alert',
      'admin_alert',
      'customer_discovery'
    )
  ),
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title text not null check (char_length(trim(title)) > 0),
  summary text not null check (char_length(trim(summary)) > 0),
  action_url text,
  dedupe_key text not null check (char_length(trim(dedupe_key)) > 0),
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint ai_insights_user_dedupe_unique unique (user_id, dedupe_key)
);

create index if not exists ai_insights_user_read_created_idx
  on public.ai_insights (user_id, is_read, created_at desc);

alter table public.ai_insights enable row level security;

-- Least-privilege grants:
-- Users can only SELECT, INSERT, and UPDATE(is_read) on their own rows.
revoke all on public.ai_insights from public, anon, authenticated;
grant select, insert on public.ai_insights to authenticated;
grant update (is_read) on public.ai_insights to authenticated;

drop policy if exists "ai_insights_select_own" on public.ai_insights;
create policy "ai_insights_select_own"
  on public.ai_insights for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "ai_insights_insert_own" on public.ai_insights;
create policy "ai_insights_insert_own"
  on public.ai_insights for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      business_id is null
      or (select private.owns_business(business_id))
    )
  );

drop policy if exists "ai_insights_update_own" on public.ai_insights;
create policy "ai_insights_update_own"
  on public.ai_insights for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
