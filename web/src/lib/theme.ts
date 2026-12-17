import { useEffect, useState } from 'react'

export type Theme = 'dark' | 'light'

const KEY = 'braun-portal-theme'

/** Dunkel ist Standard; die Wahl bleibt im Browser gespeichert. index.html setzt sie schon vor dem ersten Bild. */
export function storedTheme(): Theme {
  return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
}

export function useTheme(): [Theme, (next: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(storedTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(KEY, theme)
  }, [theme])

  return [theme, setTheme]
}
