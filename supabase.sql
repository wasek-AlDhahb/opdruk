-- Opdruk: plak dit in Supabase bij SQL Editor en klik op Run. Nog een keer uitvoeren kan geen kwaad.
create table if not exists public.gegevens (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (octet_length(data::text) < 3000000),
  bijgewerkt timestamptz not null default now()
);
alter table public.gegevens enable row level security;
revoke all on public.gegevens from anon;
grant select, insert, update, delete on public.gegevens to authenticated;

drop policy if exists "alleen je eigen gegevens" on public.gegevens;
create policy "alleen je eigen gegevens" on public.gegevens
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.verwijder_account() returns void
language sql security definer set search_path = ''
as $$ delete from auth.users where id = (select auth.uid()); $$;
revoke all on function public.verwijder_account() from public, anon;
grant execute on function public.verwijder_account() to authenticated;
