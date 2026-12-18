import { describe, expect, it } from 'vitest'
import { clampPanelWidth, DEFAULT_PANEL_WIDTH, MIN_PANEL_WIDTH, widthFromPointer } from './panel-width'

describe('clampPanelWidth', () => {
  it('lässt Breiten zwischen Minimum und Bildschirmrand stehen', () => {
    expect(clampPanelWidth(640, 1440)).toBe(640)
  })

  it('wird nie schmaler als das Minimum', () => {
    expect(clampPanelWidth(200, 1440)).toBe(MIN_PANEL_WIDTH)
  })

  it('lässt links Platz, damit man das Panel wieder fassen kann', () => {
    expect(clampPanelWidth(5000, 1440)).toBe(1440 - 80)
  })

  it('nimmt ohne gültige Breite die Standardbreite', () => {
    expect(clampPanelWidth(Number.NaN, 1440)).toBe(DEFAULT_PANEL_WIDTH)
  })

  it('passt auf kleine Bildschirme, auch unter dem Minimum', () => {
    expect(clampPanelWidth(470, 420)).toBe(400)
  })
})

describe('widthFromPointer', () => {
  it('rechnet vom rechten Rand bis zum Zeiger', () => {
    // Panel sitzt 10 px vom rechten Rand: Zeiger bei 800 auf 1440 breitem Fenster → 630 px.
    expect(widthFromPointer(800, 1440)).toBe(630)
  })
})
