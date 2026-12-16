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
- Markenfarbe ist `brand` bzw. `primary` aus `web/src/index.css`, keine eigenen Blautöne.
- Fertig ist, wenn `npm run typecheck` und `npm run build` durchlaufen.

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
