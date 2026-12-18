import { Dialog } from 'radix-ui'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import {
  clampPanelWidth, DEFAULT_PANEL_WIDTH, PANEL_WIDTH_KEY, widthFromPointer,
} from '@/lib/panel-width'

const STEP = 40

function storedWidth(): number {
  const saved = Number(localStorage.getItem(PANEL_WIDTH_KEY) ?? Number.NaN)
  return clampPanelWidth(saved, window.innerWidth)
}

/**
 * Seitenpanel rechts für Anlegen und Bearbeiten. Am linken Rand lässt es sich breiter
 * ziehen (auch mit Pfeiltasten, Doppelklick setzt zurück); die Breite bleibt im Browser gespeichert.
 */
export function SidePanel({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const [width, setWidth] = useState(storedWidth)
  const [dragging, setDragging] = useState(false)
  const latest = useRef(width)

  useEffect(() => {
    const refit = () => setWidth((current) => clampPanelWidth(current, window.innerWidth))
    window.addEventListener('resize', refit)
    return () => window.removeEventListener('resize', refit)
  }, [])

  function apply(next: number, save = true) {
    const clamped = clampPanelWidth(next, window.innerWidth)
    latest.current = clamped
    setWidth(clamped)
    if (save) localStorage.setItem(PANEL_WIDTH_KEY, String(clamped))
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (dragging) apply(widthFromPointer(event.clientX, window.innerWidth), false)
  }

  function stop() {
    if (!dragging) return
    setDragging(false)
    localStorage.setItem(PANEL_WIDTH_KEY, String(latest.current))
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft') apply(width + STEP)
    else if (event.key === 'ArrowRight') apply(width - STEP)
    else if (event.key === 'Home') apply(DEFAULT_PANEL_WIDTH)
    else return
    event.preventDefault()
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          style={{ width }}
          className={`fixed inset-y-2.5 right-2.5 z-50 flex flex-col overflow-hidden rounded-2xl border border-border-strong bg-surface-card shadow-pop outline-none max-md:w-[calc(100%-20px)]! ${dragging ? 'select-none' : ''}`}
        >
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Breite des Panels ändern"
            aria-valuenow={width}
            tabIndex={0}
            title="Ziehen, um die Breite zu ändern. Doppelklick: Standardbreite."
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={stop}
            onPointerCancel={stop}
            onDoubleClick={() => apply(DEFAULT_PANEL_WIDTH)}
            onKeyDown={key}
            className="group absolute inset-y-0 left-0 z-10 hidden w-2.5 cursor-col-resize touch-none outline-none md:block"
          >
            <span
              className={`absolute top-1/2 left-1 h-10 w-1 -translate-y-1/2 rounded-full transition-colors group-hover:bg-text-faint group-focus-visible:bg-ring ${dragging ? 'bg-ring' : 'bg-border-strong'}`}
            />
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
