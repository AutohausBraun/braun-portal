// Regeln für Krankmeldungen und Schulungen in der Oberfläche; dieselben prüft das Backend
// (`api/src/usecases/reported-absences.ts`, `api/src/domain/reported-absence.ts`).

export type ReportedKind = 'sick' | 'training'

export interface ReportForm {
  employeeId: string
  kind: ReportedKind
  start: string
  end: string
  /** Nur bei Krankheit: Bescheinigung liegt vor. */
  certificate: boolean
}

export type ReportErrors = Partial<Record<'employeeId' | 'start' | 'end', string>>

export function validateReport(form: ReportForm): ReportErrors {
  const errors: ReportErrors = {}
  if (!form.employeeId) errors.employeeId = 'Bitte eine Person wählen.'
  if (!form.start) errors.start = 'Bitte den ersten Tag wählen.'
  if (!form.end) errors.end = 'Bitte den letzten Tag wählen.'
  else if (form.start && form.end < form.start) errors.end = 'Der letzte Tag liegt vor dem ersten.'
  return errors
}

export function reportChip(kind: ReportedKind, status: 'Gemeldet' | 'Storniert'): { label: string; tone: 'sick' | 'ok' | 'off' } {
  if (status === 'Storniert') return { label: 'Storniert', tone: 'off' }
  return kind === 'sick' ? { label: 'Krank', tone: 'sick' } : { label: 'Schulung', tone: 'ok' }
}

/** 'Jörg' und 'joerg' sollen sich gleich finden. */
const fold = (text: string) =>
  text.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')

/** Suche in der Personenauswahl: jedes Wort muss in Name oder Team vorkommen. */
export function findPeople<T extends { name: string; team: string }>(people: T[], query: string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return people.filter((person) => {
    const haystack = fold(`${person.name} ${person.team}`)
    return words.every((word) => haystack.includes(word))
  })
}
