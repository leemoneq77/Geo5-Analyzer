import { invoke } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { isDesktop } from "@/platform"

export type SetupMode = "setup" | "uninstall"
export type SetupStep = "prepare" | "copy" | "shortcuts" | "register" | "files"

export interface SetupInfo {
  version: string
  dir: string
  installed: { dir: string; version: string | null } | null
  sizeBytes: number
  platform: "windows" | "macos" | "linux"
  /** Poza Windows instalator tylko pokazuje przebieg (bez zmian na dysku). */
  preview: boolean
}

export interface SetupProgress { step: SetupStep; progress: number }

export interface InstallOptions { dir: string; desktopShortcut: boolean; startMenuShortcut: boolean; fileAssociation: boolean }

export interface SetupBridge {
  info(): Promise<SetupInfo>
  pickDir(current: string): Promise<string | null>
  install(options: InstallOptions): Promise<void>
  uninstall(removeData: boolean): Promise<void>
  launch(dir: string): Promise<void>
  quit(): Promise<void>
  onProgress(handler: (progress: SetupProgress) => void): () => void
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try { return await invoke<T>(command, args) }
  catch (error) { throw new Error(typeof error === "string" ? error : "Coś poszło nie tak.") }
}

function tauriBridge(): SetupBridge {
  return {
    info: () => call("setup_info"),
    pickDir: current => call("setup_pick_dir", { current }),
    install: options => call("setup_install", { options }),
    uninstall: removeData => call("uninstall_run", { removeData }),
    launch: dir => call("setup_launch", { dir }),
    quit: () => call("setup_quit"),
    onProgress(handler) {
      const off = listen<SetupProgress>("setup:progress", event => handler(event.payload))
      return () => void off.then(fn => fn())
    },
  }
}

/** Podgląd w przeglądarce (`?instalator`, `?deinstalator`): przebieg kroków bez zmian na dysku. */
function demoBridge(): SetupBridge {
  const handlers = new Set<(p: SetupProgress) => void>()
  const run = async (steps: SetupStep[]) => {
    for (const step of steps) for (let tick = 1; tick <= 6; tick++) {
      await new Promise(r => setTimeout(r, 110))
      handlers.forEach(h => h({ step, progress: tick / 6 }))
    }
  }
  return {
    info: async () => ({ version: __APP_VERSION__, dir: "C:\\Users\\Student\\AppData\\Local\\Programs\\GEO5 Analyzer", installed: null, sizeBytes: 11_400_000, platform: "windows", preview: true }),
    pickDir: async () => "D:\\Programy\\GEO5 Analyzer",
    install: () => run(["prepare", "copy", "shortcuts", "register"]),
    uninstall: () => run(["prepare", "files", "register"]),
    launch: async () => { location.href = location.pathname },
    quit: async () => { location.href = location.pathname },
    onProgress(handler) { handlers.add(handler); return () => handlers.delete(handler) },
  }
}

let current: SetupBridge | null = null
export const setupBridge = () => (current ??= isDesktop ? tauriBridge() : demoBridge())
