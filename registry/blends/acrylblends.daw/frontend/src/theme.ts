/**
 * The interface's theme: System, Dark or Light.
 *
 * The studio is an instrument, and people keep instruments in the light they work in. "System" is the default and
 * follows the OS live; an explicit choice wins and is remembered in this browser. The palette lives in style.css
 * (`html[data-theme='light']` and the `prefers-color-scheme` fallback); this file only decides which one applies,
 * and it applies it before the first paint so the page never flashes the wrong theme.
 */
import { ref } from 'vue'

export type ThemeChoice = 'system' | 'dark' | 'light'

const STORAGE_KEY = 'acryldaw-theme'
const isChoice = (value: unknown): value is ThemeChoice => value === 'system' || value === 'dark' || value === 'light'

/** What the person picked; `system` follows the OS. */
export const themeChoice = ref<ThemeChoice>(readChoice())

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isChoice(saved)) return saved
  } catch {
    // storage blocked (private browsing): follow the system
  }
  return 'system'
}

/** Applies the choice to the document: an explicit `data-theme`, or none so the media query decides. */
export function applyTheme(choice: ThemeChoice = themeChoice.value): void {
  const root = document.documentElement
  if (choice === 'system') delete root.dataset.theme
  else root.dataset.theme = choice
  // Lets the browser paint its own chrome (scrollbars, form controls) in the right tone.
  const light = choice === 'light' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches)
  root.style.colorScheme = light ? 'light' : 'dark'
}

/** Stores and applies a choice. */
export function setTheme(choice: ThemeChoice): void {
  themeChoice.value = choice
  try {
    if (choice === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    // the choice still applies for this session
  }
  applyTheme(choice)
}

/**
 * Applies the saved theme now, and keeps "System" honest when the OS flips while the app is open. Called once from
 * main.ts before the app mounts.
 */
export function initTheme(): void {
  applyTheme()
  const media = window.matchMedia('(prefers-color-scheme: light)')
  media.addEventListener('change', () => {
    if (themeChoice.value === 'system') applyTheme('system')
  })
  // Another window of the app changed it: follow, like the frame's own appearance setting does.
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return
    themeChoice.value = readChoice()
    applyTheme()
  })
}
