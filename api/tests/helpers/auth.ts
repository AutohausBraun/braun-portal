import type { AuthAdmin } from '../../src/usecases/users.js';

/** Merkt sich die Aufrufe an den Anmeldedienst, statt Mails zu verschicken. */
export function fakeAuth() {
  const calls: string[] = [];
  const auth: AuthAdmin = {
    invite: async (email) => void calls.push(`invite ${email}`),
    sendPasswordLink: async (email) => void calls.push(`link ${email}`),
    updateEmail: async (id, email) => void calls.push(`email ${id} ${email}`),
    deleteUser: async (id) => void calls.push(`delete ${id}`),
  };
  return { auth, calls };
}
