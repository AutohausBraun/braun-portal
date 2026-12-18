import { X } from 'lucide-react'
import type { ReactNode } from 'react'

/** Eingabefeld im Stil der Panels. */
export const field =
  'h-[38px] w-full rounded-lg border border-border-strong bg-surface-sunken px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger-text disabled:opacity-60'

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-secondary">
      {label}
      {children}
      {error ? <span className="font-medium text-danger-text">{error}</span> : hint && <span className="font-medium text-text-muted">{hint}</span>}
    </label>
  )
}

export function CheckField({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2.5 text-[13.5px] text-text-secondary">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  )
}

export type Notice = { text: string; bad?: boolean } | null

/** Meldung über einer Seite: Erfolg schlicht, Fehler hervorgehoben. */
export function NoticeBar({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  if (!notice) return null
  return (
    <div
      role={notice.bad ? 'alert' : 'status'}
      className={`flex items-center gap-3 rounded-[12px] border px-3.5 py-2.5 text-[13px] ${notice.bad ? 'border-warn-border bg-warn text-warn-fg' : 'border-border bg-surface-card text-text-secondary'}`}
    >
      <span className="flex-1">{notice.text}</span>
      <button type="button" aria-label="Meldung schließen" onClick={onClose} className="rounded-md p-1 hover:bg-border">
        <X className="size-4" />
      </button>
    </div>
  )
}
