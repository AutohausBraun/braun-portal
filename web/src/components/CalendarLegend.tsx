import type { CalendarEntry } from '@/lib/api'

/** Farbe eines Eintrags; beantragter Urlaub nur umrandet, damit er sich von genehmigtem abhebt. */
export function barClass(entry: Pick<CalendarEntry, 'type' | 'pending'>): string {
  if (entry.pending) return 'border-2 border-dashed border-abs-requested bg-abs-requested/20'
  if (entry.type === 'vacation') return 'bg-abs-vacation'
  if (entry.type === 'sick') return 'bg-abs-sick'
  if (entry.type === 'training') return 'bg-abs-training'
  return 'bg-text-faint/60'
}

/**
 * Legende über den Kalendern; `absent` nur, wo man Kollegen sieht, `requested` nur, wo offene Anträge erscheinen.
 */
export function CalendarLegend({ absent = true, requested = true, className = 'mb-3' }: {
  absent?: boolean
  requested?: boolean
  className?: string
}) {
  return (
    <ul aria-label="Legende" className={`flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-muted ${className}`}>
      <Item className="bg-abs-vacation">Urlaub</Item>
      {requested && <Item className="border-2 border-dashed border-abs-requested bg-abs-requested/20">Beantragt</Item>}
      <Item className="bg-abs-sick">Krank</Item>
      <Item className="bg-abs-training">Schulung</Item>
      {absent && <Item className="bg-text-faint/60">Abwesend</Item>}
      <Item className="bg-abs-vacation" half>Halber Tag</Item>
      <Item className="border border-border-strong bg-surface-sunken">Frei, Wochenende, Feiertag</Item>
    </ul>
  )
}

function Item({ className, half = false, children }: { className: string; half?: boolean; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className="inline-flex h-3.5 w-4">
        <span className={`h-full rounded-[3px] ${half ? 'w-1/2' : 'w-full'} ${className}`} />
      </span>
      {children}
    </li>
  )
}
