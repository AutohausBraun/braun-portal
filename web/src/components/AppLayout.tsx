import {
  Ellipsis,
  Calendar, CalendarRange, ChevronDown, FileText, GraduationCap, House, Inbox, KeyRound, LogOut, Moon, Network, PanelLeft, Settings, SquarePlus,
  Sun, User, Users, type LucideIcon,
} from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import logoUrl from '@/assets/brand/logo-autohaus-braun.png'
import { Avatar } from '@/components/Avatar'
import { NotificationBell } from '@/components/NotificationBell'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/auth'
import { breadcrumbFor, mobileMoreFor, mobileNavFor, navFor, ROLE_LABEL, type IconName } from '@/lib/navigation'
import { supabase } from '@/lib/supabase'
import { useTheme } from '@/lib/theme'

const ICONS: Record<IconName, LucideIcon> = {
  home: House, calendar: Calendar, mine: CalendarRange, inbox: Inbox, sick: SquarePlus, training: GraduationCap, people: Users, teams: Network,
  user: User, settings: Settings, log: FileText, sun: Sun,
}

const icon = 'size-[17px] flex-none'
const menuItem = 'h-[34px] gap-2.5 rounded-lg px-2.5 text-[13px] font-medium'

const sideLink = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[38px] items-center gap-2.5 rounded-lg px-2.5 ${
    isActive
      ? 'bg-border font-semibold text-text-strong'
      : 'font-medium text-text-secondary hover:bg-surface-hover hover:text-text-strong [&_svg]:opacity-75'
  }`

/** Logo des Autohauses; die Datei ist schwarz, in der dunklen Darstellung wird sie weiß. */
function Logo({ className }: { className: string }) {
  return (
    <img src={logoUrl} alt="Autohaus Braun" className={`w-auto flex-none invert in-data-[theme=light]:invert-0 ${className}`} />
  )
}

/** Einträge des Benutzermenüs: Darstellung, Passwort, Abmelden. */
function UserMenuItems() {
  const [theme, setTheme] = useTheme()
  const navigate = useNavigate()
  return (
    <DropdownMenuContent align="end" className="min-w-[220px] rounded-[12px] border border-border-strong p-1.5 shadow-pop">
      <DropdownMenuItem className={menuItem} onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {theme === 'dark' ? <Sun className={icon} strokeWidth={1.8} /> : <Moon className={icon} strokeWidth={1.8} />}
        {theme === 'dark' ? 'Helle Darstellung' : 'Dunkle Darstellung'}
      </DropdownMenuItem>
      <DropdownMenuItem className={menuItem} onSelect={() => navigate('/passwort-neu')}>
        <KeyRound className={icon} strokeWidth={1.8} />
        Passwort ändern
      </DropdownMenuItem>
      <DropdownMenuSeparator className="mx-1 my-1.5 bg-border-strong" />
      <DropdownMenuItem variant="destructive" className={menuItem} onSelect={() => supabase.auth.signOut()}>
        <LogOut className={icon} strokeWidth={1.8} />
        Abmelden
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}

/** Rahmen aller Seiten nach der Anmeldung: Seitenleiste und Kopfzeile, am Handy Kopf- und Fußleiste. */
export function AppLayout() {
  const { name, role, me } = useAuth()
  const lead = (me?.leadsTeamIds.length ?? 0) > 0
  const { pathname } = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const crumb = breadcrumbFor(role, pathname, lead)

  return (
    <div className="flex min-h-svh bg-background text-foreground">
      {sidebarOpen && (
        <nav aria-label="Hauptmenü" className="hidden w-[236px] flex-none flex-col gap-px border-r border-border bg-surface-sidebar px-3 py-4 md:flex">
          <div className="px-2.5 pt-1.5 pb-2">
            <Logo className="h-10" />
          </div>
          <p className="px-2.5 pb-2 text-xs text-text-muted">Ansicht: {ROLE_LABEL[role]}</p>

          {navFor(role, lead).map((group, index) => (
            <div key={group.title ?? index} className="flex flex-col gap-px">
              {group.title && <p className="px-2.5 pt-3.5 pb-1 text-xs text-text-faint">{group.title}</p>}
              {group.items.map((item) => {
                const Icon = ICONS[item.icon]
                return (
                  <NavLink key={item.to} to={item.to} end={item.to === '/'} className={sideLink}>
                    <Icon className={icon} strokeWidth={1.8} />
                    {item.label}
                  </NavLink>
                )
              })}
            </div>
          ))}

          <div className="mt-auto pt-4">
            <DropdownMenu>
              <DropdownMenuTrigger className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left font-medium text-text-secondary hover:bg-surface-hover hover:text-text-strong">
                <Avatar name={name} size={30} />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <ChevronDown className={icon} strokeWidth={1.8} />
              </DropdownMenuTrigger>
              <UserMenuItems />
            </DropdownMenu>
          </div>
        </nav>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Kopfzeile am Handy */}
        <header className="flex items-center gap-3 px-4 pt-4 md:hidden">
          <Logo className="h-7" />
          <span className="flex-1 truncate text-lg font-bold text-text-strong">{crumb.title}</span>
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="Benutzermenü" className="rounded-full">
              <Avatar name={name} size={34} />
            </DropdownMenuTrigger>
            <UserMenuItems />
          </DropdownMenu>
        </header>

        <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-24 md:px-6 md:pt-3 md:pb-7">
          {/* Kopfzeile am Rechner */}
          <div className="hidden min-h-12 items-center gap-2.5 md:flex">
            <button
              type="button"
              aria-label="Seitenleiste ein- und ausblenden"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((open) => !open)}
              className="flex size-9 flex-none items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong"
            >
              <PanelLeft className={icon} strokeWidth={1.8} />
            </button>
            <nav aria-label="Brotkrumen">
              <ol className="flex items-center gap-2.5 text-[15px] text-text-muted">
                {crumb.trail.map((step) => (
                  <li key={step.label} className="flex items-center gap-2.5">
                    <Link to={step.to} className="rounded-md hover:text-text-strong hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
                      {step.label}
                    </Link>
                    <span aria-hidden>/</span>
                  </li>
                ))}
                <li aria-current="page" className="font-semibold text-text-strong">{crumb.page}</li>
              </ol>
            </nav>
            <div className="ml-auto">
              <NotificationBell />
            </div>
          </div>

          <Outlet />
        </main>

        {/* Leiste unten am Handy */}
        <nav aria-label="Hauptmenü" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surface-sidebar px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
          {mobileNavFor(role, lead).map((item) => {
            const Icon = ICONS[item.icon]
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10.5px] tracking-tight whitespace-nowrap ${isActive ? 'font-bold text-text-strong' : 'font-medium text-text-muted'}`
                }
              >
                <Icon className="size-5" strokeWidth={1.8} />
                {item.label}
              </NavLink>
            )
          })}
          <MoreMenu groups={mobileMoreFor(role, lead)} path={pathname} />
        </nav>
      </div>
    </div>
  )
}

/** „Mehr“ in der Leiste am Handy: alle Seiten, die nicht in die Leiste passen, als Blatt von unten. */
function MoreMenu({ groups, path }: { groups: ReturnType<typeof mobileMoreFor>; path: string }) {
  const [open, setOpen] = useState(false)
  if (groups.length === 0) return null
  const active = groups.some((group) => group.items.some((item) => item.to === path))
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className={`flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10.5px] tracking-tight whitespace-nowrap ${active || open ? 'font-bold text-text-strong' : 'font-medium text-text-muted'}`}
      >
        <Ellipsis className="size-5" strokeWidth={1.8} />
        Mehr
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 md:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-auto rounded-t-2xl border-t border-border-strong bg-surface-card px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+12px)] shadow-pop outline-none md:hidden"
        >
          <div aria-hidden className="mx-auto mb-2 h-1 w-9 rounded-full bg-border-strong" />
          <Dialog.Title className="sr-only">Weitere Seiten</Dialog.Title>
          {groups.map((group) => (
            <div key={group.title ?? 'weitere'} className="mb-1">
              {group.title && <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-text-faint uppercase">{group.title}</p>}
              {group.items.map((item) => {
                const Icon = ICONS[item.icon]
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `flex h-12 items-center gap-3 rounded-lg px-3 text-[15px] ${isActive ? 'bg-border font-semibold text-text-strong' : 'text-text-secondary'}`
                    }
                  >
                    <Icon className="size-5" strokeWidth={1.8} />
                    {item.label}
                  </NavLink>
                )
              })}
            </div>
          ))}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
