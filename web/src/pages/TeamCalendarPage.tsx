import { Check, ChevronDown, ChevronLeft, ChevronRight, Network } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { barClass, CalendarLegend } from '@/components/CalendarLegend'
import { PageHeader, Panel } from '@/components/Page'
import { PersonProfilePanel } from '@/components/PersonProfilePanel'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api, type CalendarEntry, type TeamCalendar } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { absentCount, cellFor, entryDetails, monthDays, monthOf, monthTitle, onlyAbsent, shiftMonth } from '@/lib/calendar-rules'

// Linie unter der stehenden Kopfzeile; ein Rahmen würde beim Scrollen mit border-collapse verschwinden.
// Feste Höhe, weil die Teamzeilen genau darunter stehen bleiben (top-[54px]).
const HEAD_LINE = 'h-[54px] shadow-[inset_0_-1px_0_var(--border)]'

function entryText(name: string, entry: CalendarEntry): string {
  const details = entryDetails(entry)
  return [`${name}: ${details.label}`, details.range, ...details.notes].join(', ')
}

/** Teamkalender: ein Monat, Personen in Zeilen, gruppiert nach Team. */
export function TeamCalendarPage() {
  const [params, setParams] = useSearchParams()
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('monat') ?? '') ? params.get('monat')! : monthOf(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }))
  const teamFilter = params.get('team') ?? ''
  const absentOnly = params.get('nur') === 'abwesend'
  const [data, setData] = useState<TeamCalendar | null>(null)
  const [error, setError] = useState('')
  // Geöffneter Eintrag ('Person|Tag'): mit der Maus beim Darüberfahren, am Handy beim Antippen.
  const [openCell, setOpenCell] = useState<string | null>(null)
  const [profileId, setProfileId] = useState<string | null>(null)
  const { role } = useAuth()

  const load = useCallback(async () => {
    setError('')
    try {
      setData(await api.teamCalendar(month))
    } catch (failed) {
      setError(failed instanceof Error ? failed.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [month])

  useEffect(() => {
    void load()
  }, [load])

  const update = (changes: Record<string, string>) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    })

  // Auf schmalen Bildschirmen passt der Monat nicht: zum heutigen Tag scrollen, damit er neben den Namen steht.
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = scroller.current
    const today = box?.querySelector<HTMLElement>('th[data-today]')
    const names = box?.querySelector<HTMLElement>('th[scope="col"]')
    if (box && today && names) box.scrollLeft = Math.max(0, today.offsetLeft - names.offsetWidth - 2 * today.offsetWidth)
  }, [data])

  const days = useMemo(() => monthDays(month), [month])
  const current = data?.month === month ? data : null
  const holidays = useMemo(() => new Map(current?.holidays.map((holiday) => [holiday.day, holiday.name])), [current])
  const visible = current ? (absentOnly ? onlyAbsent(current.people, current.entries) : current.people) : []
  const teams = (current?.teams ?? [])
    .filter((team) => !teamFilter || team.id === teamFilter)
    .filter((team) => !absentOnly || visible.some((person) => person.teamId === team.id))

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <PageHeader title="Teamkalender" />
        <CalendarLegend className="" />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="size-9" aria-label="Vorheriger Monat" onClick={() => update({ monat: shiftMonth(month, -1) })}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" className="size-9" aria-label="Nächster Monat" onClick={() => update({ monat: shiftMonth(month, 1) })}>
            <ChevronRight />
          </Button>
        </div>
        <h2 className="min-w-[150px] text-[17px] font-bold text-text-strong" aria-live="polite">{monthTitle(month)}</h2>
        <Button variant="outline" className="h-9" onClick={() => update({ monat: '' })}>Heute</Button>
        <div role="group" aria-label="Personen" className="flex md:ml-auto rounded-lg border border-border-strong bg-surface-sunken p-0.5">
          {[
            { value: '', label: 'Alle' },
            { value: 'abwesend', label: 'Nur Abwesende' },
          ].map((option) => {
            const active = (option.value === 'abwesend') === absentOnly
            return (
              <button
                key={option.label}
                type="button"
                aria-pressed={active}
                onClick={() => update({ nur: option.value })}
                className={`h-8 rounded-md px-3 text-[13px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${active ? 'bg-surface-card text-text-strong shadow-sm' : 'text-text-muted hover:text-text-strong'}`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
        <TeamPicker
          teams={(data?.teams ?? []).map((team) => ({ ...team, size: data!.people.filter((person) => person.teamId === team.id).length }))}
          total={data?.people.length ?? 0}
          value={teamFilter}
          onChange={(team) => update({ team })}
        />
      </div>

      {error ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">Kalender konnte nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{error}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : !current ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Kalender wird geladen …</Panel>
      ) : (
        <Panel className="overflow-hidden">
          {/* Eigener Scrollbereich: Kopfzeile und Namen bleiben stehen, auch bei vielen Personen. Am Handy endet er über der Menüleiste.
              contain:paint, weil Chromium stehende Tabellenzellen sonst kurz über dem Rand zeichnet. */}
          <div ref={scroller} className="max-h-[max(320px,calc(100dvh-380px))] overflow-auto [contain:paint] md:max-h-[max(360px,calc(100dvh-250px))]">
            <table className="w-full border-collapse text-[13px]">
              <caption className="sr-only">Abwesenheiten im {monthTitle(month)}</caption>
              <thead>
                <tr>
                  <th scope="col" className={`sticky top-0 left-0 z-30 min-w-[150px] bg-surface-card px-3.5 py-2 text-left text-xs font-medium text-text-muted ${HEAD_LINE}`}>
                    Person
                  </th>
                  {days.map((day) => {
                    const holiday = holidays.get(day.day)
                    const isToday = day.day === current.today
                    return (
                      <th
                        key={day.day}
                        scope="col"
                        title={holiday}
                        data-today={isToday || undefined}
                        className={`sticky top-0 z-20 min-w-[30px] px-0 py-1.5 text-center font-normal ${day.weekday >= 6 || holiday ? 'bg-surface-sunken' : 'bg-surface-card'} ${HEAD_LINE}`}
                      >
                        <span className={`block text-[10.5px] ${holiday ? 'font-semibold text-abs-sick' : 'text-text-faint'}`}>{day.short}</span>
                        <span
                          className={`mx-auto mt-0.5 flex size-6 items-center justify-center rounded-full text-xs tabular-nums ${isToday ? 'bg-primary font-bold text-primary-foreground' : 'text-text-secondary'}`}
                          aria-current={isToday ? 'date' : undefined}
                        >
                          {day.date}
                        </span>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              {teams.map((team) => {
                  const people = visible.filter((person) => person.teamId === team.id)
                  // Teamgröße immer vollständig, auch wenn nur Abwesende zu sehen sind.
                  const size = current.people.filter((person) => person.teamId === team.id).length
                  return (
                    // Ein tbody je Team: die Teamzeile bleibt unter der Kopfzeile stehen, bis das nächste Team sie ablöst.
                    <tbody key={team.id}>
                      <tr>
                        <th scope="rowgroup" className="sticky top-[54px] left-0 z-20 bg-surface-sunken px-3.5 py-1 text-left text-xs font-semibold whitespace-nowrap text-text-muted">
                          {team.name} <span className="font-normal text-text-faint">· {size}</span>
                        </th>
                        {days.map((day) => {
                          const count = absentCount(current.entries, people, day, holidays.has(day.day))
                          return (
                            <td
                              key={day.day}
                              title={count ? `${count} von ${size} abwesend` : undefined}
                              className="sticky top-[54px] z-10 bg-surface-sunken p-0 text-center text-[11px] font-semibold tabular-nums text-text-muted"
                            >
                              {count > 0 && count}
                            </td>
                          )
                        })}
                      </tr>
                      {people.map((person) => (
                        <tr key={person.id} className="border-b border-border last:border-b-0">
                          <th scope="row" className="sticky left-0 z-10 bg-surface-card p-0 text-left font-medium whitespace-nowrap text-text-strong">
                            <button
                              type="button"
                              title="Profil öffnen"
                              onClick={() => setProfileId(person.id)}
                              className="block h-8 w-full px-3.5 text-left hover:bg-surface-hover hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                            >
                              {person.name}
                            </button>
                          </th>
                          {days.map((day) => {
                            const free = day.weekday >= 6 || holidays.has(day.day) || !person.workdays.includes(day.weekday)
                            const cell = cellFor(current.entries, person.id, day.day)
                            return (
                              <td key={day.day} className={`h-8 p-0.5 ${free ? 'bg-surface-sunken' : ''} ${day.day === current.today ? 'bg-primary/10' : ''}`}>
                                {cell && (
                                  <EntryBar
                                    name={person.name}
                                    entry={cell.entry}
                                    half={cell.half}
                                    free={free}
                                    open={openCell === `${person.id}|${day.day}`}
                                    onOpenChange={(open) => setOpenCell(open ? `${person.id}|${day.day}` : null)}
                                  />
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  )
                })}
            </table>
          </div>
          {teams.length === 0 && (
            <p className="px-6 py-10 text-center text-[13px] text-text-muted">
              {absentOnly ? 'In diesem Monat fehlt niemand.' : 'In diesem Team ist niemand aktiv.'}
            </p>
          )}
        </Panel>
      )}

      {current && profileId && (() => {
        const person = current.people.find((candidate) => candidate.id === profileId)
        if (!person) return null
        return (
          <PersonProfilePanel
            person={person}
            team={current.teams.find((team) => team.id === person.teamId)?.name ?? ''}
            period={monthTitle(month)}
            entries={current.entries.filter((entry) => entry.employeeId === person.id)}
            admin={role === 'admin'}
            onClose={() => setProfileId(null)}
          />
        )
      })()}
    </>
  )
}

/** Teamauswahl als Liste mit Personenzahl; ersetzt das Dropdown des Browsers. */
function TeamPicker({ teams, total, value, onChange }: {
  teams: { id: string; name: string; size: number }[]
  total: number
  value: string
  onChange: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const options = [{ id: '', name: 'Alle Teams', size: total }, ...teams]
  const selected = options.find((option) => option.id === value) ?? options[0]!
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`Team: ${selected.name}`}
        className="flex h-9 min-w-[180px] items-center gap-2 rounded-lg border border-border-strong bg-surface-sunken px-3 text-left text-sm font-medium text-text-strong outline-none hover:bg-surface-hover focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
      >
        <Network className="size-4 shrink-0 text-text-muted" strokeWidth={1.8} />
        <span className="flex-1 truncate">{selected.name}</span>
        <ChevronDown className={`size-4 shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 gap-0 p-1">
        <ul aria-label="Teams" className="max-h-80 overflow-auto">
          {options.map((option) => (
            <li key={option.id} className={option.id === '' ? 'mb-1 border-b border-border pb-1' : ''}>
              <button
                type="button"
                aria-pressed={option.id === value}
                onClick={() => {
                  onChange(option.id)
                  setOpen(false)
                }}
                className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none hover:bg-border focus-visible:bg-border ${option.id === value ? 'font-semibold text-text-strong' : 'text-text-secondary'}`}
              >
                <span className="flex-1 truncate">{option.name}</span>
                <span className="text-xs text-text-faint tabular-nums">{option.size}</span>
                <Check className={`size-4 text-primary ${option.id === value ? '' : 'invisible'}`} />
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

/** Balken eines Eintrags; zeigt die Details beim Darüberfahren mit der Maus oder beim Antippen. */
function EntryBar({ name, entry, half, free, open, onOpenChange }: {
  name: string
  entry: CalendarEntry
  half: boolean
  free: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const details = entryDetails(entry)
  const mouse = useRef(false)
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <button
          type="button"
          aria-label={entryText(name, entry)}
          aria-expanded={open}
          onPointerEnter={(event) => event.pointerType === 'mouse' && onOpenChange(true)}
          onPointerLeave={(event) => event.pointerType === 'mouse' && onOpenChange(false)}
          // Mit der Maus ist er schon offen und bleibt es; beim Antippen und per Tastatur schaltet der Klick um.
          onPointerDown={(event) => { mouse.current = event.pointerType === 'mouse' }}
          onClick={() => {
            onOpenChange(mouse.current || !open)
            mouse.current = false
          }}
          className={`block h-full cursor-pointer rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-ring ${barClass(entry)} ${half ? 'w-1/2' : 'w-full'} ${free ? 'opacity-35' : ''}`}
        />
      </PopoverAnchor>
      <PopoverContent
        side="top"
        className="pointer-events-none w-auto max-w-64 gap-1 px-3 py-2 text-[13px]"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <p className="font-semibold text-text-strong">{name}</p>
        <p className="flex items-center gap-1.5 text-text-secondary">
          <span aria-hidden className={`inline-block h-3 w-3.5 shrink-0 rounded-[3px] ${barClass(entry)}`} />
          {details.label} · {details.range}
        </p>
        {details.notes.map((note) => <p key={note} className="text-xs text-text-muted">{note}</p>)}
      </PopoverContent>
    </Popover>
  )
}
