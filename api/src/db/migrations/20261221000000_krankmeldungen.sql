-- Krankmeldungen: statt Freitext nur der Vermerk „Bescheinigung liegt vor“.
alter table public.bp_absences
  add column certificate boolean not null default false,
  add constraint bp_absences_certificate_check check (kind = 'sick' or not certificate);
