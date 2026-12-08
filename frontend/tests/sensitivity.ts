import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { analyze } from "../src/domain/assessment/analysis"
import { compare } from "../src/domain/comparison/compare"
import { sensitivity } from "../src/domain/sensitivity/sensitivity"
import { itemsToLines, parseReport } from "../src/domain/report/parser"
import { reviewScenario } from "../src/domain/comparison/scenarioReview"
import type { Run } from "../src/domain/types"

// Zbuduj za pomocą rolldown jak skrypt check-report i podaj ścieżkę do 20.11-JK.pdf.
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
assert.equal(analyze(base).status, "passed")
let count = 0
function ok(name: string, fn: () => void) { fn(); count++; console.log("✓", name) }
function variant(fn: (run: Run) => void = () => {}, a = base) {
  const r = structuredClone(a); r.id = crypto.randomUUID(); fn(r); return r
}
const phip = variant(r => { r.soils[0].phi! += 2 })
const phim = variant(r => { r.soils[0].phi! -= 2 })
ok("Trzy przebiegi φ, poprawny krok oraz rzeczywisty zerowy efekt", () => {
  const res = sensitivity(base, [base, phip, phim])
  const rank = res.ranking.find(p => p.param === "phi")!
  assert.equal(rank.available, 2); assert.equal(rank.maxAbs, 0)
  assert.equal(res.ranking.find(p => p.param === "q")!.maxAbs, null)
})
ok("Mieszana zmiana φ i geometrii pozostaje poza rankingiem", () => {
  const r = variant(x => x.geometry.baseWidth!++, phip)
  assert.equal(reviewScenario(base, r).state, "mixed")
  assert.ok(sensitivity(base, [r]).cells.every(c => c.delta == null))
})
ok("Rzeczywisty krok −0,5° nie udaje −2°", () => assert.equal(reviewScenario(base, variant(r => { r.soils[0].phi! -= .5 })).state, "step"))
ok("Mieszana zmiana materiału i φ", () => assert.equal(reviewScenario(base, variant(r => { r.materials[1].value = "C30/37" }, phip)).state, "mixed"))
ok("Brak odczytu wody nie oznacza obniżenia zwierciadła", () => {
  const r = variant(r => { r.waterDepth = null; r.waterText = "" })
  assert.equal(reviewScenario(base,r).state,"unknown")
})
ok("Znaki wody względem głębokości i tekst rzeczywistego raportu", () => {
  for (const [z, role] of [[1,"water+"], [3,"water-"]] as const) {
    const r = variant(r => { r.waterDepth = z; r.waterText = r.waterText.replace("2,00", z + ",00") })
    assert.equal(reviewScenario(base,r).role, role)
  }
})
ok("Obciążenia rozpoznawane według nazwy i położenia, bez zależności od kolejności", () => {
  const a = variant(r => r.surcharges.push({ ...r.surcharges[0], name: "Plac", value: 20 }))
  assert.equal(reviewScenario(a,variant(r => {r.surcharges.reverse()},a)).state,"same")
  const second = variant(r => {r.surcharges[1].value = 24; r.surcharges.reverse()},a)
  assert.equal(reviewScenario(a,second).role,"q+")
  assert.ok(reviewScenario(a,second).targetLabel?.includes("Plac"))
  const first = variant(r => {r.surcharges[0].value = 8},a)
  const ambiguous = sensitivity(a,[first,second])
  assert.equal(ambiguous.targets.find(t => t.param === "q")?.values.length,2)
  assert.equal(ambiguous.ranking.find(p => p.param === "q")?.available,0)
})
ok("Duplikat wymaga wyboru ID i daje ten sam wynik niezależnie od kolejności", () => {
  const again = variant(() => {}, phip)
  for (const runs of [[phip,again],[again,phip]]) {
    assert.equal(sensitivity(base,runs).ranking.find(p => p.param === "phi")!.available,0)
    assert.equal(sensitivity(base,runs,{runs:{"phi+":again.id}}).cells.find(c => c.param === "phi" && c.side === "plus")?.runId,again.id)
  }
})
ok("Brak lub konflikt wyników nie jest zerem", () => {
  for (const r of [variant(x => {x.conditions.przesuw.utilization=null},phip),variant(x => {x.conditions.przesuw.geo5Verdict=false},phip)]) {
    assert.equal(sensitivity(base,[r]).ranking.find(p => p.param === "phi")?.maxAbs,null)
  }
})
ok("Inny projekt pozostaje poza analizą", () => assert.equal(reviewScenario(base,variant(r => {r.meta.task="Inny projekt"},phip)).state,"other"))
ok("Niezmienione merytorycznie nazwisko i data sporządzenia nie blokują serii", () => {
  const r=variant(x => {x.meta.author="Inny autor"; x.meta.date="30.11.2026"},phip)
  assert.equal(reviewScenario(base,r).role,"phi+")
})
ok("Różne przekroje lub kombinacje nie dają porównywalnych maksimów", () => {
  const r=variant(x => {x.conditions.trzon.cases[0].label += " inny przekrój"}, phip)
  assert.equal(reviewScenario(base,r).state,"unknown")
  assert.equal(sensitivity(base,[r]).ranking.find(p => p.param === "phi")?.maxAbs,null)
})
ok("Pole puste w obu odczytach nie potwierdza zgodności modelu", () => {
  const a=variant(x=>{x.soils[1].gamma=null})
  const b=variant(x=>{x.soils[0].phi! += 2},a)
  assert.equal(reviewScenario(a,b).state,"unknown")
})
ok("Dopasowanie przypadków jest niezależne od numeru strony i kolejności", () => {
  const b = variant(r => {
    r.conditions.przesuw.cases.reverse()
    for (const item of r.conditions.przesuw.cases) item.source!.page += 4
  }, phip)
  const row = compare(base,b).rows.find(r => r.key === "przesuw")!
  assert.equal(row.scope.common.length,2)
  assert.equal(row.pdfDelta,0)
  assert.equal(reviewScenario(base,b).role,"phi+")
})
ok("Powtórzone etykiety i różne zestawy kombinacji nie tworzą fałszywej pary", () => {
  const b = variant(r => {
    r.conditions.przesuw.cases.push(structuredClone(r.conditions.przesuw.cases[0]))
    r.conditions.trzon.cases[0].combinations = ["Kombinacja 7"]
  }, phip)
  const cmp = compare(base,b)
  assert.equal(cmp.better,"none")
  assert.equal(cmp.rows.find(r => r.key === "przesuw")!.scope.common.length,1)
  assert.equal(cmp.rows.find(r => r.key === "trzon")!.pdfDelta,null)
  assert.equal(cmp.rows.find(r => r.key === "obrot")!.pdfDelta,0)
  assert.equal(reviewScenario(base,b).state,"unknown")
})
ok("Korekta po obu stronach pary nie wpływa na kwalifikację pozostałych komórek", () => {
  for (const correctBase of [false,true]) {
    const a = variant(), b = variant(() => {},phip)
    const c = (correctBase ? a : b).conditions.przesuw
    c.correction = {original:c.utilization, value:120, author:"QA", at:"2026-11-30", reason:"Próba"}
    c.manual = true
    c.utilization = 120
    const res = sensitivity(a,[b])
    const cell = res.cells.find(v => v.param==="phi" && v.side==="plus" && v.key==="przesuw")!
    assert.equal(cell.delta,null)
    assert.equal(cell.pdfDelta,0)
    assert.match(cell.exclusion!,/korekta/)
    assert.equal(res.ranking.find(p=>p.param==="phi")!.included,4)
    assert.equal(compare(a,b).better,"none")
  }
})
ok("Podejrzane zero z dawnego zapisu wymaga ponownej kontroli danych wejściowych", () => {
  const legacy = variant(r => {
    const load = r.surcharges[0]
    delete load.source
    load.value = 0; load.x = null; load.length = null
  })
  const review = reviewScenario(legacy,phip)
  assert.equal(review.state,"unknown")
  assert.match(review.reason,/Parking.*q/)
  assert.equal(compare(legacy,phip).better,"none")
})
console.log("Przeszły wszystkie próby:",count)
