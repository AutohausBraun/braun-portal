import { CalendarDays, Ellipsis, Lock, LockOpen, Mail, Pencil, Plus, Search, Shield, ShieldOff, Trash2, User, X } from 'lucide-react'
import { AlertDialog } from 'radix-ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AllowancePanel } from '@/components/AllowancePanel'
import { Avatar } from '@/components/Avatar'
import { Chip } from '@/components/Chip'
import { EmptyState, PageHeader, Panel } from '@/components/Page'
import { UserPanel } from '@/components/UserPanel'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { api, type PortalUser, type Team, type UserInput } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { formatDays } from '@/lib/format'
import {
  blockedReason, filterUsers, fullName, roleLabel, STATUS_LABEL, statusCounts, type StatusFilter,
} from '@/lib/user-rules'

const FILTERS: [StatusFilter, string][] = [['alle', 'Alle'], ['aktiv', 'Aktiv'], ['eingeladen', 'Eingeladen'], ['gesperrt', 'Gesperrt']]
const TONE = { aktiv: 'ok', eingeladen: 'pend', gesperrt: 'off' } as const

const row =
  'grid min-w-[1000px] grid-cols-[40px_minmax(200px,1.7fr)_minmax(200px,1.7fr)_minmax(130px,1fr)_minmax(110px,1fr)_84px_118px_52px] items-center border-t border-border px-2 *:min-w-0 *:px-1.5'
const icon = 'size-[17px] flex-none'
const menuItem = 'h-[34px] gap-2.5 rounded-lg px-2.5 text-[13px] font-medium'
const menuBox = 'min-w-[220px] rounded-[12px] border border-border-strong p-1.5 shadow-pop'
const danger = 'border-danger bg-danger text-white hover:bg-danger/85 hover:text-white'

export function UsersPage() {
  const { me } = useAuth()
  const [users, setUsers] = useState<PortalUser[] | null>(null)
  const [teams, setTeams] = useState<Team[]>([])
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null)
  const [filter, setFilter] = useState<StatusFilter>('alle')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [panel, setPanel] = useState<PortalUser | 'new' | null>(null)
  const [allowanceFor, setAllowanceFor] = useState<PortalUser | null>(null)
  const [toDelete, setToDelete] = useState<PortalUser[] | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await api.users()
      setUsers(data.users)
      setTeams(data.teams)
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const all = useMemo(() => users ?? [], [users])
  const meId = me?.id ?? ''
  const counts = statusCounts(all)
  const shown = filterUsers(all, filter, query)
  const chosen = all.filter((u) => selected.includes(u.id))
  const allShownSelected = shown.length > 0 && shown.every((u) => selected.includes(u.id))

  /** Führt eine Änderung aus, lädt die Liste neu und meldet Erfolg oder Fehler. */
  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await action()
      setNotice({ text: done })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.', bad: true })
    }
    await load()
    setBusy(false)
  }

  /** Wendet eine Aktion auf alle an, bei denen sie erlaubt ist, und nennt den Grund für die übrigen. */
  function forAllowed(guard: 'lock' | 'delete' | 'demote' | null, targets: PortalUser[]) {
    const blocked = guard ? targets.map((u) => blockedReason(guard, u, all, meId)).find(Boolean) : null
    if (blocked) setNotice({ text: blocked, bad: true })
    return blocked ? [] : targets
  }

  const setLocked = (targets: PortalUser[], locked: boolean) => {
    const allowed = forAllowed(locked ? 'lock' : null, targets)
    if (allowed.length === 0) return
    void run(
      () => Promise.all(allowed.map((u) => api.updateUser(u.id, { locked }))),
      allowed.length === 1 ? `${fullName(allowed[0]!)} ist ${locked ? 'gesperrt' : 'wieder freigegeben'}.` : `${allowed.length} Zugänge ${locked ? 'gesperrt' : 'freigegeben'}.`,
    )
    setSelected([])
  }

  const setRole = (targets: PortalUser[], role: UserInput['role']) => {
    const allowed = forAllowed(role === 'admin' ? null : 'demote', targets.filter((u) => u.role !== role))
    if (allowed.length === 0) return
    void run(
      () => Promise.all(allowed.map((u) => api.updateUser(u.id, { role }))),
      role === 'admin' ? `${allowed.map(fullName).join(', ')}: jetzt Admin.` : `${allowed.map(fullName).join(', ')}: Admin-Rolle entzogen.`,
    )
    setSelected([])
  }

  const askDelete = (targets: PortalUser[]) => {
    const allowed = forAllowed('delete', targets)
    if (allowed.length > 0) setToDelete(allowed)
  }

  const confirmDelete = () => {
    const targets = toDelete ?? []
    setToDelete(null)
    setSelected([])
    void run(
      () => Promise.all(targets.map((u) => api.deleteUser(u.id))),
      targets.length === 1 ? `${fullName(targets[0]!)} wurde gelöscht.` : `${targets.length} Nutzer gelöscht.`,
    )
  }

  async function save(input: UserInput) {
    if (panel === 'new') await api.createUser(input)
    else if (panel) await api.updateUser(panel.id, input)
    setNotice({ text: panel === 'new' ? `${input.firstname} ${input.lastname} ist angelegt und eingeladen.` : 'Änderungen gespeichert.' })
    setPanel(null)
    await load()
  }

  const toggle = (id: string) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  return (
    <>
      <PageHeader title="Nutzer" text="Zugänge, Rollen und Teams aller Mitarbeitenden von Autohaus Braun.">
        <Button onClick={() => setPanel('new')} disabled={users === null}>
          <Plus />
          Nutzer anlegen
        </Button>
      </PageHeader>

      {notice && (
        <div
          role={notice.bad ? 'alert' : 'status'}
          className={`flex items-center gap-3 rounded-[12px] border px-3.5 py-2.5 text-[13px] ${notice.bad ? 'border-warn-border bg-warn text-warn-fg' : 'border-border bg-surface-card text-text-secondary'}`}
        >
          <span className="flex-1">{notice.text}</span>
          <button type="button" aria-label="Meldung schließen" onClick={() => setNotice(null)} className="rounded-md p-1 hover:bg-border">
            <X className="size-4" />
          </button>
        </div>
      )}

      {loadError ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">Nutzer konnten nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{loadError}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : users === null ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Nutzer werden geladen …</Panel>
      ) : all.length === 0 ? (
        <EmptyState icon={User} title="Noch keine Nutzer" text="Lege die erste Person an. Sie bekommt eine Einladung per Mail." />
      ) : (
        <Panel aria-label="Nutzerliste">
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3">
            <div role="group" aria-label="Status filtern" className="inline-flex gap-0.5 rounded-[11px] border border-border bg-surface-sunken p-[3px]">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                  className={`inline-flex h-[30px] items-center gap-1.5 rounded-lg px-[11px] text-[13px] font-semibold ${filter === key ? 'bg-chip-off text-text-strong' : 'text-text-muted hover:text-text-strong'}`}
                >
                  {label} <span className="font-medium text-text-faint">{counts[key]}</span>
                </button>
              ))}
            </div>
            <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface-card px-3 text-text-faint focus-within:border-ring">
              <Search className={icon} strokeWidth={1.8} />
              <input
                type="search"
                aria-label="Nutzer suchen"
                placeholder="Name oder E-Mail"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-44 bg-transparent text-[13px] text-foreground outline-none placeholder:text-text-faint"
              />
            </label>
          </div>

          <div className="overflow-x-auto">
            <div className={`${row} min-h-[38px] bg-surface-sunken text-[12.5px] font-semibold text-text-muted`}>
              <div className="flex">
                <Checkbox
                  aria-label="Alle auswählen"
                  checked={allShownSelected}
                  onCheckedChange={() => setSelected(allShownSelected ? [] : shown.map((u) => u.id))}
                />
              </div>
              <div>Name</div>
              <div>E-Mail</div>
              <div>Rolle</div>
              <div>Team</div>
              <div>Resturlaub</div>
              <div>Status</div>
              <div><span className="sr-only">Aktionen</span></div>
            </div>

            {shown.map((u) => {
              const name = fullName(u)
              const isSelected = selected.includes(u.id)
              return (
                <div key={u.id} className={`${row} min-h-[46px] text-[13.5px] text-text-secondary ${isSelected ? 'bg-surface-selected' : 'hover:bg-surface-hover'}`}>
                  <div className="flex">
                    <Checkbox aria-label={`${name} auswählen`} checked={isSelected} onCheckedChange={() => toggle(u.id)} />
                  </div>
                  <div className="flex items-center gap-2.5 font-semibold text-text-strong">
                    <Avatar name={name} />
                    <span className="truncate">{name}</span>
                    {u.id === meId && <Chip>Du</Chip>}
                  </div>
                  <div className="truncate text-text-muted">{u.email}</div>
                  <div className="flex items-center gap-1.5">
                    <Shield className={icon} strokeWidth={1.8} />
                    <span className="truncate">{roleLabel(u)}</span>
                  </div>
                  <div className="truncate">{u.teamName || '–'}</div>
                  <div>
                    <button
                      type="button"
                      aria-label={`Urlaubskontingent von ${name}`}
                      className="rounded-md text-left underline-offset-2 hover:text-text-strong hover:underline"
                      onClick={() => setAllowanceFor(u)}
                    >
                      {u.remainingDays === null ? '–' : formatDays(u.remainingDays)}
                    </button>
                  </div>
                  <div><Chip tone={TONE[u.status]}>{STATUS_LABEL[u.status]}</Chip></div>
                  <div className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={`Aktionen für ${name}`}
                        className="inline-flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong"
                      >
                        <Ellipsis className={icon} strokeWidth={1.8} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className={menuBox}>
                        <DropdownMenuItem className={menuItem} onSelect={() => setPanel(u)}>
                          <Pencil className={icon} strokeWidth={1.8} />
                          Bearbeiten
                        </DropdownMenuItem>
                        <DropdownMenuItem className={menuItem} onSelect={() => setAllowanceFor(u)}>
                          <CalendarDays className={icon} strokeWidth={1.8} />
                          Urlaubskontingent
                        </DropdownMenuItem>
                        {u.role === 'admin' ? (
                          <DropdownMenuItem className={menuItem} onSelect={() => setRole([u], 'mitarbeiter')}>
                            <ShieldOff className={icon} strokeWidth={1.8} />
                            Admin-Rolle entziehen
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem className={menuItem} onSelect={() => setRole([u], 'admin')}>
                            <Shield className={icon} strokeWidth={1.8} />
                            Zum Admin ernennen
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className={menuItem}
                          onSelect={() => void run(() => api.sendPasswordLink(u.id), `Passwort-Link an ${u.email} gesendet.`)}
                        >
                          <Mail className={icon} strokeWidth={1.8} />
                          Passwort-Link senden
                        </DropdownMenuItem>
                        {u.status === 'gesperrt' ? (
                          <DropdownMenuItem className={menuItem} onSelect={() => setLocked([u], false)}>
                            <LockOpen className={icon} strokeWidth={1.8} />
                            Zugang freigeben
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem className={menuItem} onSelect={() => setLocked([u], true)}>
                            <Lock className={icon} strokeWidth={1.8} />
                            Zugang sperren
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator className="mx-1 my-1.5 bg-border-strong" />
                        <DropdownMenuItem variant="destructive" className={menuItem} onSelect={() => askDelete([u])}>
                          <Trash2 className={icon} strokeWidth={1.8} />
                          Löschen
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              )
            })}

            {shown.length === 0 && (
              <div className="border-t border-border px-6 py-10 text-center text-[13px] text-text-muted">Keine Nutzer für diese Auswahl.</div>
            )}
          </div>

          <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-2.5 rounded-b-xl border-t border-border px-3.5 py-2 text-[13px] text-text-muted">
            {chosen.length > 0 ? (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-foreground">{chosen.length} ausgewählt</span>
                  <Button variant="outline" className="h-8" onClick={() => setSelected([])}>
                    <X />
                    Auswahl aufheben
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="h-8" disabled={busy}>
                        <Shield />
                        Rolle zuweisen
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className={menuBox}>
                      <DropdownMenuItem className={menuItem} onSelect={() => setRole(chosen, 'admin')}>Admin</DropdownMenuItem>
                      <DropdownMenuItem className={menuItem} onSelect={() => setRole(chosen, 'mitarbeiter')}>Mitarbeitende</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button variant="outline" className="h-8" disabled={busy} onClick={() => setLocked(chosen, true)}>
                    <Lock />
                    Sperren
                  </Button>
                  <Button variant="outline" className={`h-8 ${danger}`} disabled={busy} onClick={() => askDelete(chosen)}>
                    <Trash2 />
                    Löschen
                  </Button>
                </div>
              </>
            ) : (
              <span>{shown.length} von {all.length} Nutzern</span>
            )}
          </div>
        </Panel>
      )}

      {panel && (
        <UserPanel
          key={panel === 'new' ? 'new' : panel.id}
          user={panel === 'new' ? undefined : panel}
          teams={teams}
          demoteBlocked={panel === 'new' ? null : blockedReason('demote', panel, all, meId)}
          onClose={() => setPanel(null)}
          onSave={save}
        />
      )}

      {allowanceFor && (
        <AllowancePanel key={allowanceFor.id} user={allowanceFor} onClose={() => setAllowanceFor(null)} onChanged={() => void load()} />
      )}

      <AlertDialog.Root open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-surface-card p-5 shadow-pop outline-none">
            <AlertDialog.Title className="text-base font-bold text-text-strong">
              {toDelete?.length === 1 ? `${fullName(toDelete[0]!)} löschen?` : `${toDelete?.length ?? 0} Nutzer löschen?`}
            </AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-[13px] text-text-muted">
              Der Zugang wird entfernt und die Person kann sich nicht mehr anmelden. Das lässt sich nicht rückgängig machen.
              Soll jemand nur vorübergehend nicht hinein, reicht Sperren.
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="outline">Abbrechen</Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button variant="outline" className={danger} onClick={confirmDelete}>
                  <Trash2 />
                  Löschen
                </Button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  )
}
