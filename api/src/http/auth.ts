import { createRemoteJWKSet, jwtVerify } from 'jose';

/** Prüft ein Zugriffstoken von Supabase Auth und gibt die Konto-ID zurück. Wirft bei ungültigem Token. */
export type VerifyToken = (token: string) => Promise<string>;

/**
 * Mit `jwtSecret` wird die gemeinsame Signatur geprüft (lokal und ältere Supabase-Projekte),
 * sonst der öffentliche Schlüssel des Projekts unter `supabaseUrl` geladen.
 */
export function createTokenVerifier(config: { jwtSecret?: string; supabaseUrl?: string }): VerifyToken {
  const options = { audience: 'authenticated' };
  if (config.jwtSecret) {
    const secret = new TextEncoder().encode(config.jwtSecret);
    return async (token) => subject((await jwtVerify(token, secret, { ...options, algorithms: ['HS256'] })).payload.sub);
  }
  if (!config.supabaseUrl) throw new Error('SUPABASE_JWT_SECRET oder SUPABASE_URL muss gesetzt sein.');
  const keys = createRemoteJWKSet(new URL(`${config.supabaseUrl.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`));
  return async (token) => subject((await jwtVerify(token, keys, options)).payload.sub);
}

function subject(sub: string | undefined): string {
  if (!sub) throw new Error('Token ohne Konto-ID.');
  return sub;
}
