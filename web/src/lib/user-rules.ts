import type { PortalUser, UserInput, UserStatus } from './api'

// Regeln der Nutzerverwaltung, ohne React und ohne Netz, damit sie testbar bleiben.
// Die Oberfläche blendet damit nur ein und aus; das Backend prüft dieselben Regeln noch einmal.

export type StatusFilter = 'alle' | UserStatus

export const STATUS_LABEL: Record<UserStatus, string> = { aktiv: 'Aktiv', eingeladen: 'Eingeladen', gesperrt: 'Gesperrt' }

export const fullName = (user: Pick<PortalUser, 'firstname' | 'lastname' | 'email'>) =>
  `${user.firstname} ${user.lastname}`.trim() || user.email

/** Teamleitung ist keine eigene Rolle: Sie ergibt sich daraus, dass jemand sein Team leitet. */
export function roleLabel(user: Pick<PortalUser, 'role' | 'leadsTeam'>): string {
  if (user.role === 'admin') return 'Admin'
  return user.leadsTeam ? 'Teamleitung' : 'Mitarbeitende'
}

export function statusCounts(users: PortalUser[]): Record<StatusFilter, number> {
  const counts = { alle: users.length, aktiv: 0, eingeladen: 0, gesperrt: 0 }
  for (const user of users) counts[user.status]++
  return counts
}

export function filterUsers(users: PortalUser[], status: StatusFilter, query: string): PortalUser[] {
  const needle = query.trim().toLowerCase()
  return users.filter(
    (user) =>
      (status === 'alle' || user.status === status) &&
      (!needle || `${fullName(user)} ${user.email}`.toLowerCase().includes(needle)),
  )
}

export type GuardedAction = 'lock' | 'delete' | 'demote'

const VERB: Record<GuardedAction, string> = {
  lock: 'gesperrt werden',
  delete: 'gelöscht werden',
  demote: 'die Admin-Rolle verlieren',
}

/** Warum eine Aktion nicht geht, oder null. Schützt den eigenen Zugang und den letzten aktiven Admin. */
export function blockedReason(action: GuardedAction, target: PortalUser, users: PortalUser[], meId: string): string | null {
  if (target.id === meId) {
    return action === 'demote'
      ? 'Die eigene Admin-Rolle kannst du nicht abgeben.'
      : `Den eigenen Zugang kannst du nicht ${action === 'lock' ? 'sperren' : 'löschen'}.`
  }
  const activeAdmin = (user: PortalUser) => user.role === 'admin' && user.status !== 'gesperrt'
  if (activeAdmin(target) && users.filter(activeAdmin).length <= 1) {
    return `Der letzte Admin kann nicht ${VERB[action]}.`
  }
  return null
}

export function emptyInput(): UserInput {
  return { firstname: '', lastname: '', email: '', role: 'mitarbeiter', teamId: '', leadsTeam: false, vacationDays: 30, startDate: '' }
}

export function toInput(user: PortalUser): UserInput {
  return {
    firstname: user.firstname,
    lastname: user.lastname,
    email: user.email,
    role: user.role,
    teamId: user.teamId ?? '',
    leadsTeam: user.leadsTeam,
    vacationDays: user.vacationDays,
    startDate: user.startDate ?? '',
  }
}

/** Fehlermeldung je Feld; leer heißt gültig. */
export function validateUser(input: UserInput): Partial<Record<keyof UserInput, string>> {
  const errors: Partial<Record<keyof UserInput, string>> = {}
  if (!input.firstname.trim()) errors.firstname = 'Vorname fehlt.'
  if (!input.lastname.trim()) errors.lastname = 'Nachname fehlt.'
  if (!/^\S+@\S+\.\S+$/.test(input.email.trim())) errors.email = 'Bitte eine gültige E-Mail-Adresse eintragen.'
  if (!input.teamId) errors.teamId = 'Bitte ein Team wählen.'
  if (!Number.isInteger(input.vacationDays) || input.vacationDays < 0 || input.vacationDays > 60) {
    errors.vacationDays = 'Ganze Tage zwischen 0 und 60.'
  }
  return errors
}
