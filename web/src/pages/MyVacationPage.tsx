import { Plus, Sun, Undo2 } from 'lucide-react'
import { AlertDialog } from 'radix-ui'
import { useCallback, useEffect, useState } from 'react'
import { Chip } from '@/components/Chip'
import { NoticeBar, type Notice } from '@/components/Form'
import { EmptyState, PageHeader, Panel } from '@/components/Page'
import { VacationPanel } from '@/components/VacationPanel'
import { Button } from '@/components/ui/button'
import { api, type Balance, type MyVacation } from '@/lib/api'
import { formatDay, formatDays, formatRange } from '@/lib/format'
import { halfDayText, statusChip } from '@/lib/vacation-rules'

type Request = MyVacation['requests'][number]

/** Eigenes Urlaubskonto und eigene Anträge; Urlaub beantragen und offene Anträge zurückziehen. */
export function MyVacationPage() {
  const [data, setData] = useState<MyVacation | null>(null)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const [asking, setAsking] = useState(false)
  const [toWithdraw, setToWithdraw] = useState<Request | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await api.myVacation())
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function withdraw() {
    const request = toWithdraw
    setToWithdraw(null)
    if (!request) return
    try {
      await api.withdrawVacation(request.id)
      setNotice({ text: `Antrag ${formatRange(request.start, request.end)} zurückgezogen. Die Tage sind wieder frei.` })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.', bad: true })
    }
    await load()
  }

  return (
    <>
      <PageHeader title="Mein Urlaub" text={data ? `Über deine Anträge entscheidet ${data.approver}.` : 'Urlaubskonto und eigene Anträge.'}>
        <Button onClick={() => setAsking(true)} disabled={!data}>
          <Plus />
          Urlaub beantragen
        </Button>
      </PageHeader>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {loadError ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">Dein Urlaub konnte nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{loadError}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : !data ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Urlaub wird geladen …</Panel>
      ) : (
        <>
          {data.balances.length === 0 ? (
            <Panel className="px-5 py-4 text-[13px] text-text-muted">
              Für dieses Jahr ist noch kein Urlaubsanspruch hinterlegt. Bitte bei einem Admin melden.
            </Panel>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.balances.map((balance) => <BalanceCard key={balance.year} balance={balance} />)}
            </div>
          )}

          {data.requests.length === 0 ? (
            <EmptyState icon={Sun} title="Noch keine Anträge" text="Deine Urlaubsanträge erscheinen hier mit ihrem Stand." />
          ) : (
            <Panel aria-label="Meine Anträge">
              <h2 className="border-b border-border px-3.5 py-3 text-[15px] font-bold text-text-strong">Meine Anträge</h2>
              <ul>
                {data.requests.map((request) => (
                  <RequestRow key={request.id} request={request} onWithdraw={() => setToWithdraw(request)} />
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}

      {asking && data && (
        <VacationPanel
          approver={data.approver}
          onClose={() => setAsking(false)}
          onCreated={(days) => {
            setAsking(false)
            setNotice({ text: `Antrag über ${formatDays(days)} gestellt. ${capitalize(data.approver)} entscheidet darüber.` })
            void load()
          }}
        />
      )}

      <AlertDialog.Root open={toWithdraw !== null} onOpenChange={(open) => !open && setToWithdraw(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-surface-card p-5 shadow-pop outline-none">
            <AlertDialog.Title className="text-base font-bold text-text-strong">Antrag zurückziehen?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-[13px] text-text-muted">
              {toWithdraw && `${formatRange(toWithdraw.start, toWithdraw.end)} (${formatDays(toWithdraw.days)}). `}
              Die Tage werden wieder frei. Den Antrag kannst du danach nicht wieder öffnen.
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="outline">Abbrechen</Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button onClick={() => void withdraw()}>
                  <Undo2 />
                  Zurückziehen
                </Button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  )
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function BalanceCard({ balance }: { balance: Balance }) {
  const rows: [string, number][] = [
    ['Jahresanspruch', balance.entitlement],
    ...(balance.carry > 0 ? [[`Übertrag bis ${formatDay(balance.carryUntil)}`, balance.carry] as [string, number]] : []),
    ['Genehmigt', balance.approved],
    ['Beantragt', balance.pending],
  ]
  return (
    <Panel className="flex flex-col gap-3 p-4">
      <div>
        <p className="text-[12.5px] font-semibold text-text-muted">Resturlaub {balance.year}</p>
        <p className="text-[28px] leading-tight font-bold text-text-strong tabular-nums">{formatDays(balance.remaining)}</p>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-[13px]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-text-muted">{label}</dt>
            <dd className="text-right text-text-secondary tabular-nums">{formatDays(value)}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

function RequestRow({ request, onWithdraw }: { request: Request; onWithdraw: () => void }) {
  const chip = statusChip(request.status, request.cancelled)
  const half = halfDayText(request)
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border px-3.5 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold text-text-strong tabular-nums">{formatRange(request.start, request.end)}</p>
        <p className="text-[12.5px] text-text-muted">
          {formatDays(request.days)}
          {half && ` · ${half}`}
          {request.note && ` · ${request.note}`}
        </p>
        {request.decisionNote && (
          <p className="mt-1 text-[12.5px] text-text-secondary">
            {request.decidedBy ?? 'Antwort'}: „{request.decisionNote}“
          </p>
        )}
      </div>
      <Chip tone={chip.tone}>{chip.label}</Chip>
      {request.status === 'Offen' && (
        <Button variant="outline" className="h-8" onClick={onWithdraw}>
          <Undo2 />
          Zurückziehen
        </Button>
      )}
    </li>
  )
}
