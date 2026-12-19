import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import * as z from 'zod';
import type { Actor } from '../domain/actor.js';
import { DomainError, type ErrorKind } from '../domain/errors.js';
import { cancelVacation, decideVacation, listRequestsToDecide, withdrawVacation } from '../usecases/decide-vacation.js';
import { listAuditLog, listMyNotifications, markNotificationsRead } from '../usecases/notifications.js';
import { getMyVacation } from '../usecases/get-my-vacation.js';
import { cancelReportedAbsence, listReportedAbsences, reportAbsence, updateReportedAbsence } from '../usecases/reported-absences.js';
import { getMyCalendar } from '../usecases/my-calendar.js';
import { getOverview, getWeekAbsences } from '../usecases/overview.js';
import { getTeamCalendar } from '../usecases/team-calendar.js';
import { requestVacation } from '../usecases/request-vacation.js';
import { resolveActor } from '../usecases/resolve-actor.js';
import { createTeam, deleteTeam, listTeamOverview, updateTeam } from '../usecases/teams.js';
import { deleteAllowance, listUserAllowances, saveAllowance } from '../usecases/allowances.js';
import {
  addHoliday, confirmCalendarYear, deleteHoliday, getCalendarYear, importHolidays, unconfirmCalendarYear, type HolidayDeps,
} from '../usecases/holidays.js';
import { createUser, deleteUser, listUsers, sendPasswordLink, updateUser, type UserDeps } from '../usecases/users.js';
import type { VerifyToken } from './auth.js';

export interface HttpDeps extends UserDeps, HolidayDeps {
  verifyToken: VerifyToken;
}

type Env = { Variables: { actor: Actor } };

const STATUS = { validation: 400, forbidden: 403, not_found: 404, conflict: 409, unavailable: 503 } as const satisfies Record<ErrorKind, number>;

const vacationRequest = z.object({
  employeeId: z.uuid().optional(),
  start: z.iso.date(),
  end: z.iso.date(),
  halfStart: z.boolean().default(false),
  halfEnd: z.boolean().default(false),
  note: z.string().max(500).default(''),
  requestKey: z.uuid(),
});

const vacationId = z.object({ id: z.uuid() });
const decisionInput = z.object({ decision: z.enum(['Genehmigt', 'Abgelehnt']), note: z.string().default('') });
const cancelInput = z.object({ note: z.string().default('') });
const readInput = z.object({ ids: z.array(z.int().positive()).max(100).optional() });
const reportInput = z.object({
  employeeId: z.uuid(),
  kind: z.enum(['sick', 'training']),
  start: z.iso.date(),
  end: z.iso.date(),
  certificate: z.boolean().default(false),
  requestKey: z.uuid(),
});
const reportPatch = z.object({ start: z.iso.date().optional(), end: z.iso.date().optional(), certificate: z.boolean().optional() });
const absenceId = z.object({ id: z.uuid() });
const calendarQuery = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) });
const yearQuery = z.object({ year: z.coerce.number().int() });
const dayQuery = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

const auditQuery = z.object({ before: z.coerce.number().int().positive().optional() });

const userInput = z.object({
  firstname: z.string().trim().min(1).max(80),
  lastname: z.string().trim().min(1).max(80),
  email: z.email().max(200),
  role: z.enum(['admin', 'mitarbeiter']),
  teamId: z.uuid(),
  leadsTeam: z.boolean(),
  vacationDays: z.int().min(0).max(60),
  startDate: z.union([z.iso.date(), z.literal('')]),
});
const userPatch = userInput.partial().extend({ locked: z.boolean().optional() });
const userId = z.object({ id: z.uuid() });
const teamInput = z.object({ name: z.string().trim().min(1).max(80) });
const teamPatch = teamInput.partial().extend({ leadId: z.uuid().nullable().optional() });
const teamId = z.object({ id: z.uuid() });
const allowanceYear = z.object({ id: z.uuid(), year: z.coerce.number().int().min(2020).max(2100) });
const calendarYear = z.object({ year: z.coerce.number().int().min(2020).max(2100) });
const holidayDay = z.object({ day: z.iso.date() });
const holidayInput = z.object({ day: z.iso.date(), name: z.string() });
const badYear = 'Bitte ein Jahr zwischen 2020 und 2100 wählen.';
const allowanceInput = z.object({
  days: z.number(),
  carry: z.number(),
  carryUntil: z.iso.date(),
});

/**
 * Alle Routen der API. Jede Route prüft die Eingabe, ruft genau einen Anwendungsfall
 * auf und gibt dessen Ergebnis zurück; fachliche Regeln stehen nicht hier.
 */
export function createApp(deps: HttpDeps) {
  const signedIn = createMiddleware<Env>(async (c, next) => {
    const token = (c.req.header('authorization') ?? '').replace(/^Bearer /, '');
    if (!token) return c.json({ error: 'Bitte anmelden.' }, 401);
    let authUserId: string;
    try {
      authUserId = await deps.verifyToken(token);
    } catch {
      return c.json({ error: 'Die Anmeldung ist abgelaufen. Bitte neu anmelden.' }, 401);
    }
    c.set('actor', await resolveActor(deps, authUserId));
    await next();
  });

  const app = new Hono<Env>().basePath('/api');

  app.onError((error, c) => {
    if (error instanceof DomainError) return c.json({ error: error.message }, STATUS[error.kind]);
    console.error(error);
    return c.json({ error: 'Es ist ein Fehler aufgetreten. Bitte später erneut versuchen.' }, 500);
  });

  return app
    .get('/health', (c) => c.json({ ok: true }))
    .get('/me', signedIn, (c) => c.json(c.get('actor')))
    .get('/vacations', signedIn, async (c) => c.json(await getMyVacation(deps, c.get('actor'))))
    .post(
      '/vacations',
      signedIn,
      zValidator('json', vacationRequest, (result, c) => {
        if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
      }),
      async (c) => {
        const actor = c.get('actor');
        const input = c.req.valid('json');
        return c.json(await requestVacation(deps, actor, { ...input, employeeId: input.employeeId ?? actor.id }), 201);
      },
    )
    // Entscheiden: Teamleitung für ihr Team, Admins für alle; die Person zieht eigene offene Anträge zurück.
    .get('/requests', signedIn, async (c) => c.json(await listRequestsToDecide(deps, c.get('actor'))))
    .post('/vacations/:id/decision', signedIn, zValidator('param', vacationId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diesen Antrag gibt es nicht.' }, 400);
    }), zValidator('json', decisionInput, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
    }), async (c) => {
      await decideVacation(deps, c.get('actor'), c.req.valid('param').id, c.req.valid('json'));
      return c.body(null, 204);
    })
    .post('/vacations/:id/withdraw', signedIn, zValidator('param', vacationId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diesen Antrag gibt es nicht.' }, 400);
    }), async (c) => {
      await withdrawVacation(deps, c.get('actor'), c.req.valid('param').id);
      return c.body(null, 204);
    })
    .post('/vacations/:id/cancel', signedIn, zValidator('param', vacationId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diesen Antrag gibt es nicht.' }, 400);
    }), zValidator('json', cancelInput, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
    }), async (c) => {
      await cancelVacation(deps, c.get('actor'), c.req.valid('param').id, c.req.valid('json'));
      return c.body(null, 204);
    })
    // Krankmeldungen (Leitung fürs Team, Admins) und Schulungen (Admins); die Regeln prüft der Anwendungsfall.
    .get('/absences', signedIn, async (c) => c.json(await listReportedAbsences(deps, c.get('actor'))))
    .post('/absences', signedIn, zValidator('json', reportInput, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
    }), async (c) => c.json(await reportAbsence(deps, c.get('actor'), c.req.valid('json')), 201))
    .patch('/absences/:id', signedIn, zValidator('param', absenceId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diesen Eintrag gibt es nicht.' }, 400);
    }), zValidator('json', reportPatch, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
    }), async (c) => c.json(await updateReportedAbsence(deps, c.get('actor'), c.req.valid('param').id, c.req.valid('json'))))
    .post('/absences/:id/cancel', signedIn, zValidator('param', absenceId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diesen Eintrag gibt es nicht.' }, 400);
    }), async (c) => {
      await cancelReportedAbsence(deps, c.get('actor'), c.req.valid('param').id);
      return c.body(null, 204);
    })
    // Teamkalender für alle Angemeldeten; was jemand sieht, regelt die Domäne.
    .get('/team-calendar', signedIn, zValidator('query', calendarQuery, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte einen Monat als JJJJ-MM angeben.' }, 400);
    }), async (c) => c.json(await getTeamCalendar(deps, c.get('actor'), c.req.valid('query').month)))
    // Übersicht (Startseite) für alle Angemeldeten.
    .get('/overview', signedIn, async (c) => c.json(await getOverview(deps, c.get('actor'))))
    // Abwesenheiten einer anderen Woche für die Übersicht (blättern).
    .get('/week', signedIn, zValidator('query', dayQuery, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte einen Tag als JJJJ-MM-TT angeben.' }, 400);
    }), async (c) => c.json(await getWeekAbsences(deps, c.get('actor'), c.req.valid('query').day)))
    // Mein Kalender: eigene Abwesenheiten eines Jahres.
    .get('/my-calendar', signedIn, zValidator('query', yearQuery, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte ein Jahr angeben.' }, 400);
    }), async (c) => c.json(await getMyCalendar(deps, c.get('actor'), c.req.valid('query').year)))
    // Hinweise im Portal (Glocke) und Änderungsprotokoll (nur Admins).
    .get('/notifications', signedIn, async (c) => c.json(await listMyNotifications(deps, c.get('actor'))))
    .post('/notifications/read', signedIn, zValidator('json', readInput, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
    }), async (c) => {
      await markNotificationsRead(deps, c.get('actor'), c.req.valid('json').ids);
      return c.body(null, 204);
    })
    .get('/audit', signedIn, zValidator('query', auditQuery, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
    }), async (c) => c.json(await listAuditLog(deps, c.get('actor'), c.req.valid('query').before)))
    // Nutzerverwaltung: Die Anwendungsfälle lassen nur Admins durch.
    .get('/users', signedIn, async (c) => c.json(await listUsers(deps, c.get('actor'))))
    .post('/users', signedIn, zValidator('json', userInput, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
    }), async (c) => c.json(await createUser(deps, c.get('actor'), c.req.valid('json')), 201))
    .patch(
      '/users/:id',
      signedIn,
      zValidator('param', userId, (result, c) => {
        if (!result.success) return c.json({ error: 'Diese Person gibt es nicht.' }, 400);
      }),
      zValidator('json', userPatch, (result, c) => {
        if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
      }),
      async (c) => c.json(await updateUser(deps, c.get('actor'), c.req.valid('param').id, c.req.valid('json'))),
    )
    .delete('/users/:id', signedIn, zValidator('param', userId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diese Person gibt es nicht.' }, 400);
    }), async (c) => {
      await deleteUser(deps, c.get('actor'), c.req.valid('param').id);
      return c.body(null, 204);
    })
    .post('/users/:id/password-link', signedIn, zValidator('param', userId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diese Person gibt es nicht.' }, 400);
    }), async (c) => {
      await sendPasswordLink(deps, c.get('actor'), c.req.valid('param').id);
      return c.body(null, 204);
    })
    // Teamverwaltung: ebenfalls nur für Admins.
    .get('/teams', signedIn, async (c) => c.json(await listTeamOverview(deps, c.get('actor'))))
    .post('/teams', signedIn, zValidator('json', teamInput, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte einen Namen mit höchstens 80 Zeichen eintragen.' }, 400);
    }), async (c) => c.json(await createTeam(deps, c.get('actor'), c.req.valid('json')), 201))
    .patch(
      '/teams/:id',
      signedIn,
      zValidator('param', teamId, (result, c) => {
        if (!result.success) return c.json({ error: 'Dieses Team gibt es nicht.' }, 400);
      }),
      zValidator('json', teamPatch, (result, c) => {
        if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
      }),
      async (c) => c.json(await updateTeam(deps, c.get('actor'), c.req.valid('param').id, c.req.valid('json'))),
    )
    .delete('/teams/:id', signedIn, zValidator('param', teamId, (result, c) => {
      if (!result.success) return c.json({ error: 'Dieses Team gibt es nicht.' }, 400);
    }), async (c) => {
      await deleteTeam(deps, c.get('actor'), c.req.valid('param').id);
      return c.body(null, 204);
    })
    // Urlaubskontingente je Person und Jahr: nur für Admins.
    .get('/users/:id/allowances', signedIn, zValidator('param', userId, (result, c) => {
      if (!result.success) return c.json({ error: 'Diese Person gibt es nicht.' }, 400);
    }), async (c) => c.json(await listUserAllowances(deps, c.get('actor'), c.req.valid('param').id)))
    .put(
      '/users/:id/allowances/:year',
      signedIn,
      zValidator('param', allowanceYear, (result, c) => {
        if (!result.success) return c.json({ error: 'Bitte ein Jahr zwischen 2020 und 2100 wählen.' }, 400);
      }),
      zValidator('json', allowanceInput, (result, c) => {
        if (!result.success) return c.json({ error: 'Bitte die Eingaben prüfen.' }, 400);
      }),
      async (c) => {
        const { id, year } = c.req.valid('param');
        await saveAllowance(deps, c.get('actor'), id, year, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete('/users/:id/allowances/:year', signedIn, zValidator('param', allowanceYear, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte ein Jahr zwischen 2020 und 2100 wählen.' }, 400);
    }), async (c) => {
      const { id, year } = c.req.valid('param');
      await deleteAllowance(deps, c.get('actor'), id, year);
      return c.body(null, 204);
    })
    // Feiertage und Kalenderjahr: nur für Admins.
    .get('/calendar/:year', signedIn, zValidator('param', calendarYear, (result, c) => {
      if (!result.success) return c.json({ error: badYear }, 400);
    }), async (c) => c.json(await getCalendarYear(deps, c.get('actor'), c.req.valid('param').year)))
    .post('/calendar/:year/import', signedIn, zValidator('param', calendarYear, (result, c) => {
      if (!result.success) return c.json({ error: badYear }, 400);
    }), async (c) => c.json(await importHolidays(deps, c.get('actor'), c.req.valid('param').year)))
    .post('/calendar/:year/confirm', signedIn, zValidator('param', calendarYear, (result, c) => {
      if (!result.success) return c.json({ error: badYear }, 400);
    }), async (c) => {
      await confirmCalendarYear(deps, c.get('actor'), c.req.valid('param').year);
      return c.body(null, 204);
    })
    .delete('/calendar/:year/confirm', signedIn, zValidator('param', calendarYear, (result, c) => {
      if (!result.success) return c.json({ error: badYear }, 400);
    }), async (c) => {
      await unconfirmCalendarYear(deps, c.get('actor'), c.req.valid('param').year);
      return c.body(null, 204);
    })
    .post('/calendar/holidays', signedIn, zValidator('json', holidayInput, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte Datum und Namen prüfen.' }, 400);
    }), async (c) => {
      await addHoliday(deps, c.get('actor'), c.req.valid('json'));
      return c.body(null, 201);
    })
    .delete('/calendar/holidays/:day', signedIn, zValidator('param', holidayDay, (result, c) => {
      if (!result.success) return c.json({ error: 'Bitte ein gültiges Datum wählen.' }, 400);
    }), async (c) => {
      await deleteHoliday(deps, c.get('actor'), c.req.valid('param').day);
      return c.body(null, 204);
    });
}

export type AppType = ReturnType<typeof createApp>;
