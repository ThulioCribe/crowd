-- Patient's appointments and exams, with local reminders on the phone.
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('consulta', 'exame')),
  title text not null,
  scheduled_at timestamptz not null,
  location text,
  notes text,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.appointments (user_id, scheduled_at);

alter table public.appointments enable row level security;
create policy "own appointments" on public.appointments
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
