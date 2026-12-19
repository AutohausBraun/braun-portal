// Regeln für Urlaubsanträge in der Oberfläche; dieselben prüft das Backend
// (`api/src/usecases/request-vacation.ts`, `api/src/domain/approval.ts`).

export interface VacationForm {
  start: string
  end: string
  halfStart: boolean
  halfEnd: boolean
  note: string
}

export type VacationErrors = Partial<Record<'start' | 'end' | 'note', string>>
export type VacationStatus = 'Offen' | 'Genehmigt' | 'Abgelehnt' | 'Storniert'

export function validateVacation(form: VacationForm): VacationErrors {
  const errors: VacationErrors = {}
  if (!form.start) errors.start = 'Bitte den ersten Tag wählen.'
  if (!form.end) errors.end = 'Bitte den letzten Tag wählen.'
  else if (form.start && form.end < form.start) errors.end = 'Der letzte Tag liegt vor dem ersten.'
  else if (form.start === form.end && form.halfStart && form.halfEnd) errors.end = 'Bei einem einzelnen Tag geht nur ein halber Tag.'
  if (form.note.length > 500) errors.note = 'Höchstens 500 Zeichen.'
  return errors
}

/** Ablehnen und Stornieren brauchen einen Grund, Genehmigen nicht. */
export function decisionError(decision: 'Genehmigt' | 'Abgelehnt' | 'Storniert', note: string): string {
  if (note.length > 500) return decision === 'Genehmigt' ? 'Der Kommentar darf höchstens 500 Zeichen lang sein.' : 'Der Grund darf höchstens 500 Zeichen lang sein.'
  if (note.trim() || decision === 'Genehmigt') return ''
  return decision === 'Abgelehnt' ? 'Bitte einen Grund für die Ablehnung angeben.' : 'Bitte einen Grund für die Stornierung angeben.'
}

const STATUS: Record<VacationStatus, { label: string; tone: 'ok' | 'pend' | 'sick' | 'off' }> = {
  Offen: { label: 'Offen', tone: 'pend' },
  Genehmigt: { label: 'Genehmigt', tone: 'ok' },
  Abgelehnt: { label: 'Abgelehnt', tone: 'sick' },
  Storniert: { label: 'Zurückgezogen', tone: 'off' },
}

/** `cancelled`: genehmigter Urlaub, den Leitung oder Admin storniert hat (sonst hat die Person zurückgezogen). */
export const statusChip = (status: VacationStatus, cancelled = false) =>
  status === 'Storniert' && cancelled ? { label: 'Storniert', tone: 'sick' as const } : STATUS[status]

export function halfDayText(request: { start: string; end: string; halfStart: boolean; halfEnd: boolean }): string {
  if (request.start === request.end) return request.halfStart || request.halfEnd ? 'halber Tag' : ''
  if (request.halfStart && request.halfEnd) return 'erster und letzter Tag halb'
  if (request.halfStart) return 'erster Tag halb'
  if (request.halfEnd) return 'letzter Tag halb'
  return ''
}
