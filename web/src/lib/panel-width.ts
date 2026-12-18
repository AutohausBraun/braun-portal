/** Breite des Seitenpanels rechts: per Ziehen am linken Rand einstellbar, gemerkt im Browser. */

export const DEFAULT_PANEL_WIDTH = 470
export const MIN_PANEL_WIDTH = 400
/** Abstand des Panels zum Fensterrand. */
const EDGE = 10
/** So viel bleibt links mindestens frei, damit man den Rand wieder fassen kann. */
const KEEP_FREE = 80

export const PANEL_WIDTH_KEY = 'braun.panel-width'

export function clampPanelWidth(width: number, viewport: number): number {
  const max = Math.max(viewport - KEEP_FREE, 0)
  if (!Number.isFinite(width)) return Math.min(DEFAULT_PANEL_WIDTH, viewport - 2 * EDGE)
  if (max < MIN_PANEL_WIDTH) return Math.max(viewport - 2 * EDGE, 0)
  return Math.round(Math.min(Math.max(width, MIN_PANEL_WIDTH), max))
}

/** Breite, wenn der linke Rand bei `pointerX` steht. */
export function widthFromPointer(pointerX: number, viewport: number): number {
  return viewport - EDGE - pointerX
}
