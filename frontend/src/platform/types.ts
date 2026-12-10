import type { ConditionKey, Run } from "@/domain/types"
import type { AssessmentStatus } from "@/domain/assessment/analysis"

/** Skrót stanu projektu do karty na ekranie głównym (bez otwierania pliku). */
export interface ProjectSummary {
  runs: number
  /** Ostatnio wczytany wariant: nazwa, ocena i wykorzystanie pięciu warunków. */
  latest: { name: string; status: AssessmentStatus; u: Partial<Record<ConditionKey, number>> } | null
}

export interface ProjectMeta {
  id: string
  name: string
  description: string
  authors: string[]
  createdAt: string
  updatedAt: string
  summary: ProjectSummary
}

/** Otwarty projekt. `ref` to ścieżka pliku (aplikacja) albo identyfikator (przeglądarka). */
export interface ProjectFile {
  ref: string
  meta: ProjectMeta
  runs: Run[]
}

export interface RecentProject {
  ref: string
  meta: ProjectMeta
  openedAt: number
  pinned: boolean
  /** Plik projektu został przeniesiony albo usunięty. */
  missing: boolean
}

export interface NewProject {
  name: string
  description: string
  authors: string[]
  /** Folder projektu (tylko aplikacja). */
  folder?: string
}

export type Platform = "macos" | "windows" | "linux" | "web"

export interface ProjectBackend {
  kind: "desktop" | "browser"
  recent(): Promise<RecentProject[]>
  create(input: NewProject): Promise<ProjectFile>
  open(ref: string): Promise<ProjectFile>
  /** Aplikacja: okno wyboru pliku .g5a. Przeglądarka: import pliku .g5a jako nowego projektu. */
  pick(): Promise<ProjectFile | null>
  save(ref: string, meta: ProjectMeta, runs: Run[]): Promise<void>
  /** Nowa nazwa, opis lub autorzy — bez otwierania projektu. */
  setMeta(ref: string, meta: ProjectMeta): Promise<void>
  putPdf(ref: string, id: string, data: ArrayBuffer): Promise<void>
  getPdf(ref: string, id: string): Promise<ArrayBuffer | null>
  /** Bez `id` usuwa wszystkie raporty PDF projektu. */
  deletePdf(ref: string, id?: string): Promise<void>
  /** Aplikacja: usuwa z listy (plik zostaje). Przeglądarka: usuwa projekt. */
  forget(ref: string): Promise<void>
  pin(ref: string, pinned: boolean): Promise<void>
  /** Pokazuje plik projektu w Finderze / Eksploratorze. */
  reveal?(ref: string): Promise<void>
  /** Pobiera kopię projektu jako plik .g5a (przeglądarka). */
  exportFile?(ref: string): Promise<void>
  defaultFolder?(): Promise<string>
  pickFolder?(current?: string): Promise<string | null>
  /** Pełna ścieżka pliku projektu w folderze. */
  pathFor?(folder: string, name: string): string
  exists?(path: string): Promise<boolean>
}
