/**
 * Oryginalne raporty PDF otwartego projektu — do podglądu strony źródłowej liczby (M3B).
 * Aplikacja: wewnątrz pliku `.g5a`. Przeglądarka: IndexedDB (src/platform/browser.ts).
 */
import { backend } from "../platform"
import { getState } from "./store"

const ref = () => getState().projectRef

export async function savePdf(id: string, data: ArrayBuffer) {
  const project = ref()
  if (!project) return false
  try {
    await backend().putPdf(project, id, data)
    return true
  } catch {
    return false
  }
}

export async function loadPdf(id: string): Promise<ArrayBuffer | null> {
  const project = ref()
  if (!project) return null
  try {
    return await backend().getPdf(project, id)
  } catch {
    return null
  }
}

export async function deletePdf(id: string) {
  const project = ref()
  if (project) await backend().deletePdf(project, id).catch(() => undefined)
}

export async function clearPdfs() {
  const project = ref()
  if (project) await backend().deletePdf(project).catch(() => undefined)
}
