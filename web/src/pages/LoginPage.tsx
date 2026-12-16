import { useState, type FormEvent } from 'react'
import { LockKeyhole, Mail } from 'lucide-react'
import carUrl from '@/assets/brand/vw-id7.png'
import logoUrl from '@/assets/brand/logo-autohaus-braun.png'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'

const fieldClass =
  'h-12 rounded-full border-transparent bg-white pr-5 pl-12 text-base shadow-[0_1px_2px_rgb(0_30_80/0.06),0_8px_24px_-12px_rgb(0_30_80/0.18)] placeholder:text-neutral-400 focus-visible:border-brand/40 focus-visible:ring-brand/15 md:text-sm'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setMessage({ text: 'E-Mail-Adresse oder Passwort stimmen nicht.', error: true })
    setBusy(false)
  }

  async function sendLink() {
    if (!email.trim()) return setMessage({ text: 'Bitte zuerst die E-Mail-Adresse eingeben.', error: true })
    setBusy(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    })
    setMessage(
      error
        ? { text: 'Der Anmeldelink konnte nicht gesendet werden.', error: true }
        : { text: 'Der Anmeldelink ist unterwegs. Bitte das Postfach prüfen.', error: false },
    )
    setBusy(false)
  }

  return (
    <main className="grid min-h-svh gap-3 bg-[#e4e7ea] p-3 lg:grid-cols-2">
      <section className="flex flex-col items-center rounded-[2rem] bg-linear-to-b from-white to-[#eef0f2] px-6 py-8 sm:px-10">
        <img src={logoUrl} alt="Autohaus Braun – weil der Mensch zählt." className="h-14 w-auto" />

        <div className="flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-center text-4xl font-light tracking-tight text-brand sm:text-[2.75rem] sm:leading-[1.1]">
            Willkommen im Braun Portal
          </h1>
          <p className="mx-auto mt-4 max-w-xs text-center text-sm leading-relaxed text-neutral-500">
            Urlaub beantragen, Abwesenheiten sehen und das Team im Blick behalten.
          </p>

          <form onSubmit={signIn} className="mt-10 grid gap-3">
            <div className="relative">
              <Label htmlFor="email" className="sr-only">E-Mail-Adresse</Label>
              <Mail aria-hidden className="pointer-events-none absolute top-1/2 left-4.5 size-4 -translate-y-1/2 text-neutral-400" />
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="E-Mail-Adresse"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div className="relative">
              <Label htmlFor="password" className="sr-only">Passwort</Label>
              <LockKeyhole aria-hidden className="pointer-events-none absolute top-1/2 left-4.5 size-4 -translate-y-1/2 text-neutral-400" />
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Passwort"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={fieldClass}
              />
            </div>

            {message && (
              <Alert variant={message.error ? 'destructive' : 'default'} className="rounded-2xl">
                <AlertDescription>{message.text}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              disabled={busy}
              className="mt-3 h-12 rounded-full bg-brand text-base font-medium text-white hover:bg-brand-bright"
            >
              Anmelden
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={sendLink}
              className="h-11 rounded-full text-sm text-brand hover:bg-brand/5 hover:text-brand"
            >
              Anmeldelink per E-Mail senden
            </Button>
          </form>
        </div>

        <p className="text-xs text-neutral-400">Autohaus Braun · Wildberg</p>
      </section>

      <section
        aria-hidden
        className="relative hidden overflow-hidden rounded-[2rem] bg-[radial-gradient(120%_85%_at_75%_10%,var(--color-brand-bright)_0%,var(--color-brand)_48%,var(--color-brand-deep)_100%)] text-white lg:block"
      >
        <div className="absolute inset-x-0 top-0 p-10 xl:p-14">
          <p className="text-xs tracking-[0.3em] text-white/60 uppercase">Autohaus Braun</p>
          <p className="mt-4 max-w-md text-4xl leading-tight font-light tracking-tight xl:text-5xl">
            Weil der Mensch zählt.
          </p>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-[38%] bg-linear-to-b from-transparent via-white/5 to-white/10" />
        <div className="absolute inset-x-0 bottom-[16%] flex justify-center">
          <div className="relative w-[96%]">
            <div className="absolute inset-x-[12%] bottom-[3%] h-[9%] rounded-[100%] bg-black/60 blur-xl" />
            <img src={carUrl} alt="" className="relative w-full drop-shadow-[0_30px_40px_rgb(0_0_0/0.35)]" />
          </div>
        </div>

        <p className="absolute right-10 bottom-8 left-10 text-sm text-white/55 xl:right-14 xl:left-14">
          Der vollelektrische ID.7
        </p>
      </section>
    </main>
  )
}
