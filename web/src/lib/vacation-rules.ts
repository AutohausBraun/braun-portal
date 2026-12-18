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

export function decisionError(decision: 'Genehmigt' | 'Abgelehnt', note: string): string {
  if (note.length > 500) return 'Der Kommentar darf höchstens 500 Zeichen lang sein.'
  return decision === 'Abgelehnt' && !note.trim() ? 'Bitte einen Grund für die Ablehnung angeben.' : ''
}

const STATUS: Record<VacationStatus, { label: string; tone: 'ok' | 'pend' | 'sick' | 'off' }> = {
  Offen: { label: 'Offen', tone: 'pend' },
  Genehmigt: { label: 'Genehmigt', tone: 'ok' },
  Abgelehnt: { label: 'Abgelehnt', tone: 'sick' },
  Storniert: { label: 'Zurückgezogen', tone: 'off' },
}

export const statusChip = (status: VacationStatus) => STATUS[status]

export function halfDayText(request: { start: string; end: string; halfStart: boolean; halfEnd: boolean }): string {
  if (request.start === request.end) return request.halfStart || request.halfEnd ? 'halber Tag' : ''
  if (request.halfStart && request.halfEnd) return 'erster und letzter Tag halb'
  if (request.halfStart) return 'erster Tag halb'
  if (request.halfEnd) return 'letzter Tag halb'
  return ''
}
