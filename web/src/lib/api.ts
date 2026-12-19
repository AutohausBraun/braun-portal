import { supabase } from './supabase'

// Die Typen spiegeln die Antworten der API (api/src/usecases).

export interface Me {
  id: string
  firstname: string
  lastname: string
  role: 'admin' | 'mitarbeiter'
  teamId: string
  leadsTeamIds: string[]
}

export interface Balance {
  year: number
  entitlement: number
  carry: number
  carryUntil: string
  approved: number
  pending: number
  remaining: number
  carryRemaining: number
}

export interface MyVacation {
  balances: Balance[]
  requests: {
    id: string
    start: string
    end: string
    status: 'Offen' | 'Genehmigt' | 'Abgelehnt' | 'Storniert'
    halfStart: boolean
    halfEnd: boolean
    note: string
    decisionNote: string
    /** Wer entschieden oder zurückgezogen hat. */
    decidedBy: string | null
    /** Storniert von Leitung oder Admin, nicht selbst zurückgezogen. */
    cancelled: boolean
    days: number
  }[]
  /** Wer über die Anträge entscheidet: Name der Teamleitung oder „ein Admin“. */
  approver: string
}

/** Ein Antrag, über den die angemeldete Person entscheiden darf. */
export interface DecisionItem {
  id: string
  employee: { id: string; name: string }
  team: string
  start: string
  end: string
  halfStart: boolean
  halfEnd: boolean
  days: number
  status: 'Offen' | 'Genehmigt' | 'Abgelehnt' | 'Storniert'
  note: string
  decisionNote: string
  decidedBy: string | null
  decidedAt: string | null
  createdAt: string
  /** Wer aus dem Team im selben Zeitraum schon fehlt. */
  overlaps: string[]
}

export interface RequestsToDecide {
  open: DecisionItem[]
  /** Genehmigt und noch nicht begonnen: lässt sich stornieren. */
  upcoming: DecisionItem[]
  /** In den letzten 60 Tagen entschieden oder storniert. */
  decided: DecisionItem[]
}

export interface PortalNotification {
  id: number
  kind: string
  title: string
  body: string
  /** Seite im Portal, z. B. '/antraege'. */
  link: string
  createdAt: string
  read: boolean
}

export interface AuditEntry {
  id: number
  at: string
  actor: string
  action: string
  label: string
  subject: string
}

/** Eine Abwesenheit im Teamkalender. `absent`: fehlt, der Grund ist für den Betrachter nicht sichtbar. */
export interface CalendarEntry {
  id: string
  employeeId: string
  start: string
  end: string
  type: 'vacation' | 'sick' | 'training' | 'absent'
  /** Beantragt, noch nicht entschieden (sehen nur Person, Leitung und Admins). */
  pending: boolean
  halfStart: boolean
  halfEnd: boolean
}

export interface TeamCalendar {
  month: string
  start: string
  end: string
  today: string
  holidays: Holiday[]
  teams: { id: string; name: string }[]
  people: { id: string; name: string; teamId: string; workdays: number[] }[]
  entries: CalendarEntry[]
}

/** Abwesenheiten einer Woche (Mo–So) für die Übersicht. */
export interface WeekAbsences {
  week: { start: string; end: string }
  holidays: Holiday[]
  people: { id: string; name: string; team: string; workdays: number[] }[]
  /** Ohne offene Anträge; Krankheit sehen Kollegen als `absent`. */
  entries: CalendarEntry[]
}

/** Übersicht (Startseite): wer diese Woche fehlt, was zu erledigen ist, eigener Resturlaub. */
export interface Overview extends WeekAbsences {
  today: string
  /** `null`, wer nicht über Anträge entscheidet. */
  toDecide: number | null
  myOpen: number
  /** Nur für Admins. */
  yearToConfirm: number | null
  balance: Balance | null
  next: CalendarEntry | null
}

/** Mein Kalender: eigene Abwesenheiten eines Jahres mit Summen in Arbeitstagen. */
export interface MyCalendar {
  year: number
  today: string
  /** Feiertage sind erst verlässlich, wenn ein Admin das Jahr bestätigt hat. */
  confirmed: boolean
  workdays: number[]
  holidays: Holiday[]
  entries: CalendarEntry[]
  totals: { vacation: number; requested: number; sick: number; training: number }
  /** Urlaubskonto des Jahres; null, wenn kein Anspruch hinterlegt ist (oder das Jahr nicht laufend/folgend ist). */
  balance: Balance | null
}

export interface VacationRequest {
  employeeId?: string
  start: string
  end: string
  halfStart?: boolean
  halfEnd?: boolean
  note?: string
  requestKey: string
}

export type UserStatus = 'aktiv' | 'eingeladen' | 'gesperrt'

/** Eine Person in der Nutzerverwaltung (nur für Admins). */
export interface PortalUser {
  id: string
  firstname: string
  lastname: string
  email: string
  role: 'admin' | 'mitarbeiter'
  teamId: string | null
  teamName: string
  /** Leitet das eigene Team und genehmigt dessen Anträge. */
  leadsTeam: boolean
  status: UserStatus
  /** Urlaubstage pro Jahr. */
  vacationDays: number
  /** Resturlaub im laufenden Jahr; null, solange kein Konto besteht. */
  remainingDays: number | null
  startDate: string | null
}

export interface Team {
  id: string
  name: string
}

export interface TeamMember {
  id: string
  firstname: string
  lastname: string
  /** Gesperrte Personen bleiben im Team, können es aber nicht leiten. */
  active: boolean
}

/** Ein Team in der Teamverwaltung (nur für Admins). */
export interface TeamOverview {
  id: string
  name: string
  leadId: string | null
  members: TeamMember[]
}

/** Was beim Anlegen und Bearbeiten geschickt wird. Anlegen verschickt die Einladung per Mail. */
export interface UserInput {
  firstname: string
  lastname: string
  email: string
  role: 'admin' | 'mitarbeiter'
  teamId: string
  leadsTeam: boolean
  vacationDays: number
  startDate: string
}

/** Kontingent einer Person für ein Jahr, wie es Admins pflegen. */
export interface AllowanceInput {
  days: number
  carry: number
  carryUntil: string
}

export interface AllowanceYear extends Balance {
  /** Offene und genehmigte Urlaubstage des Jahres; darunter darf das Kontingent nicht fallen. */
  bookedDays: number
  /** Rest des Vorjahres als Vorschlag für den Übertrag; null ohne Vorjahr. */
  suggestedCarry: number | null
}

export interface UserAllowances {
  years: AllowanceYear[]
  next: AllowanceInput & { year: number }
}

export interface Holiday {
  day: string
  name: string
}

export interface CalendarYear {
  year: number
  /** Erst ein bestätigtes Jahr lässt Urlaubsanträge zu. */
  confirmed: boolean
  holidays: Holiday[]
}

/** Fehler mit einer Meldung, die dem Nutzer gezeigt werden kann. */
export class ApiError extends Error {}

async function call<T>(path: string, json?: unknown, method = json === undefined ? 'GET' : 'POST'): Promise<T> {
  const { data } = await supabase.auth.getSession()
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(data.session && { Authorization: `Bearer ${data.session.access_token}` }),
        ...(json !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: json === undefined ? undefined : JSON.stringify(json),
    })
  } catch {
    throw new ApiError('Der Server ist nicht erreichbar. Bitte später erneut versuchen.')
  }
  const body = await response.json().catch(() => null)
  // Antwortet nur der Entwicklungs-Proxy oder gar kein Backend, kommt kein JSON zurück.
  if (response.status >= 502 && !body) throw new ApiError('Der Server ist nicht erreichbar. Bitte später erneut versuchen.')
  if (!response.ok) throw new ApiError(body?.error ?? 'Es ist ein Fehler aufgetreten.')
  return body as T
}

export interface ReportedItem {
  id: string
  kind: 'sick' | 'training'
  employee: { id: string; name: string }
  team: string
  start: string
  end: string
  /** Betroffene Arbeitstage der Person (ohne Feiertage). */
  days: number
  certificate: boolean
  status: 'Gemeldet' | 'Storniert'
  reportedBy: string | null
}

export interface ReportablePerson {
  id: string
  name: string
  team: string
  /** Darf für diese Person Krankheit bzw. Schulung eintragen. */
  sick: boolean
  training: boolean
}

export interface ReportedAbsences {
  current: ReportedItem[]
  past: ReportedItem[]
  people: ReportablePerson[]
}

export const api = {
  me: () => call<Me>('/me'),
  myVacation: () => call<MyVacation>('/vacations'),
  requestVacation: (request: VacationRequest) => call<{ id: string; days: number }>('/vacations', request),
  withdrawVacation: (id: string) => call<null>(`/vacations/${id}/withdraw`, {}),
  overview: () => call<Overview>('/overview'),
  week: (day: string) => call<WeekAbsences>(`/week?day=${day}`),
  myCalendar: (year: number) => call<MyCalendar>(`/my-calendar?year=${year}`),
  teamCalendar: (month: string) => call<TeamCalendar>(`/team-calendar?month=${month}`),
  reportedAbsences: () => call<ReportedAbsences>('/absences'),
  reportAbsence: (input: { employeeId: string; kind: 'sick' | 'training'; start: string; end: string; certificate: boolean; requestKey: string }) =>
    call<{ id: string; days: number }>('/absences', input),
  updateReportedAbsence: (id: string, patch: { start?: string; end?: string; certificate?: boolean }) =>
    call<{ days: number }>(`/absences/${id}`, patch, 'PATCH'),
  cancelReportedAbsence: (id: string) => call<null>(`/absences/${id}/cancel`, {}),
  requestsToDecide: () => call<RequestsToDecide>('/requests'),
  decideVacation: (id: string, decision: 'Genehmigt' | 'Abgelehnt', note: string) =>
    call<null>(`/vacations/${id}/decision`, { decision, note }),
  cancelVacation: (id: string, note: string) => call<null>(`/vacations/${id}/cancel`, { note }),

  // Hinweise im Portal (Glocke); ohne ids werden alle gelesen.
  notifications: () => call<{ items: PortalNotification[]; unread: number }>('/notifications'),
  markNotificationsRead: (ids?: number[]) => call<null>('/notifications/read', ids ? { ids } : {}),
  auditLog: (before?: number) => call<{ entries: AuditEntry[]; next: number | null }>(`/audit${before ? `?before=${before}` : ''}`),

  // Nutzerverwaltung, nur für Admins. Das Backend prüft Rolle und Regeln selbst.
  users: () => call<{ users: PortalUser[]; teams: Team[] }>('/users'),
  createUser: (input: UserInput) => call<PortalUser>('/users', input),
  updateUser: (id: string, patch: Partial<UserInput> & { locked?: boolean }) => call<PortalUser>(`/users/${id}`, patch, 'PATCH'),
  deleteUser: (id: string) => call<null>(`/users/${id}`, undefined, 'DELETE'),
  sendPasswordLink: (id: string) => call<null>(`/users/${id}/password-link`, {}),
  allowances: (id: string) => call<UserAllowances>(`/users/${id}/allowances`),
  saveAllowance: (id: string, year: number, input: AllowanceInput) => call<null>(`/users/${id}/allowances/${year}`, input, 'PUT'),
  deleteAllowance: (id: string, year: number) => call<null>(`/users/${id}/allowances/${year}`, undefined, 'DELETE'),

  // Feiertage und Kalenderjahr, nur für Admins.
  calendarYear: (year: number) => call<CalendarYear>(`/calendar/${year}`),
  importHolidays: (year: number) => call<{ added: number }>(`/calendar/${year}/import`, {}),
  confirmYear: (year: number) => call<null>(`/calendar/${year}/confirm`, {}),
  unconfirmYear: (year: number) => call<null>(`/calendar/${year}/confirm`, undefined, 'DELETE'),
  addHoliday: (holiday: Holiday) => call<null>('/calendar/holidays', holiday),
  deleteHoliday: (day: string) => call<null>(`/calendar/holidays/${day}`, undefined, 'DELETE'),

  // Teamverwaltung, nur für Admins.
  teams: () => call<TeamOverview[]>('/teams'),
  createTeam: (name: string) => call<TeamOverview>('/teams', { name }),
  updateTeam: (id: string, patch: { name?: string; leadId?: string | null }) => call<TeamOverview>(`/teams/${id}`, patch, 'PATCH'),
  deleteTeam: (id: string) => call<null>(`/teams/${id}`, undefined, 'DELETE'),
}
