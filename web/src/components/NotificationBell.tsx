import { Bell, CheckCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { api, type PortalNotification } from '@/lib/api'
import { formatAgo } from '@/lib/format'

/** Wie oft die Glocke nachsieht, solange das Portal offen ist. */
const POLL_MS = 60_000

/** Glocke in der Kopfzeile: Hinweise zu Anträgen und Entscheidungen, Klick führt zur passenden Seite. */
export function NotificationBell() {
  const [items, setItems] = useState<PortalNotification[]>([])
  const [unread, setUnread] = useState(0)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const load = useCallback(async () => {
    try {
      const data = await api.notifications()
      setItems(data.items)
      setUnread(data.unread)
    } catch {
      // Die Glocke ist Beiwerk: Fehler zeigt die jeweilige Seite, hier bleibt der letzte Stand.
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, pathname])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [load])

  async function open(item: PortalNotification) {
    if (!item.read) {
      setItems((current) => current.map((other) => (other.id === item.id ? { ...other, read: true } : other)))
      setUnread((count) => Math.max(0, count - 1))
      void api.markNotificationsRead([item.id]).catch(() => {})
    }
    navigate(item.link)
  }

  async function readAll() {
    setItems((current) => current.map((item) => ({ ...item, read: true })))
    setUnread(0)
    await api.markNotificationsRead().catch(() => {})
  }

  const label = unread > 0 ? `Benachrichtigungen, ${unread} ungelesen` : 'Benachrichtigungen'

  return (
    <DropdownMenu onOpenChange={(isOpen) => isOpen && void load()}>
      <DropdownMenuTrigger
        aria-label={label}
        className="relative flex size-9 flex-none items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong"
      >
        <Bell className="size-[18px]" strokeWidth={1.8} />
        {unread > 0 && (
          <span aria-hidden className="absolute top-1 right-1 flex min-w-[17px] items-center justify-center rounded-full bg-primary px-1 text-[10.5px] leading-[17px] font-bold text-primary-foreground">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(360px,calc(100vw-24px))] p-0">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <span className="text-[14px] font-bold text-text-strong">Benachrichtigungen</span>
          {unread > 0 && (
            <button type="button" onClick={() => void readAll()} className="flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-text-muted hover:bg-border hover:text-text-strong">
              <CheckCheck className="size-3.5" />
              Alle gelesen
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="px-3.5 py-8 text-center text-[13px] text-text-muted">Keine Benachrichtigungen.</p>
        ) : (
          <div className="max-h-[420px] overflow-y-auto p-1">
            {items.map((item) => (
              <DropdownMenuItem key={item.id} onSelect={() => void open(item)} className="flex items-start gap-2.5 rounded-md px-2.5 py-2">
                <span aria-hidden className={`mt-1.5 size-2 flex-none rounded-full ${item.read ? 'bg-transparent' : 'bg-primary'}`} />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[13px] ${item.read ? 'text-text-secondary' : 'font-semibold text-text-strong'}`}>
                    {item.title}
                    {!item.read && <span className="sr-only"> (ungelesen)</span>}
                  </span>
                  {item.body && <span className="block text-[12.5px] text-text-muted">{item.body}</span>}
                  <span className="block text-[11.5px] text-text-faint">{formatAgo(item.createdAt)}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
