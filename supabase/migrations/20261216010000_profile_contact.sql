-- Patient contact details (phone and address), editable on "Meus dados".
alter table public.profiles
  add column phone text,
  add column cep text,
  add column street text,
  add column street_number text,
  add column complement text,
  add column district text,
  add column city text,
  add column state text check (state is null or state ~ '^[A-Z]{2}$'),
  add column updated_at timestamptz not null default now();
