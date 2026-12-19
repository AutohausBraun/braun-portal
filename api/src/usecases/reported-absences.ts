import { transaction, type Queryable } from '../db/pool.js';
import {
  cancelReport, findByRequestKey, holidaysBetween, insertReport, listReportablePeople, listReportedRows, lockPerson, lockReport,
  overlappingKind, updateReport, type ReportedRow,
} from '../db/reported-absences.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import type { IsoDate } from '../domain/dates.js';
import { DomainError } from '../domain/errors.js';
import { canReport, checkPeriod, overlapMessage, reportForbidden, type ReportedKind } from '../domain/reported-absence.js';
import { bookedDates } from '../domain/vacation-days.js';
import { audit, type Deps } from './deps.js';

export interface ReportedItem {
  id: string;
  kind: ReportedKind;
  employee: { id: string; name: string };
  team: string;
  start: IsoDate;
  end: IsoDate;
  /** Betroffene Arbeitstage der Person (ohne Feiertage). */
  days: number;
  certificate: boolean;
  status: 'Gemeldet' | 'Storniert';
  reportedBy: string | null;
}

export interface ReportablePersonItem {
  id: string;
  name: string;
  team: string;
  /** Darf für diese Person Krankheit bzw. Schulung eintragen. */
  sick: boolean;
  training: boolean;
}

export interface ReportedAbsences {
  /** Laufend oder kommend. */
  current: ReportedItem[];
  /** In den letzten 60 Tagen beendet oder storniert, neueste zuerst. */
  past: ReportedItem[];
  people: ReportablePersonItem[];
}

const scope = (actor: Actor): string[] | null | false =>
  isAdmin(actor) ? null : actor.leadsTeamIds.length > 0 ? actor.leadsTeamIds : false;

const owner = (row: { teamId: string; role: Actor['role'] }, id: string) =>
  ({ id, teamId: row.teamId, role: row.role });

/** Was Leitung oder Admin eintragen und bearbeiten dürfen; Mitarbeitende ohne Team bekommen nichts. */
export async function listReportedAbsences(deps: Deps, actor: Actor): Promise<ReportedAbsences> {
  const teams = scope(actor);
  if (teams === false) return { current: [], past: [], people: [] };
  const today = deps.today();
  const rows = (await listReportedRows(deps.db, teams, today)).filter((row) => canReport(actor, owner(row, row.employeeId), row.kind));

  // Ältere Einträge (auch aus dem bisherigen Portal) haben keine gespeicherten Tage: immer neu zählen.
  const holidays = rows.length === 0 ? [] : await holidaysBetween(
    deps.db,
    rows.reduce((min, row) => (row.start < min ? row.start : min), rows[0]!.start),
    rows.reduce((max, row) => (row.end > max ? row.end : max), rows[0]!.end),
  );
  const toItem = ({ employeeId, employeeName, teamId: _team, role: _role, workdays, ...row }: ReportedRow): ReportedItem => ({
    ...row,
    employee: { id: employeeId, name: employeeName },
    days: bookedDates(row.start, row.end, workdays, holidays).length,
  });
  const isCurrent = (row: ReportedRow) => row.status === 'Gemeldet' && row.end >= today;

  const people = (await listReportablePeople(deps.db, teams))
    .map((person) => ({
      id: person.id,
      name: person.name,
      team: person.team,
      sick: canReport(actor, owner(person, person.id), 'sick'),
      training: canReport(actor, owner(person, person.id), 'training'),
    }))
    .filter((person) => person.sick || person.training);

  return {
    current: rows.filter(isCurrent).map(toItem),
    past: rows.filter((row) => !isCurrent(row)).sort((a, b) => b.end.localeCompare(a.end)).map(toItem),
    people,
  };
}

export interface ReportInput {
  employeeId: string;
  kind: ReportedKind;
  start: IsoDate;
  end: IsoDate;
  certificate: boolean;
  /** Vom Absender erzeugt: Wird dieselbe Anfrage zweimal gesendet, entsteht nur ein Eintrag. */
  requestKey: string;
}

async function workingDays(tx: Queryable, workdays: number[], start: IsoDate, end: IsoDate): Promise<IsoDate[]> {
  return bookedDates(start, end, workdays, await holidaysBetween(tx, start, end));
}

/** Leitung oder Admin trägt Krankheit ein, ein Admin eine Schulung. */
export async function reportAbsence(deps: Deps, actor: Actor, input: ReportInput): Promise<{ id: string; days: number }> {
  checkPeriod(input.start, input.end);
  return transaction(deps.db, async (tx) => {
    const person = await lockPerson(tx, input.employeeId);
    if (!person) throw new DomainError('not_found', 'Die Person wurde nicht gefunden.');
    if (!canReport(actor, person, input.kind)) throw new DomainError('forbidden', reportForbidden(actor, person, input.kind));
    if (!person.active) throw new DomainError('conflict', 'Für gesperrte oder gelöschte Personen lässt sich nichts eintragen.');

    const repeated = await findByRequestKey(tx, input.requestKey);
    if (repeated) {
      if (repeated.employeeId !== input.employeeId) throw new DomainError('conflict', 'Diese Anfrage wurde bereits verwendet.');
      return { id: repeated.id, days: repeated.booked.length };
    }

    const existing = await overlappingKind(tx, input.employeeId, input.start, input.end, null);
    if (existing) throw new DomainError('conflict', overlapMessage(existing));

    const booked = await workingDays(tx, person.workdays, input.start, input.end);
    const id = await insertReport(tx, {
      ...input, booked, certificate: input.kind === 'sick' && input.certificate, actorId: actor.id,
    });
    await audit(tx, actor.id, `${input.kind}.report`, id);
    return { id, days: booked.length };
  });
}

async function lockForChange(tx: Queryable, actor: Actor, id: string) {
  const report = await lockReport(tx, id);
  if (!report) throw new DomainError('not_found', 'Diesen Eintrag gibt es nicht.');
  const person = (await lockPerson(tx, report.employeeId))!;
  if (!canReport(actor, person, report.kind)) throw new DomainError('forbidden', reportForbidden(actor, person, report.kind));
  if (report.status !== 'Gemeldet') throw new DomainError('conflict', 'Dieser Eintrag ist storniert.');
  return { report, person };
}

/** Zeitraum (meist das Enddatum) oder Vermerk ändern. */
export async function updateReportedAbsence(
  deps: Deps, actor: Actor, id: string, input: { start?: IsoDate; end?: IsoDate; certificate?: boolean },
): Promise<{ days: number }> {
  return transaction(deps.db, async (tx) => {
    const { report, person } = await lockForChange(tx, actor, id);
    const start = input.start ?? report.start;
    const end = input.end ?? report.end;
    checkPeriod(start, end);

    const existing = await overlappingKind(tx, report.employeeId, start, end, id);
    if (existing) throw new DomainError('conflict', overlapMessage(existing));

    const booked = await workingDays(tx, person.workdays, start, end);
    const certificate = report.kind === 'sick' && (input.certificate ?? report.certificate);
    await updateReport(tx, id, { start, end, booked, certificate });
    await audit(tx, actor.id, `${report.kind}.update`, id);
    return { days: booked.length };
  });
}

/** Falsch oder doppelt Eingetragenes zurücknehmen; der Eintrag bleibt als storniert erhalten. */
export async function cancelReportedAbsence(deps: Deps, actor: Actor, id: string): Promise<void> {
  await transaction(deps.db, async (tx) => {
    const { report } = await lockForChange(tx, actor, id);
    await cancelReport(tx, id, actor.id);
    await audit(tx, actor.id, `${report.kind}.cancel`, id);
  });
}
