import { Check, Plus, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Avatar } from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import type { PortalUser, Team, UserInput } from '@/lib/api'
import { emptyInput, fullName, toInput, validateUser } from '@/lib/user-rules'

const field =
  'h-[38px] w-full rounded-lg border border-border-strong bg-surface-sunken px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger-text'

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-secondary">
      {label}
      {children}
      {error && <span className="font-medium text-danger-text">{error}</span>}
    </label>
  )
}

const Section = ({ children }: { children: ReactNode }) => (
  <p className="mt-1.5 text-sm font-bold text-text-strong">{children}</p>
)

interface Props {
  /** Die Person zum Bearbeiten; ohne sie wird neu angelegt. */
  user?: PortalUser
  teams: Team[]
  /** Grund, warum die Admin-Rolle hier nicht entzogen werden darf. */
  demoteBlocked: string | null
  onClose: () => void
  /** Speichert und wirft bei einem Fehler; die Meldung erscheint im Panel. */
  onSave: (input: UserInput) => Promise<void>
}

/** Seitenpanel rechts zum Anlegen und Bearbeiten eines Nutzers. */
export function UserPanel({ user, teams, demoteBlocked, onClose, onSave }: Props) {
  const [input, setInput] = useState<UserInput>(() => (user ? toInput(user) : emptyInput()))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const errors = submitted ? validateUser(input) : {}
  const set = <K extends keyof UserInput>(key: K, value: UserInput[K]) => setInput((current) => ({ ...current, [key]: value }))
  const title = user ? 'Nutzer bearbeiten' : 'Nutzer anlegen'
  const lockRole = Boolean(user && user.role === 'admin' && demoteBlocked)

  async function save(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validateUser(input)).length > 0) return
    setBusy(true)
    setFailure('')
    try {
      await onSave({ ...input, firstname: input.firstname.trim(), lastname: input.lastname.trim(), email: input.email.trim() })
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Speichern hat nicht geklappt.')
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-2.5 right-2.5 z-50 flex w-[min(470px,calc(100%-20px))] flex-col overflow-hidden rounded-2xl border border-border-strong bg-surface-card shadow-pop outline-none"
        >
          <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2.5 border-b border-border bg-surface-sunken py-3 pr-3 pl-[18px]">
              {user ? (
                <Avatar name={fullName(user)} size={32} />
              ) : (
                <span className="flex size-8 flex-none items-center justify-center rounded-full bg-border-strong text-text-secondary">
                  <Plus className="size-4" />
                </span>
              )}
              <Dialog.Title className="flex-1 text-base font-bold text-text-strong">{title}</Dialog.Title>
              <Dialog.Close
                aria-label="Schließen"
                className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong"
              >
                <X className="size-[17px]" strokeWidth={1.8} />
              </Dialog.Close>
            </div>

            <div className="flex flex-1 flex-col gap-3.5 overflow-auto p-[18px]">
              <Section>Person</Section>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Vorname" error={errors.firstname}>
                  <input className={field} value={input.firstname} aria-invalid={Boolean(errors.firstname)} placeholder="Vorname" onChange={(e) => set('firstname', e.target.value)} />
                </Field>
                <Field label="Nachname" error={errors.lastname}>
                  <input className={field} value={input.lastname} aria-invalid={Boolean(errors.lastname)} placeholder="Nachname" onChange={(e) => set('lastname', e.target.value)} />
                </Field>
              </div>
              <Field label="E-Mail für Login und Benachrichtigungen" error={errors.email}>
                <input className={field} type="email" value={input.email} aria-invalid={Boolean(errors.email)} placeholder="name@autohausbraun.de" onChange={(e) => set('email', e.target.value)} />
              </Field>

              <Section>Zugang</Section>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Rolle" error={lockRole ? demoteBlocked ?? undefined : undefined}>
                  <select className={field} value={input.role} disabled={lockRole} onChange={(e) => set('role', e.target.value as UserInput['role'])}>
                    <option value="mitarbeiter">Mitarbeitende</option>
                    <option value="admin">Admin</option>
                  </select>
                </Field>
                <Field label="Team" error={errors.teamId}>
                  <select className={field} value={input.teamId} aria-invalid={Boolean(errors.teamId)} onChange={(e) => set('teamId', e.target.value)}>
                    <option value="">Bitte wählen</option>
                    {teams.map((team) => (
                      <option key={team.id} value={team.id}>{team.name}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="flex items-center gap-3 rounded-[12px] border border-border-strong bg-surface-hover px-3.5 py-3">
                <div className="flex-1">
                  <div className="font-semibold text-text-strong">Leitet dieses Team</div>
                  <div className="text-[12.5px] text-text-muted">Genehmigt die Anträge des eigenen Teams</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={input.leadsTeam}
                  aria-label="Leitet dieses Team"
                  onClick={() => set('leadsTeam', !input.leadsTeam)}
                  className={`relative h-6 w-[42px] flex-none rounded-full transition-colors ${input.leadsTeam ? 'bg-foreground' : 'bg-border-strong'}`}
                >
                  <span className={`absolute top-[3px] size-[18px] rounded-full transition-[left] motion-reduce:transition-none ${input.leadsTeam ? 'left-[21px] bg-background' : 'left-[3px] bg-text-faint'}`} />
                </button>
              </div>

              <Section>Urlaub</Section>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Urlaubstage pro Jahr" error={errors.vacationDays}>
                  <input className={field} type="number" min={0} max={60} step={0.5} value={Number.isFinite(input.vacationDays) ? input.vacationDays : ''} aria-invalid={Boolean(errors.vacationDays)} onChange={(e) => set('vacationDays', e.target.valueAsNumber)} />
                </Field>
                <Field label="Eintrittsdatum">
                  <input className={field} type="date" value={input.startDate} onChange={(e) => set('startDate', e.target.value)} />
                </Field>
              </div>
              {!user && (
                <p className="text-[12.5px] text-text-muted">
                  Nach dem Speichern bekommt die Person eine Einladung per Mail und vergibt ihr Passwort selbst.
                </p>
              )}
              {failure && (
                <p role="alert" className="rounded-lg border border-warn-border bg-warn px-3 py-2 text-[13px] text-warn-fg">{failure}</p>
              )}
            </div>

            <div className="flex gap-2 border-t border-border p-3">
              <Button type="button" variant="outline" className="h-10 flex-1" onClick={onClose}>Abbrechen</Button>
              <Button type="submit" className="h-10 flex-1" disabled={busy}>
                <Check />
                {user ? 'Speichern' : 'Anlegen und einladen'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
