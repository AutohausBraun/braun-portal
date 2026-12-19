# Braun Portal

Urlaubs- und Abwesenheitsplaner für das Autohaus Braun. Oberfläche und Meldungen sind deutsch.
`legacy/` ist das bisherige Portal (läuft in Produktion, bis umgeschaltet wird): nicht ändern.

## Aufbau

```
web/src/pages/          Seiten
web/src/components/ui/  shadcn-Bausteine (über `npx shadcn add`, nicht von Hand)
web/src/lib/api.ts      Client für `/api`; die Typen spiegeln die Antworten der API
web/src/assets/brand/   Logo und Bilder der Marke

api/src/domain/         Fachregeln, rein: importiert nur aus domain/ (ein Test prüft das)
api/src/usecases/       ein Anwendungsfall je Funktion; bekommt `deps` (Datenbank, heutiges Datum, Anmeldedienst)
api/src/db/             SQL-Abfragen und Migrationen (`migrations/`, nie nachträglich ändern)
api/src/http/app.ts     Routen: Eingabe prüfen, einen Anwendungsfall rufen, Ergebnis zurückgeben
api/src/supabase/       Admin-Schnittstelle von Supabase Auth (einladen, Konto löschen)
api/src/index.ts        einzige Stelle, an der die echten Abhängigkeiten zusammengesteckt werden
```

## Regeln

- Der Browser spricht nur mit `/api`; Supabase im Browser nur für die Anmeldung.
- Kein Repository-Interface vor der Datenbank: Anwendungsfälle rufen die Abfragen aus `api/src/db/` direkt.
- Jeder schreibende Anwendungsfall hinterlässt einen Eintrag in `bp_audit` (Ausnahme: Hinweise als gelesen markieren).
- Backend-Tests laufen gegen die lokale Test-Datenbank (Port 54329) und leeren sie; der Anmeldedienst ist dort eine Attrappe.
- Farben, Radien und Schrift (Figtree) kommen als Tokens aus `web/src/index.css`: dunkel ist Standard, hell über
  `data-theme="light"`. Hauptknöpfe (`primary`) sind Markenblau
  (hell `#001e50`, dunkel `#1d4f9f`), sonst Farbe nur für Status.
- Das Menü je Rolle steht in `web/src/lib/navigation.ts`; Seitenleiste, Handy-Leiste, Breadcrumb und Zugriff lesen von dort.
  Am Handy zeigt die Leiste unten höchstens vier Seiten (`mobile: true`, `mobileNavFor`); alle übrigen stehen unter
  „Mehr“ (`mobileMoreFor`, Blatt von unten in `AppLayout.tsx`). Der Seitenname steht dort in der Kopfzeile, deshalb
  blendet `PageHeader` den Titel am Handy aus (außer mit `mobileTitle`).
  Die Breadcrumb verlinkt zurück zur Übersicht und zur ersten Seite der Gruppe; auf der ersten Seite einer Gruppe endet
  sie bei der Gruppe („Übersicht / Abwesenheiten“ beim Kalender), ohne den Seitennamen zu wiederholen.
- Seitenpanels rechts (Anlegen, Bearbeiten) bauen auf `web/src/components/SidePanel.tsx` auf: am linken Rand breiter
  ziehbar, die Breite merkt sich der Browser.
- Keine Beispieldaten in der Oberfläche: Bereiche ohne Backend zeigen einen Leerzustand (`web/src/pages/SectionPage.tsx`).
- Erst der Test, dann der Code. Fertig ist, wenn `npm test`, `npm run typecheck` und `npm run build` durchlaufen.

## Anmeldung

- Supabase Auth meldet an; Rolle und Name kommen aus dem Backend (`GET /api/me`) über `useAuth()` (`web/src/lib/auth.tsx`).
- Admin ist, wer in `bp_employees` die Rolle `admin` hat. Die Oberfläche blendet damit nur ein und aus;
  jede Route prüft selbst.
- Ersten Admin anlegen: Nutzer in Supabase unter Authentication → Users anlegen, dann im SQL-Editor:

  ```sql
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
  where email = 'name@beispiel.de';
  ```

  Bei der ersten Anmeldung entsteht daraus das Admin-Profil (Team "Verwaltung"). Alle weiteren Personen
  und Admins legt man im Portal an.
- Seiten: `/login`, `/passwort-neu` (Ziel des Links aus "Passwort vergessen"; muss in Supabase
  unter den erlaubten Redirect-Adressen stehen), `/` und die Bereiche aus dem Menü (Admin-Seiten nur für Admins).

## Nutzerverwaltung

- Seite `/verwaltung/nutzer` (`web/src/pages/UsersPage.tsx`, Panel in `web/src/components/UserPanel.tsx`).
- Backend: `api/src/usecases/users.ts`, Schutzregeln in `api/src/domain/user-admin.ts`; dieselben Regeln stehen für die
  Oberfläche in `web/src/lib/user-rules.ts`: Niemand sperrt oder löscht sich selbst oder gibt die eigene Admin-Rolle ab;
  der letzte aktive Admin bleibt.
- Routen: `GET /users` → `{ users, teams }`, `POST /users` (legt an und lädt per Mail ein), `PATCH /users/:id`
  (Felder oder `locked`), `DELETE /users/:id`, `POST /users/:id/password-link`.
- Status: gesperrt = `active = false`; eingeladen = noch nie angemeldet; sonst aktiv.
- Löschen entfernt Anmeldekonto und E-Mail-Adresse und blendet die Person überall aus (`deleted_at`); die Zeile
  bleibt, weil Anträge und Protokoll auf sie verweisen.
- Teamleitung ist keine Rolle, sondern `bp_teams.lead_id`. Urlaubstage sind der Anspruch des laufenden Jahres.

## Teams

- Seite `/teams` (`web/src/pages/TeamsPage.tsx`, Panel in `web/src/components/TeamPanel.tsx`), Backend in
  `api/src/usecases/teams.ts`, Regeln in `api/src/domain/teams.ts` und für die Oberfläche in `web/src/lib/team-rules.ts`.
- Routen: `GET /teams` (mit Leitung und Mitgliedern), `POST /teams` (`{ name }`), `PATCH /teams/:id` (`name`, `leadId` oder
  `null`), `DELETE /teams/:id`.
- Leitung kann nur eine aktive Person aus dem Team sein. Wer im Team ist, ändert man in der Nutzerverwaltung.
- Löschen geht nur ohne Personen (auch gesperrte zählen). Gelöschte Personen verlieren dabei die Zuordnung; nur sie
  dürfen ohne Team sein.

## Urlaubskontingente

- Panel `web/src/components/AllowancePanel.tsx`, geöffnet aus der Nutzerverwaltung (Resturlaub oder Menü
  "Urlaubskontingent"). Backend `api/src/usecases/allowances.ts`, Regeln in `api/src/domain/allowance-admin.ts` und
  `web/src/lib/allowance-rules.ts`.
- Routen: `GET /users/:id/allowances` → `{ years, next }`, `PUT /users/:id/allowances/:year` (`days`, `carry`,
  `carryUntil`), `DELETE /users/:id/allowances/:year`.
- Je Person und Jahr: Anspruch (ganze Tage), Übertrag (halbe Tage) und Verfallsdatum im selben Jahr. Vorschlag für den
  Übertrag ist der Rest des Vorjahresanspruchs; nicht genutzter Übertrag verfällt.
- Ein Kontingent darf die offenen und genehmigten Tage des Jahres nicht unterschreiten; ein Jahr mit solchen Tagen
  lässt sich nicht löschen.

## Feiertage und Kalenderjahr

- Seite `/verwaltung/einstellungen` (`web/src/pages/SettingsPage.tsx`, Regeln in `web/src/lib/holiday-rules.ts`), Backend
  `api/src/usecases/holidays.ts`, Regeln in `api/src/domain/holidays.ts`.
- Gesetzliche Feiertage holt das Backend von `https://get.api-feiertage.de` (nur BW, `api/src/holidays/api-feiertage.ts`);
  in Tests ist die Quelle eine Attrappe (`holidaySource`). Der Dienst kennt nur wenige Jahre im Voraus; danach von Hand.
- Routen: `GET /calendar/:year`, `POST /calendar/:year/import`, `POST|DELETE /calendar/:year/confirm`,
  `POST /calendar/holidays` (`day`, `name`), `DELETE /calendar/holidays/:day`.
- Urlaub lässt sich nur für bestätigte Jahre beantragen. Feiertage eines bestätigten Jahres bleiben fest; aufheben geht
  nur, solange es keine offenen oder genehmigten Urlaubsanträge im Jahr gibt (sie speichern ihre gebuchten Tage).

## Urlaub beantragen und entscheiden

- Seiten `/urlaub` (`web/src/pages/MyVacationPage.tsx`, Panel `web/src/components/VacationPanel.tsx`) und `/antraege`
  (`web/src/pages/RequestsPage.tsx`); Regeln für die Oberfläche in `web/src/lib/vacation-rules.ts`.
- Backend: beantragen in `api/src/usecases/request-vacation.ts`, entscheiden und zurückziehen in
  `api/src/usecases/decide-vacation.ts`, Freigaberegel in `api/src/domain/approval.ts`.
- Routen: `GET /vacations` (Konto, eigene Anträge, `approver`), `POST /vacations`, `POST /vacations/:id/withdraw`,
  `GET /requests` → `{ open, upcoming, decided }`, `POST /vacations/:id/decision` (`decision` Genehmigt/Abgelehnt, `note`),
  `POST /vacations/:id/cancel` (`note`).
- Freigabe: Leitung für ihr Team, Admins für alle, niemand für sich selbst; über Anträge von Admins entscheidet nur ein
  anderer Admin. Ablehnen braucht einen Grund. Zurückziehen kann nur die Person selbst, solange der Antrag offen ist
  (Status `Storniert`, angezeigt als „Zurückgezogen“).
- Stornieren: Genehmigten Urlaub, der noch nicht begonnen hat, stornieren Leitung oder Admin nach derselben Regel, mit
  Grund. Status ist ebenfalls `Storniert`; `cancelled` (entschieden von jemand anderem) unterscheidet es vom Zurückziehen.
- Menü: „Anträge“ sehen Admins und wer ein Team leitet (`navFor(role, lead)`); „Mein Urlaub“ haben alle.

## Teamkalender

- Seite `/kalender` (`web/src/pages/TeamCalendarPage.tsx`, Hilfen in `web/src/lib/calendar-rules.ts`): ein Monat, Personen
  in Zeilen nach Team, Monat, Team und Umschalter stehen in der Adresse (`?monat=2027-03&team=…&nur=abwesend`). „Nur
  Abwesende“ zeigt nur Personen mit einem sichtbaren Eintrag im Monat (`onlyAbsent`); die Teamzeile nennt weiter die
  ganze Teamgröße. Backend
  `api/src/usecases/team-calendar.ts`, Sichtbarkeit in `api/src/domain/calendar.ts`.
- Route: `GET /team-calendar?month=JJJJ-MM` → `{ today, holidays, teams, people (mit Arbeitstagen), entries }`.
- Sichtbarkeit: Alle sehen genehmigten Urlaub und Krankheit aller aktiven Personen. Krankheit sehen Kollegen nur als
  `absent`; die Art sehen die Person, die Leitung ihres Teams und Admins. Offene Anträge sehen nur diese drei.
  Abgelehntes und Storniertes erscheint nicht.
- Schulung (`kind = 'training'`) ist eine eigene Art: Status `Gemeldet` wie Krankheit, zieht keinen Urlaub ab, alle
  sehen sie als Schulung. Eingetragen wird sie auf der Seite Schulungen.
- Freie Tage (Wochenende, Feiertag, kein Arbeitstag der Person) sind grau; Abwesenheiten darauf blass.
- Ein Eintrag zeigt seine Details (Art, Zeitraum, halbe Tage, beantragt) beim Darüberfahren mit der Maus und beim
  Antippen. Die Legende steht direkt unter dem Seitentitel (kein Untertitel). Das Team wählt man über eine eigene
  Liste mit Personenzahl (`TeamPicker` in der Seite).
- Ein Klick auf den Namen öffnet das Profil (`web/src/components/PersonProfilePanel.tsx`): Team, Arbeitstage
  (`workdayText`) und die im Monat sichtbaren Abwesenheiten, aus den schon geladenen Daten; Admins kommen von dort in
  die Nutzerverwaltung.
- Für viele Personen gebaut (geprüft mit rund 80): eigener Scrollbereich, Kopfzeile, Namen und die Zeile des
  aktuellen Teams bleiben stehen; die Teamzeile zählt je Arbeitstag, wer fehlt (ohne offene Anträge).

## Übersicht

- Startseite `/` (`web/src/pages/StartPage.tsx`, Regeln `web/src/lib/overview-rules.ts`), Backend
  `api/src/usecases/overview.ts`, Regeln `api/src/domain/overview.ts`. Routen `GET /overview` und `GET /week?day=JJJJ-MM-TT`
  (Abwesenheiten einer anderen Woche).
- Zu erledigen: Anträge zum Entscheiden (Leitung, Admins), Kalenderjahr bestätigen (nur Admins; das laufende Jahr,
  ab Oktober das kommende), eigene offene Anträge. Darunter „Heute abwesend“ (nur wer heute arbeiten würde), Resturlaub
  und nächste eigene Abwesenheit, und die Woche Mo–Fr (kompakt, immer 5 Zeilen: weniger Personen füllen leer auf, mehr stehen hinter „weitere anzeigen“, damit die Box beim Blättern gleich hoch bleibt). Die Woche
  blättert wie Outlook (Heute, zurück, vor, „14. Dez. – 18. Dez. 2026“); „+ Urlaub“ öffnet das Antragspanel, in einer
  künftigen Woche mit Montag bis Freitag vorbefüllt. Offene Anträge anderer erscheinen nicht; Krankheit sehen
  Kollegen als abwesend (dieselbe Sichtbarkeit wie im Teamkalender).

## Mein Kalender

- Seite `/mein-kalender` für alle (`web/src/pages/MyCalendarPage.tsx`): zwölf Monatsblätter eines Jahres (`?jahr=2027`),
  oben die Kachel „Noch verfügbar“ (Resturlaub des Jahres aus `balance`, offene Anträge schon abgezogen) und die Summen in Arbeitstagen (Urlaub genehmigt, beantragt, krank, Schulung). Details beim Darüberfahren oder
  Antippen wie im Teamkalender; Farben und Legende teilen sich beide über `web/src/components/CalendarLegend.tsx`.
- Urlaub beantragen direkt im Kalender: ersten und letzten Tag antippen (Regeln `pickDay`, `selectionWorkdays`,
  `selectionClash` in `web/src/lib/calendar-rules.ts`), unten erscheint eine Leiste mit Zeitraum und Arbeitstagen;
  „Urlaub beantragen“ öffnet `VacationPanel` mit dem Zeitraum vorbefüllt. Überschneidet die Auswahl einen Eintrag, ist
  der Knopf gesperrt. Esc hebt die Auswahl auf.
- Route: `GET /my-calendar?year=JJJJ` → `{ year, today, confirmed, workdays, holidays, entries, totals, balance }`
  (`balance` nur für das laufende und das folgende Jahr, sonst `null`). Backend
  `api/src/usecases/my-calendar.ts`, Summen in `yearTotals` (`api/src/domain/calendar.ts`): nur Arbeitstage der Person,
  ohne Feiertage, halbe Tage halb, Einträge über den Jahreswechsel nur mit dem Teil im Jahr.

## Krankmeldungen und Schulungen

- Seiten `/krankmeldungen` (Admins und wer ein Team leitet) und `/schulungen` (nur Admins), beide
  `web/src/pages/AbsencesPage.tsx` mit `kind`, Panel `web/src/components/ReportPanel.tsx`, Regeln
  `web/src/lib/absence-rules.ts`. Backend `api/src/usecases/reported-absences.ts` (liefert beide Arten, die Seite
  filtert), Regeln in `api/src/domain/reported-absence.ts`.
- Routen: `GET /absences` → `{ current, past, people }`, `POST /absences` (`employeeId`, `kind` sick/training, `start`,
  `end`, `certificate`, `requestKey`), `PATCH /absences/:id` (`start`, `end`, `certificate`), `POST /absences/:id/cancel`.
- Krankheit trägt die Leitung für ihr Team ein, Admins für alle, niemand für sich selbst; die eines Admins ein anderer
  Admin. Schulungen tragen nur Admins ein, auch für sich selbst. Statt Notiz nur der Vermerk „Bescheinigung liegt vor“
  (`certificate`, nur bei Krankheit). Status `Gemeldet`, storniert `Storniert`; kein Abzug vom Urlaub.
- Eine Person kann nicht zugleich zweierlei fehlen: Überschneidung mit Urlaub (offen oder genehmigt), Krankheit oder
  Schulung wird abgewiesen. Die Arbeitstage zählt die Liste immer neu (alte Einträge haben keine `booked_dates`).

## Benachrichtigungen und Protokoll

- Glocke in der Kopfzeile (`web/src/components/NotificationBell.tsx`), Tabelle `bp_notifications`, Backend
  `api/src/usecases/notify.ts` und `notifications.ts`, Empfänger und Texte in `api/src/domain/notifications.ts`.
- Anlässe: neuer Antrag und Zurückziehen an die Teamleitung (fehlt sie, ist sie heute abwesend oder beantragt selbst,
  an alle Admins; Anträge von Admins an die anderen Admins), Entscheidung an die Person, Stornierung an die Person und
  die Leitung. Niemand bekommt einen Hinweis zur eigenen Handlung.
- Hinweise entstehen in derselben Transaktion; die E-Mails gehen danach raus, ein Fehler beim Versand bricht nichts ab.
  Lokal landen sie in Mailpit (http://localhost:8025, `api/src/mail/mailer.ts`). Jede Mail hat eine HTML- und eine
  Textfassung; das Logo hängt eingebettet an (`api/src/mail/logo-autohaus-braun.png`, zugeschnitten). Für Produktion ist noch kein
  Mailversand gewählt: Dort wird nur vermerkt, dass keine Mail rausging.
- Routen: `GET /notifications` → `{ items, unread }`, `POST /notifications/read` (`ids` oder alle).
- Protokoll `/verwaltung/protokoll` (`web/src/pages/AuditPage.tsx`) nur für Admins: `GET /audit?before=` blättert in
  Seiten zu 50. Texte zu den Aktionen in `api/src/domain/audit-log.ts`; neue Aktionen dort eintragen.

## Umgebung des Backends

- Immer: `DATABASE_URL`. In `api/.env` steht immer die lokale Datenbank; gegen Supabase nur einmalig mit
  vorangestelltem `DATABASE_URL='…' npm run db:migrate`. Lokal dazu `SUPABASE_JWT_SECRET` (Werte in `api/.env.example`); der Schlüssel für die
  Nutzerverwaltung wird dann daraus erzeugt.
- Produktion: `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (geheimer Schlüssel, nie im Browser) und `APP_URL`
  (Adresse des Portals, Ziel der Links in Einladungs- und Passwort-Mails).

## Fachliches

- Rollen: Mitarbeiter, Admin. Führungskraft ist, wer ein Team leitet.
- Jede Person gehört zu genau einem Team. Kein Stellvertreter: Fehlt die Leitung, entscheiden Admins. Niemand entscheidet über den eigenen Antrag.
- Kalender: Alle sehen die Anwesenheit des ganzen Betriebs. Krankheit sehen Kollegen nur als "abwesend"; die Art sehen Führungskraft (eigenes Team) und Admin.
- Krankmeldungen tragen Führungskraft (eigenes Team) oder Admin ein, nicht die Person selbst.
- Halbe Tage: nur "erster Tag halb" und "letzter Tag halb".

## Befehle

```
docker compose up -d   Datenbank, Anmeldung, Postfach (http://localhost:8025), Test-Datenbank
npm run db:migrate     Migrationen in die Datenbank aus api/.env einspielen
npm run db:seed        Testpersonen, nur in eine lokale Datenbank
npm run dev            API http://localhost:8787/api und Oberfläche http://localhost:5173
npm test               Tests von API und Oberfläche
```
