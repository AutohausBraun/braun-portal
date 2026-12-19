import { Send, Sun, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState, type FormEvent } from 'react'
import { CheckField, Field, field } from '@/components/Form'
import { SidePanel } from '@/components/SidePanel'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { validateVacation, type VacationForm } from '@/lib/vacation-rules'

const empty: VacationForm = { start: '', end: '', halfStart: false, halfEnd: false, note: '' }

/** Seitenpanel rechts: Urlaub beantragen; `period` füllt den Zeitraum vor (aus „Mein Kalender“). */
export function VacationPanel({ approver, period, onClose, onCreated }: {
  approver: string
  period?: { start: string; end: string }
  onClose: () => void
  onCreated: (days: number) => void
}) {
  const [form, setForm] = useState<VacationForm>(() => (period ? { ...empty, ...period } : empty))
  // Bleibt bis zum Erfolg gleich: Ein doppelt gesendeter Antrag wird nur einmal angelegt.
  const [requestKey] = useState(() => crypto.randomUUID())
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const errors = submitted ? validateVacation(form) : {}
  const singleDay = form.start !== '' && form.start === form.end

  async function send(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validateVacation(form)).length > 0) return
    setBusy(true)
    setFailure('')
    try {
      const { days } = await api.requestVacation({ ...form, note: form.note.trim(), halfEnd: singleDay ? false : form.halfEnd, requestKey })
      onCreated(days)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Der Antrag konnte nicht gestellt werden.')
      setBusy(false)
    }
  }

  return (
    <SidePanel onClose={onClose}>
      <form onSubmit={send} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2.5 border-b border-border bg-surface-sunken py-3 pr-3 pl-[18px]">
          <span className="flex size-8 flex-none items-center justify-center rounded-full bg-border-strong text-text-secondary">
            <Sun className="size-4" />
          </span>
          <Dialog.Title className="flex-1 text-base font-bold text-text-strong">Urlaub beantragen</Dialog.Title>
          <Dialog.Close aria-label="Schließen" className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong">
            <X className="size-[17px]" strokeWidth={1.8} />
          </Dialog.Close>
        </div>

        <div className="flex flex-1 flex-col gap-3.5 overflow-auto p-[18px]">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Erster Tag" error={errors.start}>
              <input
                className={field}
                type="date"
                value={form.start}
                aria-invalid={Boolean(errors.start)}
                onChange={(e) => {
                  const start = e.target.value
                  setForm((current) => ({ ...current, start, end: current.end && current.end >= start ? current.end : start }))
                }}
              />
            </Field>
            <Field label="Letzter Tag" error={errors.end}>
              <input
                className={field}
                type="date"
                min={form.start || undefined}
                value={form.end}
                aria-invalid={Boolean(errors.end)}
                onChange={(e) => setForm((current) => ({ ...current, end: e.target.value }))}
              />
            </Field>
          </div>
          <div className="flex flex-col gap-2">
            <CheckField checked={form.halfStart} onChange={(halfStart) => setForm((current) => ({ ...current, halfStart }))}>
              {singleDay ? 'Nur ein halber Tag' : 'Erster Tag nur halb'}
            </CheckField>
            {!singleDay && (
              <CheckField checked={form.halfEnd} onChange={(halfEnd) => setForm((current) => ({ ...current, halfEnd }))}>
                Letzter Tag nur halb
              </CheckField>
            )}
          </div>
          <Field label="Notiz (optional)" error={errors.note}>
            <textarea
              className={`${field} h-auto min-h-[76px] py-2`}
              value={form.note}
              aria-invalid={Boolean(errors.note)}
              placeholder="z. B. Hochzeit, Umzug"
              onChange={(e) => setForm((current) => ({ ...current, note: e.target.value }))}
            />
          </Field>
          <p className="text-[12.5px] text-text-muted">
            Wochenenden, Feiertage und freie Tage zählen nicht. Über den Antrag entscheidet {approver}.
          </p>
          {failure && <p role="alert" className="rounded-lg border border-warn-border bg-warn px-3 py-2 text-[13px] text-warn-fg">{failure}</p>}
        </div>

        <div className="flex gap-2 border-t border-border p-3">
          <Button type="button" variant="outline" className="h-10 flex-1" onClick={onClose}>Abbrechen</Button>
          <Button type="submit" className="h-10 flex-1" disabled={busy}>
            <Send />
            Antrag stellen
          </Button>
        </div>
      </form>
    </SidePanel>
  )
}
