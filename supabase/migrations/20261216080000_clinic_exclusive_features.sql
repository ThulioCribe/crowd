-- Clinic-exclusive features: secretary role, clinic notices, care plans,
-- doctor-issued documents (PDF copies in Storage) and patient requests.

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('patient', 'doctor', 'secretary'));

create function private.is_clinic_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role in ('doctor', 'secretary'));
$$;
revoke execute on function private.is_clinic_staff() from public, anon;
grant execute on function private.is_clinic_staff() to authenticated;

create table public.clinic_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  expires_on date,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.clinic_notices enable row level security;
create policy "signed-in users read notices" on public.clinic_notices for select to authenticated using (true);
create policy "staff manage notices" on public.clinic_notices for all to authenticated
  using ((select private.is_clinic_staff())) with check ((select private.is_clinic_staff()));

create table public.care_plans (
  patient_id uuid primary key references auth.users (id) on delete cascade,
  target_systolic smallint check (target_systolic between 80 and 200),
  target_diastolic smallint check (target_diastolic between 40 and 130),
  target_weight_kg numeric(5,1) check (target_weight_kg between 20 and 350),
  measure_freq text,
  instructions text check (char_length(instructions) <= 3000),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.care_plans enable row level security;
create policy "patient reads own plan" on public.care_plans for select using ((select auth.uid()) = patient_id);
create policy "doctor reads consenting plans" on public.care_plans for select
  using ((select private.is_doctor()) and private.shares_with_doctor(patient_id));
create policy "doctor writes consenting plans" on public.care_plans for insert
  with check ((select private.is_doctor()) and private.shares_with_doctor(patient_id));
create policy "doctor updates consenting plans" on public.care_plans for update
  using ((select private.is_doctor()) and private.shares_with_doctor(patient_id))
  with check ((select private.is_doctor()) and private.shares_with_doctor(patient_id));

create table public.clinic_documents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('receita', 'exame', 'atestado', 'outro')),
  title text not null check (char_length(title) between 1 and 160),
  file_path text not null,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.clinic_documents (patient_id, created_at desc);
alter table public.clinic_documents enable row level security;
create policy "patient reads own documents" on public.clinic_documents for select using ((select auth.uid()) = patient_id);
create policy "doctor reads consenting documents" on public.clinic_documents for select
  using ((select private.is_doctor()) and private.shares_with_doctor(patient_id));
create policy "doctor adds documents" on public.clinic_documents for insert
  with check ((select private.is_doctor()) and private.shares_with_doctor(patient_id));
create policy "doctor deletes documents" on public.clinic_documents for delete using ((select private.is_doctor()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png']);
create policy "patient reads own document files" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "doctor reads consenting document files" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (select private.is_doctor()) and private.shares_with_doctor(((storage.foldername(name))[1])::uuid));
create policy "doctor uploads document files" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (select private.is_doctor()) and private.shares_with_doctor(((storage.foldername(name))[1])::uuid));
create policy "doctor deletes document files" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (select private.is_doctor()));

create table public.patient_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  patient_name text,
  patient_phone text,
  kind text not null check (kind in ('retorno', 'receita', 'exame', 'outro')),
  message text check (char_length(message) <= 1000),
  status text not null default 'aberto' check (status in ('aberto', 'em_andamento', 'concluido')),
  reply text check (char_length(reply) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.patient_requests (status, created_at desc);
alter table public.patient_requests enable row level security;
create policy "patient reads own requests" on public.patient_requests for select using ((select auth.uid()) = patient_id);
create policy "patient creates own requests" on public.patient_requests for insert
  with check ((select auth.uid()) = patient_id and status = 'aberto' and reply is null);
create policy "staff reads requests" on public.patient_requests for select using ((select private.is_clinic_staff()));
create policy "staff updates requests" on public.patient_requests for update
  using ((select private.is_clinic_staff())) with check ((select private.is_clinic_staff()));

create function public.guard_request_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.patient_id is distinct from old.patient_id or new.kind is distinct from old.kind
     or new.message is distinct from old.message or new.patient_name is distinct from old.patient_name
     or new.patient_phone is distinct from old.patient_phone or new.created_at is distinct from old.created_at then
    raise exception 'Somente status e resposta podem ser alterados.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.guard_request_update() from public, anon, authenticated;
create trigger guard_request_update before update on public.patient_requests
  for each row execute function public.guard_request_update();

create function public.stamp_care_plan() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.stamp_care_plan() from public, anon, authenticated;
create trigger stamp_care_plan before insert or update on public.care_plans
  for each row execute function public.stamp_care_plan();

-- Give the secretary access (after she creates her account in the app):
--   update public.profiles set role = 'secretary' where email = 'EMAIL_DA_SECRETARIA';
