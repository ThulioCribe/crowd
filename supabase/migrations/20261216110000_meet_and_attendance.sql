-- Online appointments (Google Meet link) and attendance confirmation by the patient.

alter table public.appointments
  add column meet_url text check (meet_url is null or meet_url like 'https://meet.google.com/%'),
  add column attendance text check (attendance in ('confirmed', 'cancel_requested')),
  add column attendance_at timestamptz;

-- Clinic rows: the patient may only mark done and answer attendance.
-- A rescheduled appointment (new time from the sync) asks for confirmation again.
create or replace function public.guard_clinic_appointments() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.scheduled_at is distinct from old.scheduled_at then
    new.attendance := null;
    new.attendance_at := null;
  end if;

  if (select auth.role()) = 'authenticated' then
    if tg_op = 'UPDATE' and old.source = 'clinic' then
      if new.title is distinct from old.title
        or new.kind is distinct from old.kind
        or new.scheduled_at is distinct from old.scheduled_at
        or new.location is distinct from old.location
        or new.notes is distinct from old.notes
        or new.meet_url is distinct from old.meet_url
        or new.source is distinct from old.source
        or new.external_id is distinct from old.external_id
        or new.user_id is distinct from old.user_id then
        raise exception 'Agendamentos do consultório só podem ser marcados como realizados ou confirmados.';
      end if;
      if new.attendance is distinct from old.attendance then
        new.attendance_at := now();
      end if;
    else
      new.source := 'patient';
      new.external_id := null;
      new.meet_url := null;
      new.attendance := null;
      new.attendance_at := null;
    end if;
  end if;
  return new;
end;
$$;

-- Upcoming clinic appointments with each patient's answer, for the doctor and the secretary
-- (two-step verification required through private.is_clinic_staff).
create function public.clinic_agenda(days integer default 14)
returns table (
  id uuid,
  scheduled_at timestamptz,
  title text,
  kind text,
  meet_url text,
  attendance text,
  attendance_at timestamptz,
  patient_name text,
  patient_phone text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_clinic_staff() then
    raise exception 'Acesso restrito ao consultório.';
  end if;
  return query
    select a.id, a.scheduled_at, a.title, a.kind, a.meet_url, a.attendance, a.attendance_at,
           p.full_name, p.phone
    from public.appointments a
    left join public.profiles p on p.id = a.user_id
    where a.source = 'clinic'
      and not a.done
      and a.scheduled_at >= now() - interval '2 hours'
      and a.scheduled_at < now() + make_interval(days => least(greatest(days, 1), 60))
    order by a.scheduled_at;
end;
$$;
revoke execute on function public.clinic_agenda(integer) from public, anon;
grant execute on function public.clinic_agenda(integer) to authenticated;
