import { Ban, GraduationCap, Save, Thermometer, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState, type FormEvent } from 'react'
import { CheckField, Field, field } from '@/components/Form'
import { PersonPicker } from '@/components/PersonPicker'
import { SidePanel } from '@/components/SidePanel'
import { Button } from '@/components/ui/button'
import { api, type ReportablePerson, type ReportedItem } from '@/lib/api'
import { validateReport, type ReportForm, type ReportedKind } from '@/lib/absence-rules'

/** Seitenpanel rechts: Krankmeldung oder Schulung eintragen (ohne `item`) oder bearbeiten und stornieren. */
export function ReportPanel({ kind, people, item, onClose, onSaved }: {
  kind: ReportedKind
  /** Personen, für die diese Art eingetragen werden darf. */
  people: ReportablePerson[]
  item?: ReportedItem
  onClose: () => void
  onSaved: (text: string) => void
}) {
  const [form, setForm] = useState<ReportForm>(() =>
    item
      ? { employeeId: item.employee.id, kind: item.kind, start: item.start, end: item.end, certificate: item.certificate }
      : { employeeId: '', kind, start: '', end: '', certificate: false },
  )
  // Bleibt bis zum Erfolg gleich: Doppelt gesendet entsteht nur ein Eintrag.
  const [requestKey] = useState(() => crypto.randomUUID())
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [failure, setFailure] = useState('')
  const errors = submitted ? validateReport(form) : {}
  const what = kind === 'sick' ? 'Krankmeldung' : 'Schulung'
  const daysText = (days: number) => `${days} ${days === 1 ? 'Arbeitstag' : 'Arbeitstage'}`

  async function run(action: () => Promise<string>) {
    setBusy(true)
    setFailure('')
    try {
      onSaved(await action())
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Das hat nicht geklappt.')
      setBusy(false)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validateReport(form)).length > 0) return
    const name = people.find((person) => person.id === form.employeeId)?.name ?? item?.employee.name ?? ''
    void run(async () => {
      if (item) {
        const { days } = await api.updateReportedAbsence(item.id, { start: form.start, end: form.end, certificate: form.certificate })
        return `${what} von ${name} geändert (${daysText(days)}).`
      }
      const { days } = await api.reportAbsence({ ...form, certificate: form.kind === 'sick' && form.certificate, requestKey })
      return `${what} für ${name} eingetragen (${daysText(days)}).`
    })
  }

  function cancel() {
    if (!item) return
    void run(async () => {
      await api.cancelReportedAbsence(item.id)
      return `${what} von ${item.employee.name} storniert.`
    })
  }

  return (
    <SidePanel onClose={onClose}>
      <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2.5 border-b border-border bg-surface-sunken py-3 pr-3 pl-[18px]">
          <span className="flex size-8 flex-none items-center justify-center rounded-full bg-border-strong text-text-secondary">
            {kind === 'sick' ? <Thermometer className="size-4" /> : <GraduationCap className="size-4" />}
          </span>
          <Dialog.Title className="flex-1 text-base font-bold text-text-strong">
            {item ? `${what} bearbeiten` : kind === 'sick' ? 'Krankmeldung eintragen' : 'Schulung eintragen'}
          </Dialog.Title>
          <Dialog.Close aria-label="Schließen" className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong">
            <X className="size-[17px]" strokeWidth={1.8} />
          </Dialog.Close>
        </div>

        <div className="flex flex-1 flex-col gap-3.5 overflow-auto p-[18px]">
          <Field label="Person" error={errors.employeeId}>
            <PersonPicker
              people={item ? [{ id: item.employee.id, name: item.employee.name, team: item.team }] : people}
              value={form.employeeId}
              disabled={Boolean(item)}
              invalid={Boolean(errors.employeeId)}
              onChange={(employeeId) => setForm((current) => ({ ...current, employeeId }))}
            />
          </Field>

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

          {form.kind === 'sick' && (
            <CheckField checked={form.certificate} onChange={(certificate) => setForm((current) => ({ ...current, certificate }))}>
              Bescheinigung liegt vor
            </CheckField>
          )}

          <p className="text-[12.5px] text-text-muted">
            {form.kind === 'sick'
              ? 'Kolleginnen und Kollegen sehen nur „abwesend“, den Grund sehen die Person, ihre Teamleitung und Admins. Krankheit zieht keinen Urlaub ab.'
              : 'Alle sehen die Schulung im Teamkalender. Sie zieht keinen Urlaub ab.'}
          </p>

          {item && (
            <div className="mt-1 flex flex-col gap-2 rounded-lg border border-border p-3">
              {confirmCancel ? (
                <>
                  <p className="text-[13px] text-text-secondary">Eintrag wirklich stornieren? Er verschwindet aus dem Kalender und bleibt im Protokoll.</p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="h-8 flex-1" onClick={() => setConfirmCancel(false)}>Behalten</Button>
                    <Button type="button" variant="destructive" className="h-8 flex-1" disabled={busy} onClick={cancel}>
                      <Ban />
                      Stornieren
                    </Button>
                  </div>
                </>
              ) : (
                <Button type="button" variant="ghost" className="h-8 self-start text-danger-text" onClick={() => setConfirmCancel(true)}>
                  <Ban />
                  Eintrag stornieren
                </Button>
              )}
            </div>
          )}

          {failure && <p role="alert" className="rounded-lg border border-warn-border bg-warn px-3 py-2 text-[13px] text-warn-fg">{failure}</p>}
        </div>

        <div className="flex gap-2 border-t border-border p-3">
          <Button type="button" variant="outline" className="h-10 flex-1" onClick={onClose}>Abbrechen</Button>
          <Button type="submit" className="h-10 flex-1" disabled={busy}>
            <Save />
            {item ? 'Speichern' : 'Eintragen'}
          </Button>
        </div>
      </form>
    </SidePanel>
  )
}
