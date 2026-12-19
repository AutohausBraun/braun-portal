import { FileText } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, PageHeader, Panel } from '@/components/Page'
import { Button } from '@/components/ui/button'
import { api, type AuditEntry } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

/** Änderungsprotokoll für Admins: wer hat wann was geändert, neueste zuerst. */
export function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  const [next, setNext] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (before?: number) => {
    setBusy(true)
    try {
      const page = await api.auditLog(before)
      setEntries((current) => (before && current ? [...current, ...page.entries] : page.entries))
      setNext(page.next)
      setError('')
    } catch (failed) {
      setError(failed instanceof Error ? failed.message : 'Es ist ein Fehler aufgetreten.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader title="Protokoll" text="Wer hat wann was geändert. Jede Änderung an Anträgen, Konten, Nutzern, Teams und Feiertagen steht hier." />

      {error && !entries ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">Protokoll konnte nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{error}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : !entries ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">Protokoll wird geladen …</Panel>
      ) : entries.length === 0 ? (
        <EmptyState icon={FileText} title="Noch keine Einträge" text="Änderungen an Anträgen, Konten und Nutzern werden hier festgehalten." />
      ) : (
        <Panel aria-label="Protokoll" className="overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="hidden border-b border-border text-left text-xs text-text-muted md:table-header-group">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Zeitpunkt</th>
                <th className="px-3.5 py-2.5 font-medium">Wer</th>
                <th className="px-3.5 py-2.5 font-medium">Was</th>
                <th className="px-3.5 py-2.5 font-medium">Betrifft</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="flex flex-col gap-0.5 border-b border-border px-3.5 py-2.5 last:border-b-0 md:table-row md:px-0 md:py-0">
                  <td className="text-xs text-text-muted tabular-nums md:px-3.5 md:py-2.5 md:text-[13px] md:whitespace-nowrap">{formatDateTime(entry.at)}</td>
                  <td className="text-text-secondary md:px-3.5 md:py-2.5">{entry.actor}</td>
                  <td className="font-semibold text-text-strong md:px-3.5 md:py-2.5">{entry.label}</td>
                  <td className="text-text-secondary md:px-3.5 md:py-2.5">{entry.subject}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {next && (
            <div className="flex justify-center border-t border-border p-3">
              <Button variant="outline" disabled={busy} onClick={() => void load(next)}>
                {busy ? 'Wird geladen …' : 'Ältere Einträge laden'}
              </Button>
            </div>
          )}
          {error && <p role="alert" className="border-t border-border px-3.5 py-2.5 text-[13px] text-warn-fg">{error}</p>}
        </Panel>
      )}
    </>
  )
}
