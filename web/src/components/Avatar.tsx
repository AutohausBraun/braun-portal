const COLORS = ['#8fb8e8', '#f0a6bd', '#86d9a8', '#e9c46a', '#c9b3f0', '#f2b48f']

function initials(name: string): string {
  const parts = name.split('@')[0]!.split(/[\s._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts.at(-1)![0] : '')).toUpperCase()
}

/** Runder Kreis mit Initialen; die Farbe hängt fest am Namen. */
export function Avatar({ name, size = 26 }: { name: string; size?: number }) {
  const color = COLORS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length]
  return (
    <span
      aria-hidden
      className="inline-flex flex-none items-center justify-center rounded-full font-bold text-[#171615]"
      style={{ width: size, height: size, background: color, fontSize: Math.round(size * 0.4) }}
    >
      {initials(name)}
    </span>
  )
}
