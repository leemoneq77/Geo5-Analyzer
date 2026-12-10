import { analyze } from "@/domain/assessment/analysis"
import { runName } from "@/domain/iterations/progress"
import type { Run } from "@/domain/types"
import type { NewProject, ProjectMeta, ProjectSummary } from "./types"

/** Format pliku `.g5a` — ten sam w aplikacji (Rust) i w przeglądarce (import / eksport). */
export const PROJECT_FORMAT = "geo5-analyzer-project"
export const PROJECT_VERSION = 1
export const PROJECT_EXTENSION = "g5a"

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`)

export function newMeta(input: NewProject): ProjectMeta {
  const now = new Date().toISOString()
  return {
    id: uid(), name: input.name.trim(), description: input.description.trim(), authors: cleanAuthors(input.authors),
    createdAt: now, updatedAt: now, summary: { runs: 0, latest: null },
  }
}

export function cleanAuthors(authors: string[]) {
  const seen = new Set<string>()
  return authors.map(a => a.trim().replace(/\s+/g, " ")).filter(a => a && !seen.has(a.toLowerCase()) && seen.add(a.toLowerCase()))
}

/** Stan ostatnio wczytanego wariantu — do karty projektu na ekranie głównym. */
export function summarize(runs: Run[]): ProjectSummary {
  const latest = [...runs].sort((a, b) => b.importedAt.localeCompare(a.importedAt))[0]
  if (!latest) return { runs: 0, latest: null }
  const a = analyze(latest)
  return { runs: runs.length, latest: { name: runName(latest), status: a.status, u: Object.fromEntries(a.rows.map(r => [r.key, r.u])) } }
}

/** Uzupełnia brakujące pola (np. projekt z innej wersji programu). */
export function normalizeMeta(raw: Partial<ProjectMeta> | null | undefined, fallbackName: string): ProjectMeta {
  const now = new Date().toISOString()
  return {
    id: typeof raw?.id === "string" && raw.id ? raw.id : uid(),
    name: typeof raw?.name === "string" && raw.name.trim() ? raw.name : fallbackName,
    description: typeof raw?.description === "string" ? raw.description : "",
    authors: Array.isArray(raw?.authors) ? cleanAuthors(raw.authors.filter((a): a is string => typeof a === "string")) : [],
    createdAt: typeof raw?.createdAt === "string" ? raw.createdAt : now,
    updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : now,
    summary: raw?.summary && typeof raw.summary.runs === "number" ? raw.summary : { runs: 0, latest: null },
  }
}

/** Nazwa pliku bez znaków niedozwolonych w Windows i macOS. */
export function fileNameOf(name: string) {
  const clean = name.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").replace(/\s+/g, " ").replace(/[. ]+$/, "").slice(0, 80)
  return clean || "Projekt"
}
