-- Setzt für die Dienst-Rollen der lokalen Datenbank dasselbe Passwort wie für postgres.
\set pgpass `echo "$POSTGRES_PASSWORD"`
alter user authenticator with password :'pgpass';
alter user supabase_auth_admin with password :'pgpass';
