import { createPool } from './db/pool.js';
import { fetchFeiertage } from './holidays/api-feiertage.js';
import { createApp } from './http/app.js';
import { createLogMailer, createMailpitMailer } from './mail/mailer.js';
import { createTokenVerifier } from './http/auth.js';
import { createAuthAdmin, localSecretKey, type AuthAdminConfig } from './supabase/auth-admin.js';
import { todayInBerlin } from './usecases/deps.js';

// Einstiegspunkt: Hier, und nur hier, werden die echten Abhängigkeiten zusammengesteckt.
const { DATABASE_URL, SUPABASE_URL, SUPABASE_JWT_SECRET, SUPABASE_SECRET_KEY, SUPABASE_AUTH_URL, APP_URL, MAILPIT_URL } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL fehlt.');

/**
 * Produktion: SUPABASE_URL, SUPABASE_SECRET_KEY und APP_URL.
 * Lokal (nur JWT-Geheimnis, keine SUPABASE_URL) genügen die Werte aus docker-compose.yml.
 */
async function authAdminConfig(): Promise<AuthAdminConfig> {
  const authUrl = SUPABASE_AUTH_URL ?? (SUPABASE_URL ? `${SUPABASE_URL.replace(/\/$/, '')}/auth/v1` : undefined);
  if (SUPABASE_SECRET_KEY && authUrl && APP_URL) return { authUrl, secretKey: SUPABASE_SECRET_KEY, appUrl: APP_URL };
  if (!SUPABASE_URL && SUPABASE_JWT_SECRET) {
    return {
      authUrl: authUrl ?? 'http://127.0.0.1:9999',
      secretKey: SUPABASE_SECRET_KEY ?? (await localSecretKey(SUPABASE_JWT_SECRET)),
      appUrl: APP_URL ?? 'http://localhost:5173',
    };
  }
  throw new Error('Für die Nutzerverwaltung fehlen SUPABASE_SECRET_KEY und APP_URL.');
}

const authConfig = authAdminConfig();
// Der Fehler fällt erst beim ersten Zugriff auf; der Rest der API läuft auch ohne.
authConfig.catch(() => {});

// Lokal (ohne SUPABASE_URL) gehen Mails ins Postfach Mailpit. Für Produktion ist noch kein Dienst gewählt.
const mailer = SUPABASE_URL
  ? createLogMailer()
  : createMailpitMailer({ url: MAILPIT_URL ?? 'http://127.0.0.1:8025', from: 'portal@braun.local', appUrl: APP_URL ?? 'http://localhost:5173' });

const app = createApp({
  db: createPool(DATABASE_URL),
  today: todayInBerlin,
  auth: createAuthAdmin(authConfig),
  holidaySource: fetchFeiertage,
  mailer,
  verifyToken: createTokenVerifier({ jwtSecret: SUPABASE_JWT_SECRET, supabaseUrl: SUPABASE_URL }),
});

export default app;
