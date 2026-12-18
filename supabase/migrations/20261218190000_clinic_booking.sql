-- Booking from the app: the doctor or the secretary books a patient in the
-- clinic Google Calendar from the Agenda tab (Edge Function clinic-calendar).
-- The function asks the database, with the caller's own session, whether the
-- caller is clinic staff who finished two-step verification.
create function public.clinic_session_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2' and private.is_clinic_staff();
$$;
revoke execute on function public.clinic_session_ok() from public, anon;
grant execute on function public.clinic_session_ok() to authenticated;
