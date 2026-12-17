import type { ReactNode } from 'react'

const TONE = {
  ok: 'bg-chip-ok text-chip-ok-fg',
  pend: 'bg-chip-pend text-chip-pend-fg',
  sick: 'bg-chip-sick text-chip-sick-fg',
  off: 'bg-chip-off text-chip-off-fg',
}

/** Status-Pille: ok (Aktiv, Genehmigt), pend (Offen, Eingeladen), sick (Krank), off (Gesperrt, neutral). */
export function Chip({ tone = 'off', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <span className={`inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-xs font-semibold whitespace-nowrap ${TONE[tone]}`}>
      {children}
    </span>
  )
}
