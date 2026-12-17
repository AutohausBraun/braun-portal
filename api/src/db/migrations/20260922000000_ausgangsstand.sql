-- Ausgangsstand: die Tabellen des bisherigen Portals (legacy/database.sql), ohne
-- dessen Funktionen und Zugriffsregeln. In der Produktion existieren die Tabellen
-- bereits; dort ändert diese Datei nichts.
create table if not exists public.bp_employees (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id),
  firstname text not null check (length(trim(firstname)) between 1 and 80),
  lastname text not null check (length(trim(lastname)) between 1 and 80),
  email text not null unique check (email = lower(trim(email)) and position('@' in email) > 1),
  department text not null check (length(trim(department)) between 1 and 80),
  role text not null default 'mitarbeiter' check (role in ('admin', 'teamleiter', 'mitarbeiter')),
  active boolean not null default true,
  workdays integer[] not null default array[1,2,3,4,5]
    check (cardinality(workdays) > 0 and workdays <@ array[1,2,3,4,5,6,7]),
  created_at timestamptz not null default now()
);

create table if not exists public.bp_holidays (
  day date primary key,
  name text not null check (length(trim(name)) between 1 and 120)
);

create table if not exists public.bp_calendar_years (
  year integer primary key check (year between 2020 and 2100),
  region text not null
);

create table if not exists public.bp_allowances (
  employee_id uuid references public.bp_employees(id),
  year integer check (year between 2020 and 2100),
  days integer not null check (days between 0 and 366),
  carry integer not null default 0 check (carry between 0 and 366),
  carry_until date not null,
  primary key (employee_id, year),
  check (extract(year from carry_until) = year)
);

create table if not exists public.bp_absences (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.bp_employees(id),
  kind text not null check (kind in ('vacation', 'sick')),
  start_date date not null,
  end_date date not null,
  status text not null check (status in ('Offen', 'Genehmigt', 'Abgelehnt', 'Gemeldet', 'Storniert')),
  note text not null default '' check (length(note) <= 500),
  decision_note text not null default '' check (length(decision_note) <= 500),
  booked_dates date[] not null default '{}',
  request_key uuid not null unique,
  created_by uuid references public.bp_employees(id),
  decided_by uuid references public.bp_employees(id),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (end_date >= start_date and end_date - start_date <= 730),
  check ((kind = 'vacation' and status <> 'Gemeldet') or (kind = 'sick' and status in ('Gemeldet', 'Storniert')))
);
create index if not exists bp_absences_employee on public.bp_absences(employee_id, start_date, end_date);

create table if not exists public.bp_audit (
  id bigint generated always as identity primary key,
  actor uuid references public.bp_employees(id),
  action text not null,
  record_id text,
  created_at timestamptz not null default now()
);
