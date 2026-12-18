/** unavailable: ein fremder Dienst (z. B. Feiertage) antwortet nicht. */
export type ErrorKind = 'validation' | 'forbidden' | 'not_found' | 'conflict' | 'unavailable';

/** Fachlicher Fehler mit einer Meldung, die dem Nutzer gezeigt werden darf. */
export class DomainError extends Error {
  readonly kind: ErrorKind;

  constructor(kind: ErrorKind, message: string) {
    super(message);
    this.name = 'DomainError';
    this.kind = kind;
  }
}
