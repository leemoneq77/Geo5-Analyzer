import { analyze, pct } from "../domain/assessment/analysis"
import { detectScenario } from "../domain/comparison/scenarioReview"
import { readReport } from "../domain/report/pdf"
import { refreshedPdfCondition } from "../domain/comparison/caseComparison"
import { deletePdf, loadPdf, savePdf } from "./pdfstore"
import { addRuns, getState, hasStoredRun, toast, updateRun } from "./store"
import { CONDITION_KEYS, type Run } from "../domain/types"

type RefreshResult = { ok: true; run: Run } | { ok: false; message: string }
const pendingRefreshes = new Map<string, Promise<RefreshResult>>()

export function refreshReport(run: Run): Promise<RefreshResult> {
  const pending = pendingRefreshes.get(run.id)
  if (pending) return pending
  const refresh = rereadSavedPdf(run).finally(() => pendingRefreshes.delete(run.id))
  pendingRefreshes.set(run.id, refresh)
  return refresh
}

async function rereadSavedPdf(run: Run): Promise<RefreshResult> {
  try {
    const bytes = await loadPdf(run.id)
    if (!bytes) return { ok: false, message: `Brak pliku „${run.fileName}” w pamięci tej przeglądarki. W zakładce Raporty możesz ponownie wczytać oryginalny PDF.` }
    const {run: fresh} = await readReport(new File([bytes],run.fileName,{type:"application/pdf"}))
    if (!fresh.issues.some(issue => issue.field === "reportModules")) {
      for (const key of CONDITION_KEYS) {
        fresh.conditions[key] = refreshedPdfCondition(run.conditions[key],fresh.conditions[key])
      }
    }
    const updated = { ...fresh, id:run.id, importedAt:run.importedAt, meta:run.meta, notes:run.notes,
      scenario:run.scenario, parentId:run.parentId, trialPlan:run.trialPlan, testedPlan:run.testedPlan }
    if (!updateRun(run.id, updated, run))
      return { ok: false, message: "Nie zapisano nowego odczytu. Możesz ponowić odczyt dla bieżącej wersji wariantu." }
    return { ok: true, run: updated }
  } catch {
    return { ok: false, message: `Nie udało się odczytać zapisanego pliku „${run.fileName}”. Otwórz oryginał w podglądzie PDF lub wczytaj go ponownie w zakładce Raporty.` }
  }
}

/**
 * Wczytuje jeden lub wiele raportów naraz (M3B, warstwa F: ≥ 3 przebiegi jednocześnie).
 * `chainAfter` dołącza raporty jako kolejne iteracje: pierwszy po wskazanym raporcie,
 * każdy następny po poprzednim (kolejność według nazw plików).
 */
export async function importFiles(files: File[] | FileList, opts: { parentId?: string; chainAfter?: string } = {}) {
  const list = Array.from(files).filter(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf")
  if (opts.chainAfter) list.sort((a, b) => a.name.localeCompare(b.name, "pl", { numeric: true }))
  if (!list.length) { toast("Nieobsługiwany plik", { text: "Wybierz raport PDF wygenerowany przez GEO5.", tone: "error" }); return [] }
  const ok: Run[] = []
  const savedPdfs: string[] = []
  for (const file of list) {
    try {
      const { run, data } = await readReport(file)
      const unsupported = run.issues.find(issue => issue.field === "reportModules")
      if (unsupported) {
        toast(`Nie wczytano ${file.name}`, { text: unsupported.message, tone: "error", duration: 15000 })
        continue
      }
      if (!run.meta.variant) run.meta.variant = file.name.replace(/\.pdf$/i, "")
      if (opts.parentId) run.parentId = opts.parentId
      if (opts.chainAfter) run.parentId = ok.at(-1)?.id ?? opts.chainAfter
      if (await savePdf(run.id, data)) savedPdfs.push(run.id)
      else run.issues.push({ level: "warning", field: "sourcePdf", message: "Nie zapisano źródłowego PDF. Podgląd stron jest niedostępny. Zaimportuj raport ponownie po zwolnieniu miejsca." })
      ok.push(run)
    } catch (err) {
      toast(`Nie udało się odczytać ${file.name}`, { text: err instanceof Error ? err.message : String(err), tone: "error", duration: 7000 })
    }
  }
  if (!ok.length) return []
  // Dla paczki raportów użytkownik wybiera bazę po imporcie.
  const nominal = getState().runs.find(r => r.id === getState().nominalId) ?? (!getState().runs.length && ok.length === 1 ? ok[0] : null)
  if (nominal) for (const r of ok) r.scenario = r.id === nominal.id ? "nominal" : detectScenario(r, nominal)
  if (!addRuns(ok.reverse())) {
    // Zapis paczki mógł zakończyć się po kilku wariantach. Zostaw ich źródła.
    for (const id of savedPdfs) {
      try { if (!hasStoredRun(id)) await deletePdf(id) }
      catch { /* Przy niedostępnej pamięci nie można ustalić, które raporty zachować. */ }
    }
    return []
  }
  for (const r of ok) {
    const a = analyze(r)
    const errors = r.issues.filter(i => i.level !== "info").length
    const review = errors > 0 || !a.complete || a.status === "conflict" || a.status === "incomplete"
    toast(review ? `Wczytano z uwagami: ${r.fileName}` : `Wczytano ${r.fileName}`, {
      text: review ? "Sprawdź uwagi w kroku „Dane z raportu”." : `Warunek ograniczający: ${a.limiting.map(x => `${x.name} ${pct(x.u, 2)}`).join(", ")}`,
      tone: review ? "info" : "success",
    })
  }
  return ok
}
