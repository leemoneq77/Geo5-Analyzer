import { flushSync } from "react-dom"
import { getState, setTheme, type Theme } from "@/state/store"

export interface Point { x: number; y: number }

/** Środek klikniętego elementu — stąd rozchodzi się nowy motyw. */
export function centerOf(el: Element): Point {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

/**
 * Zmiana motywu z efektem rozchodzenia: nowy motyw odsłania się kołem od punktu kliknięcia.
 * Używa View Transitions API; bez niego (lub przy „ogranicz ruch”) motyw zmienia się od razu.
 */
export function switchTheme(next: Theme, origin?: Point) {
  if (getState().theme === next) return
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
  if (!("startViewTransition" in document) || reduce) { setTheme(next); return }
  const root = document.documentElement
  const x = origin?.x ?? innerWidth - 32, y = origin?.y ?? 32
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  // Przejścia kolorów CSS wyłączone na czas zmiany: koło odsłania gotowy motyw, bez rozmycia barw.
  root.classList.add("theme-switching")
  const transition = document.startViewTransition(() => { flushSync(() => setTheme(next)) })
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 700, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
    )
  }).catch(() => { /* Przejście przerwane — motyw i tak jest już zmieniony. */ })
  transition.finished.finally(() => root.classList.remove("theme-switching"))
}
