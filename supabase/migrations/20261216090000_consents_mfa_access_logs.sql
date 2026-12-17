-- Clinic staff must be signed in with two-factor (aal2) to see anything clinical.
create or replace function private.is_doctor() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'doctor');
$$;
create or replace function private.is_clinic_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and exists (select 1 from public.profiles where id = (select auth.uid()) and role in ('doctor', 'secretary'));
$$;

-- Accepted terms (LGPD): which document, which version, when.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  document text not null check (document in ('termos_e_privacidade')),
  version text not null check (char_length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  unique (user_id, document, version)
);
alter table public.consents enable row level security;
create policy "user reads own consents" on public.consents for select using ((select auth.uid()) = user_id);
create policy "user records own consent" on public.consents for insert with check ((select auth.uid()) = user_id);

-- Who on the clinic side opened which patient's record, and when.
create table public.access_logs (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users (id) on delete cascade,
  actor_name text,
  actor_role text not null,
  patient_id uuid references auth.users (id) on delete cascade,
  action text not null check (action in ('abriu_ficha', 'viu_lista', 'abriu_documento', 'enviou_documento', 'editou_plano')),
  created_at timestamptz not null default now()
);
create index on public.access_logs (patient_id, created_at desc);
alter table public.access_logs enable row level security;
create policy "patient reads accesses to own data" on public.access_logs for select using ((select auth.uid()) = patient_id);
create policy "doctor reads access log" on public.access_logs for select using ((select private.is_doctor()));

create function public.log_access(p_patient uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
  v_name text;
begin
  select role, full_name into v_role, v_name from public.profiles where id = (select auth.uid());
  if v_role not in ('doctor', 'secretary') or coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'not allowed';
  end if;
  insert into public.access_logs (actor_id, actor_name, actor_role, patient_id, action)
  values ((select auth.uid()), v_name, v_role, p_patient, p_action);
end;
$$;
revoke execute on function public.log_access(uuid, text) from public, anon;
grant execute on function public.log_access(uuid, text) to authenticated;
