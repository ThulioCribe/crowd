-- Clinic calendar read by the sync function, reused for a few minutes.
-- RLS on with no policies: only the service role (the function) can touch it.
create table public.calendar_cache (
  id smallint primary key default 1 check (id = 1),
  fetched_at timestamptz not null,
  events jsonb not null
);
alter table public.calendar_cache enable row level security;

-- Errors that happen on patients' phones, read in the Supabase dashboard.
create table public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  message text not null check (char_length(message) <= 500),
  stack text check (char_length(stack) <= 4000),
  screen text check (char_length(screen) <= 120),
  platform text check (char_length(platform) <= 40),
  app_version text check (char_length(app_version) <= 40),
  is_fatal boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.app_errors (created_at desc);
alter table public.app_errors enable row level security;
create policy "signed-in users report errors" on public.app_errors
  for insert to authenticated with check (user_id is null or user_id = (select auth.uid()));

create or replace function private.prune_app_errors() returns void
language sql security definer set search_path = '' as $$
  delete from public.app_errors where created_at < now() - interval '90 days';
$$;
