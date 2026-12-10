import { invoke } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { getCurrentWindow } from "@tauri-apps/api/window"
import { useEffect, useState } from "react"
import { isDesktop } from "./index"

/** Okno startuje ukryte — pokazujemy je po pierwszym renderze, bez białego błysku. */
export function showWindow() {
  if (!isDesktop) return
  const win = getCurrentWindow()
  void win.show().then(() => win.setFocus()).catch(() => undefined)
}

export const minimizeWindow = () => void getCurrentWindow().minimize()
export const toggleMaximize = () => void getCurrentWindow().toggleMaximize()
export const closeWindow = () => void getCurrentWindow().close()

/** Przeciąganie okna za pusty fragment paska tytułu; dwuklik maksymalizuje. */
export function dragWindow(event: React.MouseEvent) {
  if (!isDesktop || event.button !== 0) return
  const target = event.target as HTMLElement
  if (target.closest("button, a, input, textarea, select, [role=button], [data-no-drag]")) return
  if (event.detail === 2) toggleMaximize()
  else void getCurrentWindow().startDragging()
}

/** Czy okno jest zmaksymalizowane i aktywne — do ikon przycisków okna. */
export function useWindowState() {
  const [state, setState] = useState({ maximized: false, focused: true })
  useEffect(() => {
    if (!isDesktop) return
    const win = getCurrentWindow()
    const update = () => void Promise.all([win.isMaximized(), win.isFocused()]).then(([maximized, focused]) => setState({ maximized, focused }))
    update()
    const offs = [win.onResized(update), win.onFocusChanged(update)]
    return () => { for (const off of offs) void off.then(fn => fn()) }
  }, [])
  return state
}

/** Przed zamknięciem okna czekamy na zapis projektu. */
export function onCloseRequested(handler: () => Promise<void>) {
  if (!isDesktop) return () => {}
  const off = getCurrentWindow().onCloseRequested(async () => { await handler() })
  return () => void off.then(fn => fn())
}

/** Plik `.g5a` otwarty dwuklikiem (przy starcie albo gdy aplikacja już działa). */
export async function takePendingFile(): Promise<string | null> {
  if (!isDesktop) return null
  return invoke<string | null>("take_pending_file").catch(() => null)
}

export function onOpenFile(handler: (path: string) => void) {
  if (!isDesktop) return () => {}
  const off = listen("project:open-file", () => { void takePendingFile().then(path => { if (path) handler(path) }) })
  return () => void off.then(fn => fn())
}
