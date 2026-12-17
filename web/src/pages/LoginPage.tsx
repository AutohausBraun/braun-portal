import { useState, type FormEvent } from 'react'
import { LockKeyhole, Mail } from 'lucide-react'
import { AuthLayout, authField, authFieldIcon, authLink, authPrimary } from '@/components/AuthLayout'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { signInErrorMessage } from '@/lib/auth-rules'
import { supabase } from '@/lib/supabase'

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'reset'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  function switchMode(next: 'signin' | 'reset') {
    setMode(next)
    setMessage(null)
  }

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setMessage({ text: signInErrorMessage(error), error: true })
    setBusy(false)
  }

  async function sendLink() {
    if (!email.trim()) return setMessage({ text: 'Bitte zuerst die E-Mail-Adresse eingeben.', error: true })
    setBusy(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    })
    setMessage(
      error?.status === 429
        ? { text: signInErrorMessage(error), error: true }
        : { text: 'Wenn es ein Konto zu dieser Adresse gibt, ist der Anmeldelink unterwegs.', error: false },
    )
    setBusy(false)
  }

  async function sendReset(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/passwort-neu`,
    })
    // Bewusst dieselbe Meldung, ob es das Konto gibt oder nicht.
    setMessage(
      error?.status === 429 || error?.name === 'AuthRetryableFetchError'
        ? { text: signInErrorMessage(error), error: true }
        : { text: 'Wenn es ein Konto zu dieser Adresse gibt, ist eine E-Mail mit dem Link unterwegs.', error: false },
    )
    setBusy(false)
  }

  const emailField = (
    <div className="relative">
      <Label htmlFor="email" className="sr-only">E-Mail-Adresse</Label>
      <Mail aria-hidden className={authFieldIcon} />
      <Input
        id="email"
        type="email"
        autoComplete="username"
        placeholder="E-Mail-Adresse"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className={authField}
      />
    </div>
  )

  const notice = message && (
    <Alert variant={message.error ? 'destructive' : 'default'} className="rounded-2xl">
      <AlertDescription>{message.text}</AlertDescription>
    </Alert>
  )

  if (mode === 'reset') {
    return (
      <AuthLayout title="Passwort vergessen?" text="Wir schicken einen Link, über den ein neues Passwort vergeben werden kann.">
        <form onSubmit={sendReset} className="grid gap-3">
          {emailField}
          {notice}
          <Button type="submit" disabled={busy} className={authPrimary}>Link senden</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => switchMode('signin')} className={authLink}>
            Zurück zur Anmeldung
          </Button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Willkommen im Braun Portal"
      text="Urlaub beantragen, Abwesenheiten sehen und das Team im Blick behalten."
    >
      <form onSubmit={signIn} className="grid gap-3">
        {emailField}
        <div className="relative">
          <Label htmlFor="password" className="sr-only">Passwort</Label>
          <LockKeyhole aria-hidden className={authFieldIcon} />
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Passwort"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={authField}
          />
        </div>
        <button
          type="button"
          onClick={() => switchMode('reset')}
          className="justify-self-end rounded-full px-3 py-1 text-xs text-neutral-500 hover:text-brand"
        >
          Passwort vergessen?
        </button>
        {notice}
        <Button type="submit" disabled={busy} className={authPrimary}>Anmelden</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={sendLink} className={authLink}>
          Anmeldelink per E-Mail senden
        </Button>
      </form>
    </AuthLayout>
  )
}
