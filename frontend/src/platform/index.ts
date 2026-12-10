import { createBrowserBackend } from "./browser"
import { createDesktopBackend } from "./desktop"
import type { Platform, ProjectBackend } from "./types"

export type { NewProject, Platform, ProjectBackend, ProjectFile, ProjectMeta, ProjectSummary, RecentProject } from "./types"

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown
    /** Okno instalatora dostaje tryb ze skryptu startowego (src-tauri/src/installer.rs). */
    __G5A_SETUP__?: "setup" | "uninstall"
  }
  const __APP_VERSION__: string
}

/** Program działa jako aplikacja (Tauri), a nie w przeglądarce. */
export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window

export const APP_VERSION = __APP_VERSION__

/** System z przeglądarki — wystarczy do układu paska tytułu, zanim aplikacja odpowie. */
export const platform: Platform = !isDesktop ? "web"
  : /Mac/i.test(navigator.userAgent) ? "macos"
  : /Windows/i.test(navigator.userAgent) ? "windows" : "linux"

/** Tryb okna instalatora; w podglądzie deweloperskim także `?instalator` / `?deinstalator`. */
export function setupMode(): "setup" | "uninstall" | null {
  if (window.__G5A_SETUP__) return window.__G5A_SETUP__
  if (!import.meta.env.DEV) return null
  const params = new URLSearchParams(location.search)
  return params.has("instalator") ? "setup" : params.has("deinstalator") ? "uninstall" : null
}

let current: ProjectBackend | null = null

export function backend(): ProjectBackend {
  current ??= isDesktop ? createDesktopBackend(platform) : createBrowserBackend()
  return current
}

/** Nazwa menedżera plików w poleceniach typu „Pokaż w Finderze”. */
export const FILE_MANAGER = platform === "macos" ? "Finderze" : platform === "windows" ? "Eksploratorze" : "menedżerze plików"

/** Skrót klawiszowy: ⌘ na macOS, Ctrl gdzie indziej. */
export const MOD_KEY = platform === "macos" || (platform === "web" && /Mac/i.test(navigator.userAgent)) ? "⌘" : "Ctrl"
