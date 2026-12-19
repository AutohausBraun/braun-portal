-- Schulung als eigene Abwesenheitsart: trägt der Admin ein (wie eine Krankmeldung,
-- Status Gemeldet), zieht keinen Urlaub ab und ist für alle sichtbar.

-- Die beiden Prüfungen zur Art sind ohne Namen angelegt worden; über ihren Inhalt suchen.
do $$
declare constraint_name text;
begin
  for constraint_name in
    select conname from pg_constraint
     where conrelid = 'public.bp_absences'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%sick%'
  loop
    execute format('alter table public.bp_absences drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.bp_absences
  add constraint bp_absences_kind_check check (kind in ('vacation', 'sick', 'training')),
  add constraint bp_absences_kind_status_check check (
    (kind = 'vacation' and status <> 'Gemeldet')
    or (kind in ('sick', 'training') and status in ('Gemeldet', 'Storniert'))
  );
