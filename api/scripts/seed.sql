-- Lokale Testdaten. Alle Personen sind erfunden. Läuft nur gegen die lokale
-- Docker-Datenbank (siehe seed.ts).
--
-- Anmeldung: E-Mail aus der Liste, Passwort für alle "braun".
-- Petra Vogt hat bewusst noch kein Konto, Karl Maier ist deaktiviert.

create temporary table seed_people (
  firstname text, lastname text, email text, team text, role text, leads boolean,
  workdays integer[], has_login boolean, active boolean
) on commit drop;

insert into seed_people values
  ('Ruben',  'Admin',    'ruben@braun.local',          'Büro',      'admin',       false, array[1,2,3,4,5], true,  true),
  ('Andrea', 'Braun',    'andrea.braun@braun.local',   'Büro',      'admin',       false, array[1,2,3,4,5], true,  true),
  ('Sabine', 'Keller',   'sabine.keller@braun.local',  'Büro',      'mitarbeiter', false, array[1,2,3,4],   true,  true),  -- Mo–Do
  ('Thomas', 'Wagner',   'thomas.wagner@braun.local',  'Werkstatt', 'mitarbeiter', true,  array[1,2,3,4,5], true,  true),
  ('Mehmet', 'Yilmaz',   'mehmet.yilmaz@braun.local',  'Werkstatt', 'mitarbeiter', false, array[1,2,3,4,5], true,  true),
  ('Lukas',  'Brenner',  'lukas.brenner@braun.local',  'Werkstatt', 'mitarbeiter', false, array[1,2,3,4,5], true,  true),
  ('Julia',  'Hartmann', 'julia.hartmann@braun.local', 'Verkauf',   'mitarbeiter', true,  array[1,2,3,4,5], true,  true),
  ('Daniel', 'Schmid',   'daniel.schmid@braun.local',  'Verkauf',   'mitarbeiter', false, array[2,3,4,5,6], true,  true),  -- Di–Sa
  ('Petra',  'Vogt',     'petra.vogt@braun.local',     'Lager',     'mitarbeiter', false, array[1,2,3,4,5], false, true),  -- Team ohne Leitung
  ('Karl',   'Maier',    'karl.maier@braun.local',     'Lager',     'mitarbeiter', false, array[1,2,3,4,5], true,  false);

-- Anmeldekonten (Supabase Auth)
with new_users as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  select
    '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
    email, extensions.crypt('braun', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  from seed_people where has_login
  returning id, email
)
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now()
from new_users;

insert into public.bp_teams (name) select distinct team from seed_people;

insert into public.bp_employees (firstname, lastname, email, team_id, role, workdays, active, auth_user_id)
select p.firstname, p.lastname, p.email, t.id, p.role, p.workdays, p.active, u.id
from seed_people p
join public.bp_teams t on t.name = p.team
left join auth.users u on u.email = p.email;

update public.bp_teams t set lead_id = e.id
from seed_people p join public.bp_employees e on e.email = p.email
where p.leads and t.name = p.team;

-- Urlaubsanspruch für Vorjahr, laufendes und folgendes Jahr: 30 Tage.
-- Lukas nimmt 5 Tage ins Folgejahr mit, gültig bis 31. März.
insert into public.bp_allowances (employee_id, year, days, carry, carry_until)
select e.id, y, 30,
       case when e.email = 'lukas.brenner@braun.local' and y = extract(year from current_date)::int + 1 then 5 else 0 end,
       make_date(y, 3, 31)
from public.bp_employees e
cross join generate_series(extract(year from current_date)::int - 1, extract(year from current_date)::int + 1) as y;
