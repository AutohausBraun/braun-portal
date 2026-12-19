import { ChevronLeft, ChevronRight, Sun, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { barClass, CalendarLegend } from '@/components/CalendarLegend'
import { NoticeBar, type Notice } from '@/components/Form'
import { PageHeader, Panel } from '@/components/Page'
import { VacationPanel } from '@/components/VacationPanel'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { api, type CalendarEntry, type MyCalendar } from '@/lib/api'
import {
  cellFor, entryDetails, monthWeeks, pickDay, selectionClash, selectionWorkdays, type CalendarDay, type DaySelection,
} from '@/lib/calendar-rules'
import { formatDay, formatDays, formatRange } from '@/lib/format'

const SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const monthName = new Intl.DateTimeFormat('de-DE', { month: 'long', timeZone: 'UTC' })

/**
 * Jahresansicht der eigenen Abwesenheiten: zwölf Monate, Summen oben, Details beim Darüberfahren oder Antippen.
 * Freie Tage lassen sich auswählen (ersten und letzten Tag antippen) und als Urlaub beantragen.
 */
export function MyCalendarPage() {
  const [params, setParams] = useSearchParams()
  const thisYear = new Date().getFullYear()
  const year = Number(params.get('jahr')) || thisYear
  const [data, setData] = useState<MyCalendar | null>(null)
  const [error, setError] = useState('')
  const [openDay, setOpenDay] = useState<string | null>(null)
  const [selection, setSelection] = useState<DaySelection | null>(null)
  const [asking, setAsking] = useState(false)
  const [approver, setApprover] = useState('')
  const [notice, setNotice] = useState<Notice>(null)

  useEffect(() => {
    api.myVacation().then((vacation) => setApprover(vacation.approver), () => setApprover('ein Admin'))
  }, [])

  useEffect(() => {
    const clear = (event: KeyboardEvent) => event.key === 'Escape' && !asking && setSelection(null)
    window.addEventListener('keydown', clear)
    return () => window.removeEventListener('keydown', clear)
  }, [asking])

  const load = useCallback(async () => {
    try {
      setData(await api.myCalendar(year))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [year])

  useEffect(() => {
    void load()
  }, [load])

  const current = data?.year === year ? data : null
  const holidays = useMemo(() => new Map(current?.holidays.map((holiday) => [holiday.day, holiday.name])), [current])
  const goTo = (next: number) => {
    setSelection(null)
    setParams(next === thisYear ? {} : { jahr: String(next) }, { replace: true })
  }

  return (
    <>
      <PageHeader title="Mein Kalender" >
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Vorheriges Jahr" onClick={() => goTo(year - 1)}>
            <ChevronLeft />
          </Button>
          <span className="min-w-16 text-center text-[15px] font-bold text-text-strong tabular-nums" aria-live="polite">{year}</span>
          <Button variant="outline" size="icon" aria-label="Nächstes Jahr" onClick={() => goTo(year + 1)}>
            <ChevronRight />
          </Button>
          {year !== thisYear && <Button variant="ghost" onClick={() => goTo(thisYear)}>Dieses Jahr</Button>}
        </div>
      </PageHeader>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {error ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">Dein Kalender konnte nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{error}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : !current ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Kalender wird geladen …</Panel>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Available data={current} />
            <Total label="Urlaub genehmigt" days={current.totals.vacation} className="bg-abs-vacation" />
            <Total label="Urlaub beantragt" days={current.totals.requested} className="border-2 border-dashed border-abs-requested bg-abs-requested/20" />
            <Total label="Krank" days={current.totals.sick} className="bg-abs-sick" />
            <Total label="Schulung" days={current.totals.training} className="bg-abs-training" />
          </dl>

          {!current.confirmed && (
            <Panel className="px-5 py-3 text-[13px] text-text-muted">
              Die Feiertage für {year} sind noch nicht bestätigt. Bis dahin zählen die Summen sie nicht mit.
            </Panel>
          )}

          <div>
            <CalendarLegend absent={false} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`).map((month) => (
                <Panel key={month} aria-label={monthName.format(new Date(`${month}-01T00:00:00Z`))} className="p-3">
                  <h2 className="mb-2 px-1 text-[13.5px] font-bold text-text-strong">
                    {monthName.format(new Date(`${month}-01T00:00:00Z`))}
                  </h2>
                  <table className="w-full table-fixed border-separate border-spacing-0.5 text-center">
                    <thead>
                      <tr>
                        {SHORT.map((short) => <th key={short} scope="col" className="pb-1 text-[11px] font-medium text-text-faint">{short}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {monthWeeks(month).map((week, row) => (
                        <tr key={row}>
                          {week.map((day, col) => (
                            <td key={col} className="p-0">
                              {day && (
                                <DayCell
                                  day={day}
                                  data={current}
                                  holiday={holidays.get(day.day)}
                                  open={openDay === day.day}
                                  onOpenChange={(open) => setOpenDay(open ? day.day : null)}
                                  selection={selection}
                                  onPick={() => setSelection((current) => pickDay(current, day.day))}
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Panel>
              ))}
            </div>
          </div>

          {selection && (
            <SelectionBar
              selection={selection}
              data={current}
              holidays={holidays}
              onClear={() => setSelection(null)}
              onAsk={() => setAsking(true)}
            />
          )}
        </>
      )}

      {asking && selection && (
        <VacationPanel
          approver={approver || 'ein Admin'}
          period={{ start: selection.start, end: selection.end }}
          onClose={() => setAsking(false)}
          onCreated={(days) => {
            setAsking(false)
            setSelection(null)
            const who = approver || 'ein Admin'
            setNotice({ text: `Antrag über ${formatDays(days)} gestellt. ${who.charAt(0).toUpperCase()}${who.slice(1)} entscheidet darüber.` })
            void load()
          }}
        />
      )}
    </>
  )
}

/** Leiste unten zur Auswahl: Zeitraum, Arbeitstage, Hinweis bei Überschneidung, Beantragen. */
function SelectionBar({ selection, data, holidays, onClear, onAsk }: {
  selection: DaySelection
  data: MyCalendar
  holidays: Map<string, string>
  onClear: () => void
  onAsk: () => void
}) {
  const days = selectionWorkdays(selection, data.workdays, new Set(holidays.keys()))
  const clash = selectionClash(selection, data.entries)
  const problem = clash
    ? `Im Zeitraum liegt schon ${clash.pending ? 'beantragter Urlaub' : entryDetails(clash).label} (${formatRange(clash.start, clash.end)}).`
    : days === 0 ? 'Im Zeitraum liegt kein Arbeitstag.' : ''
  return (
    <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-30 md:bottom-4">
      <Panel
        aria-label="Auswahl"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-border-strong px-4 py-3 shadow-[0_8px_30px_rgb(0_0_0/0.35)]"
      >
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="font-semibold text-text-strong tabular-nums" aria-live="polite">
            {selection.open
              ? `Ab ${formatDay(selection.start)} – jetzt den letzten Tag antippen`
              : `${formatRange(selection.start, selection.end)} · ${formatDays(days)}`}
          </p>
          {problem && !selection.open ? (
            <p className="text-[13px] text-danger-text">{problem}</p>
          ) : (
            <p className="text-[13px] text-text-muted">Gezählt sind deine Arbeitstage ohne Feiertage; halbe Tage wählst du im Antrag.</p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClear}>
            <X />
            Aufheben
          </Button>
          <Button onClick={onAsk} disabled={Boolean(problem)}>
            <Sun />
            Urlaub beantragen
          </Button>
        </div>
      </Panel>
    </div>
  )
}

/** Wie viele Urlaubstage im Jahr noch verplant werden können (offene Anträge sind schon abgezogen). */
function Available({ data }: { data: MyCalendar }) {
  const balance = data.balance
  return (
    <Panel className="col-span-2 flex flex-col gap-1 border-primary/60 bg-primary/10 p-4 lg:col-span-1">
      <dt className="flex items-center gap-1.5 text-[12.5px] font-semibold text-text-muted">
        <Sun aria-hidden className="size-3.5" strokeWidth={2} />
        Noch verfügbar
      </dt>
      {balance ? (
        <>
          <dd className="text-[22px] leading-tight font-bold text-text-strong tabular-nums">{formatDays(balance.remaining)}</dd>
          <dd className="text-xs text-text-muted">
            von {formatDays(balance.entitlement + balance.carry)}
            {balance.carry > 0 ? ` (davon ${formatDays(balance.carry)} Übertrag)` : ''}
          </dd>
        </>
      ) : (
        <dd className="text-[13px] text-text-muted">Kein Urlaubsanspruch für {data.year} hinterlegt.</dd>
      )}
    </Panel>
  )
}

function Total({ label, days, className }: { label: string; days: number; className: string }) {
  return (
    <Panel className="flex flex-col gap-1 p-4">
      <dt className="flex items-center gap-1.5 text-[12.5px] font-semibold text-text-muted">
        <span aria-hidden className={`inline-block h-3 w-3.5 rounded-[3px] ${className}`} />
        {label}
      </dt>
      <dd className="text-[22px] leading-tight font-bold text-text-strong tabular-nums">{formatDays(days)}</dd>
    </Panel>
  )
}

/** Ein Tag im Monatsblatt. Tage mit Eintrag oder Feiertag zeigen Details beim Darüberfahren oder Antippen. */
function DayCell({ day, data, holiday, open, onOpenChange, selection, onPick }: {
  day: CalendarDay
  data: MyCalendar
  holiday: string | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  selection: DaySelection | null
  /** Tag ohne Eintrag antippen: wählt ihn für einen Antrag aus. */
  onPick: () => void
}) {
  const mouse = useRef(false)
  const free = day.weekday >= 6 || holiday !== undefined || !data.workdays.includes(day.weekday)
  const cell = data.entries.length > 0 ? cellFor(data.entries, data.entries[0]!.employeeId, day.day) : null
  const isToday = day.day === data.today
  const selected = selection !== null && selection.start <= day.day && day.day <= selection.end
  const edge = selected && (day.day === selection.start || day.day === selection.end)
  const tone = edge
    ? 'bg-primary font-bold text-primary-foreground'
    : selected ? 'bg-primary/25 text-text-strong' : free ? 'bg-surface-sunken text-text-faint' : 'text-text-secondary'
  const base = `relative flex h-8 w-full items-center justify-center rounded-md text-xs tabular-nums ${tone} ${isToday ? 'ring-2 ring-primary' : ''}`
  const content = (
    <>
      {cell && <Bar entry={cell.entry} half={cell.half} free={free} />}
      <span className={`relative ${cell && !cell.entry.pending && !free ? 'font-semibold text-background' : ''} ${isToday ? 'font-bold' : ''}`}>{day.date}</span>
      {holiday && <span aria-hidden className="absolute top-1 right-1 size-1 rounded-full bg-text-muted" />}
    </>
  )
  const pickable = `${base} cursor-pointer outline-none hover:ring-1 hover:ring-border-strong focus-visible:ring-2 focus-visible:ring-ring`
  if (!cell && !holiday) {
    return (
      <button type="button" aria-label={`${formatDay(day.day)} auswählen`} aria-pressed={selected} onClick={onPick} className={pickable}>
        {content}
      </button>
    )
  }

  const details = cell ? entryDetails(cell.entry) : null
  const label = [details && `${details.label}, ${details.range}`, ...(details?.notes ?? []), holiday && `Feiertag: ${holiday}`]
    .filter(Boolean).join('. ')
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <button
          type="button"
          aria-label={`${formatDay(day.day)}: ${label}`}
          aria-expanded={open}
          onPointerEnter={(event) => event.pointerType === 'mouse' && onOpenChange(true)}
          onPointerLeave={(event) => event.pointerType === 'mouse' && onOpenChange(false)}
          onPointerDown={(event) => { mouse.current = event.pointerType === 'mouse' }}
          onClick={() => {
            if (!cell) onPick()
            else onOpenChange(mouse.current || !open)
            mouse.current = false
          }}
          aria-pressed={cell ? undefined : selected}
          className={cell ? `${base} cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring` : pickable}
        >
          {content}
        </button>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        className="pointer-events-none w-auto max-w-64 gap-1 px-3 py-2 text-[13px]"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {details && cell && (
          <>
            <p className="flex items-center gap-1.5 font-semibold text-text-strong">
              <span aria-hidden className={`inline-block h-3 w-3.5 shrink-0 rounded-[3px] ${barClass(cell.entry)}`} />
              {details.label}
            </p>
            <p className="text-text-secondary">{details.range}</p>
            {details.notes.map((note) => <p key={note} className="text-xs text-text-muted">{note}</p>)}
          </>
        )}
        {holiday && <p className="text-xs text-text-muted">Feiertag: {holiday}</p>}
      </PopoverContent>
    </Popover>
  )
}

function Bar({ entry, half, free }: { entry: CalendarEntry; half: boolean; free: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute inset-y-0 left-0 rounded-md ${barClass(entry)} ${half ? 'w-1/2' : 'w-full'} ${free ? 'opacity-35' : ''}`}
    />
  )
}
