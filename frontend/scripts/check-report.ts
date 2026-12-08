/**
 * Test parsera (T2/T3): odczytuje raport GEO5 w Node i wypisuje wyniki analizy.
 * Uruchomienie: npm run check-report -- ścieżka/do/raportu.pdf
 */
import { readFileSync } from "node:fs"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { analyze, evaluateRules, optimizationPlan } from "../src/domain/assessment/analysis"
import { itemsToLines, parseReport, type TextItemLite } from "../src/domain/report/parser"
import { findFigures } from "../src/domain/report/figures"

const file = process.argv[2]
if (!file) { console.error("Podaj ścieżkę do PDF"); process.exit(1) }
const doc = await getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 }).promise
const pages: TextItemLite[][] = []
const opsList: Array<{ fnArray: number[]; argsArray: unknown[][] }> = []
for (let p = 1; p <= doc.numPages; p++) {
  const pg = await doc.getPage(p)
  opsList.push((await pg.getOperatorList()) as unknown as { fnArray: number[]; argsArray: unknown[][] })
  const tc = await pg.getTextContent()
  pages.push(tc.items.filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => "str" in i).map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height })))
}
const run = parseReport(itemsToLines(pages), file.split("/").pop()!, doc.numPages)
run.figures = findFigures(pages.map((items, i) => ({ items, ops: opsList[i] })))
console.log("RYSUNKI", JSON.stringify(run.figures))
const a = analyze(run)
console.log("META", run.meta)
console.log("GEOMETRIA", { ...run.geometry, points: run.geometry.points.length })
console.log("GRUNTY", run.soils)
console.log("PROFIL", run.profile, "WODA", run.waterDepth, run.waterText)
console.log("NAZIOM", run.surcharges, "PRZED", run.frontSoil)
console.log("USTAWIENIA", run.settings)
console.log("WSPÓŁCZYNNIKI", run.partialFactors.length, "MATERIAŁY", run.materials)
console.log("SIŁY", run.forces.map(f => `${f.title} / ${f.combo}: ${f.rows.length}`))
console.log("NOŚNOŚĆ", run.bearing)
console.log("TRZON", run.stem)
console.log("STATECZNOŚĆ", run.stability)
for (const c of Object.values(run.conditions)) console.log("WARUNEK", c.key, c.utilization, c.decisive, c.geo5Verdict, c.cases.map(x => `${x.label}=${x.utilization.toFixed(2)} p.${x.source?.page}`))
console.log("ISSUES", run.issues)
console.log("RANKING", a.ranking.map(r => `${r.rank}. ${r.name} ${r.u} (${r.status}, zapas ${r.reserve}, ${r.deviationText})`))
console.log("ROZRZUT", a.spread, "SPEŁNIA", a.satisfied)
console.log("REGUŁY AKTYWNE", evaluateRules(run, a).filter(r => r.active).map(r => r.id).join(" "))
const plan = optimizationPlan(run, a)
console.log("PLAN", plan.headline)
for (const d of plan.diagnosis) console.log("  -", d.label + ":", d.value)
plan.steps.forEach((st, i) => console.log(`KROK ${i + 1}: ${st.title}${st.when ? ` (${st.when})` : ""}\n  ${st.action}\n  dlaczego: ${st.why}\n  efekt: ${st.effects.map(e => `${e.name} ${e.dir > 0 ? "↑" : e.dir < 0 ? "↓" : "–"}${e.risk ? "!" : ""}`).join(", ")} [${st.rules.join(" ")}]`))
