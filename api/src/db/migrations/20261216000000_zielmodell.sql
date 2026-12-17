-- Zielmodell: Teams als eigene Tabelle, Führungskraft über die Team-Zuordnung,
-- halbe Tage, und der Browser kommt nicht mehr direkt an die Tabellen.

-- 1. Alter Zugriffsweg: Regeln und Funktionen des bisherigen Portals entfernen.
--    Row Level Security bleibt an und hat danach keine Regel mehr: Über die
--    Supabase-Datenschnittstelle ist damit nichts mehr lesbar. Das Backend
--    verbindet sich als Eigentümer und ist davon nicht betroffen.
drop policy if exists bp_read on public.bp_employees;
drop policy if exists bp_read on public.bp_absences;
drop policy if exists bp_read on public.bp_allowances;
drop policy if exists bp_read on public.bp_holidays;
drop policy if exists bp_read on public.bp_calendar_years;
drop policy if exists bp_read on public.bp_audit;
drop function if exists public.bp_mutate(text, jsonb);
drop function if exists public.bp_check_balance(uuid);
drop function if exists public.bp_claim_profile();
drop function if exists public.bp_can_read(uuid);
drop function if exists public.bp_me();

-- 2. Teams
create table public.bp_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 80),
  lead_id uuid references public.bp_employees(id),
  created_at timestamptz not null default now()
);

alter table public.bp_employees add column team_id uuid references public.bp_teams(id);

insert into public.bp_teams (name) select distinct department from public.bp_employees;
update public.bp_employees e set team_id = t.id from public.bp_teams t where t.name = e.department;

-- Bisher konnte eine Abteilung mehrere Teamleiter haben, ein Team hat genau eine
-- Leitung: Es wird die am längsten angelegte aktive Person übernommen.
update public.bp_teams t set lead_id = (
  select e.id from public.bp_employees e
  where e.team_id = t.id and e.role = 'teamleiter' and e.active
  order by e.created_at, e.id limit 1
);

update public.bp_employees set role = 'mitarbeiter' where role = 'teamleiter';
alter table public.bp_employees drop constraint if exists bp_employees_role_check;
alter table public.bp_employees add constraint bp_employees_role_check check (role in ('admin', 'mitarbeiter'));
alter table public.bp_employees alter column team_id set not null;
alter table public.bp_employees drop column department;

-- 3. Halbe Tage: gelten für den ersten bzw. letzten Tag eines Urlaubs.
alter table public.bp_absences
  add column half_start boolean not null default false,
  add column half_end boolean not null default false,
  add constraint bp_absences_half_check check (kind = 'vacation' or (not half_start and not half_end));

-- 4. Zwei gleichartige Abwesenheiten derselben Person dürfen sich nie überschneiden,
--    auch nicht bei gleichzeitigen Anfragen.
create extension if not exists btree_gist;
alter table public.bp_absences add constraint bp_absences_no_overlap
  exclude using gist (employee_id with =, kind with =, daterange(start_date, end_date, '[]') with &&)
  where (status not in ('Abgelehnt', 'Storniert'));

-- 5. Riegel für die Supabase-Datenschnittstelle
alter table public.bp_teams enable row level security;
alter table public.bp_employees enable row level security;
alter table public.bp_absences enable row level security;
alter table public.bp_allowances enable row level security;
alter table public.bp_holidays enable row level security;
alter table public.bp_calendar_years enable row level security;
alter table public.bp_audit enable row level security;
alter table public.bp_migrations enable row level security;

do $$
declare role_name text;
begin
  -- Die Rollen gibt es nur in Supabase, nicht in der einfachen Test-Datenbank.
  foreach role_name in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format(
        'revoke all on public.bp_teams, public.bp_employees, public.bp_absences, public.bp_allowances,
           public.bp_holidays, public.bp_calendar_years, public.bp_audit, public.bp_migrations from %I', role_name);
    end if;
  end loop;
end $$;
