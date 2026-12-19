-- Indexes for foreign keys that had none (Supabase performance advisor).
-- They speed up "patient reads own requests" and the cascades/updates that run
-- when an account is deleted. Additive only: no data or policy changes.
create index if not exists patient_requests_patient_id_created_at_idx on public.patient_requests (patient_id, created_at desc);
create index if not exists access_logs_actor_id_idx on public.access_logs (actor_id);
create index if not exists app_errors_user_id_idx on public.app_errors (user_id);
create index if not exists care_plans_updated_by_idx on public.care_plans (updated_by);
create index if not exists clinic_documents_created_by_idx on public.clinic_documents (created_by);
create index if not exists clinic_notices_created_by_idx on public.clinic_notices (created_by);
