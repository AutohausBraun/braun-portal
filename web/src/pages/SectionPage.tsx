import { Calendar, FileText, Inbox, Network, Settings, SquarePlus, Sun, Users, type LucideIcon } from 'lucide-react'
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
  '/kalender': {
    title: 'Teamkalender',
    text: 'Wer wann da ist, für den ganzen Betrieb.',
    icon: Calendar,
    emptyTitle: 'Noch keine Abwesenheiten',
    emptyText: 'Genehmigter und beantragter Urlaub erscheint hier in der Wochen-, Monats- und Jahresansicht.',
  },
  '/urlaub': {
    title: 'Mein Urlaub',
    text: 'Urlaubskonto und eigene Anträge.',
    icon: Sun,
    emptyTitle: 'Noch keine Anträge',
    emptyText: 'Anspruch, genommene und beantragte Tage sowie deine Anträge stehen hier.',
  },
  '/antraege': {
    title: 'Anträge',
    text: 'Offene und erledigte Urlaubsanträge.',
    icon: Inbox,
    emptyTitle: 'Keine offenen Anträge',
    emptyText: 'Neue Anträge erscheinen hier zum Genehmigen oder Ablehnen.',
  },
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
  '/teams': {
    title: 'Teams',
    text: 'Teams, Leitung und Mindestbesetzung.',
    icon: Network,
    emptyTitle: 'Noch keine Teams',
    emptyText: 'Jede Person gehört zu genau einem Team. Wer ein Team leitet, genehmigt dessen Anträge.',
  },
  '/verwaltung/einstellungen': {
    title: 'Einstellungen',
    text: 'Urlaubsanspruch, Übertrag und Feiertage.',
    icon: Settings,
    emptyTitle: 'Noch nichts einzustellen',
    emptyText: 'Regeln für Anspruch, Übertrag und Verfall werden hier gepflegt.',
  },
  '/verwaltung/protokoll': {
    title: 'Protokoll',
    text: 'Wer hat was wann geändert.',
    icon: FileText,
    emptyTitle: 'Noch keine Einträge',
    emptyText: 'Änderungen an Anträgen, Konten und Nutzern werden hier festgehalten.',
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
