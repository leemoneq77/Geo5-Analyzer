import { backend, type ProjectFile } from "@/platform"
import { closeProject, getState, openProject, toast } from "@/state/store"
import type { ProjectValues } from "./ProjectDialog"

const message = (error: unknown) => error instanceof Error ? error.message : String(error)

/** Otwiera projekt (zamykając bieżący). Błąd pokazuje jako komunikat i zwraca `false`. */
export async function openProjectRef(ref: string): Promise<boolean> {
  try {
    if (getState().projectRef === ref) return true
    const file = await backend().open(ref)
    if (getState().project) await closeProject()
    openProject(file)
    return true
  } catch (error) {
    toast("Nie udało się otworzyć projektu", { text: message(error), tone: "error", duration: 9000 })
    return false
  }
}

/** Tworzy projekt; błąd zostaje w oknie dialogowym (rzuca dalej). */
export async function createProject(values: ProjectValues) {
  const file = await backend().create(values)
  if (getState().project) await closeProject()
  openProject(file)
  toast("Utworzono projekt", { text: "Wczytaj pierwszy raport PDF z GEO5, aby zacząć ocenę.", tone: "success" })
}

/** Okno wyboru pliku .g5a (aplikacja) albo import pliku .g5a (przeglądarka). */
export async function pickProject(): Promise<ProjectFile | null> {
  try {
    const file = await backend().pick()
    if (!file) return null
    if (getState().project) await closeProject()
    openProject(file)
    return file
  } catch (error) {
    toast("Nie udało się otworzyć projektu", { text: message(error), tone: "error", duration: 9000 })
    return null
  }
}
