-- Push notifications for the clinic team (doctor and secretary).
--
-- The doctor is warned when a patient who shares their data records a very
-- high blood pressure (180/110 or more) or chest pain / fainting in the diary.
-- The doctor and the secretary are warned when a patient sends a new request.
--
-- Same outbox as the patient messages (public.push_outbox), with an audience:
--   patient  patient_id receives it (null: every patient), as before
--   doctors  every doctor; patient_id is the patient the message is about
--   staff    every doctor and secretary; patient_id as above

alter table public.push_outbox
  add column audience text not null default 'patient' check (audience in ('patient', 'doctors', 'staff')),
  add column kind text;
create index on public.push_outbox (patient_id, kind, created_at);

-- Queues one message for the clinic team. p_quiet skips it if the same alert
-- about the same patient was queued within that interval, so a patient who
-- measures three times in a row does not ring the doctor's phone three times.
create function private.queue_staff_push(
  p_audience text, p_patient uuid, p_kind text, p_title text, p_body text, p_url text, p_quiet interval default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_quiet is not null and exists (
    select 1 from public.push_outbox
    where audience = p_audience and patient_id = p_patient and kind = p_kind and created_at > now() - p_quiet
  ) then
    return;
  end if;
  insert into public.push_outbox (audience, patient_id, kind, title, body, url)
  values (p_audience, p_patient, p_kind, p_title, p_body, p_url);
exception when others then
  raise warning 'queue_staff_push failed: %', sqlerrm;
end;
$$;
revoke execute on function private.queue_staff_push(text, uuid, text, text, text, text, interval) from public, anon, authenticated;

create function private.patient_label(p_patient uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(trim(full_name), ''), 'Um paciente') from public.profiles where id = p_patient;
$$;
revoke execute on function private.patient_label(uuid) from public, anon, authenticated;

-- Very high pressure. Readings sent late from the offline queue (measured more
-- than a day ago) do not alert: the news would be old.
create function private.push_on_high_pressure() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.systolic >= 180 or new.diastolic >= 110)
     and new.measured_at > now() - interval '1 day'
     and private.shares_with_doctor(new.user_id) then
    perform private.queue_staff_push(
      'doctors', new.user_id, 'pressao_alta',
      'Alerta: pressão muito alta',
      coalesce(private.patient_label(new.user_id), 'Um paciente') || ' anotou uma pressão de 180/110 ou mais. Toque para ver a ficha.',
      '/paciente/' || new.user_id,
      interval '6 hours');
  end if;
  return null;
end;
$$;
create trigger push_on_high_pressure after insert on public.pressure_readings
  for each row execute function private.push_on_high_pressure();

-- Chest pain or fainting newly marked in today's (or yesterday's) diary.
create function private.push_on_urgent_symptom() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new text[] := array(
    select s from unnest(new.symptoms) s
    where s in ('Dor no peito', 'Desmaio')
      and (tg_op = 'INSERT' or not s = any (coalesce(old.symptoms, '{}')))
  );
begin
  if cardinality(v_new) > 0
     and new.logged_on >= (now() at time zone 'America/Sao_Paulo')::date - 1
     and private.shares_with_doctor(new.user_id) then
    perform private.queue_staff_push(
      'doctors', new.user_id, 'sintoma_urgente',
      'Alerta do diário',
      coalesce(private.patient_label(new.user_id), 'Um paciente') || ' anotou ' || lower(array_to_string(v_new, ' e ')) || ' no diário. Toque para ver a ficha.',
      '/paciente/' || new.user_id,
      interval '12 hours');
  end if;
  return null;
end;
$$;
create trigger push_on_urgent_symptom after insert or update of symptoms on public.health_logs
  for each row execute function private.push_on_urgent_symptom();

-- New request from a patient: the secretary and the doctor both see Pedidos.
create function private.push_on_new_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_staff_push(
    'staff', new.patient_id, 'pedido',
    'Novo pedido de paciente',
    coalesce(nullif(trim(new.patient_name), ''), private.patient_label(new.patient_id), 'Um paciente') || ' pediu ' ||
      case new.kind
        when 'retorno' then 'um retorno'
        when 'receita' then 'a renovação de uma receita'
        when 'exame' then 'um pedido de exame'
        else 'ajuda ao consultório' end || '. Toque para ver.',
    '/medico?aba=pedidos');
  return null;
end;
$$;
create trigger push_on_new_request after insert on public.patient_requests
  for each row execute function private.push_on_new_request();

revoke execute on function private.push_on_high_pressure(), private.push_on_urgent_symptom(), private.push_on_new_request()
  from public, anon, authenticated;
