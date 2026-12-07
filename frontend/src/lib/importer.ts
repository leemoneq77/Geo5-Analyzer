import { analyze, detectScenario } from "./analysis"
import { readReport } from "./pdf"
import { savePdf } from "./pdfstore"
import { addRuns, getState, toast } from "./store"
import type { Run } from "./types"

/** Wczytuje jeden lub wiele raportów naraz (M3B, warstwa F: ≥ 3 przebiegi jednocześnie). */
export async function importFiles(files: File[] | FileList, opts: { parentId?: string } = {}) {
  const list = Array.from(files).filter(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf")
  if (!list.length) { toast("Nieobsługiwany plik", { text: "Wybierz raport PDF wygenerowany przez GEO5.", tone: "error" }); return [] }
  const ok: Run[] = []
  for (const file of list) {
    try {
      const { run, data } = await readReport(file)
      if (!run.meta.variant) run.meta.variant = file.name.replace(/\.pdf$/i, "")
      if (opts.parentId) run.parentId = opts.parentId
      await savePdf(run.id, data)
      ok.push(run)
    } catch (err) {
      toast(`Nie udało się odczytać ${file.name}`, { text: err instanceof Error ? err.message : String(err), tone: "error", duration: 7000 })
    }
  }
  if (!ok.length) return []
  // Pierwszy wczytany przebieg w pustej bibliotece staje się nominalnym.
  const nominal = getState().runs.find(r => r.id === getState().nominalId) ?? (getState().runs.length ? null : ok[ok.length - 1])
  if (nominal) for (const r of ok) r.scenario = r.id === nominal.id ? "nominal" : detectScenario(r, nominal)
  addRuns(ok.reverse())
  for (const r of ok) {
    const a = analyze(r)
    const errors = r.issues.filter(i => i.level === "error").length
    toast(errors ? `Wczytano z uwagami: ${r.fileName}` : `Wczytano ${r.fileName}`, {
      text: errors ? `${errors} pól wymaga uzupełnienia (M4).` : `Warunek ograniczający: ${a.limiting.map(x => `${x.name} ${x.u} %`).join(", ")}`,
      tone: errors ? "info" : "success",
    })
  }
  return ok
}
