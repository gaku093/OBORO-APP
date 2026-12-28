-- OBORO: esquema base (obras, capítulos, leituras, favoritos) + Storage.
-- Rode ANTES de 20261028_oboro_plus.sql. Idempotente.

create table if not exists public.works(
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null default 'Autor' check (char_length(author_name) <= 40),
  title text not null check (char_length(title) between 1 and 60),
  genre text not null default '',
  age text not null default 'Livre',
  mode text not null default 'v' check (mode in ('v','ltr','rtl')),
  synopsis text not null default '' check (char_length(synopsis) <= 600),
  cover_path text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists works_updated_idx on public.works(updated_at desc);
create index if not exists works_author_idx on public.works(author_id);
alter table public.works enable row level security;
drop policy if exists works_read on public.works;
create policy works_read on public.works for select using (true);
drop policy if exists works_insert_own on public.works;
create policy works_insert_own on public.works for insert to authenticated with check (author_id = auth.uid());
drop policy if exists works_update_own on public.works;
create policy works_update_own on public.works for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
drop policy if exists works_delete_own on public.works;
create policy works_delete_own on public.works for delete to authenticated using (author_id = auth.uid());

create table if not exists public.chapters(
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works(id) on delete cascade,
  idx integer not null default 0,
  title text not null default '' check (char_length(title) <= 60),
  pages text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists chapters_work_idx on public.chapters(work_id, idx);
alter table public.chapters enable row level security;
drop policy if exists chapters_read on public.chapters;
create policy chapters_read on public.chapters for select using (true);
drop policy if exists chapters_insert_own on public.chapters;
create policy chapters_insert_own on public.chapters for insert to authenticated
  with check (exists (select 1 from public.works w where w.id = work_id and w.author_id = auth.uid()));
drop policy if exists chapters_update_own on public.chapters;
create policy chapters_update_own on public.chapters for update to authenticated
  using (exists (select 1 from public.works w where w.id = work_id and w.author_id = auth.uid()))
  with check (exists (select 1 from public.works w where w.id = work_id and w.author_id = auth.uid()));
drop policy if exists chapters_delete_own on public.chapters;
create policy chapters_delete_own on public.chapters for delete to authenticated
  using (exists (select 1 from public.works w where w.id = work_id and w.author_id = auth.uid()));

create table if not exists public.reads(
  work_id uuid not null references public.works(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (work_id, user_id)
);
alter table public.reads enable row level security;
drop policy if exists reads_read on public.reads;
create policy reads_read on public.reads for select to authenticated using (true);
drop policy if exists reads_insert_own on public.reads;
create policy reads_insert_own on public.reads for insert to authenticated with check (user_id = auth.uid());

create table if not exists public.favorites(
  work_id uuid not null references public.works(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, work_id)
);
alter table public.favorites enable row level security;
drop policy if exists favorites_read_own on public.favorites;
create policy favorites_read_own on public.favorites for select to authenticated using (user_id = auth.uid());
drop policy if exists favorites_insert_own on public.favorites;
create policy favorites_insert_own on public.favorites for insert to authenticated with check (user_id = auth.uid());
drop policy if exists favorites_delete_own on public.favorites;
create policy favorites_delete_own on public.favorites for delete to authenticated using (user_id = auth.uid());

-- Storage: bucket público "oboro"; cada usuário só grava/apaga na própria pasta (<uid>/...)
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('oboro', 'oboro', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists oboro_upload_own on storage.objects;
create policy oboro_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'oboro' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists oboro_delete_own on storage.objects;
create policy oboro_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'oboro' and (storage.foldername(name))[1] = auth.uid()::text);
