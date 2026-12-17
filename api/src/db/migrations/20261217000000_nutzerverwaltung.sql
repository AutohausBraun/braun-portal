-- Nutzerverwaltung: Eintrittsdatum und Löschen ohne Verlust der Historie.
-- Gelöschte Personen bleiben als Zeile erhalten (Anträge und Protokoll verweisen
-- auf sie), sind aber nirgends mehr sichtbar und haben kein Anmeldekonto mehr.
alter table public.bp_employees
  add column start_date date,
  add column deleted_at timestamptz;
