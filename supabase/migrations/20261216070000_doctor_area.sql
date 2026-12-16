-- Doctor area: role (set only by the clinic admin), patient consent, and
-- read-only access for the doctor to patients who agreed to share.
alter table public.profiles
  add column role text not null default 'patient' check (role in ('patient', 'doctor')),
  add column share_with_doctor boolean not null default false,
  add column share_consent_at timestamptz,
  add column email text;
update public.profiles p set email = u.email from auth.users u where u.id = p.id;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.email);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create function public.guard_profile_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.role()) = 'authenticated' then
    if tg_op = 'INSERT' then
      new.role := 'patient';
    elsif new.role is distinct from old.role then
      raise exception 'Não é permitido alterar o perfil de acesso.';
    end if;
    if new.share_with_doctor and (tg_op = 'INSERT' or not old.share_with_doctor) then
      new.share_consent_at := now();
    elsif not new.share_with_doctor then
      new.share_consent_at := null;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_profile_role() from public, anon, authenticated;
create trigger guard_profile_role
  before insert or update on public.profiles
  for each row execute function public.guard_profile_role();

-- RLS helpers live in a schema that is not exposed through the API.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create function private.is_doctor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'doctor');
$$;
create function private.shares_with_doctor(patient uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = patient and share_with_doctor);
$$;
revoke execute on function private.is_doctor() from public, anon;
revoke execute on function private.shares_with_doctor(uuid) from public, anon;
grant execute on function private.is_doctor() to authenticated;
grant execute on function private.shares_with_doctor(uuid) to authenticated;

create policy "doctor reads consenting profiles" on public.profiles
  for select using ((select private.is_doctor()) and share_with_doctor);
create policy "doctor reads consenting readings" on public.pressure_readings
  for select using ((select private.is_doctor()) and private.shares_with_doctor(user_id));
create policy "doctor reads consenting medications" on public.medications
  for select using ((select private.is_doctor()) and private.shares_with_doctor(user_id));
create policy "doctor reads consenting medication logs" on public.medication_logs
  for select using ((select private.is_doctor()) and private.shares_with_doctor(user_id));
create policy "doctor reads consenting appointments" on public.appointments
  for select using ((select private.is_doctor()) and private.shares_with_doctor(user_id));
create policy "doctor reads consenting health logs" on public.health_logs
  for select using ((select private.is_doctor()) and private.shares_with_doctor(user_id));

-- To give the doctor access (after he creates his account in the app):
--   update public.profiles set role = 'doctor' where email = 'EMAIL_DO_MEDICO';
