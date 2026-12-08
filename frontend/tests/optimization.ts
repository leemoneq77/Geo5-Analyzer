import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { analyze } from "../src/domain/assessment/analysis"
import { walkthrough } from "../src/domain/assessment/walkthrough"
import { bandDistance, conditionDelta, compareIterations, inputChange, iterationChain, iterationMetrics, progress } from "../src/domain/iterations/progress"
import { goalOf, strategy } from "../src/domain/optimization/strategy"
import { emptyRun, itemsToLines, parseReport } from "../src/domain/report/parser"
import { CONDITION_KEYS, type Run } from "../src/domain/types"

// Uruchomienie: npm run test:optimization -- ../przyklady/20.11-JK.pdf
const file = process.argv[2]
if (!file) throw new Error("Podaj ścieżkę do referencyjnego raportu 20.11-JK.pdf.")
const loadTask = getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 })
const doc = await loadTask.promise
const pages = []
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i)
  const items = await page.getTextContent()
  pages.push(items.items.flatMap(it => "str" in it ? [{ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height }] : []))
}
const base = parseReport(itemsToLines(pages), "20.11-JK.pdf", doc.numPages)
await loadTask.destroy()

let count = 0
function ok(name: string, fn: () => void) { fn(); count++; console.log("✓", name) }
let seq = 0
function next(from: Run, change: (r: Run) => void, values: number[]) {
  const r = structuredClone(from)
  r.id = "it" + ++seq
  r.parentId = from.id
  r.importedAt = new Date(Date.UTC(2026, 11, 1, 12, seq)).toISOString()
  change(r)
  CONDITION_KEYS.forEach((k, i) => {
    r.conditions[k].utilization = values[i]
    r.conditions[k].cases = r.conditions[k].cases.map(c => c.label === r.conditions[k].decisive ? { ...c, utilization: values[i], acting: undefined, resisting: undefined } : { ...c, utilization: Math.min(c.utilization, values[i]) })
  })
  return r
}

ok("Odległość od zakresu 75–95%", () => {
  assert.equal(bandDistance(47.5), 27.5)
  assert.equal(bandDistance(80), 0)
  assert.equal(bandDistance(97), 2)
})

ok("Krok po kroku: obliczenie z liczb decydującego przypadku", () => {
  const a = analyze(base)
  const w = walkthrough(base, "przesuw", a)
  assert.equal(w.status, "ok")
  assert.equal(w.decisive?.label, "Analiza 1 · Kombinacja 2")
  assert.match(w.computation!, /H_act \/ H_res = 71,47 \/ 76,44 kN\/m = 93,5 %/)
  assert.equal(w.verdictAgrees, true)
  assert.equal(walkthrough(base, "obrot", a).band, "strong")
})

ok("Cele warunków dla raportu referencyjnego", () => {
  const a = analyze(base)
  const goals = Object.fromEntries(a.rows.map(r => [r.key, goalOf(r.key, r.u, r.band).goal]))
  assert.deepEqual(goals, { obrot: "raise", przesuw: "keep", nosnosc: "keep", trzon: "keep", statecznosc: "raise" })
  assert.equal(goalOf("przesuw", 101, "fail").goal, "fix")
  assert.equal(goalOf("przesuw", 96, "near").goal, "lower")
})

ok("Strategia: wykorzystanie rezerwy obrotu bez przekroczenia przesuwu", () => {
  const s = strategy(base)
  assert.equal(s.status, "optimize")
  const ids = s.moves.map(m => m.id)
  // Skrócenie palca podnosi obrót i stateczność, a nośność ma jeszcze 5,9 p.p. do 95%.
  assert.equal(ids[0], "Szerokość palca:decrease")
  const heel = s.moves.find(m => m.id === "Szerokość pięty:decrease")!
  assert.ok(heel, "skrócenie pięty jest wśród propozycji")
  assert.ok(heel.risks.some(r => r.key === "przesuw" && r.level === "risk"))
  // Przesuw 93,5% blokuje krótszą piętę — najpierw ząb.
  assert.equal(heel.enabler?.id, "Odsadzka pionowa (ząb):increase")
  // Pocienienie trzonu (86,4%) więcej ryzykuje, niż daje.
  assert.ok(!ids.includes("Grubość trzonu:decrease"))
  assert.ok(s.rejected.some(m => m.id === "Grubość trzonu:decrease"))
  assert.ok(!ids.some(id => id.endsWith(":increase") && id.startsWith("Szerokość")))
})

ok("Strategia: przekroczenie ma pierwszeństwo", () => {
  const r = structuredClone(base)
  r.conditions.przesuw.utilization = 109.7
  r.conditions.przesuw.cases = r.conditions.przesuw.cases.map(c => c.label === r.conditions.przesuw.decisive ? { ...c, utilization: 109.7, satisfied: false, acting: undefined, resisting: undefined } : c)
  r.conditions.przesuw.geo5Verdict = false
  const s = strategy(r)
  assert.equal(s.status, "fix")
  assert.equal(s.moves[0].serves, "fix")
  assert.ok(s.moves[0].helps.includes("przesuw"))
})

ok("Strategia: brak pełnych danych", () => {
  const r = emptyRun("x", "manual")
  r.conditions.obrot.utilization = 50
  assert.equal(strategy(r).status, "incomplete")
})

ok("Ocena zmiany warunku względem celu", () => {
  assert.equal(conditionDelta("obrot", 47.6, 55).trend, "better")
  assert.equal(conditionDelta("przesuw", 93.5, 97).trend, "worse")
  assert.equal(conditionDelta("przesuw", 93.5, 101).note, "przekroczenie 100%")
  assert.equal(conditionDelta("przesuw", 109.7, 93.5).trend, "better")
  assert.equal(conditionDelta("nosnosc", 80, 85).trend, "same")
  assert.equal(conditionDelta("nosnosc", 80, null).trend, "unknown")
})

const it2 = next(base, r => { r.geometry.toe = 0.3; r.geometry.baseWidth = 2.4 }, [52.1, 93.9, 92.4, 86.4, 70.2])
const it3 = next(it2, r => { r.geometry.heel = 1.5; r.geometry.baseWidth = 2.2; r.geometry.tooth = { ...r.geometry.tooth!, depth: 0.6 } }, [58.4, 96.2, 93.1, 86.4, 72.5])
const it4 = next(it3, r => { r.geometry.heel = 1.4; r.geometry.baseWidth = 2.1 }, [61.9, 98.4, 93.8, 86.4, 73.9])
const runs = [it4, base, it3, it2]

ok("Ścieżka iteracji od bazy do ostatniego raportu", () => {
  assert.deepEqual(iterationChain(runs, it3.id).map(r => r.id), [base.id, it2.id, it3.id, it4.id])
  assert.deepEqual(iterationChain(runs, base.id).map(r => r.id), [base.id, it2.id, it3.id, it4.id])
})

ok("Wykrycie zmiany jednego parametru", () => {
  const one = inputChange(base, it2)
  assert.deepEqual(one.tracked, ["toe"])
  assert.equal(one.single?.param.id, "toe")
  const two = inputChange(it2, it3)
  assert.deepEqual(two.tracked.sort(), ["heel", "tooth"])
  assert.equal(two.single, null)
})

ok("Postęp: najlepsza iteracja i obserwowany wpływ", () => {
  const p = progress(iterationChain(runs, base.id))
  assert.equal(p.iterations.length, 4)
  assert.equal(p.transitions[0].verdict, "better")
  assert.equal(p.transitions[0].deltas.find(d => d.key === "obrot")!.trend, "better")
  // Przesuw przekroczył 95% — ta zmiana pogorszyła ocenę mimo poprawy obrotu.
  assert.equal(p.transitions[1].deltas.find(d => d.key === "przesuw")!.trend, "worse")
  const m = p.iterations.map(i => i.deviation.toFixed(1))
  assert.deepEqual(m, ["33.4", "27.7", "20.3", "17.6"])
  assert.equal(p.best?.index, 4)
  assert.ok(compareIterations(p.iterations[1], p.iterations[0]) < 0)
  const obs = p.observations.toe!
  assert.equal(obs.fromIndex, 1)
  assert.ok(Math.abs(obs.slope.obrot! - (52.1 - base.conditions.obrot.utilization!) / (0.3 - 0.4)) < 1e-9)
  assert.equal(p.observations.heel?.fromIndex, 3)
})

ok("Szacunek z iteracji w strategii", () => {
  const p = progress(iterationChain(runs, base.id))
  const s = strategy(it2, analyze(it2), p.observations)
  const toe = s.moves.find(m => m.id === "Szerokość palca:decrease")!
  assert.ok(toe.estimate, "ruch ma szacunek z iteracji 1 → 2")
  assert.ok(toe.estimate!.limits.some(l => l.key === "nosnosc"))
  assert.match(toe.estimate!.suggestion!, /nośność/i)
})

ok("Miary iteracji ignorują niepełne raporty w rankingu", () => {
  const r = emptyRun("niepełny", "manual")
  r.conditions.obrot.utilization = 80
  const m = iterationMetrics(r, 1)
  assert.equal(m.comparable, false)
  assert.ok(compareIterations(iterationMetrics(base, 2), m) < 0)
})

console.log(`Optymalizacja i iteracje: ${count} prób zakończonych powodzeniem.`)
