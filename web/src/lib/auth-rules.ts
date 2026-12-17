// Regeln rund um die Anmeldung, ohne Supabase und ohne React, damit sie testbar bleiben.

export type Role = 'admin' | 'mitarbeiter'

/** Der Teil des Supabase-Nutzers, den die Regeln brauchen. */
export interface AuthUser {
  email?: string
  app_metadata: Record<string, unknown>
  user_metadata: Record<string, unknown>
}

/**
 * Die Rolle steht in `app_metadata`: Das kann nur mit dem geheimen Schlüssel
 * geändert werden, nicht vom Nutzer selbst (anders als `user_metadata`).
 * Sobald das Backend da ist, kommt die Rolle von dort; nur diese Funktion ändert sich.
 */
export function roleOf(user: AuthUser): Role {
  return user.app_metadata.role === 'admin' ? 'admin' : 'mitarbeiter'
}

export function displayName(user: AuthUser): string {
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
  const { firstname, lastname, full_name, name } = user.user_metadata
  return [text(firstname), text(lastname)].filter(Boolean).join(' ') || text(full_name) || text(name) || user.email || ''
}

/** Wohin eine geschützte Seite führt: anzeigen, zur Anmeldung oder zurück zur Startseite. */
export function accessFor(user: AuthUser | null, adminOnly: boolean): 'allow' | 'login' | 'start' {
  if (!user) return 'login'
  return adminOnly && roleOf(user) !== 'admin' ? 'start' : 'allow'
}

export function signInErrorMessage(error: { code?: string; status?: number; name?: string }): string {
  if (error.code === 'invalid_credentials') return 'E-Mail-Adresse oder Passwort stimmen nicht.'
  if (error.code === 'over_request_rate_limit' || error.status === 429)
    return 'Zu viele Versuche. Bitte ein paar Minuten warten.'
  if (error.name === 'AuthRetryableFetchError' || error.status === 0)
    return 'Der Server ist nicht erreichbar. Bitte später erneut versuchen.'
  return 'Die Anmeldung hat nicht geklappt. Bitte später erneut versuchen.'
}
