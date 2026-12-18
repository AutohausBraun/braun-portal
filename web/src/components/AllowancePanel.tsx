import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Avatar } from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { api, type AllowanceInput, type AllowanceYear, type PortalUser, type UserAllowances } from '@/lib/api'
import { deleteBlockedReason, validateAllowance } from '@/lib/allowance-rules'
import { formatDay, formatDays } from '@/lib/format'
import { fullName } from '@/lib/user-rules'

const field =
  'h-[38px] w-full rounded-lg border border-border-strong bg-surface-sunken px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger-text'
const iconButton =
  'inline-flex size-8 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong disabled:pointer-events-none disabled:opacity-40'

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-secondary">
      {label}
      {children}
      {error ? <span className="font-medium text-danger-text">{error}</span> : hint}
    </label>
  )
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <div className={`text-[15px] font-bold tabular-nums ${strong ? 'text-text-strong' : 'text-text-secondary'}`}>{value}</div>
      <div className="text-xs text-text-muted">{label}</div>
    </div>
  )
}

interface Editing {
  year: number
  isNew: boolean
  input: AllowanceInput
  /** Rest aus dem Vorjahr, falls es eins gibt. */
  suggestedCarry: number | null
}

interface Props {
  user: PortalUser
  onClose: () => void
  /** Ein Kontingent hat sich geändert; die Liste lädt den Resturlaub neu. */
  onChanged: () => void
}

/** Seitenpanel mit den Urlaubskontingenten einer Person: Anspruch und Übertrag je Jahr. */
export function AllowancePanel({ user, onClose, onChanged }: Props) {
  const [data, setData] = useState<UserAllowances | null>(null)
  const [loadError, setLoadError] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [status, setStatus] = useState('')
  const [confirmYear, setConfirmYear] = useState<number | null>(null)
  const name = fullName(user)

  const load = useCallback(async () => {
    try {
      setData(await api.allowances(user.id))
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [user.id])

  useEffect(() => {
    void load()
  }, [load])

  const errors = editing && submitted ? validateAllowance(editing.year, editing.input) : {}
  const setInput = <K extends keyof AllowanceInput>(key: K, value: AllowanceInput[K]) =>
    setEditing((current) => current && { ...current, input: { ...current.input, [key]: value } })

  function startNew() {
    if (!data) return
    const { year, ...input } = data.next
    open({ year, isNew: true, input, suggestedCarry: input.carry > 0 ? input.carry : null })
  }

  function startEdit(item: AllowanceYear) {
    open({
      year: item.year,
      isNew: false,
      input: { days: item.entitlement, carry: item.carry, carryUntil: item.carryUntil },
      suggestedCarry: item.suggestedCarry,
    })
  }

  function open(next: Editing) {
    setEditing(next)
    setSubmitted(false)
    setFailure('')
    setStatus('')
    setConfirmYear(null)
  }

  /** Beim Anlegen lässt sich das Jahr ändern; der Verfall des Übertrags wandert mit. */
  function changeYear(year: number) {
    setEditing((current) => {
      if (!current) return current
      const followed = current.input.carryUntil === `${current.year}-03-31`
      return { ...current, year, input: { ...current.input, carryUntil: followed ? `${year}-03-31` : current.input.carryUntil } }
    })
  }

  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true)
    setFailure('')
    try {
      await work()
      setStatus(done)
      setEditing(null)
      setConfirmYear(null)
      await load()
      onChanged()
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Speichern hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    setSubmitted(true)
    if (Object.keys(validateAllowance(editing.year, editing.input)).length > 0) return
    if (editing.isNew && data?.years.some((item) => item.year === editing.year)) {
      setFailure(`Für ${editing.year} gibt es schon ein Kontingent. Bearbeite es in der Liste.`)
      return
    }
    void act(() => api.saveAllowance(user.id, editing.year, editing.input), `Kontingent ${editing.year} gespeichert.`)
  }

  const suggestion = editing?.suggestedCarry ?? null

  return (
    <Dialog.Root open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-2.5 right-2.5 z-50 flex w-[min(470px,calc(100%-20px))] flex-col overflow-hidden rounded-2xl border border-border-strong bg-surface-card shadow-pop outline-none"
        >
          <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2.5 border-b border-border bg-surface-sunken py-3 pr-3 pl-[18px]">
              <Avatar name={name} size={32} />
              <div className="min-w-0 flex-1">
                <Dialog.Title className="text-base font-bold text-text-strong">Urlaubskontingent</Dialog.Title>
                <div className="truncate text-[12.5px] text-text-muted">{name}</div>
              </div>
              <Dialog.Close
                aria-label="Schließen"
                className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong"
              >
                <X className="size-[17px]" strokeWidth={1.8} />
              </Dialog.Close>
            </div>

            <div className="flex flex-1 flex-col gap-3.5 overflow-auto p-[18px]">
              {loadError && <p role="alert" className="text-[13px] text-danger-text">{loadError}</p>}
              {!data && !loadError && <p className="text-[13px] text-text-muted">Lädt …</p>}

              {data && editing && (
                <>
                  <p className="mt-1.5 text-sm font-bold text-text-strong">
                    {editing.isNew ? 'Neues Jahr' : `Kontingent ${editing.year}`}
                  </p>
                  {editing.isNew && (
                    <Field label="Jahr">
                      <input
                        className={field}
                        type="number"
                        min={2020}
                        max={2100}
                        step={1}
                        value={editing.year}
                        onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeYear(e.target.valueAsNumber)}
                      />
                    </Field>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Anspruch (Tage)" error={errors.days}>
                      <input
                        className={field}
                        type="number"
                        min={0}
                        max={366}
                        step={1}
                        value={Number.isFinite(editing.input.days) ? editing.input.days : ''}
                        aria-invalid={Boolean(errors.days)}
                        onChange={(e) => setInput('days', e.target.valueAsNumber)}
                      />
                    </Field>
                    <Field
                      label="Übertrag (Tage)"
                      error={errors.carry}
                      hint={
                        suggestion !== null ? (
                          <span className="font-medium text-text-muted">
                            Rest aus {editing.year - 1}: {formatDays(suggestion)}.{' '}
                            {suggestion !== editing.input.carry && (
                              <button type="button" className="font-semibold text-text-strong underline underline-offset-2" onClick={() => setInput('carry', suggestion)}>
                                Übernehmen
                              </button>
                            )}
                          </span>
                        ) : undefined
                      }
                    >
                      <input
                        className={field}
                        type="number"
                        min={0}
                        max={366}
                        step={0.5}
                        value={Number.isFinite(editing.input.carry) ? editing.input.carry : ''}
                        aria-invalid={Boolean(errors.carry)}
                        onChange={(e) => setInput('carry', e.target.valueAsNumber)}
                      />
                    </Field>
                  </div>
                  <Field label="Übertrag verfällt nach dem" error={errors.carryUntil}>
                    <input
                      className={field}
                      type="date"
                      value={editing.input.carryUntil}
                      aria-invalid={Boolean(errors.carryUntil)}
                      onChange={(e) => setInput('carryUntil', e.target.value)}
                    />
                  </Field>
                  <p className="text-[12.5px] text-text-muted">
                    Urlaub bis zu diesem Tag verbraucht zuerst den Übertrag. Was danach übrig ist, verfällt.
                  </p>
                </>
              )}

              {data && !editing && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-bold text-text-strong">Jahre</p>
                    <Button type="button" variant="outline" className="h-8" onClick={startNew}>
                      <Plus />
                      {data.next.year} anlegen
                    </Button>
                  </div>
                  {data.years.length === 0 && (
                    <p className="rounded-[12px] border border-border-strong px-3.5 py-6 text-center text-[13px] text-text-muted">
                      Noch kein Kontingent hinterlegt. Ohne Kontingent kann die Person keinen Urlaub beantragen.
                    </p>
                  )}
                  {data.years.map((item) => {
                    const blocked = deleteBlockedReason(item)
                    return (
                      <section key={item.year} aria-label={`Kontingent ${item.year}`} className="rounded-[12px] border border-border-strong bg-surface-hover px-3.5 py-3">
                        <div className="flex items-center gap-1">
                          <h3 className="flex-1 font-bold text-text-strong">{item.year}</h3>
                          <button type="button" aria-label={`Kontingent ${item.year} bearbeiten`} className={iconButton} onClick={() => startEdit(item)}>
                            <Pencil className="size-4" strokeWidth={1.8} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Kontingent ${item.year} löschen`}
                            title={blocked ?? undefined}
                            disabled={Boolean(blocked)}
                            className={iconButton}
                            onClick={() => { setConfirmYear(item.year); setStatus(''); setFailure('') }}
                          >
                            <Trash2 className="size-4" strokeWidth={1.8} />
                          </button>
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-x-3 gap-y-2.5">
                          <Stat label="Anspruch" value={formatDays(item.entitlement)} />
                          <Stat label={`Übertrag bis ${formatDay(item.carryUntil).slice(0, 6)}`} value={formatDays(item.carry)} />
                          <Stat label="Verfügbar" value={formatDays(item.remaining)} strong />
                          <Stat label="Genommen" value={formatDays(item.approved)} />
                          <Stat label="Beantragt" value={formatDays(item.pending)} />
                        </div>
                        {confirmYear === item.year && (
                          <div role="alertdialog" aria-label={`Kontingent ${item.year} löschen?`} className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-[13px]">
                            <span className="flex-1 font-semibold text-text-strong">Kontingent {item.year} löschen?</span>
                            <Button type="button" variant="outline" className="h-8" onClick={() => setConfirmYear(null)}>Abbrechen</Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="h-8 border-danger bg-danger text-white hover:bg-danger/85 hover:text-white"
                              disabled={busy}
                              onClick={() => void act(() => api.deleteAllowance(user.id, item.year), `Kontingent ${item.year} gelöscht.`)}
                            >
                              <Trash2 />
                              Löschen
                            </Button>
                          </div>
                        )}
                      </section>
                    )
                  })}
                </>
              )}

              {status && <p role="status" className="text-[13px] text-text-muted">{status}</p>}
              {failure && (
                <p role="alert" className="rounded-lg border border-warn-border bg-warn px-3 py-2 text-[13px] text-warn-fg">{failure}</p>
              )}
            </div>

            <div className="flex gap-2 border-t border-border p-3">
              {editing ? (
                <>
                  <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => { setEditing(null); setFailure('') }}>
                    Abbrechen
                  </Button>
                  <Button type="submit" className="h-10 flex-1" disabled={busy}>
                    <Check />
                    Speichern
                  </Button>
                </>
              ) : (
                <Button type="button" variant="outline" className="h-10 flex-1" onClick={onClose}>Schließen</Button>
              )}
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
