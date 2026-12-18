import {
  countVacationsInYear, deleteCalendarYear, deleteHolidayRow, insertCalendarYear, insertHoliday, insertMissingHolidays,
  isConfirmed, listHolidays, lockCalendarYear,
} from '../db/holidays.js';
import { transaction, type Tx } from '../db/pool.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { yearOf } from '../domain/dates.js';
import { DomainError } from '../domain/errors.js';
import { holidayProblem, unconfirmBlockedReason, type Holiday } from '../domain/holidays.js';
import { audit, type Deps } from './deps.js';

/** Liefert die gesetzlichen Feiertage eines Jahres (in Produktion: api-feiertage.de). */
export type HolidaySource = (year: number) => Promise<Holiday[]>;

export interface HolidayDeps extends Deps {
  holidaySource: HolidaySource;
}

export interface CalendarYear {
  year: number;
  /** Erst ein bestätigtes Jahr lässt Urlaubsanträge zu. */
  confirmed: boolean;
  holidays: Holiday[];
}

const REGION = 'Baden-Württemberg';

function requireAdmin(actor: Actor): void {
  if (!isAdmin(actor)) throw new DomainError('forbidden', 'Feiertage pflegen nur Admins.');
}

function requireYear(year: number): void {
  if (!Number.isInteger(year) || year < 2020 || year > 2100) throw new DomainError('validation', 'Bitte ein Jahr zwischen 2020 und 2100 wählen.');
}

/** Feiertage eines bestätigten Jahres bleiben fest; vorher muss die Bestätigung aufgehoben werden. */
async function editableYear(tx: Tx, year: number): Promise<void> {
  if (await lockCalendarYear(tx, year)) {
    throw new DomainError('conflict', `${year} ist bestätigt. Hebe die Bestätigung auf, um Feiertage zu ändern.`);
  }
}

export async function getCalendarYear(deps: Deps, actor: Actor, year: number): Promise<CalendarYear> {
  requireAdmin(actor);
  requireYear(year);
  const [confirmed, holidays] = await Promise.all([isConfirmed(deps.db, year), listHolidays(deps.db, year)]);
  return { year, confirmed, holidays };
}

export async function importHolidays(deps: HolidayDeps, actor: Actor, year: number): Promise<{ added: number }> {
  requireAdmin(actor);
  requireYear(year);
  if (await isConfirmed(deps.db, year)) {
    throw new DomainError('conflict', `${year} ist bestätigt. Hebe die Bestätigung auf, um Feiertage zu ändern.`);
  }
  let official: Holiday[];
  try {
    official = await deps.holidaySource(year);
  } catch (error) {
    console.error(error);
    throw new DomainError('unavailable', 'Die Feiertage konnten gerade nicht geladen werden. Bitte später erneut versuchen oder von Hand eintragen.');
  }
  const inYear = official.filter((holiday) => yearOf(holiday.day) === year && holidayProblem(holiday) === null);
  if (inYear.length === 0) {
    throw new DomainError('not_found', `Für ${year} kennt der Feiertagsdienst noch keine Feiertage. Bitte von Hand eintragen.`);
  }

  return transaction(deps.db, async (tx) => {
    await editableYear(tx, year);
    const added = await insertMissingHolidays(tx, inYear.map((holiday) => ({ ...holiday, name: holiday.name.trim() })));
    await audit(tx, actor.id, 'holiday.import', String(year));
    return { added };
  });
}

export async function addHoliday(deps: Deps, actor: Actor, input: Holiday): Promise<void> {
  requireAdmin(actor);
  const holiday = { day: input.day, name: input.name.trim() };
  const problem = holidayProblem(holiday);
  if (problem) throw new DomainError('validation', problem);

  await transaction(deps.db, async (tx) => {
    await editableYear(tx, yearOf(holiday.day));
    try {
      await insertHoliday(tx, holiday);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new DomainError('conflict', 'An diesem Tag steht schon ein Feiertag.');
      throw error;
    }
    await audit(tx, actor.id, 'holiday.create', holiday.day);
  });
}

export async function deleteHoliday(deps: Deps, actor: Actor, day: string): Promise<void> {
  requireAdmin(actor);
  const problem = holidayProblem({ day, name: 'x' });
  if (problem) throw new DomainError('validation', problem);

  await transaction(deps.db, async (tx) => {
    await editableYear(tx, yearOf(day));
    if (!(await deleteHolidayRow(tx, day))) throw new DomainError('not_found', 'An diesem Tag steht kein Feiertag.');
    await audit(tx, actor.id, 'holiday.delete', day);
  });
}

export async function confirmCalendarYear(deps: Deps, actor: Actor, year: number): Promise<void> {
  requireAdmin(actor);
  requireYear(year);
  await transaction(deps.db, async (tx) => {
    if (await lockCalendarYear(tx, year)) throw new DomainError('conflict', `${year} ist schon bestätigt.`);
    if ((await listHolidays(tx, year)).length === 0) {
      throw new DomainError('validation', `Für ${year} ist noch kein Feiertag eingetragen. Lade zuerst die Feiertage.`);
    }
    await insertCalendarYear(tx, year, REGION);
    await audit(tx, actor.id, 'calendar.confirm', String(year));
  });
}

export async function unconfirmCalendarYear(deps: Deps, actor: Actor, year: number): Promise<void> {
  requireAdmin(actor);
  requireYear(year);
  await transaction(deps.db, async (tx) => {
    if (!(await lockCalendarYear(tx, year))) throw new DomainError('not_found', `${year} ist nicht bestätigt.`);
    // Erst löschen, dann zählen: Das Löschen wartet auf einen gerade laufenden Urlaubsantrag,
    // der das Jahr gelesen hat; danach ist er mitgezählt.
    await deleteCalendarYear(tx, year);
    const blocked = unconfirmBlockedReason(year, await countVacationsInYear(tx, year));
    if (blocked) throw new DomainError('conflict', blocked);
    await audit(tx, actor.id, 'calendar.unconfirm', String(year));
  });
}
