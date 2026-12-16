-- Patients' own rows can never pose as clinic rows (source/external_id are set by the sync only).
create or replace function public.guard_clinic_appointments() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.role()) = 'authenticated' then
    if tg_op = 'UPDATE' and old.source = 'clinic' then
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
    else
      new.source := 'patient';
      new.external_id := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger guard_clinic_appointments on public.appointments;
create trigger guard_clinic_appointments
  before insert or update on public.appointments
  for each row execute function public.guard_clinic_appointments();
