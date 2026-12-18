-- Teams verwalten: Ein Team lässt sich löschen, sobald nur noch gelöschte Personen
-- darin stehen. Diese verlieren dann die Zuordnung; alle anderen brauchen weiter ein Team.
alter table public.bp_employees alter column team_id drop not null;
alter table public.bp_employees
  add constraint bp_employees_team_check check (team_id is not null or deleted_at is not null);
