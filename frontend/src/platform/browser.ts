import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate"
import type { Run } from "@/domain/types"
import { fileNameOf, newMeta, normalizeMeta, PROJECT_EXTENSION, PROJECT_FORMAT, PROJECT_VERSION, summarize } from "./project"
import type { ProjectBackend, ProjectFile, ProjectMeta, RecentProject } from "./types"

/**
 * Projekty w przeglądarce (wersja w jednym pliku HTML i podgląd deweloperski): IndexedDB.
 * Plik `.g5a` służy tu do przenoszenia projektu — import i eksport w tym samym formacie co aplikacja.
 */
const DB = "geo5a-projects"
const PROJECTS = "projects"
const PDFS = "pdfs"

interface StoredProject { id: string; meta: ProjectMeta; runs: Run[]; openedAt: number; pinned: boolean }

let connection: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(PROJECTS, { keyPath: "id" })
      request.result.createObjectStore(PDFS)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { connection = null; reject(new Error("Pamięć przeglądarki jest niedostępna (IndexedDB).")) }
  })
  return connection
}

function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error("Nie udało się zapisać w pamięci przeglądarki."))
    tx.onabort = () => reject(tx.error ?? new Error("Zapis w pamięci przeglądarki został przerwany. Sprawdź wolne miejsce."))
  })
}

function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

const pdfKey = (project: string, run: string) => `${project}:${run}`
const pdfRange = (project: string) => IDBKeyRange.bound(`${project}:`, `${project}:￿`)

async function get(id: string): Promise<StoredProject> {
  const project = await request((await db()).transaction(PROJECTS).objectStore(PROJECTS).get(id) as IDBRequest<StoredProject | undefined>)
  if (!project) throw new Error("Nie znaleziono projektu w pamięci przeglądarki.")
  return project
}

async function put(project: StoredProject) {
  const tx = (await db()).transaction(PROJECTS, "readwrite")
  tx.objectStore(PROJECTS).put(project)
  await done(tx)
}

const fileOf = (p: StoredProject): ProjectFile => ({ ref: p.id, meta: p.meta, runs: p.runs })

function chooseFile(accept: string): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = accept
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
}

/** Odczyt pliku `.g5a` (ZIP): manifest, warianty i raporty PDF. */
export function readArchive(bytes: Uint8Array, fallbackName: string) {
  let files: Record<string, Uint8Array>
  try { files = unzipSync(bytes) } catch { throw new Error("To nie jest projekt GEO5 Analyzer albo plik jest uszkodzony.") }
  const manifest = files["manifest.json"] ? JSON.parse(strFromU8(files["manifest.json"])) : null
  if (manifest?.format !== PROJECT_FORMAT) throw new Error("To nie jest projekt GEO5 Analyzer.")
  if ((manifest.version ?? 0) > PROJECT_VERSION) throw new Error("Projekt zapisano w nowszej wersji GEO5 Analyzer. Zaktualizuj program, aby go otworzyć.")
  const runs: Run[] = files["runs.json"] ? JSON.parse(strFromU8(files["runs.json"])) : []
  const pdfs = Object.entries(files).filter(([name]) => /^pdf\/[\w-]+\.pdf$/.test(name)).map(([name, data]) => [name.slice(4, -4), data] as const)
  return { meta: normalizeMeta(manifest.meta, fallbackName), runs: Array.isArray(runs) ? runs : [], pdfs }
}

export function writeArchive(meta: ProjectMeta, runs: Run[], pdfs: Array<readonly [string, Uint8Array]>) {
  const files: Zippable = {
    "manifest.json": strToU8(JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, meta }, null, 2)),
    "runs.json": strToU8(JSON.stringify(runs)),
  }
  for (const [id, data] of pdfs) files[`pdf/${id}.pdf`] = [data, { level: 0 }]
  return zipSync(files, { level: 6 })
}

/** Tworzy projekt z gotowych danych (import pliku, przeniesienie danych z poprzedniej wersji). */
export async function storeProject(meta: ProjectMeta, runs: Run[], pdfs: Array<readonly [string, Uint8Array | ArrayBuffer]>): Promise<ProjectFile> {
  const project: StoredProject = { id: meta.id, meta: { ...meta, summary: summarize(runs) }, runs, openedAt: Date.now(), pinned: false }
  const tx = (await db()).transaction([PROJECTS, PDFS], "readwrite")
  tx.objectStore(PROJECTS).put(project)
  for (const [id, data] of pdfs) {
    const buffer = data instanceof Uint8Array ? data.slice().buffer : data
    tx.objectStore(PDFS).put(buffer, pdfKey(project.id, id))
  }
  await done(tx)
  return fileOf(project)
}

export function createBrowserBackend(): ProjectBackend {
  return {
    kind: "browser",
    async recent() {
      const all = await request((await db()).transaction(PROJECTS).objectStore(PROJECTS).getAll() as IDBRequest<StoredProject[]>)
      return all.map((p): RecentProject => ({ ref: p.id, meta: p.meta, openedAt: p.openedAt, pinned: p.pinned, missing: false }))
    },
    async create(input) {
      const meta = newMeta(input)
      const project: StoredProject = { id: meta.id, meta, runs: [], openedAt: Date.now(), pinned: false }
      await put(project)
      return fileOf(project)
    },
    async open(ref) {
      const project = await get(ref)
      project.openedAt = Date.now()
      await put(project)
      return fileOf(project)
    },
    async pick() {
      const file = await chooseFile(`.${PROJECT_EXTENSION}`)
      if (!file) return null
      const { meta, runs, pdfs } = readArchive(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.g5a$/i, ""))
      // Import zawsze jako nowa kopia — nie nadpisuje projektu o tym samym identyfikatorze.
      return storeProject({ ...meta, id: newMeta({ name: meta.name, description: "", authors: [] }).id }, runs, pdfs)
    },
    async save(ref, meta, runs) {
      const project = await get(ref)
      await put({ ...project, meta, runs })
    },
    async setMeta(ref, meta) {
      const project = await get(ref)
      await put({ ...project, meta })
    },
    async putPdf(ref, id, data) {
      const tx = (await db()).transaction(PDFS, "readwrite")
      tx.objectStore(PDFS).put(data, pdfKey(ref, id))
      await done(tx)
    },
    async getPdf(ref, id) {
      return (await request((await db()).transaction(PDFS).objectStore(PDFS).get(pdfKey(ref, id)) as IDBRequest<ArrayBuffer | undefined>)) ?? null
    },
    async deletePdf(ref, id) {
      const tx = (await db()).transaction(PDFS, "readwrite")
      tx.objectStore(PDFS).delete(id ? pdfKey(ref, id) : pdfRange(ref))
      await done(tx)
    },
    async forget(ref) {
      const tx = (await db()).transaction([PROJECTS, PDFS], "readwrite")
      tx.objectStore(PROJECTS).delete(ref)
      tx.objectStore(PDFS).delete(pdfRange(ref))
      await done(tx)
    },
    async pin(ref, pinned) {
      const project = await get(ref)
      await put({ ...project, pinned })
    },
    async exportFile(ref) {
      const project = await get(ref)
      const store = (await db()).transaction(PDFS).objectStore(PDFS)
      const pdfs: Array<readonly [string, Uint8Array]> = []
      for (const run of project.runs) {
        const data = await request(store.get(pdfKey(ref, run.id)) as IDBRequest<ArrayBuffer | undefined>)
        if (data) pdfs.push([run.id, new Uint8Array(data)])
      }
      const blob = new Blob([writeArchive(project.meta, project.runs, pdfs)], { type: "application/x-geo5-analyzer-project" })
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.download = `${fileNameOf(project.meta.name)}.${PROJECT_EXTENSION}`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    },
  }
}

// ---- Dane z poprzedniej wersji (warianty w localStorage, PDF w bazie „geo5a-pdf”) -------------

const LEGACY_DONE = "geo5a.legacy.moved"

export function legacyRuns(): Run[] {
  try {
    if (localStorage.getItem(LEGACY_DONE)) return []
    const runs = new Map<string, Run>()
    const legacy = JSON.parse(localStorage.getItem("geo5a.runs.v1") ?? "[]")
    if (Array.isArray(legacy)) for (const run of legacy) if (run?.id) runs.set(run.id, run)
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith("geo5a.run.v2.")) continue
      const id = key.slice("geo5a.run.v2.".length)
      const record = JSON.parse(localStorage.getItem(key) ?? "null") as Run | null
      if (record?.id === id) runs.set(id, record)
      else if (record === null) runs.delete(id)
    }
    return [...runs.values()]
  } catch {
    return []
  }
}

async function legacyPdf(id: string): Promise<ArrayBuffer | null> {
  try {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("geo5a-pdf", 1)
      req.onupgradeneeded = () => req.result.createObjectStore("files")
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const data = await request(database.transaction("files").objectStore("files").get(id) as IDBRequest<ArrayBuffer | undefined>)
    database.close()
    return data ?? null
  } catch {
    return null
  }
}

/** Przenosi warianty i raporty PDF z poprzedniej wersji do nowego projektu. Stare dane zostają nietknięte. */
export async function moveLegacy(name: string): Promise<ProjectFile> {
  const runs = legacyRuns()
  const pdfs: Array<readonly [string, ArrayBuffer]> = []
  for (const run of runs) {
    const data = await legacyPdf(run.id)
    if (data) pdfs.push([run.id, data])
  }
  const file = await storeProject(newMeta({ name, description: "Raporty przeniesione z poprzedniej wersji programu.", authors: [] }), runs, pdfs)
  localStorage.setItem(LEGACY_DONE, new Date().toISOString())
  return file
}

export function dismissLegacy() {
  try { localStorage.setItem(LEGACY_DONE, "pominięto") } catch { /* brak pamięci — baner wróci */ }
}
