import { CalendarArrowUp, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Plus, Settings, Sun, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@/components/Avatar'
import { barClass, CalendarLegend } from '@/components/CalendarLegend'
import { NoticeBar, type Notice } from '@/components/Form'
import { PageHeader, Panel } from '@/components/Page'
import { VacationPanel } from '@/components/VacationPanel'
import { Button } from '@/components/ui/button'
import { api, type CalendarEntry, type Overview, type WeekAbsences } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cellFor, entryDetails } from '@/lib/calendar-rules'
import { formatDay, formatDays, formatRange } from '@/lib/format'
import { ROLE_LABEL } from '@/lib/navigation'
import { absentToday, peopleThisWeek, shiftWeek, todoItems, weekDays, weekLabel, type TodoItem } from '@/lib/overview-rules'

const longDay = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Übersicht: was zu erledigen ist, wer heute und diese Woche fehlt, eigener Resturlaub. */
export function StartPage() {
  const { name, role } = useAuth()
  const firstName = name.includes('@') ? name : name.split(' ')[0]
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Notice>(null)

  const load = useCallback(async () => {
    try {
      setData(await api.overview())
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader
        mobileTitle
        title={`Hallo ${firstName}`}
        text={data ? `${longDay.format(new Date(`${data.today}T00:00:00Z`))} · ${ROLE_LABEL[role]}` : `Autohaus Braun · ${ROLE_LABEL[role]}`}
      />

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {error ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">Die Übersicht konnte nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{error}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : !data ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Übersicht wird geladen …</Panel>
      ) : (
        <>
          <Todos items={todoItems(data)} />
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <AbsentToday data={data} />
            <MyVacationCard data={data} />
          </div>
          <ThisWeek
            overview={data}
            onRequested={(text) => {
              setNotice({ text })
              void load()
            }}
          />
        </>
      )}
    </>
  )
}

function SectionTitle({ children, hint }: { children: string; hint?: string }) {
  return (
    <h2 className="flex items-baseline gap-2 border-b border-border px-4 py-3 text-[15px] font-bold text-text-strong">
      {children}
      {hint && <span className="text-[12.5px] font-medium text-text-muted">{hint}</span>}
    </h2>
  )
}

const TODO_ICON = { '/antraege': Inbox, '/verwaltung/einstellungen': Settings, '/urlaub': Sun } as const

function Todos({ items }: { items: TodoItem[] }) {
  if (items.length === 0) {
    return (
      <Panel className="flex items-center gap-2.5 px-4 py-3 text-[13.5px] text-text-muted">
        <CheckCircle2 className="size-[18px] text-chip-ok-fg" strokeWidth={1.8} />
        Nichts zu erledigen.
      </Panel>
    )
  }
  return (
    <Panel aria-label="Zu erledigen">
      <SectionTitle>Zu erledigen</SectionTitle>
      <ul>
        {items.map((item) => {
          const Icon = TODO_ICON[item.to as keyof typeof TODO_ICON] ?? Inbox
          return (
            <li key={item.to} className="border-b border-border last:border-b-0">
              <Link to={item.to} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-hover">
                <span className={`flex size-8 flex-none items-center justify-center rounded-lg ${item.urgent ? 'bg-primary text-primary-foreground' : 'bg-surface-sunken text-text-secondary'}`}>
                  <Icon className="size-4" strokeWidth={1.8} />
                </span>
                <span className={`flex-1 ${item.urgent ? 'font-semibold text-text-strong' : 'text-text-secondary'}`}>{item.text}</span>
                <ChevronRight className="size-[17px] text-text-faint" strokeWidth={1.8} />
              </Link>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

function Swatch({ entry }: { entry: CalendarEntry }) {
  return <span aria-hidden className={`inline-block h-3 w-3.5 shrink-0 rounded-[3px] ${barClass(entry)}`} />
}

function AbsentToday({ data }: { data: Overview }) {
  const absent = absentToday(data)
  return (
    <Panel aria-label="Heute abwesend">
      <SectionTitle hint={absent.length > 0 ? String(absent.length) : undefined}>Heute abwesend</SectionTitle>
      {absent.length === 0 ? (
        <p className="flex items-center gap-2.5 px-4 py-6 text-[13.5px] text-text-muted">
          <Users className="size-[18px]" strokeWidth={1.8} />
          Heute fehlt niemand.
        </p>
      ) : (
        <ul>
          {absent.map(({ person, entry }) => (
            <li key={person.id} className="flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0">
              <Avatar name={person.name} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-text-strong">{person.name}</span>
                <span className="block truncate text-xs text-text-muted">{person.team}</span>
              </span>
              <span className="flex flex-col items-end gap-0.5 text-right">
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-text-secondary">
                  <Swatch entry={entry} />
                  {entryDetails(entry).label}
                </span>
                <span className="text-xs text-text-muted tabular-nums">
                  {entry.end === data.today ? 'nur heute' : `bis ${formatDay(entry.end)}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function MyVacationCard({ data }: { data: Overview }) {
  const balance = data.balance
  const next = data.next
  return (
    <Panel aria-label="Mein Urlaub" className="flex flex-col gap-4 p-4">
      <div>
        <p className="text-[12.5px] font-semibold text-text-muted">Resturlaub {data.today.slice(0, 4)}</p>
        {balance ? (
          <p className="text-[28px] leading-tight font-bold text-text-strong tabular-nums">{formatDays(balance.remaining)}</p>
        ) : (
          <p className="text-[13px] text-text-muted">Noch kein Urlaubsanspruch hinterlegt.</p>
        )}
      </div>
      <div>
        <p className="text-[12.5px] font-semibold text-text-muted">Als Nächstes</p>
        {next ? (
          <p className="flex items-center gap-1.5 text-[13.5px] text-text-secondary">
            <Swatch entry={next} />
            {entryDetails(next).label}{next.pending ? ' (beantragt)' : ''} · {formatRange(next.start, next.end)}
          </p>
        ) : (
          <p className="text-[13.5px] text-text-muted">Nichts geplant.</p>
        )}
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/mein-kalender"><CalendarRange />Urlaub planen</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/urlaub">Mein Urlaub</Link>
        </Button>
      </div>
    </Panel>
  )
}

/** Feste Zeilenzahl der Wochenansicht: weniger Personen füllen mit leeren Zeilen auf, mehr stehen hinter „weitere anzeigen“. So bleibt die Box beim Blättern gleich hoch. */
const WEEK_ROWS = 5

/** Wochenansicht mit Navigation wie in Outlook: Heute, Woche zurück, Woche vor, Zeitraum Mo–Fr. */
function ThisWeek({ overview, onRequested }: { overview: Overview; onRequested: (notice: string) => void }) {
  const [all, setAll] = useState(false)
  const [asking, setAsking] = useState(false)
  const [approver, setApprover] = useState('')
  const [data, setData] = useState<WeekAbsences>(overview)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState('')
  const today = overview.today
  const current = data.week.start === overview.week.start

  async function goTo(monday: string) {
    setFailed('')
    setAll(false)
    if (monday === overview.week.start) {
      setData(overview)
      return
    }
    setLoading(true)
    try {
      setData(await api.week(monday))
    } catch (error) {
      setFailed(error instanceof Error ? error.message : 'Die Woche konnte nicht geladen werden.')
    } finally {
      setLoading(false)
    }
  }

  const days = weekDays(data.week.start)
  const holidays = new Map(data.holidays.map((holiday) => [holiday.day, holiday.name]))
  const absent = peopleThisWeek(data)
  const people = all ? absent : absent.slice(0, WEEK_ROWS)
  const hidden = absent.length - people.length
  return (
    <Panel aria-label="Woche">
      <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-2">
        <Button variant="ghost" size="icon" aria-label="Zur aktuellen Woche" title="Heute" disabled={current} onClick={() => void goTo(overview.week.start)}>
          <CalendarArrowUp />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Vorherige Woche" onClick={() => void goTo(shiftWeek(data.week.start, -1))}>
          <ChevronLeft />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Nächste Woche" onClick={() => void goTo(shiftWeek(data.week.start, 1))}>
          <ChevronRight />
        </Button>
        <h2 className="ml-1 text-[15px] font-bold text-text-strong tabular-nums" aria-live="polite">{weekLabel(data.week.start)}</h2>
        {current && <span className="ml-1 rounded-full bg-surface-sunken px-2 py-0.5 text-[11.5px] font-semibold text-text-muted">Diese Woche</span>}
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            setAsking(true)
            api.myVacation().then((vacation) => setApprover(vacation.approver), () => setApprover('ein Admin'))
          }}
        >
          <Plus />
          Urlaub
        </Button>
      </div>
      {asking && (
        <VacationPanel
          approver={approver || 'ein Admin'}
          // Eine künftige Woche füllt Montag bis Freitag vor; sonst bleibt der Zeitraum leer.
          period={data.week.start > today ? { start: data.week.start, end: days[4]!.day } : undefined}
          onClose={() => setAsking(false)}
          onCreated={(days) => {
            setAsking(false)
            const who = approver || 'ein Admin'
            onRequested(`Antrag über ${formatDays(days)} gestellt. ${who.charAt(0).toUpperCase()}${who.slice(1)} entscheidet darüber.`)
          }}
        />
      )}
      {failed ? (
        <p className="px-4 py-4 text-[13.5px] text-danger-text">{failed}</p>
      ) : (
        <div className={`overflow-x-auto px-2 pb-2 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <CalendarLegend requested={false} className="px-2 pt-3 pb-1" />
          <table className="w-full table-fixed border-separate border-spacing-x-0.5 border-spacing-y-0 text-[13px]">
            <colgroup>
              <col className="w-36 sm:w-56" />
              {days.map((day) => <col key={day.day} />)}
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="sr-only">Person</th>
                {days.map((day) => (
                  <th
                    key={day.day}
                    scope="col"
                    title={holidays.get(day.day) ?? undefined}
                    className={`py-1.5 text-center text-[11px] leading-tight ${day.day === today ? 'font-bold text-text-strong' : 'font-medium text-text-muted'}`}
                  >
                    {day.short}
                    <span className="block tabular-nums">{day.date}.</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {people.map((person) => (
                <tr key={person.id}>
                  <th scope="row" className="truncate py-0.5 pr-2 pl-2 text-left font-normal">
                    <span className="font-medium text-text-strong">{person.name}</span>
                    <span className="ml-1.5 text-xs text-text-muted">{person.team}</span>
                  </th>
                  {days.map((day) => {
                    const free = holidays.has(day.day) || !person.workdays.includes(day.weekday)
                    const cell = cellFor(data.entries, person.id, day.day)
                    const details = cell ? entryDetails(cell.entry) : null
                    return (
                      <td key={day.day} className={`h-6 rounded-[4px] p-0 ${free ? 'bg-surface-sunken' : day.day === today ? 'bg-primary/10' : ''}`}>
                        {cell && details && (
                          <span
                            role="img"
                            aria-label={`${person.name}: ${details.label}, ${details.range}`}
                            title={`${details.label} · ${details.range}`}
                            className={`block h-5 rounded-[4px] ${barClass(cell.entry)} ${cell.half ? 'w-1/2' : 'w-full'} ${free ? 'opacity-35' : ''}`}
                          />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {Array.from({ length: Math.max(0, WEEK_ROWS - people.length) }, (_, index) => (
                <tr key={`leer-${index}`} aria-hidden={absent.length > 0 || index > 0 || undefined}>
                  <td colSpan={days.length + 1} className="h-6 px-2 py-0.5 text-text-muted">
                    {absent.length === 0 && index === 0 ? 'In dieser Woche fehlt niemand.' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-1 flex h-7 items-center">
          {absent.length > WEEK_ROWS && (
            <button
              type="button"
              onClick={() => setAll((current) => !current)}
              className="ml-2 rounded-md px-1 py-1 text-[12.5px] font-semibold text-text-secondary hover:text-text-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {all ? 'Weniger anzeigen' : `${hidden} weitere anzeigen`}
            </button>
          )}
          </div>
        </div>
      )}
    </Panel>
  )
}
