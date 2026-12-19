import { SquarePlus, Users, type LucideIcon } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/Page'

interface Section {
  title: string
  text: string
  icon: LucideIcon
  emptyTitle: string
  emptyText: string
}

// Die Bereiche aus dem Menü. Inhalte kommen, sobald das Backend Daten liefert; bis dahin ein ehrlicher Leerzustand.
export const SECTIONS: Record<string, Section> = {
  '/krankmeldungen': {
    title: 'Krankmeldungen',
    text: 'Von Führungskraft oder Admin erfasst.',
    icon: SquarePlus,
    emptyTitle: 'Keine Krankmeldungen',
    emptyText: 'Erfasste Krankheitstage stehen hier. Kollegen sehen sie nur als abwesend.',
  },
  '/mitarbeitende': {
    title: 'Mitarbeitende',
    text: 'Profile, Urlaubskonten und Abwesenheiten.',
    icon: Users,
    emptyTitle: 'Noch keine Mitarbeitenden',
    emptyText: 'Angelegte Personen erscheinen hier mit Team, Resturlaub und Status.',
  },
}

export function SectionPage({ path }: { path: string }) {
  const section = SECTIONS[path]!
  return (
    <>
      <PageHeader title={section.title} text={section.text} />
      <EmptyState icon={section.icon} title={section.emptyTitle} text={section.emptyText} />
    </>
  )
}
