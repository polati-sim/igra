-- Запустить один раз в Supabase: SQL Editor → вставить → Run
create table public.ornaments (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), player_id uuid not null, name text not null check (char_length(name) between 1 and 40), kind smallint not null check (kind between 0 and 9));
create table public.wishes (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), player_id uuid not null, name text not null check (char_length(name) between 1 and 40), text text not null check (char_length(text) between 1 and 300));
create table public.scores (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), round int not null, player_id uuid not null, name text not null check (char_length(name) between 1 and 40), score int not null check (score between -500 and 2000));
alter table public.ornaments enable row level security;
alter table public.wishes enable row level security;
alter table public.scores enable row level security;
create policy "read ornaments" on public.ornaments for select to anon, authenticated using (true);
create policy "add ornament" on public.ornaments for insert to anon, authenticated with check (true);
create policy "read wishes" on public.wishes for select to anon, authenticated using (true);
create policy "add wish" on public.wishes for insert to anon, authenticated with check (true);
create policy "read scores" on public.scores for select to anon, authenticated using (true);
create policy "add score" on public.scores for insert to anon, authenticated with check (true);
create schema if not exists private;
create table private.host_pin (pin text not null);
insert into private.host_pin (pin) values ('elka2512');
create or replace function public.host_reset(p_pin text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.host_pin where pin = p_pin) then return false; end if;
  delete from public.ornaments where true; delete from public.wishes where true; delete from public.scores where true;
  return true;
end; $$;
revoke all on function public.host_reset(text) from public;
grant execute on function public.host_reset(text) to anon, authenticated;
