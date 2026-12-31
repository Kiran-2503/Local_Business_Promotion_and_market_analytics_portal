-- ============================================================================
-- Contact & Support Messages Table, RLS, and Least-Privilege GRANTs
-- Run this in the Supabase SQL Editor
-- ============================================================================

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  email text not null check (char_length(trim(email)) > 0),
  topic text not null check (char_length(trim(topic)) > 0),
  message text not null check (char_length(trim(message)) > 0),
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists support_messages_status_created_idx
  on public.support_messages (status, created_at desc);

alter table public.support_messages enable row level security;

-- Least-privilege grants:
-- anon & authenticated can only INSERT; only authenticated admins can SELECT/UPDATE via RLS
revoke all on public.support_messages from public, anon, authenticated;
grant insert on public.support_messages to anon, authenticated;
grant select, update (status) on public.support_messages to authenticated;

drop policy if exists "support_messages_insert_public" on public.support_messages;
create policy "support_messages_insert_public"
  on public.support_messages for insert
  to anon, authenticated
  with check (
    status = 'new'
    and char_length(trim(name)) > 0
    and char_length(trim(email)) > 0
    and char_length(trim(topic)) > 0
    and char_length(trim(message)) > 0
  );

drop policy if exists "support_messages_select_admin" on public.support_messages;
create policy "support_messages_select_admin"
  on public.support_messages for select
  to authenticated
  using ((select private.is_admin()));

drop policy if exists "support_messages_update_admin" on public.support_messages;
create policy "support_messages_update_admin"
  on public.support_messages for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
