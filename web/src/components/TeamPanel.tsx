import { Check, Network, Plus, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@/components/Avatar'
import { Chip } from '@/components/Chip'
import { Button } from '@/components/ui/button'
import type { TeamOverview } from '@/lib/api'
import { leadOptions, memberName, validateTeamName } from '@/lib/team-rules'

const field =
  'h-[38px] w-full rounded-lg border border-border-strong bg-surface-sunken px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger-text disabled:opacity-60'

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-secondary">
      {label}
      {children}
      {error ? <span className="font-medium text-danger-text">{error}</span> : hint && <span className="font-medium text-text-muted">{hint}</span>}
    </label>
  )
}

const Section = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-sm font-bold text-text-strong">{children}</p>

interface Props {
  /** Das Team zum Bearbeiten; ohne es wird neu angelegt. */
  team?: TeamOverview
  /** Alle Teams, um doppelte Namen schon vor dem Speichern zu erkennen. */
  teams: TeamOverview[]
  onClose: () => void
  /** Speichert und wirft bei einem Fehler; die Meldung erscheint im Panel. */
  onSave: (name: string, leadId: string | null) => Promise<void>
}

/** Seitenpanel rechts zum Anlegen und Bearbeiten eines Teams. */
export function TeamPanel({ team, teams, onClose, onSave }: Props) {
  const [name, setName] = useState(team?.name ?? '')
  const [leadId, setLeadId] = useState(team?.leadId ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const nameError = submitted ? validateTeamName(name, teams, team?.id) : ''
  const options = team ? leadOptions(team) : []

  async function save(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (validateTeamName(name, teams, team?.id)) return
    setBusy(true)
    setFailure('')
    try {
      await onSave(name.trim(), leadId || null)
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
              <span className="flex size-8 flex-none items-center justify-center rounded-full bg-border-strong text-text-secondary">
                {team ? <Network className="size-4" /> : <Plus className="size-4" />}
              </span>
              <Dialog.Title className="flex-1 text-base font-bold text-text-strong">{team ? 'Team bearbeiten' : 'Team anlegen'}</Dialog.Title>
              <Dialog.Close
                aria-label="Schließen"
                className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong"
              >
                <X className="size-[17px]" strokeWidth={1.8} />
              </Dialog.Close>
            </div>

            <div className="flex flex-1 flex-col gap-3.5 overflow-auto p-[18px]">
              <Section>Team</Section>
              <Field label="Name" error={nameError}>
                <input className={field} value={name} aria-invalid={Boolean(nameError)} placeholder="z. B. Werkstatt" onChange={(e) => setName(e.target.value)} />
              </Field>

              {team ? (
                <>
                  <Section>Leitung</Section>
                  <Field
                    label="Wer leitet das Team?"
                    hint={
                      options.length === 0
                        ? 'Noch niemand im Team kann leiten. Personen ordnest du in der Nutzerverwaltung einem Team zu.'
                        : 'Die Leitung genehmigt die Anträge des Teams. Ohne Leitung entscheiden Admins.'
                    }
                  >
                    <select className={field} value={leadId} disabled={options.length === 0} onChange={(e) => setLeadId(e.target.value)}>
                      <option value="">Keine Leitung</option>
                      {options.map((member) => (
                        <option key={member.id} value={member.id}>{memberName(member)}</option>
                      ))}
                    </select>
                  </Field>

                  <Section>Personen im Team ({team.members.length})</Section>
                  {team.members.length === 0 ? (
                    <p className="text-[13px] text-text-muted">Noch niemand. Ein leeres Team kannst du auch löschen.</p>
                  ) : (
                    <ul className="flex flex-col rounded-[12px] border border-border">
                      {team.members.map((member) => (
                        <li key={member.id} className="flex min-h-[44px] items-center gap-2.5 border-t border-border px-3 first:border-t-0">
                          <Avatar name={memberName(member)} />
                          <span className="flex-1 truncate text-[13.5px] font-semibold text-text-strong">{memberName(member)}</span>
                          {member.id === leadId && <Chip tone="ok">Leitung</Chip>}
                          {!member.active && <Chip>Gesperrt</Chip>}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="text-[12.5px] text-text-muted">
                    Wer zu welchem Team gehört, änderst du in der{' '}
                    <Link to="/verwaltung/nutzer" className="font-semibold text-text-secondary underline underline-offset-2 hover:text-text-strong">
                      Nutzerverwaltung
                    </Link>
                    .
                  </p>
                </>
              ) : (
                <p className="text-[12.5px] text-text-muted">
                  Das Team startet leer. Personen ordnest du danach in der Nutzerverwaltung zu, dann lässt sich die Leitung wählen.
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
                {team ? 'Speichern' : 'Team anlegen'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
