import { Ban, Check, Inbox, TriangleAlert, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Avatar } from '@/components/Avatar'
import { Chip } from '@/components/Chip'
import { Field, NoticeBar, field, type Notice } from '@/components/Form'
import { EmptyState, PageHeader, Panel } from '@/components/Page'
import { Button } from '@/components/ui/button'
import { api, type DecisionItem, type RequestsToDecide } from '@/lib/api'
import { formatDay, formatDays, formatRange } from '@/lib/format'
import { decisionError, halfDayText, statusChip } from '@/lib/vacation-rules'

type Decision = 'Genehmigt' | 'Abgelehnt' | 'Storniert'

const DIALOG: Record<Decision, { title: string; label: string; field: string; placeholder: string; done: string }> = {
  Genehmigt: { title: 'Urlaub genehmigen', label: 'Genehmigen', field: 'Kommentar (optional)', placeholder: 'z. B. Schönen Urlaub!', done: 'genehmigt' },
  Abgelehnt: { title: 'Urlaub ablehnen', label: 'Ablehnen', field: 'Grund', placeholder: 'z. B. Inventur in dieser Woche', done: 'abgelehnt' },
  Storniert: { title: 'Genehmigten Urlaub stornieren', label: 'Stornieren', field: 'Grund', placeholder: 'z. B. Messe, alle werden gebraucht', done: 'storniert' },
}

/** Anträge, über die die Teamleitung (für ihr Team) oder ein Admin (für alle) entscheidet. */
export function RequestsPage() {
  const [data, setData] = useState<RequestsToDecide | null>(null)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const [deciding, setDeciding] = useState<{ item: DecisionItem; decision: Decision } | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await api.requestsToDecide())
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader title="Anträge" text="Die Teamleitung entscheidet für ihr Team, Admins für alle. Über den eigenen Antrag entscheidet jemand anderes." />
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {loadError ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">Anträge konnten nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{loadError}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : !data ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Anträge werden geladen …</Panel>
      ) : (
        <>
          {data.open.length === 0 ? (
            <EmptyState icon={Inbox} title="Nichts zu entscheiden" text="Neue Urlaubsanträge deines Teams erscheinen hier." />
          ) : (
            <Panel aria-label="Offene Anträge">
              <h2 className="border-b border-border px-3.5 py-3 text-[15px] font-bold text-text-strong">
                Offen <span className="font-semibold text-text-muted">({data.open.length})</span>
              </h2>
              <ul>
                {data.open.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-start gap-3 border-b border-border px-3.5 py-3.5 last:border-b-0">
                    <Avatar name={item.employee.name} />
                    <RequestText item={item} />
                    <div className="flex gap-2">
                      <Button variant="destructive" className="h-8" onClick={() => setDeciding({ item, decision: 'Abgelehnt' })}>
                        <X />
                        Ablehnen
                      </Button>
                      <Button className="h-8" onClick={() => setDeciding({ item, decision: 'Genehmigt' })}>
                        <Check />
                        Genehmigen
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {data.upcoming.length > 0 && (
            <Panel aria-label="Genehmigt, noch nicht begonnen">
              <h2 className="border-b border-border px-3.5 py-3 text-[15px] font-bold text-text-strong">
                Genehmigt <span className="font-normal text-text-muted">· noch nicht begonnen</span>
              </h2>
              <ul>
                {data.upcoming.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-start gap-3 border-b border-border px-3.5 py-3 last:border-b-0">
                    <Avatar name={item.employee.name} />
                    <RequestText item={item} />
                    <div className="flex flex-col items-start gap-1.5 sm:items-end">
                      <Button variant="outline" className="h-8" onClick={() => setDeciding({ item, decision: 'Storniert' })}>
                        <Ban />
                        Stornieren
                      </Button>
                      <span className="text-xs text-text-muted">
                        Genehmigt von {item.decidedBy}{item.decidedAt && `, ${formatDay(item.decidedAt.slice(0, 10))}`}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {data.decided.length > 0 && (
            <Panel aria-label="Kürzlich entschieden">
              <h2 className="border-b border-border px-3.5 py-3 text-[15px] font-bold text-text-strong">
                Kürzlich entschieden <span className="font-normal text-text-muted">· letzte 60 Tage</span>
              </h2>
              <ul>
                {data.decided.map((item) => {
                  const chip = statusChip(item.status, item.status === 'Storniert')
                  return (
                    <li key={item.id} className="flex flex-wrap items-start gap-3 border-b border-border px-3.5 py-3 last:border-b-0">
                      <Avatar name={item.employee.name} />
                      <RequestText item={item} />
                      <div className="flex flex-col items-start gap-1 sm:items-end">
                        <Chip tone={chip.tone}>{chip.label}</Chip>
                        <span className="text-xs text-text-muted">
                          {item.decidedBy}{item.decidedAt && `, ${formatDay(item.decidedAt.slice(0, 10))}`}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Panel>
          )}
        </>
      )}

      {deciding && (
        <DecisionDialog
          item={deciding.item}
          decision={deciding.decision}
          onClose={() => setDeciding(null)}
          onDone={(text) => {
            setDeciding(null)
            setNotice({ text })
            void load()
          }}
        />
      )}
    </>
  )
}

function RequestText({ item }: { item: DecisionItem }) {
  const half = halfDayText(item)
  return (
    <div className="min-w-[200px] flex-1">
      <p className="text-[13.5px] font-semibold text-text-strong">
        {item.employee.name} <span className="font-normal text-text-muted">· {item.team}</span>
      </p>
      <p className="text-[13px] text-text-secondary tabular-nums">
        {formatRange(item.start, item.end)} · {formatDays(item.days)}
        {half && ` · ${half}`}
      </p>
      {item.note && <p className="mt-0.5 text-[12.5px] text-text-muted">„{item.note}“</p>}
      {item.decisionNote && <p className="mt-0.5 text-[12.5px] text-text-muted">Kommentar: „{item.decisionNote}“</p>}
      {item.overlaps.length > 0 && (
        <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-warn-fg">
          <TriangleAlert className="size-3.5 flex-none" />
          Im Zeitraum auch abwesend: {item.overlaps.join(', ')}
        </p>
      )}
    </div>
  )
}

function DecisionDialog({ item, decision, onClose, onDone }: {
  item: DecisionItem
  decision: Decision
  onClose: () => void
  onDone: (text: string) => void
}) {
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const error = submitted ? decisionError(decision, note) : ''
  const approve = decision === 'Genehmigt'
  const text = DIALOG[decision]

  async function send(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (decisionError(decision, note)) return
    setBusy(true)
    setFailure('')
    try {
      if (decision === 'Storniert') await api.cancelVacation(item.id, note.trim())
      else await api.decideVacation(item.id, decision, note.trim())
      onDone(`Urlaub von ${item.employee.name} (${formatRange(item.start, item.end)}) ${text.done}.`)
    } catch (failed) {
      setFailure(failed instanceof Error ? failed.message : 'Es ist ein Fehler aufgetreten.')
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(440px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-surface-card p-5 shadow-pop outline-none">
          <form onSubmit={send} noValidate className="flex flex-col gap-3.5">
            <Dialog.Title className="text-base font-bold text-text-strong">
              {text.title}
            </Dialog.Title>
            <Dialog.Description className="text-[13px] text-text-muted">
              {item.employee.name}: {formatRange(item.start, item.end)} ({formatDays(item.days)})
            </Dialog.Description>
            <Field
              label={text.field}
              error={error}
              hint={approve ? undefined : 'Sieht die Person bei ihrem Antrag und in der Benachrichtigung.'}
            >
              <textarea
                className={`${field} h-auto min-h-[76px] py-2`}
                value={note}
                autoFocus
                aria-invalid={Boolean(error)}
                placeholder={text.placeholder}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            {failure && <p role="alert" className="rounded-lg border border-warn-border bg-warn px-3 py-2 text-[13px] text-warn-fg">{failure}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>Abbrechen</Button>
              <Button type="submit" variant={approve ? 'default' : 'destructive'} disabled={busy}>
                {approve ? <Check /> : decision === 'Storniert' ? <Ban /> : <X />}
                {text.label}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
