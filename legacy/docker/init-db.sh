#!/bin/sh
# Richtet die lokale Datenbank einmalig ein. Ist das Schema schon vorhanden,
# passiert nichts; vorhandene Daten werden nie überschrieben.
set -eu
if [ "$(psql -Atc "select to_regclass('public.bp_employees') is not null")" = "t" ]; then
  echo "Datenbank ist bereits eingerichtet."
else
  for file in database.sql holidays-bw.sql seed-local.sql; do
    echo "Spiele $file ein ..."
    psql -q -v ON_ERROR_STOP=1 -f "/portal/$file"
  done
  echo "Datenbank eingerichtet."
fi
psql -q -c "notify pgrst, 'reload schema'"
