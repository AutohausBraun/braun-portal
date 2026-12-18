import { CalendarCheck, ChevronLeft, ChevronRight, Download, Lock, Plus, Trash2, Undo2, X } from 'lucide-react'
import { AlertDialog } from 'radix-ui'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Chip } from '@/components/Chip'
import { PageHeader, Panel } from '@/components/Page'
import { Button } from '@/components/ui/button'
import { api, type CalendarYear, type Holiday } from '@/lib/api'
import { formatHoliday, validateHoliday } from '@/lib/holiday-rules'

const field =
  'h-9 w-full rounded-lg border border-border-strong bg-surface-sunken px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger-text'
const icon = 'size-[17px] flex-none'
const iconButton =
  'inline-flex size-8 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong disabled:pointer-events-none disabled:opacity-40'

const emptyHoliday = (): Holiday => ({ day: '', name: '' })

/** Einstellungen für Admins: Feiertage je Jahr laden, pflegen und das Kalenderjahr bestätigen. */
export function SettingsPage() {
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [data, setData] = useState<CalendarYear | null>(null)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Holiday>(emptyHoliday)
  const [submitted, setSubmitted] = useState(false)
  const [askUnconfirm, setAskUnconfirm] = useState(false)

  const load = useCallback(async () => {
    setData(null)
    try {
      setData(await api.calendarYear(year))
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [year])

  useEffect(() => {
    void load()
  }, [load])

  function changeYear(next: number) {
    setYear(next)
    setNotice(null)
    setDraft(emptyHoliday())
    setSubmitted(false)
  }

  async function run(work: () => Promise<string>) {
    setBusy(true)
    try {
      setNotice({ text: await work() })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.', bad: true })
    } finally {
      setBusy(false)
      await load()
    }
  }

  const holidays = data?.holidays ?? []
  const locked = data?.confirmed ?? false
  const errors = submitted ? validateHoliday(year, draft, holidays) : {}

  function add(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validateHoliday(year, draft, holidays)).length > 0) return
    const holiday = { day: draft.day, name: draft.name.trim() }
    void run(async () => {
      await api.addHoliday(holiday)
      setDraft(emptyHoliday())
      setSubmitted(false)
      return `${holiday.name} eingetragen.`
    })
  }

  return (
    <>
      <PageHeader title="Einstellungen" text="Feiertage für Baden-Württemberg. Urlaub lässt sich nur für bestätigte Jahre beantragen." />

      {notice && (
        <div
          role={notice.bad ? 'alert' : 'status'}
          className={`flex items-center gap-3 rounded-[12px] border px-3.5 py-2.5 text-[13px] ${notice.bad ? 'border-warn-border bg-warn text-warn-fg' : 'border-border bg-surface-card text-text-secondary'}`}
        >
          <span className="flex-1">{notice.text}</span>
          <button type="button" aria-label="Meldung schließen" onClick={() => setNotice(null)} className="rounded-md p-1 hover:bg-border">
            <X className="size-4" />
          </button>
        </div>
      )}

      <Panel aria-label="Feiertage">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-3.5 py-3">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Vorjahr" className={iconButton} onClick={() => changeYear(year - 1)} disabled={year <= 2020}>
              <ChevronLeft className={icon} strokeWidth={1.8} />
            </button>
            <h2 className="min-w-[4ch] text-center text-[17px] font-bold text-text-strong tabular-nums">{year}</h2>
            <button type="button" aria-label="Folgejahr" className={iconButton} onClick={() => changeYear(year + 1)} disabled={year >= 2100}>
              <ChevronRight className={icon} strokeWidth={1.8} />
            </button>
          </div>
          {data && (locked ? <Chip tone="ok"><Lock className="size-3" />Bestätigt</Chip> : <Chip tone="pend">Nicht bestätigt</Chip>)}
          <div className="ml-auto flex flex-wrap gap-2">
            {data && !locked && (
              <>
                <Button variant="outline" className="h-8" disabled={busy} onClick={() => void run(async () => {
                  const { added } = await api.importHolidays(year)
                  return added === 0 ? 'Alle gesetzlichen Feiertage sind schon eingetragen.' : `${added} gesetzliche Feiertage übernommen.`
                })}>
                  <Download />
                  Gesetzliche Feiertage laden
                </Button>
                <Button className="h-8" disabled={busy || holidays.length === 0} onClick={() => void run(async () => {
                  await api.confirmYear(year)
                  return `${year} ist bestätigt. Ab jetzt lässt sich dafür Urlaub beantragen.`
                })}>
                  <CalendarCheck />
                  {year} bestätigen
                </Button>
              </>
            )}
            {data && locked && (
              <Button variant="outline" className="h-8" disabled={busy} onClick={() => setAskUnconfirm(true)}>
                <Undo2 />
                Bestätigung aufheben
              </Button>
            )}
          </div>
        </div>

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <p className="text-[13px] text-text-muted">{loadError}</p>
            <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
          </div>
        ) : !data ? (
          <p className="px-6 py-12 text-center text-[13px] text-text-muted">Feiertage werden geladen …</p>
        ) : (
          <>
            {holidays.length === 0 ? (
              <p className="px-6 py-10 text-center text-[13px] text-text-muted">
                Für {year} ist noch kein Feiertag eingetragen. Lade die gesetzlichen Feiertage oder trage sie unten ein.
              </p>
            ) : (
              <ul aria-label={`Feiertage ${year}`}>
                {holidays.map((holiday) => (
                  <li key={holiday.day} className="flex min-h-[46px] items-center gap-3 border-b border-border px-3.5 text-[13.5px] last:border-b-0 hover:bg-surface-hover">
                    <span className="w-[120px] flex-none text-text-muted tabular-nums">{formatHoliday(holiday.day)}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-text-strong">{holiday.name}</span>
                    <button
                      type="button"
                      aria-label={`${holiday.name} löschen`}
                      title={locked ? 'Erst die Bestätigung aufheben.' : undefined}
                      className={iconButton}
                      disabled={busy || locked}
                      onClick={() => void run(async () => {
                        await api.deleteHoliday(holiday.day)
                        return `${holiday.name} gelöscht.`
                      })}
                    >
                      <Trash2 className="size-4" strokeWidth={1.8} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {locked ? (
              <p className="rounded-b-xl border-t border-border px-3.5 py-3 text-[13px] text-text-muted">
                {year} ist bestätigt, die Feiertage sind fest. Zum Ändern erst die Bestätigung aufheben.
              </p>
            ) : (
              <form onSubmit={add} noValidate aria-label="Feiertag eintragen" className="flex flex-wrap items-start gap-2.5 rounded-b-xl border-t border-border bg-surface-sunken/40 px-3.5 py-3">
                <label className="flex w-[170px] flex-col gap-1 text-[12.5px] font-semibold text-text-secondary">
                  Datum
                  <input
                    className={field}
                    type="date"
                    min={`${year}-01-01`}
                    max={`${year}-12-31`}
                    value={draft.day}
                    aria-invalid={Boolean(errors.day)}
                    onChange={(e) => setDraft((current) => ({ ...current, day: e.target.value }))}
                  />
                  {errors.day && <span className="font-medium text-danger-text">{errors.day}</span>}
                </label>
                <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-[12.5px] font-semibold text-text-secondary">
                  Name
                  <input
                    className={field}
                    value={draft.name}
                    placeholder="z. B. Heiligabend (betriebsfrei)"
                    aria-invalid={Boolean(errors.name)}
                    onChange={(e) => setDraft((current) => ({ ...current, name: e.target.value }))}
                  />
                  {errors.name && <span className="font-medium text-danger-text">{errors.name}</span>}
                </label>
                <Button type="submit" variant="outline" className="mt-[21px] h-9" disabled={busy}>
                  <Plus />
                  Eintragen
                </Button>
              </form>
            )}
          </>
        )}
      </Panel>

      <AlertDialog.Root open={askUnconfirm} onOpenChange={setAskUnconfirm}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-surface-card p-5 shadow-pop outline-none">
            <AlertDialog.Title className="text-base font-bold text-text-strong">Bestätigung für {year} aufheben?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-[13px] text-text-muted">
              Bis du {year} wieder bestätigst, kann niemand Urlaub für dieses Jahr beantragen. Gibt es schon Anträge für {year},
              bleibt die Bestätigung bestehen.
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="outline">Abbrechen</Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button variant="outline" onClick={() => void run(async () => {
                  await api.unconfirmYear(year)
                  return `Bestätigung für ${year} aufgehoben. Die Feiertage lassen sich jetzt ändern.`
                })}>
                  <Undo2 />
                  Aufheben
                </Button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  )
}
