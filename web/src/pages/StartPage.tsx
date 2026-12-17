import { Calendar, ChevronRight, Inbox, Sun, User, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState, PageHeader, Panel } from '@/components/Page'
import { useAuth } from '@/lib/auth'
import { ROLE_LABEL } from '@/lib/navigation'

function Shortcut({ to, icon: Icon, title, text }: { to: string; icon: LucideIcon; title: string; text: string }) {
  return (
    <Link to={to} className="block">
      <Panel className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-hover">
        <span className="flex size-9 flex-none items-center justify-center rounded-lg bg-surface-sunken text-text-secondary">
          <Icon className="size-[17px]" strokeWidth={1.8} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-text-strong">{title}</span>
          <span className="block truncate text-xs text-text-muted">{text}</span>
        </span>
        <ChevronRight className="size-[17px] text-text-faint" strokeWidth={1.8} />
      </Panel>
    </Link>
  )
}

export function StartPage() {
  const { name, role } = useAuth()
  const firstName = name.includes('@') ? name : name.split(' ')[0]

  return (
    <>
      <PageHeader title={`Hallo ${firstName}`} text={`Autohaus Braun · ${ROLE_LABEL[role]}`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Shortcut to="/kalender" icon={Calendar} title="Teamkalender" text="Wer ist wann da" />
        {role === 'admin' ? (
          <>
            <Shortcut to="/antraege" icon={Inbox} title="Anträge" text="Genehmigen oder ablehnen" />
            <Shortcut to="/verwaltung/nutzer" icon={User} title="Nutzer" text="Zugänge und Rollen" />
          </>
        ) : (
          <Shortcut to="/urlaub" icon={Sun} title="Mein Urlaub" text="Konto und Anträge" />
        )}
      </div>
      <EmptyState
        icon={Sun}
        title="Noch keine Abwesenheiten"
        text="Urlaubskonto, offene Anträge und die nächsten Abwesenheiten im Team erscheinen hier."
      />
    </>
  )
}
