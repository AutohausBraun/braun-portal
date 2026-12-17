import { useState, type FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { AuthLayout, authField, authFieldIcon, authLink, authPrimary } from '@/components/AuthLayout'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

const MIN_LENGTH = 8

/** Ziel des Links aus der Mail "Passwort vergessen". Der Link meldet die Person an; hier vergibt sie das neue Passwort. */
export function NewPasswordPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Ein abgelaufener oder schon benutzter Link kommt mit einer Fehlerangabe in der Adresse zurück.
  const [linkFailed] = useState(() => window.location.hash.includes('error='))

  if (session === undefined) return null

  if (!session || linkFailed) {
    return (
      <AuthLayout title="Link nicht mehr gültig" text="Der Link ist abgelaufen oder wurde schon benutzt. Bitte einen neuen anfordern.">
        <Button asChild className={authPrimary + ' w-full'}>
          <Link to={session ? '/' : '/login'}>{session ? 'Zur Startseite' : 'Zur Anmeldung'}</Link>
        </Button>
      </AuthLayout>
    )
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (password.length < MIN_LENGTH) return setError(`Das Passwort braucht mindestens ${MIN_LENGTH} Zeichen.`)
    if (password !== repeat) return setError('Die beiden Passwörter stimmen nicht überein.')
    setBusy(true)
    setError('')
    const { error: failure } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (!failure) return navigate('/', { replace: true })
    setError(
      failure.code === 'same_password'
        ? 'Das neue Passwort muss sich vom bisherigen unterscheiden.'
        : failure.code === 'weak_password'
          ? 'Das Passwort ist zu schwach. Bitte ein längeres wählen.'
          : 'Das Passwort konnte nicht gespeichert werden. Bitte erneut versuchen.',
    )
  }

  return (
    <AuthLayout title="Neues Passwort" text={`Bitte ein neues Passwort mit mindestens ${MIN_LENGTH} Zeichen vergeben.`}>
      <form onSubmit={save} className="grid gap-3">
        <div className="relative">
          <Label htmlFor="new-password" className="sr-only">Neues Passwort</Label>
          <LockKeyhole aria-hidden className={authFieldIcon} />
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            placeholder="Neues Passwort"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={authField}
          />
        </div>
        <div className="relative">
          <Label htmlFor="repeat-password" className="sr-only">Passwort wiederholen</Label>
          <LockKeyhole aria-hidden className={authFieldIcon} />
          <Input
            id="repeat-password"
            type="password"
            autoComplete="new-password"
            placeholder="Passwort wiederholen"
            required
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            className={authField}
          />
        </div>
        {error && (
          <Alert variant="destructive" className="rounded-2xl">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={busy} className={authPrimary}>Passwort speichern</Button>
        <Button asChild variant="ghost" className={authLink}>
          <Link to="/">Abbrechen</Link>
        </Button>
      </form>
    </AuthLayout>
  )
}
