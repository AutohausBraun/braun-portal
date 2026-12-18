import { Ellipsis, Network, Pencil, Plus, Trash2, X } from 'lucide-react'
import { AlertDialog } from 'radix-ui'
import { useCallback, useEffect, useState } from 'react'
import { Avatar } from '@/components/Avatar'
import { Chip } from '@/components/Chip'
import { EmptyState, PageHeader, Panel } from '@/components/Page'
import { TeamPanel } from '@/components/TeamPanel'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { api, type TeamOverview } from '@/lib/api'
import { deleteBlockedReason, leadName, memberName } from '@/lib/team-rules'

const row =
  'grid min-w-[640px] grid-cols-[minmax(180px,1.4fr)_minmax(180px,1.4fr)_minmax(160px,1fr)_52px] items-center border-t border-border px-2 *:min-w-0 *:px-1.5'
const icon = 'size-[17px] flex-none'
const menuItem = 'h-[34px] gap-2.5 rounded-lg px-2.5 text-[13px] font-medium'
const menuBox = 'min-w-[200px] rounded-[12px] border border-border-strong p-1.5 shadow-pop'
const danger = 'border-danger bg-danger text-white hover:bg-danger/85 hover:text-white'

/** Teams verwalten: anlegen, umbenennen, Leitung setzen, leere Teams löschen. Nur für Admins. */
export function TeamsPage() {
  const [teams, setTeams] = useState<TeamOverview[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null)
  const [panel, setPanel] = useState<TeamOverview | 'new' | null>(null)
  const [toDelete, setToDelete] = useState<TeamOverview | null>(null)

  const load = useCallback(async () => {
    try {
      setTeams(await api.teams())
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const all = teams ?? []

  async function save(name: string, leadId: string | null) {
    if (panel === 'new') {
      await api.createTeam(name)
      setNotice({ text: `Team ${name} ist angelegt.` })
    } else if (panel) {
      const patch = { ...(name !== panel.name && { name }), ...(leadId !== panel.leadId && { leadId }) }
      if (Object.keys(patch).length > 0) await api.updateTeam(panel.id, patch)
      setNotice({ text: 'Änderungen gespeichert.' })
    }
    setPanel(null)
    await load()
  }

  function askDelete(team: TeamOverview) {
    const blocked = deleteBlockedReason(team)
    if (blocked) setNotice({ text: blocked, bad: true })
    else setToDelete(team)
  }

  async function confirmDelete() {
    const team = toDelete
    setToDelete(null)
    if (!team) return
    try {
      await api.deleteTeam(team.id)
      setNotice({ text: `Team ${team.name} wurde gelöscht.` })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.', bad: true })
    }
    await load()
  }

  return (
    <>
      <PageHeader title="Teams" text="Jede Person gehört zu genau einem Team. Die Leitung genehmigt die Anträge ihres Teams.">
        <Button onClick={() => setPanel('new')} disabled={teams === null}>
          <Plus />
          Team anlegen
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
          <h2 className="text-[15px] font-bold text-text-strong">Teams konnten nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{loadError}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : teams === null ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Teams werden geladen …</Panel>
      ) : all.length === 0 ? (
        <EmptyState icon={Network} title="Noch keine Teams" text="Lege das erste Team an. Danach ordnest du Personen in der Nutzerverwaltung zu." />
      ) : (
        <Panel aria-label="Teamliste">
          <div className="overflow-x-auto">
            <div className={`${row} min-h-[38px] rounded-t-xl border-t-0 bg-surface-sunken text-[12.5px] font-semibold text-text-muted`}>
              <div>Team</div>
              <div>Leitung</div>
              <div>Personen</div>
              <div><span className="sr-only">Aktionen</span></div>
            </div>

            {all.map((team) => {
              const lead = leadName(team)
              return (
                <div key={team.id} className={`${row} min-h-[52px] text-[13.5px] text-text-secondary hover:bg-surface-hover`}>
                  <div className="flex items-center gap-2.5 font-semibold text-text-strong">
                    <Network className={`${icon} text-text-muted`} strokeWidth={1.8} />
                    <button type="button" onClick={() => setPanel(team)} className="truncate text-left hover:underline hover:underline-offset-2">
                      {team.name}
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {lead ? (
                      <>
                        <Avatar name={lead} />
                        <span className="truncate">{lead}</span>
                      </>
                    ) : (
                      <Chip tone="pend">Keine Leitung</Chip>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    {team.members.length > 0 && (
                      <span className="flex -space-x-1.5" aria-hidden>
                        {team.members.slice(0, 4).map((member) => (
                          <span key={member.id} className="rounded-full ring-2 ring-surface-card">
                            <Avatar name={memberName(member)} size={24} />
                          </span>
                        ))}
                      </span>
                    )}
                    <span className={team.members.length === 0 ? 'text-text-muted' : ''}>
                      {team.members.length === 1 ? '1 Person' : `${team.members.length} Personen`}
                    </span>
                  </div>
                  <div className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={`Aktionen für ${team.name}`}
                        className="inline-flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-border hover:text-text-strong"
                      >
                        <Ellipsis className={icon} strokeWidth={1.8} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className={menuBox}>
                        <DropdownMenuItem className={menuItem} onSelect={() => setPanel(team)}>
                          <Pencil className={icon} strokeWidth={1.8} />
                          Bearbeiten
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="mx-1 my-1.5 bg-border-strong" />
                        <DropdownMenuItem variant="destructive" className={menuItem} onSelect={() => askDelete(team)}>
                          <Trash2 className={icon} strokeWidth={1.8} />
                          Löschen
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="flex min-h-[52px] items-center rounded-b-xl border-t border-border px-3.5 text-[13px] text-text-muted">
            {all.length === 1 ? '1 Team' : `${all.length} Teams`}
          </div>
        </Panel>
      )}

      {panel && (
        <TeamPanel
          key={panel === 'new' ? 'new' : panel.id}
          team={panel === 'new' ? undefined : panel}
          teams={all}
          onClose={() => setPanel(null)}
          onSave={save}
        />
      )}

      <AlertDialog.Root open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-surface-card p-5 shadow-pop outline-none">
            <AlertDialog.Title className="text-base font-bold text-text-strong">Team {toDelete?.name} löschen?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-[13px] text-text-muted">
              Das Team ist leer und verschwindet aus allen Listen. Das lässt sich nicht rückgängig machen.
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="outline">Abbrechen</Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button variant="outline" className={danger} onClick={() => void confirmDelete()}>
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
