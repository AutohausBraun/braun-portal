import { SignJWT } from 'jose';
import type { AuthAdmin } from '../usecases/users.js';

export interface AuthAdminConfig {
  /** Adresse des Anmeldedienstes, z. B. https://<projekt>.supabase.co/auth/v1 (lokal http://127.0.0.1:9999). */
  authUrl: string;
  /** Geheimer Schlüssel mit Verwaltungsrechten. Gehört nie in den Browser. */
  secretKey: string;
  /** Adresse des Portals; Links aus Mails führen nach `/passwort-neu`. */
  appUrl: string;
}

/**
 * Lokal gibt es keinen geheimen Schlüssel zum Kopieren: Er wird aus dem gemeinsamen
 * JWT-Geheimnis erzeugt, so wie es Supabase für `service_role` selbst tut.
 */
export function localSecretKey(jwtSecret: string): Promise<string> {
  return new SignJWT({ role: 'service_role' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10y')
    .sign(new TextEncoder().encode(jwtSecret));
}

/** Verwaltung der Anmeldekonten über die Admin-Schnittstelle von Supabase Auth. */
export function createAuthAdmin(config: AuthAdminConfig | Promise<AuthAdminConfig>): AuthAdmin {
  async function call(method: string, path: string, body?: unknown): Promise<Response> {
    const { authUrl, secretKey, appUrl } = await config;
    const url = new URL(`${authUrl.replace(/\/$/, '')}${path}`);
    if (path === '/invite' || path === '/recover') url.searchParams.set('redirect_to', `${appUrl.replace(/\/$/, '')}/passwort-neu`);
    return fetch(url, {
      method,
      headers: { apikey: secretKey, authorization: `Bearer ${secretKey}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function expectOk(action: string, response: Response): Promise<void> {
    if (response.ok) return;
    // Die Antwort des Dienstes gehört ins Protokoll, nicht auf den Bildschirm.
    throw new Error(`Anmeldedienst: ${action} fehlgeschlagen (${response.status}): ${(await response.text()).slice(0, 300)}`);
  }

  const sendPasswordLink = async (email: string) => expectOk('Passwort-Link', await call('POST', '/recover', { email }));

  return {
    async invite(email) {
      const response = await call('POST', '/invite', { email });
      // Gibt es das Anmeldekonto schon (z. B. nach einer früheren Einladung), genügt ein Passwort-Link.
      if (response.status === 422) return sendPasswordLink(email);
      await expectOk('Einladung', response);
    },
    sendPasswordLink,
    async updateEmail(authUserId, email) {
      await expectOk('E-Mail ändern', await call('PUT', `/admin/users/${authUserId}`, { email, email_confirm: true }));
    },
    async deleteUser(authUserId) {
      const response = await call('DELETE', `/admin/users/${authUserId}`);
      if (response.status !== 404) await expectOk('Konto löschen', response);
    },
  };
}
