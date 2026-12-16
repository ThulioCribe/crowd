-- Ritmo: initial schema. Each patient sees and edits only their own rows.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create table public.pressure_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  systolic smallint not null check (systolic between 50 and 300),
  diastolic smallint not null check (diastolic between 30 and 200),
  pulse smallint check (pulse between 20 and 250),
  measured_at timestamptz not null default now(),
  note text
);
create index on public.pressure_readings (user_id, measured_at desc);

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  dose text,
  times text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.medications (user_id);

alter table public.profiles enable row level security;
alter table public.pressure_readings enable row level security;
alter table public.medications enable row level security;

create policy "own profile" on public.profiles
  for all using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "own readings" on public.pressure_readings
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own medications" on public.medications
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Create the profile row when a patient signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- The trigger function must not be callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
