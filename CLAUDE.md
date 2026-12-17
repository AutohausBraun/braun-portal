# Braun Portal

Urlaubs- und Abwesenheitsplaner für das Autohaus Braun. Oberfläche und Meldungen sind deutsch.
`legacy/` ist das bisherige Portal (läuft in Produktion, bis umgeschaltet wird): nicht ändern.

Stand: Erst die Oberfläche, danach das Backend (Hono-API, Migrationen, Seeder).
Das Backend liegt bis dahin nicht in diesem Branch.

## Aufbau

```
web/src/pages/          Seiten
web/src/components/ui/  shadcn-Bausteine (über `npx shadcn add`, nicht von Hand)
web/src/lib/api.ts      Client für `/api`; Typen stehen übergangsweise hier
web/src/assets/brand/   Logo und Bilder der Marke
```

## Regeln

- Der Browser spricht nur mit `/api`; Supabase im Browser nur für die Anmeldung.
- Farben, Radien und Schrift (Figtree) kommen als Tokens aus `web/src/index.css`: dunkel ist Standard, hell über
  `data-theme="light"`. Knöpfe sind neutral (`primary`), Farbe nur für Status. Markenblau (`brand`) nur vor der Anmeldung.
- Das Menü je Rolle steht in `web/src/lib/navigation.ts`; Seitenleiste, Handy-Leiste, Breadcrumb und Zugriff lesen von dort.
- Keine Beispieldaten in der Oberfläche: Bereiche ohne Backend zeigen einen Leerzustand (`web/src/pages/SectionPage.tsx`).
- Erst der Test, dann der Code. Fertig ist, wenn `npm test`, `npm run typecheck` und `npm run build` durchlaufen.

## Anmeldung

- Supabase Auth. Sitzung, Rolle und Name kommen aus `useAuth()` (`web/src/lib/auth.tsx`).
- Regeln (Rolle, Zugriff, Fehlermeldungen) stehen in `web/src/lib/auth-rules.ts` und sind getestet.
- Admin ist, wer am Supabase-Nutzer `app_metadata.role = "admin"` hat. Die Prüfung in der Oberfläche
  blendet nur ein und aus; Schutz der Daten kommt mit dem Backend.
- Ersten Admin anlegen: Nutzer in Supabase unter Authentication → Users anlegen, dann im SQL-Editor:

  ```sql
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
  where email = 'name@beispiel.de';
  ```

  Die Rolle gilt ab der nächsten Anmeldung.
- Seiten: `/login`, `/passwort-neu` (Ziel des Links aus "Passwort vergessen"; muss in Supabase
  unter den erlaubten Redirect-Adressen stehen), `/` und die Bereiche aus dem Menü (Admin-Seiten nur für Admins).

## Nutzerverwaltung

- Seite `/verwaltung/nutzer` (`web/src/pages/UsersPage.tsx`, Panel in `web/src/components/UserPanel.tsx`).
- Regeln in `web/src/lib/user-rules.ts`, getestet: Niemand sperrt oder löscht sich selbst oder gibt die eigene
  Admin-Rolle ab; der letzte aktive Admin bleibt. Das Backend muss dieselben Regeln prüfen.
- Schnittstelle (in `web/src/lib/api.ts` festgelegt, Backend fehlt noch): `GET /users` → `{ users, teams }`,
  `POST /users` (legt an und lädt per Mail ein), `PATCH /users/:id` (Felder oder `locked`), `DELETE /users/:id`,
  `POST /users/:id/password-link`.

## Fachliches

- Rollen: Mitarbeiter, Admin. Führungskraft ist, wer ein Team leitet.
- Jede Person gehört zu genau einem Team. Kein Stellvertreter: Fehlt die Leitung, entscheiden Admins. Niemand entscheidet über den eigenen Antrag.
- Kalender: Alle sehen die Anwesenheit des ganzen Betriebs. Krankheit sehen Kollegen nur als "abwesend"; die Art sehen Führungskraft (eigenes Team) und Admin.
- Krankmeldungen tragen Führungskraft (eigenes Team) oder Admin ein, nicht die Person selbst.
- Halbe Tage: nur "erster Tag halb" und "letzter Tag halb".

## Befehle

```
docker compose up -d   Datenbank, Anmeldung, Postfach (http://localhost:8025)
npm run dev            Oberfläche http://localhost:5173
```
