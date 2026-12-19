import type { Role } from './auth-rules'

// Das Menü je Rolle, an einer Stelle: Seitenleiste, Handy-Leiste, Breadcrumb und
// die Absicherung der Seiten lesen alle von hier.

export type IconName =
  | 'home' | 'calendar' | 'mine' | 'inbox' | 'sick' | 'training' | 'people' | 'teams' | 'user' | 'settings' | 'log' | 'sun'

export interface NavItem {
  to: string
  label: string
  icon: IconName
  /** Erscheint in der Leiste am Handy. */
  mobile?: boolean
}

export interface NavGroup {
  title?: string
  items: NavItem[]
}

const home: NavItem = { to: '/', label: 'Übersicht', icon: 'home', mobile: true }

const ADMIN: NavGroup[] = [
  { items: [home] },
  {
    title: 'Abwesenheiten',
    items: [
      { to: '/kalender', label: 'Kalender', icon: 'calendar', mobile: true },
      { to: '/antraege', label: 'Anträge', icon: 'inbox', mobile: true },
      { to: '/urlaub', label: 'Mein Urlaub', icon: 'sun', mobile: true },
      { to: '/mein-kalender', label: 'Mein Kalender', icon: 'mine' },
      { to: '/krankmeldungen', label: 'Krankmeldungen', icon: 'sick' },
      { to: '/schulungen', label: 'Schulungen', icon: 'training' },
    ],
  },
  {
    title: 'Team',
    items: [
      { to: '/mitarbeitende', label: 'Mitarbeitende', icon: 'people' },
      { to: '/teams', label: 'Teams', icon: 'teams' },
    ],
  },
  {
    title: 'Verwaltung',
    items: [
      { to: '/verwaltung/nutzer', label: 'Nutzer', icon: 'user' },
      { to: '/verwaltung/einstellungen', label: 'Einstellungen', icon: 'settings' },
      { to: '/verwaltung/protokoll', label: 'Protokoll', icon: 'log' },
    ],
  },
]

const MITARBEITER: NavGroup[] = [
  {
    items: [
      home,
      { to: '/kalender', label: 'Teamkalender', icon: 'calendar', mobile: true },
      { to: '/urlaub', label: 'Mein Urlaub', icon: 'sun', mobile: true },
      { to: '/mein-kalender', label: 'Mein Kalender', icon: 'mine', mobile: true },
    ],
  },
]

/** Wer ein Team leitet, entscheidet über dessen Anträge und trägt Krankmeldungen ein. */
const LEAD: NavGroup[] = [
  {
    items: [
      // Am Handy hat die Leitung „Anträge“ in der Leiste; „Mein Kalender“ steht dann unter „Mehr“.
      ...MITARBEITER[0]!.items.map((item) => (item.to === '/mein-kalender' ? { ...item, mobile: false } : item)),
      { to: '/antraege', label: 'Anträge', icon: 'inbox', mobile: true },
      { to: '/krankmeldungen', label: 'Krankmeldungen', icon: 'sick' },
    ],
  },
]

/** `lead`: Die Person leitet ein Team (Führungskraft ist keine Rolle, sondern die Leitung am Team). */
export function navFor(role: Role, lead = false): NavGroup[] {
  if (role === 'admin') return ADMIN
  return lead ? LEAD : MITARBEITER
}

/** Die höchstens vier Seiten der Leiste am Handy. */
export function mobileNavFor(role: Role, lead = false): NavItem[] {
  return navFor(role, lead).flatMap((group) => group.items).filter((item) => item.mobile).slice(0, 4)
}

/** Alle übrigen Seiten, nach Gruppen: Sie stehen am Handy unter „Mehr“. Leer, wenn die Leiste schon alles zeigt. */
export function mobileMoreFor(role: Role, lead = false): NavGroup[] {
  const bar = new Set(mobileNavFor(role, lead).map((item) => item.to))
  return navFor(role, lead)
    .map((group) => ({ ...group, items: group.items.filter((item) => !bar.has(item.to)) }))
    .filter((group) => group.items.length > 0)
}

const paths = (groups: NavGroup[]) => groups.flatMap((group) => group.items.map((item) => item.to))

/** Seiten, die nur im Admin-Menü stehen. */
export function adminOnlyPath(path: string): boolean {
  return paths(ADMIN).includes(path) && !paths(LEAD).includes(path)
}

export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', mitarbeiter: 'Mitarbeitende' }

export interface Crumb {
  label: string
  to: string
}

/**
 * Breadcrumb zur aktuellen Seite: der Weg zurück (Übersicht, Gruppe) und die Seite selbst. Auf der ersten Seite einer
 * Gruppe endet sie bei der Gruppe („Übersicht / Abwesenheiten“). `title` ist immer der Name der Seite (Kopfzeile am Handy).
 */
export function breadcrumbFor(role: Role, path: string, lead = false): { page: string; title: string; trail: Crumb[] } {
  for (const group of navFor(role, lead)) {
    const item = group.items.find((candidate) => candidate.to === path)
    if (!item || item === home) continue
    const trail: Crumb[] = [{ label: home.label, to: home.to }]
    const first = group.items[0]!
    if (group.title && first.to === path) return { page: group.title, title: item.label, trail }
    if (group.title) trail.push({ label: group.title, to: first.to })
    return { page: item.label, title: item.label, trail }
  }
  return { page: home.label, title: home.label, trail: [] }
}
