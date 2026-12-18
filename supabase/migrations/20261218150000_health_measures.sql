-- Other measurements the patient can record: blood glucose, heart rate,
-- sleep and physical activity. One row per measurement.
--
-- The patient reads and writes only their own rows. The doctor reads them only
-- for patients who share their data, and only with two-step verification
-- (private.is_doctor() checks aal2), like every other clinical table.

create table public.health_measures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('glicemia', 'frequencia', 'sono', 'atividade')),
  value numeric(6,1) not null,
  -- glicemia: jejum, antes_refeicao, depois_refeicao, outro; atividade: the activity
  context text check (char_length(context) <= 60),
  note text check (char_length(note) <= 300),
  measured_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint health_measures_range check (
    (kind = 'glicemia' and value between 20 and 600)       -- mg/dL
    or (kind = 'frequencia' and value between 25 and 250)  -- bpm
    or (kind = 'sono' and value between 0 and 16)          -- hours
    or (kind = 'atividade' and value between 1 and 600)    -- minutes
  )
);
create index on public.health_measures (user_id, kind, measured_at desc);
alter table public.health_measures enable row level security;

create policy "own health measures" on public.health_measures
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "doctor reads consenting health measures" on public.health_measures
  for select using ((select private.is_doctor()) and private.shares_with_doctor(user_id));
