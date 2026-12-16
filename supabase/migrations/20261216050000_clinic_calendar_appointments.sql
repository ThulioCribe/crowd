-- Appointments booked by the clinic in Google Calendar (synced by the
-- sync-clinic-calendar Edge Function) appear read-only for the patient.
alter table public.appointments
  add column source text not null default 'patient' check (source in ('patient', 'clinic')),
  add column external_id text unique;

drop policy "own appointments" on public.appointments;

create policy "read own appointments" on public.appointments
  for select using ((select auth.uid()) = user_id);
create policy "patient creates own appointments" on public.appointments
  for insert with check ((select auth.uid()) = user_id and source = 'patient');
create policy "patient updates own appointments" on public.appointments
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "patient deletes own appointments" on public.appointments
  for delete using ((select auth.uid()) = user_id and source = 'patient');

create function public.guard_clinic_appointments() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.source = 'clinic' and (select auth.role()) = 'authenticated' then
    if new.title is distinct from old.title
      or new.kind is distinct from old.kind
      or new.scheduled_at is distinct from old.scheduled_at
      or new.location is distinct from old.location
      or new.notes is distinct from old.notes
      or new.source is distinct from old.source
      or new.external_id is distinct from old.external_id
      or new.user_id is distinct from old.user_id then
      raise exception 'Agendamentos do consultório só podem ser marcados como realizados.';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_clinic_appointments() from public, anon, authenticated;

create trigger guard_clinic_appointments
  before update on public.appointments
  for each row execute function public.guard_clinic_appointments();
