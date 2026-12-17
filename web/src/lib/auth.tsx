import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { displayName, roleOf, type Role } from './auth-rules'
import { supabase } from './supabase'

interface Auth {
  /** undefined: Der Anmeldestand wird noch geprüft. */
  session: Session | null | undefined
  user: User | null
  role: Role
  name: string
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    // Meldet den Stand beim Laden und bei jeder Änderung (Anmelden, Abmelden, Ablauf).
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const user = session?.user ?? null
  return (
    <AuthContext value={{ session, user, role: user ? roleOf(user) : 'mitarbeiter', name: user ? displayName(user) : '' }}>
      {children}
    </AuthContext>
  )
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth braucht den AuthProvider')
  return auth
}
