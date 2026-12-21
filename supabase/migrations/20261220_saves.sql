-- PickLabs cloud saves: one row per signed-in person, holding their exported picks and saved opportunities.
-- Row-level security: a person can only read and change their own row. Nothing here is readable without signing in.
create table if not exists public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint saves_size check (pg_column_size(data) < 2000000)
);
alter table public.saves enable row level security;

drop policy if exists "read own saves" on public.saves;
create policy "read own saves" on public.saves for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "insert own saves" on public.saves;
create policy "insert own saves" on public.saves for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "update own saves" on public.saves;
create policy "update own saves" on public.saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "delete own saves" on public.saves;
create policy "delete own saves" on public.saves for delete to authenticated using ((select auth.uid()) = user_id);
