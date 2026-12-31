-- Ghadeeri Caravan database (Supabase, free tier)
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- Then add your admin email at the bottom and run that line too.

-- 1. One table holds every kind of record (groups, announcements, subscribers, pilgrims).
create table if not exists public.records (
  id          text primary key,
  coll        text not null check (coll in ('groups','announcements','subscribers','pilgrims')),
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists records_coll_idx on public.records (coll);

-- 2. Who counts as an admin (by login email).
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;
-- (no policies: nobody can read or change this table from the website)

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- 3. Rules for the records table.
alter table public.records enable row level security;

drop policy if exists "public reads groups and announcements" on public.records;
create policy "public reads groups and announcements" on public.records
  for select using (coll in ('groups','announcements') or public.is_admin());

drop policy if exists "public can subscribe and register" on public.records;
create policy "public can subscribe and register" on public.records
  for insert with check (
    public.is_admin()
    or coll = 'subscribers'
    or (coll = 'pilgrims' and data ->> 'source' = 'website' and data ->> 'status' = 'requested')
  );

drop policy if exists "admins update" on public.records;
create policy "admins update" on public.records
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins delete" on public.records;
create policy "admins delete" on public.records
  for delete using (public.is_admin());

-- 4. Private file storage for photos and passport copies.
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

drop policy if exists "admins manage documents" on storage.objects;
create policy "admins manage documents" on storage.objects
  for all using (bucket_id = 'documents' and public.is_admin())
  with check (bucket_id = 'documents' and public.is_admin());

-- Group pictures are shown on the public site through signed links that
-- only admins can create, so make group pictures readable by everyone:
drop policy if exists "public reads group pictures" on storage.objects;
create policy "public reads group pictures" on storage.objects
  for select using (bucket_id = 'documents' and (storage.foldername(name))[1] = 'public');

-- 5. Make yourself an admin (change the email, then run this line):
-- insert into public.admins (email) values ('you@example.com');
