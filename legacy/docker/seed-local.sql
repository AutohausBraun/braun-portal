-- Lokale Testdaten, nur für die Docker-Umgebung. Niemals in einer echten
-- Datenbank ausführen. Alle Personen sind erfunden.
--
-- Anmeldung: E-Mail aus der Liste unten, Passwort für alle "braun".
-- Petra Vogt hat bewusst noch kein Konto (erste Anmeldung per Anmeldelink testen,
-- die E-Mail landet unter http://localhost:8025). Karl Maier ist deaktiviert.
--
-- Anträge, Entscheidungen und Kalenderänderungen laufen über bp_mutate, also
-- durch dieselben Prüfungen wie im Portal; dadurch entsteht auch das Audit-Protokoll.
-- Die meisten Zeiträume sind relativ zum Tag des Einspielens, damit die Übersicht
-- ("Heute im Urlaub", "Heute krank", offene Anträge) immer etwas zeigt.
begin;

-- 1. Personen -----------------------------------------------------------------
create temporary table seed_people (
  firstname text, lastname text, email text, department text, role text,
  workdays integer[], has_login boolean
) on commit drop;

insert into seed_people values
  ('Ruben',  'Admin',    'ruben@braun.local',          'Büro',      'admin',       array[1,2,3,4,5], true),
  ('Andrea', 'Braun',    'andrea.braun@braun.local',   'Büro',      'admin',       array[1,2,3,4,5], true),
  ('Sabine', 'Keller',   'sabine.keller@braun.local',  'Büro',      'mitarbeiter', array[1,2,3,4],   true),  -- Mo–Do
  ('Thomas', 'Wagner',   'thomas.wagner@braun.local',  'Werkstatt', 'teamleiter',  array[1,2,3,4,5], true),
  ('Mehmet', 'Yilmaz',   'mehmet.yilmaz@braun.local',  'Werkstatt', 'mitarbeiter', array[1,2,3,4,5], true),
  ('Lukas',  'Brenner',  'lukas.brenner@braun.local',  'Werkstatt', 'mitarbeiter', array[1,2,3,4,5], true),
  ('Julia',  'Hartmann', 'julia.hartmann@braun.local', 'Verkauf',   'teamleiter',  array[1,2,3,4,5], true),
  ('Daniel', 'Schmid',   'daniel.schmid@braun.local',  'Verkauf',   'mitarbeiter', array[2,3,4,5,6], true),  -- Di–Sa
  ('Petra',  'Vogt',     'petra.vogt@braun.local',     'Lager',     'mitarbeiter', array[1,2,3,4,5], false),
  ('Karl',   'Maier',    'karl.maier@braun.local',     'Lager',     'mitarbeiter', array[1,2,3,4,5], false);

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

-- Mitarbeiterprofile, direkt mit dem Anmeldekonto verknüpft
insert into public.bp_employees (firstname, lastname, email, department, role, workdays, auth_user_id)
select p.firstname, p.lastname, p.email, p.department, p.role, p.workdays, u.id
from seed_people p left join auth.users u on u.email = p.email;

-- Urlaubsanspruch für Vorjahr, laufendes und folgendes Jahr: 30 Tage, kein Übertrag
insert into public.bp_allowances (employee_id, year, days, carry, carry_until)
select e.id, y, 30, 0, make_date(y, 3, 31)
from public.bp_employees e
cross join generate_series(extract(year from current_date)::int - 1, extract(year from current_date)::int + 1) as y;

-- 2. Hilfsfunktionen: Aktionen "als" eine Person über bp_mutate ausführen ------
create function pg_temp.emp(mail text) returns uuid language sql as
$$ select id from public.bp_employees where email = mail || '@braun.local' $$;

create function pg_temp.act(actor text, operation text, payload jsonb) returns uuid language plpgsql as $$
declare result jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub',
    (select auth_user_id from public.bp_employees where email = actor || '@braun.local'))::text, true);
  result := public.bp_mutate(operation, payload);
  return nullif(result->>'id', '')::uuid;
end $$;

-- Urlaubsantrag oder Krankmeldung erfassen
create function pg_temp.absence(actor text, person text, kind text, first_day date, last_day date, note text default '')
returns uuid language sql as $$
  select pg_temp.act(actor, 'absence', jsonb_build_object('employee_id', pg_temp.emp(person), 'kind', kind,
    'start_date', first_day, 'end_date', last_day, 'note', note, 'request_key', gen_random_uuid()))
$$;

-- Genehmigen, ablehnen oder stornieren
create function pg_temp.decide(actor text, absence_id uuid, status text, note text default '')
returns uuid language sql as $$
  select pg_temp.act(actor, 'decision', jsonb_build_object('id', absence_id, 'status', status, 'decision_note', note))
$$;

-- 3. Szenarien ----------------------------------------------------------------
do $$
declare
  d date := current_date;
  y integer := extract(year from current_date)::int;
  a uuid;
begin
  -- Kalender: betriebliche freie Tage zusätzlich zu den gesetzlichen Feiertagen.
  -- Jede Kalenderänderung hebt die Bestätigung des Jahres auf; danach neu bestätigen.
  perform pg_temp.act('ruben', 'holiday', jsonb_build_object('day', make_date(y, 12, 24), 'name', 'Heiligabend (Betriebsruhe)'));
  perform pg_temp.act('ruben', 'holiday', jsonb_build_object('day', make_date(y, 12, 31), 'name', 'Silvester (Betriebsruhe)'));
  perform pg_temp.act('ruben', 'calendar', jsonb_build_object('year', y, 'region', 'Baden-Württemberg'));

  -- Übertrag mit Ablaufdatum: Lukas nimmt 5 Tage ins Folgejahr mit, gültig bis 31. März.
  perform pg_temp.act('ruben', 'allowance', jsonb_build_object('employee_id', pg_temp.emp('lukas.brenner'),
    'year', y + 1, 'days', 30, 'carry', 5, 'carry_until', make_date(y + 1, 3, 31)));
  a := pg_temp.absence('lukas.brenner', 'lukas.brenner', 'vacation', make_date(y + 1, 2, 8), make_date(y + 1, 2, 12), 'Resturlaub aus dem Vorjahr');
  perform pg_temp.decide('thomas.wagner', a, 'Genehmigt', 'Übertrag vor Ablauf genutzt.');

  -- Genehmigter Urlaub, der heute läuft ("Heute im Urlaub"); Teilzeit Mo–Do.
  a := pg_temp.absence('sabine.keller', 'sabine.keller', 'vacation', d - 3, d + 4, 'Familienbesuch');
  perform pg_temp.decide('ruben', a, 'Genehmigt', 'Viel Erholung!');

  -- Krankmeldung, die heute läuft ("Heute krank"), und eine ältere.
  perform pg_temp.absence('lukas.brenner', 'lukas.brenner', 'sick', d, d + 2);
  perform pg_temp.absence('sabine.keller', 'sabine.keller', 'sick', d - 40, d - 38);

  -- Offene Anträge: einer für die Teamleitung Verkauf, einer vom Teamleiter selbst
  -- (braucht einen Admin), einer vom Admin (braucht den zweiten Admin).
  perform pg_temp.absence('daniel.schmid', 'daniel.schmid', 'vacation', d + 14, d + 20, 'Kurzurlaub');
  perform pg_temp.absence('thomas.wagner', 'thomas.wagner', 'vacation', d + 20, d + 26);
  perform pg_temp.absence('ruben', 'ruben', 'vacation', d + 40, d + 46, 'Bitte durch Andrea freigeben');

  -- Vom Teamleiter genehmigt und abgelehnt, jeweils mit Kommentar.
  a := pg_temp.absence('mehmet.yilmaz', 'mehmet.yilmaz', 'vacation', d + 10, d + 16);
  perform pg_temp.decide('thomas.wagner', a, 'Genehmigt', 'Passt, Vertretung ist geklärt.');
  a := pg_temp.absence('mehmet.yilmaz', 'mehmet.yilmaz', 'vacation', d + 30, d + 36, 'Brückentage');
  perform pg_temp.decide('thomas.wagner', a, 'Abgelehnt', 'In der Woche sind schon zwei Kollegen abwesend.');

  -- Jahresübergreifender Urlaub über die Feiertage: bucht Tage in beiden Jahren,
  -- Feiertage und Betriebsruhe werden nicht abgezogen.
  a := pg_temp.absence('julia.hartmann', 'julia.hartmann', 'vacation', make_date(y, 12, 21), make_date(y + 1, 1, 8), 'Weihnachtsurlaub');
  perform pg_temp.decide('andrea.braun', a, 'Genehmigt');

  -- Stornierungen: eigener offener Antrag, irrtümliche Krankmeldung (durch Admin).
  a := pg_temp.absence('daniel.schmid', 'daniel.schmid', 'vacation', d + 50, d + 56);
  perform pg_temp.decide('daniel.schmid', a, 'Storniert', 'Termin hat sich erledigt.');
  a := pg_temp.absence('daniel.schmid', 'daniel.schmid', 'sick', d - 20, d - 19);
  perform pg_temp.decide('ruben', a, 'Storniert', 'Irrtümlich erfasst.');

  -- Admin erfasst für eine Mitarbeiterin ohne eigenes Konto.
  perform pg_temp.absence('ruben', 'petra.vogt', 'vacation', d + 25, d + 31, 'Telefonisch beantragt');

  -- Krank im Urlaub: genehmigten Urlaub stornieren, Krankmeldung getrennt erfassen.
  a := pg_temp.absence('ruben', 'petra.vogt', 'vacation', d - 30, d - 24);
  perform pg_temp.decide('andrea.braun', a, 'Genehmigt');
  perform pg_temp.decide('ruben', a, 'Storniert', 'Im Urlaub erkrankt, als Krankmeldung neu erfasst.');
  perform pg_temp.absence('ruben', 'petra.vogt', 'sick', d - 30, d - 26);

  -- Deaktivierter Mitarbeiter: die Historie bleibt erhalten.
  a := pg_temp.absence('ruben', 'karl.maier', 'vacation', d - 90, d - 84);
  perform pg_temp.decide('andrea.braun', a, 'Genehmigt');
  perform pg_temp.act('ruben', 'employee', jsonb_build_object('id', pg_temp.emp('karl.maier'),
    'firstname', 'Karl', 'lastname', 'Maier', 'email', 'karl.maier@braun.local', 'department', 'Lager',
    'role', 'mitarbeiter', 'active', false, 'workdays', jsonb_build_array(1, 2, 3, 4, 5)));
end $$;

commit;
