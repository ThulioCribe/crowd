-- Clinic push notifications.
--
-- 1. push_tokens: the Expo push token of each patient's phone, registered by the app.
-- 2. push_outbox: messages waiting to be sent. Triggers on the clinic tables
--    write them, so the text is decided here and never by the client. The
--    edge function send-push empties the outbox through the Expo push service.
-- Messages are generic on purpose: nothing clinical shows on a locked screen.

create table public.push_tokens (
  token text primary key check (char_length(token) between 10 and 200),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy "user reads own tokens" on public.push_tokens for select using ((select auth.uid()) = user_id);
-- Writes go through the two functions below: a phone that changes account
-- must move its token to the new user, which RLS alone would not allow.

create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in';
  end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, (select auth.uid()), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid());
$$;
revoke execute on function public.unregister_push_token(text) from public, anon;
grant execute on function public.unregister_push_token(text) to authenticated;

create table public.push_outbox (
  id bigint generated always as identity primary key,
  -- null sends to every patient (clinic notices).
  patient_id uuid references auth.users (id) on delete cascade,
  title text not null,
  body text not null,
  url text not null default '/consultorio',
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  result text
);
create index on public.push_outbox (created_at) where sent_at is null;
alter table public.push_outbox enable row level security;
-- No policies: only the service role (send-push) reads it.

-- Hands out up to p_limit pending messages to one send-push run. A message
-- claimed by a run that died is handed out again after 10 minutes; messages
-- older than a day are dropped, since the news would arrive too late.
create function public.claim_push_outbox(p_limit integer default 200)
returns setof public.push_outbox
language plpgsql security definer set search_path = '' as $$
begin
  update public.push_outbox set sent_at = now(), result = 'expired'
  where sent_at is null and created_at < now() - interval '1 day';
  return query
  update public.push_outbox o set claimed_at = now()
  where o.id in (
    select id from public.push_outbox
    where sent_at is null and (claimed_at is null or claimed_at < now() - interval '10 minutes')
    order by id
    limit p_limit
    for update skip locked
  )
  returning o.*;
end;
$$;
revoke execute on function public.claim_push_outbox(integer) from public, anon, authenticated;
grant execute on function public.claim_push_outbox(integer) to service_role;

-- Triggers. Each one only queues a message; if that fails, the clinic's
-- action still goes through.
create function private.queue_push(p_patient uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_outbox (patient_id, title, body) values (p_patient, p_title, p_body);
exception when others then
  raise warning 'queue_push failed: %', sqlerrm;
end;
$$;
revoke execute on function private.queue_push(uuid, text, text) from public, anon, authenticated;

create function private.push_on_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_push(null, 'Recado do consultório', left(new.title, 120));
  return null;
end;
$$;
create trigger push_on_notice after insert on public.clinic_notices
  for each row execute function private.push_on_notice();

create function private.push_on_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := case new.kind
    when 'retorno' then 'Seu pedido de retorno'
    when 'receita' then 'Seu pedido de renovação de receita'
    when 'exame' then 'Seu pedido de exame'
    else 'Seu pedido' end;
  v_status text := case new.status
    when 'em_andamento' then 'está em andamento'
    when 'concluido' then 'foi concluído'
    else 'foi recebido' end;
begin
  if new.status is distinct from old.status then
    perform private.queue_push(new.patient_id, 'Pedido ao consultório', v_kind || ' ' || v_status || '. Toque para ver.');
  elsif new.reply is distinct from old.reply and new.reply is not null then
    perform private.queue_push(new.patient_id, 'Pedido ao consultório', 'O consultório respondeu ao s' || substr(v_kind, 2) || '. Toque para ver.');
  end if;
  return null;
end;
$$;
create trigger push_on_request after update on public.patient_requests
  for each row execute function private.push_on_request();

create function private.push_on_document() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_push(new.patient_id, 'Novo documento do consultório', 'Chegou um documento para você em Meu consultório. Toque para abrir.');
  return null;
end;
$$;
create trigger push_on_document after insert on public.clinic_documents
  for each row execute function private.push_on_document();

create function private.push_on_care_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.target_systolic, new.target_diastolic, new.target_weight_kg, new.measure_freq, new.instructions)
     is not distinct from (old.target_systolic, old.target_diastolic, old.target_weight_kg, old.measure_freq, old.instructions) then
    return null;
  end if;
  perform private.queue_push(new.patient_id, 'Plano de cuidado atualizado', 'O médico atualizou o seu plano de cuidado. Toque para ver.');
  return null;
end;
$$;
create trigger push_on_care_plan after insert or update on public.care_plans
  for each row execute function private.push_on_care_plan();

revoke execute on function private.push_on_notice(), private.push_on_request(), private.push_on_document(), private.push_on_care_plan()
  from public, anon, authenticated;
