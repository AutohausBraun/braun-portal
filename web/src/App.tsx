import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { api, type Me } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { LoginPage } from '@/pages/LoginPage'
import { MyVacationPage } from '@/pages/MyVacationPage'

export default function App() {
  // undefined: Anmeldestand wird noch geprüft
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')
  const userId = session?.user.id

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    setMe(null)
    setError('')
    if (userId) api.me().then(setMe, (e: Error) => setError(e.message))
  }, [userId])

  if (session === undefined) return null
  if (!session) return <LoginPage />

  return (
    <div className="min-h-svh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <span className="font-semibold">Braun Portal</span>
          <div className="flex items-center gap-3 text-sm">
            {me && <span className="text-muted-foreground">{me.firstname} {me.lastname}</span>}
            <Button variant="outline" size="sm" onClick={() => supabase.auth.signOut()}>Abmelden</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {me && <MyVacationPage />}
      </main>
    </div>
  )
}
