import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'recruitflow-theme'

export function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // storage unavailable
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.style.colorScheme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // storage unavailable
  }
  window.dispatchEvent(new CustomEvent<Theme>('recruitflow-theme', { detail: theme }))
}

export function initTheme() {
  applyTheme(initialTheme())
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  )
  useEffect(() => {
    const onChange = (e: Event) => setThemeState((e as CustomEvent<Theme>).detail)
    window.addEventListener('recruitflow-theme', onChange)
    return () => window.removeEventListener('recruitflow-theme', onChange)
  }, [])
  const toggle = useCallback(() => {
    applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')
  }, [])
  return { theme, toggle }
}
