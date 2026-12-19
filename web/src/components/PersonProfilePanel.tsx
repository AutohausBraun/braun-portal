import { CalendarDays, Network, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Link } from 'react-router'
import { Avatar } from '@/components/Avatar'
import { barClass } from '@/components/CalendarLegend'
import { SidePanel } from '@/components/SidePanel'
import { Button } from '@/components/ui/button'
import type { CalendarEntry } from '@/lib/api'
import { entryDetails, workdayText } from '@/lib/calendar-rules'

interface Props {
  person: { id: string; name: string; workdays: number[] }
  team: string
  /** Überschrift der Liste, z. B. „Dezember 2026“. */
  period: string
  /** Einträge der Person im Zeitraum, wie der Betrachter sie sehen darf. */
  entries: CalendarEntry[]
  /** Admins kommen von hier in die Nutzerverwaltung. */
  admin: boolean
  onClose: () => void
}

/** Profil einer Person aus dem Teamkalender: Team, Arbeitstage und ihre Abwesenheiten im Monat. */
export function PersonProfilePanel({ person, team, period, entries, admin, onClose }: Props) {
  const sorted = [...entries].sort((a, b) => a.start.localeCompare(b.start))
  return (
    <SidePanel onClose={onClose}>
      <div className="flex items-center gap-3 border-b border-border bg-surface-sunken py-3 pr-3 pl-[18px]">
        <Avatar name={person.name} size={40} />
        <div className="min-w-0 flex-1">
          <Dialog.Title className="truncate text-base font-bold text-text-strong">{person.name}</Dialog.Title>
          <p className="truncate text-[13px] text-text-muted">{team}</p>
        </div>
        <Dialog.Close aria-label="Schließen" className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong">
          <X className="size-[17px]" strokeWidth={1.8} />
        </Dialog.Close>
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-auto p-[18px]">
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5 text-sm">
          <dt className="flex items-center gap-2 text-text-muted"><Network className="size-4" strokeWidth={1.8} />Team</dt>
          <dd className="font-medium text-text-strong">{team}</dd>
          <dt className="flex items-center gap-2 text-text-muted"><CalendarDays className="size-4" strokeWidth={1.8} />Arbeitstage</dt>
          <dd className="font-medium text-text-strong">{workdayText(person.workdays)}</dd>
        </dl>

        <section>
          <h3 className="mb-2 text-sm font-bold text-text-strong">Abwesenheiten im {period}</h3>
          {sorted.length === 0 ? (
            <p className="text-[13.5px] text-text-muted">Keine Abwesenheit in diesem Monat.</p>
          ) : (
            <ul className="overflow-hidden rounded-lg border border-border">
              {sorted.map((entry) => {
                const details = entryDetails(entry)
                return (
                  <li key={`${entry.type}-${entry.start}`} className="flex items-start gap-2.5 border-b border-border px-3 py-2.5 last:border-b-0">
                    <span aria-hidden className={`mt-1 inline-block h-3 w-3.5 shrink-0 rounded-[3px] ${barClass(entry)}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-text-strong">{details.label}</span>
                      <span className="block text-[13px] text-text-muted tabular-nums">{[details.range, ...details.notes].join(' · ')}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      {admin && (
        <div className="border-t border-border p-3">
          <Button variant="outline" asChild className="w-full">
            <Link to="/verwaltung/nutzer">In der Nutzerverwaltung öffnen</Link>
          </Button>
        </div>
      )}
    </SidePanel>
  )
}
