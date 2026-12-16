-- Medication details (instructions, stock) and a log of doses taken.
alter table public.medications
  add column instructions text,
  add column stock integer check (stock is null or stock >= 0),
  add column pills_per_dose numeric(4,1) not null default 1 check (pills_per_dose > 0);

create table public.medication_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  medication_id uuid not null references public.medications (id) on delete cascade,
  scheduled_time text not null check (scheduled_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  taken_on date not null,
  taken_at timestamptz not null default now(),
  unique (medication_id, scheduled_time, taken_on)
);
create index on public.medication_logs (user_id, taken_on desc);
create index on public.medication_logs (medication_id);

alter table public.medication_logs enable row level security;
create policy "own medication logs" on public.medication_logs
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
