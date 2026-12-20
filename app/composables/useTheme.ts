const STORAGE_KEY = 'log-theme'

type Theme = 'light' | 'dark'

const theme = ref<Theme>('light')
let initialized = false

export function useTheme() {
  function applyTheme(value: Theme) {
    theme.value = value
    if (import.meta.client) {
      document.documentElement.classList.toggle('dark', value === 'dark')
      document.documentElement.style.colorScheme = value
      try {
        localStorage.setItem(STORAGE_KEY, value)
      } catch {
        // Storage may be unavailable; the in-memory theme still applies.
      }
    }
  }

  function initTheme() {
    if (initialized || !import.meta.client) return
    initialized = true
    let stored: string | null = null
    try {
      stored = localStorage.getItem(STORAGE_KEY)
    } catch {
      stored = null
    }
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
    const initial: Theme = stored === 'dark' || stored === 'light'
      ? stored
      : (prefersDark ? 'dark' : 'light')
    applyTheme(initial)
  }

  function toggleTheme() {
    applyTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  const isDark = computed(() => theme.value === 'dark')

  return { theme, isDark, initTheme, toggleTheme, setTheme: applyTheme }
}
