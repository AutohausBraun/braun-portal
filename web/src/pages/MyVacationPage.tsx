import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { api, type MyVacation } from '@/lib/api'
import { formatDay, formatDays, formatRange } from '@/lib/format'

type Balance = MyVacation['balances'][number]
type Request = MyVacation['requests'][number]

const STATUS_VARIANT = { Offen: 'secondary', Genehmigt: 'default', Abgelehnt: 'destructive', Storniert: 'outline' } as const

export function MyVacationPage() {
  const [data, setData] = useState<MyVacation | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => api.myVacation().then(setData, (e: Error) => setError(e.message)), [])
  useEffect(() => void load(), [load])

  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
  if (!data) return <p className="text-sm text-muted-foreground">Lädt …</p>

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="grid content-start gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {data.balances.map((balance) => <BalanceCard key={balance.year} balance={balance} />)}
          {data.balances.length === 0 && (
            <p className="text-sm text-muted-foreground">Für dieses Jahr ist noch kein Urlaubsanspruch hinterlegt.</p>
          )}
        </div>
        <Card>
          <CardHeader><CardTitle>Meine Anträge</CardTitle></CardHeader>
          <CardContent>
            {data.requests.length === 0 ? (
              <p className="text-sm text-muted-foreground">Noch keine Urlaubsanträge.</p>
            ) : (
              <ul className="divide-y">{data.requests.map((request) => <RequestRow key={request.id} request={request} />)}</ul>
            )}
          </CardContent>
        </Card>
      </div>
      <RequestForm onCreated={load} />
    </div>
  )
}

function BalanceCard({ balance }: { balance: Balance }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>Resturlaub {balance.year}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{formatDays(balance.remaining)}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Jahresanspruch</dt><dd className="text-right tabular-nums">{formatDays(balance.entitlement)}</dd>
          {balance.carry > 0 && (
            <>
              <dt className="text-muted-foreground">Übertrag bis {formatDay(balance.carryUntil)}</dt>
              <dd className="text-right tabular-nums">{formatDays(balance.carry)}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Genehmigt</dt><dd className="text-right tabular-nums">{formatDays(balance.approved)}</dd>
          <dt className="text-muted-foreground">Beantragt</dt><dd className="text-right tabular-nums">{formatDays(balance.pending)}</dd>
        </dl>
      </CardContent>
    </Card>
  )
}

function RequestRow({ request }: { request: Request }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="font-medium">{formatRange(request.start, request.end)}</p>
        <p className="text-sm text-muted-foreground">
          {formatDays(request.days)}
          {request.note && ` · ${request.note}`}
          {request.decisionNote && ` · Antwort: ${request.decisionNote}`}
        </p>
      </div>
      <Badge variant={STATUS_VARIANT[request.status]}>{request.status}</Badge>
    </li>
  )
}

const emptyForm = { start: '', end: '', halfStart: false, halfEnd: false, note: '' }

function RequestForm({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState(emptyForm)
  // Bleibt bis zum Erfolg gleich: Ein doppelt gesendeter Antrag wird nur einmal angelegt.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const singleDay = form.start !== '' && form.start === form.end

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const result = await api.requestVacation({ ...form, requestKey })
      setMessage({ text: `Antrag über ${formatDays(result.days)} wurde gestellt.`, error: false })
      setForm(emptyForm)
      setRequestKey(crypto.randomUUID())
      onCreated()
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="content-start self-start">
      <CardHeader>
        <CardTitle>Urlaub beantragen</CardTitle>
        <CardDescription>Wochenenden, Feiertage und freie Tage werden nicht abgezogen.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="start">Erster Tag</Label>
              <Input id="start" type="date" required value={form.start}
                onChange={(e) => setForm({ ...form, start: e.target.value, end: form.end && form.end >= e.target.value ? form.end : e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="end">Letzter Tag</Label>
              <Input id="end" type="date" required min={form.start} value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label className="font-normal">
              <Checkbox checked={form.halfStart} onCheckedChange={(checked) => setForm({ ...form, halfStart: checked === true, halfEnd: singleDay ? false : form.halfEnd })} />
              {singleDay ? 'Nur ein halber Tag' : 'Erster Tag nur halb'}
            </Label>
            {!singleDay && (
              <Label className="font-normal">
                <Checkbox checked={form.halfEnd} onCheckedChange={(checked) => setForm({ ...form, halfEnd: checked === true })} />
                Letzter Tag nur halb
              </Label>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="note">Notiz (optional)</Label>
            <Textarea id="note" maxLength={500} rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          {message && (
            <Alert variant={message.error ? 'destructive' : 'default'}>
              <AlertDescription>{message.text}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" disabled={busy}>Antrag stellen</Button>
        </form>
      </CardContent>
    </Card>
  )
}
