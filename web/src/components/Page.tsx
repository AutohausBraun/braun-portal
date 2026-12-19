import type { LucideIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

/**
 * Seitentitel mit Unterzeile und Platz für die Hauptaktionen rechts. Am Handy steht der Seitenname schon in der
 * Kopfzeile; der Titel bleibt dort nur für Vorleseprogramme, außer mit `mobileTitle` (z. B. die Begrüßung).
 */
export function PageHeader({ title, text, children, mobileTitle = false }: { title: string; text?: string; children?: ReactNode; mobileTitle?: boolean }) {
  return (
    <div className={`flex flex-wrap items-end justify-between gap-3 ${!mobileTitle && !text && !children ? 'max-md:hidden' : ''}`}>
      <div className="flex flex-col gap-1">
        <h1 className={`text-[26px] leading-tight font-bold tracking-[-0.01em] text-text-strong ${mobileTitle ? '' : 'max-md:sr-only'}`}>{title}</h1>
        {text && <p className="text-text-muted">{text}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

/** Karte im Stil des Designs: 16 px Radius, feiner Rahmen. */
export function Panel({ children, className = '', ...rest }: ComponentProps<'section'>) {
  return <section {...rest} className={`rounded-xl border border-border bg-surface-card ${className}`}>{children}</section>
}

/** Platzhalter für Bereiche, die noch keine Daten haben. */
export function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <Panel className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="mb-1 flex size-11 items-center justify-center rounded-xl bg-surface-sunken text-text-muted">
        <Icon className="size-5" strokeWidth={1.8} />
      </span>
      <h2 className="text-[15px] font-bold text-text-strong">{title}</h2>
      <p className="max-w-sm text-[13px] text-text-muted">{text}</p>
    </Panel>
  )
}
