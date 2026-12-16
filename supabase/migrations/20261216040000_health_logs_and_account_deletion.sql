-- Daily weight and symptom diary.
create table public.health_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  logged_on date not null,
  weight_kg numeric(5,1) check (weight_kg is null or weight_kg between 20 and 350),
  symptoms text[] not null default '{}',
  swelling boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, logged_on)
);
create index on public.health_logs (user_id, logged_on desc);

alter table public.health_logs enable row level security;
create policy "own health logs" on public.health_logs
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Lets a signed-in patient permanently delete their own account and all data
-- (every table cascades from auth.users). LGPD: right to deletion.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
