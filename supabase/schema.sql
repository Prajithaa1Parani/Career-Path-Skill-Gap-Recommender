-- =============================================================
-- CareerLens database schema (Supabase / PostgreSQL)
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run
-- Safe to run again: it only creates what is missing.
-- =============================================================


-- -------------------------------------------------------------
-- 1. ANALYSES: one row per saved CareerLens result
-- -------------------------------------------------------------
create table if not exists public.analyses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  source      text not null check (source in ('text', 'pdf')),
  input_text  text check (char_length(input_text) <= 5000),   -- pasted skills (text source)
  file_name   text check (char_length(file_name) <= 255),     -- original PDF name (pdf source)
  resume_path text,                                           -- path in the "resumes" storage bucket
  result      jsonb not null                                  -- full analysis returned by the API
);

create index if not exists analyses_user_created_idx
  on public.analyses (user_id, created_at desc);


-- -------------------------------------------------------------
-- 2. CHAT_MESSAGES: AI Career Advisor conversation per analysis
-- -------------------------------------------------------------
create table if not exists public.chat_messages (
  id          bigint generated always as identity primary key,
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  role        text not null check (role in ('user', 'assistant')),
  text        text not null check (char_length(text) <= 20000)
);

create index if not exists chat_messages_analysis_idx
  on public.chat_messages (analysis_id, created_at);


-- -------------------------------------------------------------
-- 3. ROW LEVEL SECURITY: every user sees only their own data
-- -------------------------------------------------------------
alter table public.analyses      enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "Own analyses: read"   on public.analyses;
drop policy if exists "Own analyses: insert" on public.analyses;
drop policy if exists "Own analyses: delete" on public.analyses;

create policy "Own analyses: read"   on public.analyses
  for select to authenticated using (user_id = auth.uid());
create policy "Own analyses: insert" on public.analyses
  for insert to authenticated with check (user_id = auth.uid());
create policy "Own analyses: delete" on public.analyses
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Own messages: read"   on public.chat_messages;
drop policy if exists "Own messages: insert" on public.chat_messages;

create policy "Own messages: read"   on public.chat_messages
  for select to authenticated using (user_id = auth.uid());
-- A message may only be attached to one of the user's own analyses
create policy "Own messages: insert" on public.chat_messages
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.analyses a
      where a.id = analysis_id and a.user_id = auth.uid()
    )
  );


-- -------------------------------------------------------------
-- 4. STORAGE: private "resumes" bucket for uploaded PDFs
-- Files are stored as <user id>/<random id>.pdf
-- -------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 2097152, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 2097152,
      allowed_mime_types = array['application/pdf'];

drop policy if exists "Own resumes: read"   on storage.objects;
drop policy if exists "Own resumes: upload" on storage.objects;
drop policy if exists "Own resumes: delete" on storage.objects;

create policy "Own resumes: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Own resumes: upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Own resumes: delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
