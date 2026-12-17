import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Me } from './api'
import { displayName, type Role } from './auth-rules'
import { supabase } from './supabase'

interface Auth {
  /** undefined: Der Anmeldestand wird noch geprüft. */
  session: Session | null | undefined
  user: User | null
  /** Das Profil aus dem Backend; null ohne Anmeldung oder wenn es keines gibt. */
  me: Me | null
  /** Die Rolle aus dem Backend. */
  role: Role
  name: string
  /** Meldung, wenn zur Anmeldung kein Profil geladen werden konnte. */
  problem: string
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  // undefined: Das Profil zur aktuellen Anmeldung ist noch nicht geladen.
  const [profile, setProfile] = useState<{ userId: string; me: Me | null; problem: string } | undefined>(undefined)

  useEffect(() => {
    // Meldet den Stand beim Laden und bei jeder Änderung (Anmelden, Abmelden, Ablauf).
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    let current = true
    api.me().then(
      (me) => current && setProfile({ userId, me, problem: '' }),
      (error: unknown) =>
        current && setProfile({ userId, me: null, problem: error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.' }),
    )
    return () => {
      current = false
    }
  }, [userId])

  const user = session?.user ?? null
  const loaded = user && profile?.userId === user.id ? profile : undefined
  const me = loaded?.me ?? null
  const value: Auth = {
    // Angemeldet, aber Profil noch unterwegs: wie "wird geprüft" behandeln.
    session: user && !loaded ? undefined : session,
    user,
    me,
    role: me?.role ?? 'mitarbeiter',
    name: me ? `${me.firstname} ${me.lastname}` : user ? displayName(user) : '',
    problem: loaded?.problem ?? '',
  }
  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth braucht den AuthProvider')
  return auth
}
