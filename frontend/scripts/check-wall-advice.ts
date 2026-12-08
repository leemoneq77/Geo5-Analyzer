import assert from "node:assert/strict"
import { emptyRun, parseReport, REVIEW_VERSION } from "../src/domain/report/parser"
import type { CheckCase, ConditionKey, Run } from "../src/domain/types"
import { wallAdvice } from "../src/domain/optimization/wallAdvice"

const source = { page: 4, text: "Przypadek sprawdzony w PDF" }
const label = "Analiza 1 · Kombinacja 2"
function failure(key: ConditionKey, entry: Partial<CheckCase> = {}): Run {
  const run = emptyRun("wariant.pdf", "pdf")
  run.reviewVersion = REVIEW_VERSION
  Object.assign(run.conditions[key], {
    utilization: 120, geo5Verdict: false, decisive: label,
    cases: [{ label, source, acting: 120, resisting: 100, utilization: 120, unit: "kN/m", ...entry }],
  })
  return run
}

const sliding = failure("przesuw")
sliding.geometry.heel = 1.7
sliding.forces.push({ title: "Analiza 1", combo: "Kombinacja 2", page: 4, rows: [
  { name: "Parcie czynne", fhor: -65, zhor: 0, fvert: 0, xvert: 0 },
  { name: "Parcie wody", fhor: -22, zhor: 0, fvert: 0, xvert: 0 },
  { name: "Parking", fhor: -10, zhor: 0, fvert: 0, xvert: 0 },
] })
sliding.surcharges.push({ name: "Parking", x: 2, length: 5, source, depth: "", value: 15, action: "zmienne" })
const slip = () => wallAdvice(sliding, "przesuw")!
assert.match(slip().basis, /Siła przesuwająca ścianę wynosi 120,00 kN\/m/)
assert.equal(slip().finding, "Za mały opór na przesuw")
assert.match(slip().detail, /Brakuje 20,00 kN\/m oporu/)
assert.doesNotMatch(wallAdvice(failure("przesuw", { resisting: undefined }), "przesuw")!.detail, /Brakuje/)
assert.match(slip().options[0].text, /1,70 m/)
assert.equal(slip().options[0].screenField, "heel")
assert.match(slip().options[0].path, /Geometria ściany.*v₂/)
assert.match(slip().options.find(o => o.screenField === "tooth")!.text, /x₁.*od góry płyty.*x₂.*szerokość.*x₃/s)
const tooth = slip().options.find(o => o.screenField === "tooth")!
assert.equal(tooth.path, "Tryby → Geometria → Geometria ściany → x₁, x₂, x₃")
assert.match(slip().options.find(o => o.screenField === "foundationType")!.path, /Fundament → Typ fundamentu/)
assert.match(slip().basis, /Kombinacja 2/)
const phasedSlip = failure("przesuw", { label: "Faza 2 · Analiza 1 · Kombinacja 2" })
phasedSlip.failedDimensioningRows = [
  { scope: "Faza 2 · Wymiarowanie 1", row: "Sprawdzenie odsadzki tylnej - zbrojenie dolne", source: { ...source, page: 10 } },
  { scope: "Faza 2 · Wymiarowanie 1", row: "Sprawdzenie odsadzki tylnej - zbrojenie górne", source: { ...source, page: 11 } },
  { scope: "Faza 1 · Wymiarowanie 1", row: "Sprawdzenie odsadzki tylnej - zbrojenie dolne", source: { ...source, page: 8 } },
  { scope: "Faza 2 · Wymiarowanie 1", row: "Sprawdzenie odsadzki przedniej - zbrojenie dolne", source: { ...source, page: 9 } },
]
const heel = wallAdvice(phasedSlip, "przesuw")!.options[0]
assert.match(heel.text, /zbrojenie dolne \(str. 10\).*zbrojenie górne \(str. 11\)/)
assert.doesNotMatch(heel.text, /str. 8|str. 9/)
phasedSlip.conditions.przesuw.cases[0].label = "Analiza 1 · Kombinacja 2"
assert.doesNotMatch(wallAdvice(phasedSlip,"przesuw")!.options[0].text, /str. 10/)
assert.match(slip().options.find(o => o.screen === "woda")!.text, /22,00 kN\/m/)
sliding.waterDepth = 2
sliding.settings.push({ label: "Odsadzka fundamentu", value: "Odsadzkę uwzględniaj jako nachyloną podstawę fundamentu" })
assert.match(slip().options.find(o => o.screenField === "tooth")!.text, /nachyloną podstawę/)
assert.match(slip().options.find(o => o.screenField === "waterBehind")!.text, /h₁.*2,00 m.*h₂/)
const porePressure = structuredClone(sliding)
porePressure.waterText = "Poziom pełnego nasycenia za konstrukcją."
const poreAdvice = wallAdvice(porePressure, "przesuw")!.options.find(o => o.path.includes("Definiowanie ciśnienia porowego"))!
assert.match(poreAdvice.text, /Głębokość.*Parcie/)
assert.equal(poreAdvice.screenField, undefined)
assert.match(slip().options.find(o => o.screenField === "surchargeStart")!.text, /„Parking” \(x = 2,00 m\)/)
assert.ok(slip().options.some(o => o.screen === "obciazenie"))
sliding.surcharges[0].length = null
sliding.forces[0].rows[1].fhor = 22
assert.ok(slip().options.every(o => o.screen !== "obciazenie" && o.screen !== "woda"))
sliding.forces[0].rows[1].fhor = -22
sliding.forces.push(structuredClone(sliding.forces[0]))
assert.ok(slip().options.every(o => o.screen !== "woda"))
sliding.conditions.przesuw.geo5Verdict = true
assert.equal(wallAdvice(sliding, "przesuw"), null)

const overturn = failure("obrot", { unit: "kNm/m" })
assert.match(wallAdvice(overturn, "obrot")!.basis, /Moment obracający ścianę/)
const bearing = failure("nosnosc", { unit: "kPa" })
bearing.conditions.nosnosc.extraChecks = [{ label: "Sprawdzenie mimośrodu", scopeLabel: "Inna analiza", source, satisfied: false }]
assert.doesNotMatch(wallAdvice(bearing, "nosnosc")!.basis, /wypadkowa/)
assert.match(wallAdvice(bearing, "nosnosc")!.otherCases![0].basis, /Inna analiza\. Wypadkowa/)
Object.assign(bearing.conditions.nosnosc, { utilization: 80, cases: [{label, utilization: 80, source}] })
const eccentric = wallAdvice(bearing, "nosnosc")!
assert.match(eccentric.basis, /wypadkowa obciążeń/i)
assert.ok(eccentric.options.every(o => !o.title.includes("wzmocnić podłoże")))
assert.equal(eccentric.source?.page, 4)
bearing.conditions.nosnosc.extraChecks = []
bearing.conditions.nosnosc.utilization = null
bearing.conditions.nosnosc.incompleteCases = [{ label, missing:["Rd musi być dodatnie"], source }]
assert.equal(wallAdvice(bearing, "nosnosc")!.options[0].screen, "nosnosc")

const phase1 = "Faza 1 · Analiza 1"
const phase2 = "Faza 2 · Analiza 1"
const phase3 = "Faza 3 · Analiza 2"
const multi = failure("nosnosc", { label: phase1, unit: "kPa" })
multi.conditions.nosnosc.cases.push({ label: phase2, acting: 110, resisting: 100, unit: "kPa", utilization: 110, source: { ...source, page: 7 } })
multi.conditions.nosnosc.extraChecks = [
  { label: "Mimośród |e| = 0.5 · dopuszczalny 0.333", scopeLabel: phase2, satisfied: false, source: { ...source, page: 8 } },
  { label: "Sprawdzenie mimośrodu w GEO5", scopeLabel: phase2, satisfied: false, source: { ...source, page: 8 } },
  { label: "Sprawdzenie mimośrodu w GEO5", scopeLabel: phase3, satisfied: false, source: { ...source, page: 12 } },
]
const multiAdvice = wallAdvice(multi, "nosnosc")!
assert.match(multiAdvice.basis, /Faza 1.*120,00 kPa/)
assert.doesNotMatch(multiAdvice.basis, /mimośród|wypadkowa/i)
assert.equal(multiAdvice.otherCases?.length, 2)
assert.match(multiAdvice.otherCases![0].basis, /Faza 2.*110,00 kPa.*str\. 8.*0,333/)
assert.equal(multiAdvice.otherCases![0].source?.page, 7)
assert.match(multiAdvice.otherCases![1].basis, /Faza 3.*wypadkowa/i)
assert.doesNotMatch(multiAdvice.otherCases![1].basis, /kPa|120,00|110,00/)
assert.equal(multiAdvice.otherCases![1].source?.page, 12)
assert.ok(multiAdvice.otherCases![1].options.every(o => o.screen === "geometria"))

for (const field of ["Rd = 0,00 kPa", "Nośność gruntu pod fundamentem: R = 0,00 [kPa]"]) {
  const zero = parseReport([
    {page: 3, text: "Nośność gruntu"},
    {page: 3, text: "Max. naprężenie w poziomie posadowienia σ = 45 kPa"},
    {page: 4, text: field},
    {page: 4, text: "Wykorzystanie: 1000,0 %"},
    {page: 4, text: "Nośność gruntu NIE SPEŁNIA WYMAGANIA"},
  ], "zerowa-nośność.pdf", 4)
  assert.equal(zero.conditions.nosnosc.cases.length, 0)
  const advice = wallAdvice(zero, "nosnosc")!
  assert.equal(advice.source?.page, 4)
  assert.match(advice.basis, /0 kPa/)
  assert.deepEqual(advice.options.map(o => o.screen), ["nosnosc"])
  assert.equal(advice.options[0].screenField, "bearingValue")
  assert.match(advice.options[0].path, /Definiuj nośność podłoża gruntowego.*R$/)
}

const bearingWithDesignValue = parseReport([
  {page: 5, text: "Nośność gruntu"},
  {page: 6, text: "Nośność gruntu pod fundamentem R = 200,00 kPa"},
  {page: 6, text: "Max. naprężenie w poziomie posadowienia σ = 10000,00 kPa"},
  {page: 6, text: "Nośność obliczeniowa podłoża gruntowego Rd = 142,86 kPa"},
  {page: 6, text: "Nośność gruntu NIE SPEŁNIA WYMAGANIA"},
], "nosnosc-R-i-Rd.pdf", 6)
assert.equal(bearingWithDesignValue.conditions.nosnosc.cases[0]?.resisting, 142.86)
assert.equal(bearingWithDesignValue.conditions.nosnosc.incompleteCases?.length ?? 0, 0)

const multiSlip = failure("przesuw")
multiSlip.conditions.przesuw.cases.push({ label: "Analiza 2 · Kombinacja 1", utilization: 110, source: { ...source, page: 8 } })
multiSlip.forces.push({ title: "Analiza 2", combo: "Kombinacja 1", rows: sliding.forces[0].rows, page: 8 })
const multiSlipAdvice = wallAdvice(multiSlip, "przesuw")!
assert.ok(multiSlipAdvice.options.every(o => o.screen !== "woda"))
assert.ok(multiSlipAdvice.otherCases![0].options.some(o => o.screen === "woda"))
assert.match(multiSlipAdvice.otherCases![0].basis, /Analiza 2 · Kombinacja 1/)

const slope = failure("statecznosc", { unit: "kNm/m", actingLabel: "M_a" })
slope.terrain = "Teren za konstrukcją jest płaski."
assert.ok(wallAdvice(slope, "statecznosc")!.options.every(o => o.screen !== "teren"))
slope.terrain = "Teren za konstrukcją jest nachylony."
assert.equal(wallAdvice(slope, "statecznosc")!.options[0].screen, "teren")
assert.match(wallAdvice(slope, "statecznosc")!.options[0].text, /Kąt nachylenia.*1:s.*x₂.*z₁/)
const manual = emptyRun("Wariant ręczny", "manual")
manual.conditions.przesuw.utilization = 130
assert.ok(wallAdvice(manual, "przesuw")!.basis.includes("130,00 %"))
assert.equal(wallAdvice(manual, "nosnosc"), null)
assert.equal(wallAdvice(manual, "trzon"), null)
console.log("OK: mechanizmy geotechniczne, mimośród, kierunek sił, zakres i braki danych.")
