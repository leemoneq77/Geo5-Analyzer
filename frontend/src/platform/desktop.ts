import { invoke, type InvokeArgs, type InvokeOptions } from "@tauri-apps/api/core"
import type { Run } from "@/domain/types"
import { fileNameOf, newMeta, normalizeMeta, PROJECT_EXTENSION } from "./project"
import type { Platform, ProjectBackend, ProjectFile, ProjectMeta, RecentProject } from "./types"

interface RawOpened { ref: string; meta: Partial<ProjectMeta>; runs: Run[] }
interface RawRecent { ref: string; meta: Partial<ProjectMeta>; openedAt: number; pinned: boolean; missing: boolean }

const baseName = (path: string) => path.split(/[\\/]/).pop()?.replace(/\.g5a$/i, "") ?? "Projekt"

const opened = (raw: RawOpened): ProjectFile => ({
  ref: raw.ref, meta: normalizeMeta(raw.meta, baseName(raw.ref)), runs: Array.isArray(raw.runs) ? raw.runs : [],
})

/** Błąd z komendy Rust przychodzi jako tekst — zamieniamy go na `Error` z polskim komunikatem. */
async function call<T>(command: string, args?: InvokeArgs, options?: InvokeOptions): Promise<T> {
  try { return await invoke<T>(command, args, options) }
  catch (error) { throw new Error(typeof error === "string" ? error : error instanceof Error ? error.message : "Operacja nie powiodła się.") }
}

/** Projekty jako pliki `.g5a` na dysku, przez komendy aplikacji (src-tauri/src/project.rs). */
export function createDesktopBackend(platform: Platform): ProjectBackend {
  const separator = platform === "windows" ? "\\" : "/"
  const pathFor = (folder: string, name: string) => `${folder.replace(/[\\/]+$/, "")}${separator}${fileNameOf(name)}.${PROJECT_EXTENSION}`

  const open = async (ref: string) => opened(await call<RawOpened>("project_open", { path: ref }))

  return {
    kind: "desktop",
    async recent() {
      const list = await call<RawRecent[]>("recent_list")
      return list.map((r): RecentProject => ({ ...r, meta: normalizeMeta(r.meta, baseName(r.ref)) }))
    },
    async create(input) {
      const folder = input.folder ?? await call<string>("default_project_dir")
      return opened(await call<RawOpened>("project_create", { path: pathFor(folder, input.name), meta: newMeta(input) }))
    },
    open,
    async pick() {
      const path = await call<string | null>("pick_project_file")
      return path ? open(path) : null
    },
    save: (ref, meta, runs) => call("project_save", { path: ref, meta, runs }),
    setMeta: (ref, meta) => call("project_set_meta", { path: ref, meta }),
    // Treść PDF jako surowe bajty; ścieżka i identyfikator w nagłówkach (nagłówki muszą być ASCII).
    putPdf: (ref, id, data) => call("project_put_pdf", new Uint8Array(data), { headers: { "x-project": encodeURIComponent(ref), "x-id": encodeURIComponent(id) } }),
    async getPdf(ref, id) {
      const data = await call<ArrayBuffer>("project_get_pdf", { path: ref, id })
      return data.byteLength ? data : null
    },
    deletePdf: (ref, id) => call("project_delete_pdf", { path: ref, id: id ?? null }),
    forget: ref => call("recent_remove", { path: ref }),
    pin: (ref, pinned) => call("recent_pin", { path: ref, pinned }),
    reveal: ref => call("reveal_path", { path: ref }),
    defaultFolder: () => call<string>("default_project_dir"),
    pickFolder: current => call<string | null>("pick_folder", { current: current ?? null }),
    pathFor,
    exists: path => call<boolean>("project_exists", { path }),
  }
}
