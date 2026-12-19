import { FileCheck, GraduationCap, Pencil, Plus, Thermometer } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Avatar } from '@/components/Avatar'
import { Chip } from '@/components/Chip'
import { NoticeBar, type Notice } from '@/components/Form'
import { EmptyState, PageHeader, Panel } from '@/components/Page'
import { ReportPanel } from '@/components/ReportPanel'
import { Button } from '@/components/ui/button'
import { reportChip, type ReportedKind } from '@/lib/absence-rules'
import { api, type ReportedAbsences, type ReportedItem } from '@/lib/api'
import { formatRange } from '@/lib/format'

const TEXT = {
  sick: {
    title: 'Krankmeldungen',
    empty: 'Gerade niemand krank gemeldet',
    emptyText: 'Laufende und kommende Krankmeldungen stehen hier. Kollegen sehen sie nur als „abwesend“.',
  },
  training: {
    title: 'Schulungen',
    empty: 'Keine Schulungen geplant',
    emptyText: 'Laufende und kommende Schulungen stehen hier. Alle sehen sie im Teamkalender.',
  },
}

/**
 * Eingetragene Abwesenheiten einer Art: Krankmeldungen (Teamleitung fürs Team, Admins für alle) oder
 * Schulungen (Admins). Eintragen, ändern, stornieren.
 */
export function AbsencesPage({ kind }: { kind: ReportedKind }) {
  const [data, setData] = useState<ReportedAbsences | null>(null)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const [panel, setPanel] = useState<{ item?: ReportedItem } | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await api.reportedAbsences())
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Es ist ein Fehler aufgetreten.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const text = TEXT[kind]
  const people = data?.people.filter((person) => person[kind]) ?? []
  const current = data?.current.filter((item) => item.kind === kind) ?? []
  const past = data?.past.filter((item) => item.kind === kind) ?? []
  const isAdminView = data?.people.some((person) => person.training) ?? false

  return (
    <>
      <PageHeader
        title={text.title}
        text={kind === 'training'
          ? 'Schulungen tragen Admins ein, auch für sich selbst. Sie ziehen keinen Urlaub ab.'
          : isAdminView
            ? 'Krankheit trägt die Teamleitung für ihr Team ein, Admins für alle. Niemand trägt die eigene Krankheit ein.'
            : 'Du trägst Krankheit für dein Team ein. Die eigene Krankmeldung trägt ein Admin ein.'}
      >
        {people.length > 0 && (
          <Button className="h-9" onClick={() => setPanel({})}>
            <Plus />
            Eintragen
          </Button>
        )}
      </PageHeader>
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {loadError ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <h2 className="text-[15px] font-bold text-text-strong">{text.title} konnten nicht geladen werden</h2>
          <p className="max-w-sm text-[13px] text-text-muted">{loadError}</p>
          <Button variant="outline" onClick={() => void load()}>Erneut versuchen</Button>
        </Panel>
      ) : !data ? (
        <Panel className="px-6 py-14 text-center text-[13px] text-text-muted">{text.title} werden geladen …</Panel>
      ) : (
        <>
          {current.length === 0 ? (
            <EmptyState icon={kind === 'sick' ? Thermometer : GraduationCap} title={text.empty} text={text.emptyText} />
          ) : (
            <ReportList title="Aktuell und kommend" items={current} onEdit={(item) => setPanel({ item })} />
          )}
          {past.length > 0 && (
            <ReportList title="Vergangen" hint="letzte 60 Tage" items={past} onEdit={(item) => setPanel({ item })} />
          )}
        </>
      )}

      {panel && data && (
        <ReportPanel
          kind={kind}
          people={people}
          item={panel.item}
          onClose={() => setPanel(null)}
          onSaved={(text) => {
            setPanel(null)
            setNotice({ text })
            void load()
          }}
        />
      )}
    </>
  )
}

function ReportList({ title, hint, items, onEdit }: { title: string; hint?: string; items: ReportedItem[]; onEdit: (item: ReportedItem) => void }) {
  return (
    <Panel aria-label={title}>
      <h2 className="border-b border-border px-3.5 py-3 text-[15px] font-bold text-text-strong">
        {title} {hint ? <span className="font-normal text-text-muted">· {hint}</span> : <span className="font-semibold text-text-muted">({items.length})</span>}
      </h2>
      <ul>
        {items.map((item) => {
          const chip = reportChip(item.kind, item.status)
          return (
            <li key={item.id} className="flex flex-wrap items-start gap-3 border-b border-border px-3.5 py-3 last:border-b-0">
              <Avatar name={item.employee.name} />
              <div className="flex min-w-[200px] flex-1 flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-text-strong">{item.employee.name}</span>
                  <span className="text-xs text-text-muted">{item.team}</span>
                  <Chip tone={chip.tone}>{chip.label}</Chip>
                </p>
                <p className="text-[13px] text-text-secondary">
                  {formatRange(item.start, item.end)} · {item.days} {item.days === 1 ? 'Arbeitstag' : 'Arbeitstage'}
                </p>
                <p className="flex flex-wrap items-center gap-x-3 text-xs text-text-muted">
                  {item.kind === 'sick' && (
                    <span className={`inline-flex items-center gap-1 ${item.certificate ? 'text-text-secondary' : ''}`}>
                      <FileCheck className="size-3.5" />
                      {item.certificate ? 'Bescheinigung liegt vor' : 'Keine Bescheinigung vermerkt'}
                    </span>
                  )}
                  {item.reportedBy && <span>Eingetragen von {item.reportedBy}</span>}
                </p>
              </div>
              {item.status === 'Gemeldet' && (
                <Button variant="outline" className="h-8" onClick={() => onEdit(item)}>
                  <Pencil />
                  Bearbeiten
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
