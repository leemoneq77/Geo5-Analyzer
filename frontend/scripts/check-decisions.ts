import assert from "node:assert/strict"
import { analyze, dataHints, evaluateRules, fmt, optimizationPlan } from "../src/domain/assessment/analysis"
import { compare } from "../src/domain/comparison/compare"
import { reserveReview } from "../src/domain/optimization/reserveReview"
import { emptyRun } from "../src/domain/report/parser"
import { hasFailedSectionForCase } from "../src/domain/report/dimensioning"
import { geo5Guide, geo5Verification } from "../src/domain/geo5/geo5Guide"
import { CONDITION_KEYS, type Run } from "../src/domain/types"

function manual(values: Array<number | null>, id = "A") {
  const run = emptyRun(id, "manual")
  run.id = id
  run.meta.task = "Sprawdzenie decyzji"
  CONDITION_KEYS.forEach((key, i) => { run.conditions[key].utilization = values[i] })
  return run
}
function copy(a: Run, id = "B") {
  return { ...structuredClone(a), id, parentId: a.id }
}

const threshold = manual([80, 100.04, 85, 85, 85])
assert.equal(analyze(threshold).status, "failed")
assert.equal(fmt(100.04), "100,04")
assert.equal(fmt(94.999), "94,999")
assert.equal(fmt(analyze(threshold).rows[1].reserve), "-0,04")
assert.equal(analyze(manual([100,95,75,60,0])).status, "passed")
assert.deepEqual(analyze(manual([95.01,95.04,75,75,60])).ranking.map(r => r.rank), [1,2,3,3,5])

const a = manual([110,50,60,70,80])
const b = manual([115,115,115,115,115], "B")
assert.equal(compare(a,b).better, "none")
assert.match(compare(a,b).verdict, /Przed zmianą: obrót\. Po zmianie: obrót, przesuw, nośność podłoża, wymiarowanie trzonu, stateczność ogólna/)
const passed = optimizationPlan(manual([47.6, 93.5, 89.1, 86.4, 69]))
assert.match(passed.headline, /spełnionych.*100%.*przesuw.*93,5/)
assert.deepEqual(passed.steps, [])
const eligibleTooth = manual([80, 95, 80, 80, 80])
assert.equal(optimizationPlan(eligibleTooth).steps[0].kind, "protect")
assert.match(geo5Guide(optimizationPlan(eligibleTooth).steps[0])[0].text, /ikonę.*zębem[\s\S]*x₁[\s\S]*x₂[\s\S]*x₃/)
eligibleTooth.geometry.tooth = { depth: .3, width: .5, x: 1.5 }
assert.match(geo5Guide(optimizationPlan(eligibleTooth).steps[0])[0].text, /0,30 m.*zwiększ x₁/)
const highSliding = manual([31.86, 93.53, 41.02, 72.71, 73.5])
const reservesOf = (run: Run) => reserveReview(run, analyze(run))
assert.deepEqual(reservesOf(highSliding).reserves.map(row => row.key), ["obrot", "nosnosc", "trzon", "statecznosc"])
assert.equal(reservesOf(highSliding).geometryContext, undefined)
const geometryTrial = copy(highSliding)
Object.assign(geometryTrial.geometry, { toe: .6, heel: 2.2, baseWidth: 3.2 })
const highSlidingReview = reservesOf(geometryTrial)
assert.ok(highSlidingReview.geometryContext)
assert.deepEqual(highSlidingReview.trials.map(trial => trial.field), ["toe"])
const toeTrial = highSlidingReview.trials[0]
assert.match(toeTrial.coupling ?? "", /przesuw/i)
assert.ok(toeTrial.forConditions.includes("statecznosc"))
assert.match(highSlidingReview.notes.statecznosc ?? "", /poślizg|stateczno|grunt/i)
assert.match(toeTrial.action, /mniej betonu/i)
const correctedGeometry = copy(geometryTrial)
correctedGeometry.source = "pdf"
correctedGeometry.reviewVersion = 10
correctedGeometry.conditions.obrot.manual = true
assert.deepEqual(reservesOf(correctedGeometry).trials, [])
assert.equal(reservesOf(correctedGeometry).geometryContext, undefined)
const loadedGeometry = copy(geometryTrial)
loadedGeometry.source = "pdf"
loadedGeometry.reviewVersion = 10
const loadCase = "Analiza 1 · Kombinacja 2"
const loadSource = { page: 4, text: loadCase }
loadedGeometry.conditions.przesuw.decisive = loadCase
loadedGeometry.conditions.przesuw.cases = [{ label: loadCase, utilization: 93.53, source: loadSource }]
loadedGeometry.surcharges.push({ name: "Parking", x: 2, length: 5, depth: "", value: 10, action: "zmienne", source: loadSource })
loadedGeometry.forces.push({ title: "Analiza 1", combo: "Kombinacja 2", page: 4, rows: [
  { name: "Parcie czynne", fhor: -40, zhor: 0, fvert: 0, xvert: 0 },
  { name: "Parking", fhor: -10, zhor: 0, fvert: 0, xvert: 0 },
] })
const loadTrial = () => reservesOf(loadedGeometry).trials.find(trial => trial.field === "surchargeStart")
assert.match(loadTrial()?.action ?? "", /Parking.*Początek/)
assert.equal(loadTrial()?.source?.page, 4)
loadedGeometry.forces[0].rows[1].fhor = 10
assert.equal(loadTrial(), undefined)
loadedGeometry.forces[0].rows[1].fhor = -10
loadedGeometry.forces[0].combo = "Kombinacja 1"
assert.equal(loadTrial(), undefined)
const noToe = copy(geometryTrial)
noToe.geometry.toe = 0
assert.deepEqual(reservesOf(noToe).trials, [])
assert.equal(reservesOf(noToe).geometryContext, undefined)
noToe.conditions.przesuw.utilization = 82
assert.deepEqual(reservesOf(noToe).trials.map(trial => trial.field), ["heel"])
noToe.conditions.nosnosc.utilization = 80
assert.deepEqual(reservesOf(noToe).trials, [])
const highStem = manual([70,65,68,95,80])
Object.assign(highStem.geometry, { toe: .6, heel: 1.7 })
assert.equal(reservesOf(highStem).geometryContext, undefined)
assert.deepEqual(reservesOf(highStem).trials.map(trial => trial.field).sort(), ["heel","toe"])
assert.deepEqual(analyze(manual([59.9,60,75,95,100])).rows.map(r => r.band), ["strong","moderate","optimal","near","near"])
assert.deepEqual(reservesOf(highSliding).trials, [])
const withSteel = copy(highSliding)
withSteel.source = "pdf"
withSteel.reviewVersion = 10
const steelLabel = "Wymiarowanie 1 · trzonu - zbrojenie tylne · 3,60 m poniżej korony ściany"
withSteel.conditions.trzon.decisive = steelLabel + " · ścinanie"
withSteel.stem = { label: steelLabel, source: { page: 6, text: steelLabel }, section: "3,60 m", reinforcement: "5 profil 20,0 mm, otulina 30,0 mm",
  asProv: 1570.8, asReq: 982.1, rho: .44, rhoMin: .13, satisfied: true,
  width: 1, height: .4, x: null, xMax: null, vRd: null, vEd: null, mRd: null, mEd: null }
const steelOption = reservesOf(withSteel).trials[0]
assert.equal(steelOption.row, "Sprawdzenie trzonu - zbrojenie tylne")
assert.match(steelOption.path, /Liczba prętów \/ Średnica pręta$/)
assert.match(steelOption.action, /mniejszą liczbę prętów albo mniejszą średnicę/)
assert.doesNotMatch(steelOption.action, /\d/)
assert.match(steelOption.explanation, /1570,8 mm².*5 × Ø20 mm.*982,1 mm²/)
assert.equal(reservesOf(withSteel).trials.length, 1)
withSteel.stem.asReq = 1350
assert.equal(reservesOf(withSteel).trials[0].action, steelOption.action)
withSteel.stem.rhoMin = .44
assert.deepEqual(reservesOf(withSteel).trials, [])
withSteel.stem.rhoMin = .13
withSteel.stem.asReq = 982.1
withSteel.stem.asProv = 1670.8
assert.equal(reservesOf(withSteel).trials[0].action, steelOption.action)
withSteel.conditions.przesuw.manual = true
assert.deepEqual(reservesOf(withSteel).trials, [])
const severalOptions = manual([55,61,65,58,77])
Object.assign(severalOptions.geometry, { toe: .6, heel: 1.7, stemTop: .4 })
assert.deepEqual(reservesOf(severalOptions).trials.map(option => option.field).sort(), ["heel","stem","toe"])
for (const option of reservesOf(severalOptions).trials) assert.doesNotMatch(option.action, /\d/)
assert.deepEqual(reservesOf(manual([75, 95, 60, 59, 100])).reserves.map(row => row.band), ["strong", "moderate"])
assert.equal(reservesOf(manual([50, 50, 50, 50, 50])).reserves.length, 5)
const easier = manual([60, 80, 65, 80, 85])
easier.geometry.toe = .6
assert.deepEqual(reservesOf(easier).trials.map(trial => trial.path.split(" → ").pop()), ["v₁"])
easier.conditions.przesuw.utilization = 102
assert.deepEqual(reservesOf(easier).trials, [])
easier.conditions.przesuw.utilization = null
assert.deepEqual(reservesOf(easier).trials, [])
assert.deepEqual(optimizationPlan(manual([62, 93.5, 71, 55, 62])).steps, [])
const economy = optimizationPlan(manual([62, 85, 71, 55, 62]))
assert.deepEqual(economy.steps.map(s => s.rules), [["A5"]])
assert.match(geo5Guide(economy.steps[0])[0].text, /Zmniejsz k/)
assert.equal(optimizationPlan(threshold).steps[0].kind, "fix")
const empty = manual([null,null,null,null,null], "B")
assert.equal(analyze(empty).status, "incomplete")
assert.equal(compare(a,empty).minReserveB, null)
assert.equal(compare(a,empty).spreadB, null)

const partial = manual([70,null,85,82,66])
partial.conditions.przesuw.cases.push({ label: "K1", utilization: 105 })
assert.deepEqual(analyze(partial).failedKeys, ["przesuw"])
assert.equal(analyze(partial).status, "failed")
assert.equal(analyze(partial).complete, false)
assert.equal(optimizationPlan(partial).steps.length, 0)

const conflict = manual([80,93.5,89.1,86.4,69])
conflict.conditions.przesuw.geo5Verdict = false
assert.equal(analyze(conflict).status, "conflict")
assert.equal(optimizationPlan(conflict).steps.length, 0)
const otherFail = copy(conflict)
otherFail.conditions.przesuw.geo5Verdict = true
otherFail.conditions.nosnosc.geo5Verdict = false
otherFail.conditions.nosnosc.extraChecks = [{ label: "Mimośród", satisfied: false, source: { page: 5, text: "NIE SPEŁNIA" } }]
assert.equal(analyze(otherFail).status,"failed")
assert.equal(analyze(otherFail).complete,true)
assert.equal(optimizationPlan(otherFail).steps[0].rules.includes("R6"), false)
assert.equal(compare(conflict, otherFail).better,"none")

const swapped = manual([80,104,84,82,63])
swapped.conditions.przesuw.geo5Verdict = false
swapped.conditions.przesuw.cases = [{label:"K1", utilization:104, satisfied:true}, {label:"K2", utilization:50, satisfied:false}]
assert.equal(analyze(swapped).status, "failed")
assert.equal(analyze(swapped).complete, false)
assert.ok(analyze(swapped).conflicts.length >= 2)
assert.equal(optimizationPlan(swapped).steps.length, 0)
const partialPdf = copy(swapped)
partialPdf.source = "pdf"; partialPdf.reviewVersion = 3
partialPdf.conditions.obrot.utilization = 140
partialPdf.conditions.obrot.cases = [{label:"Analiza 1",utilization:140,source:{page:5,text:"Wykorzystanie 140%"}}]
const supportedPlan = optimizationPlan(partialPdf)
assert.equal(supportedPlan.status,"fix")
assert.deepEqual(supportedPlan.steps.map(s=>s.source?.page),[5])
assert.equal(supportedPlan.steps[0].element,"Szerokość pięty")
const overturningRun = copy(partialPdf)
Object.assign(overturningRun.geometry, { height: 6, footingThickness: 1.4, baseWidth: 2.5, heel: 1.7 })
Object.assign(overturningRun.conditions.obrot.cases[0], { acting: 438.78, resisting: 381.75, unit: "kNm/m", actingLabel: "Movr", resistingLabel: "Mres", utilization: 438.78 / 381.75 * 100 })
overturningRun.conditions.obrot.utilization = overturningRun.conditions.obrot.cases[0].utilization
const overturning = optimizationPlan(overturningRun).steps.find(step => step.key === "obrot")!
assert.match(overturning.why, /114,94 %.*57,03 kNm\/m/)
assert.match(overturning.action, /4,60 m.*2,50 m.*1,70 m/)
const differentWall = copy(overturningRun)
Object.assign(differentWall.geometry, { height: null, footingThickness: null, baseWidth: 3.3, heel: null })
const otherGeometry = optimizationPlan(differentWall).steps.find(step => step.key === "obrot")!.action
assert.match(otherGeometry, /podstawę o szerokości 3,30 m/)
assert.doesNotMatch(otherGeometry, /4,60 m|2,50 m|1,70 m/)
assert.doesNotMatch(supportedPlan.steps[0].action, /odczytaj|[0-9],[0-9]+ m/i)
assert.deepEqual(geo5Guide(overturning).map(s => s.path), ["Tryby → Geometria → Geometria ściany → v₂"])
assert.match(geo5Guide(overturning)[0].text, /1,70 m/)
for (const row of [
  "trzonu - pionowe zbrojenie tylne", "trzonu - poziome zbrojenie tylne", "trzonu - poziome zbrojenie przednie",
  "odsadzki tylnej - zbrojenie górne", "odsadzki tylnej - zbrojenie dolne", "żebra",
]) {
  const location = geo5Guide({ ...overturning, key: "trzon", caseLabel: `Faza 2 · Wymiarowanie 1 · ${row} - MEd · 3,60 m · zginanie` })[0]
  assert.equal(location.row, "Sprawdzenie " + row)
  assert.equal(location.path, `Tryby → Wymiarowanie → Miejsce wymiarowania → Sprawdzenie ${row} → Dane do wymiarowania → Liczba prętów / Średnica pręta`)
}
const simpleRear = geo5Guide({ ...overturning, key: "trzon", caseLabel: "Wymiarowanie 1 · trzonu - zbrojenie tylne · zginanie" })[0]
const failureRows = [{
  scope: "Faza 2 · Wymiarowanie 1", row: "Sprawdzenie trzonu - zbrojenie tylne",
  source: {page: 9, text: "Przekrój NIE SPEŁNIA wymagań."},
  sections: [{location: "4,60 m", evidence: [], verdicts: []}],
}]
const stemCase = "Faza 2 · Wymiarowanie 1 · trzonu - zbrojenie tylne - MEd · 4,60 m · zginanie"
assert.ok(hasFailedSectionForCase(stemCase, failureRows))
for (const other of [stemCase.replace("Faza 2","Faza 1"), stemCase.replace("4,60","3,60"), stemCase.replace("tylne","przednie")])
  assert.equal(hasFailedSectionForCase(other, failureRows), false)
assert.equal(simpleRear.row, "Sprawdzenie trzonu - zbrojenie tylne")
assert.match(simpleRear.text, /Raport nie podaje kierunku/)
const verdictOnly = geo5Guide({ ...overturning, key: "trzon", caseLabel: "Wymiarowanie 1 · trzonu - poziome zbrojenie tylne" })[0]
assert.match(verdictOnly.path, /poziome zbrojenie tylne$/)
assert.doesNotMatch(verdictOnly.text, /zwiększ|średnic/i)
assert.deepEqual(geo5Verification(overturningRun, "obrot", analyze(overturningRun)), [])
const oneMissingForce = copy(a)
oneMissingForce.conditions.przesuw.incompleteCases = [{ label: "K2", missing: ["Hact"], source: { page: 4, text: "" } }]
const missingForceGuide = geo5Verification(oneMissingForce, "przesuw", analyze(oneMissingForce))
assert.equal(missingForceGuide.length, 1)
assert.match(missingForceGuide[0].text, /K2.*str. 4.*Hact/)
assert.doesNotMatch(missingForceGuide[0].text, /Hres/)
assert.ok(geo5Verification(conflict, "przesuw", analyze(conflict)).length)
assert.equal(compare(swapped, otherFail).better, "none")

const stemFailure = manual([80,84,82,104,79])
stemFailure.conditions.trzon.geo5Verdict = false
stemFailure.conditions.trzon.cases = [{label:"Przekrój 1 · zginanie", utilization:104, satisfied:false},{label:"Przekrój 1 · ścinanie", utilization:60, satisfied:false}]
assert.equal(analyze(stemFailure).complete,true)
assert.deepEqual(analyze(stemFailure).failedKeys,["trzon"])
const failedHeel = manual([80, 80, 80, 80, 80])
failedHeel.source = "pdf"
failedHeel.reviewVersion = 7
failedHeel.failedDimensioningRows = [{ scope: "Wymiarowanie 1", row: "Sprawdzenie odsadzki tylnej - zbrojenie dolne", source: { page: 8, text: "NIE SPEŁNIA WYMAGAŃ" } }]
const heelPlan = optimizationPlan(failedHeel)
assert.equal(analyze(failedHeel).status, "failed")
assert.deepEqual(analyze(failedHeel).failedKeys, [])
assert.equal(analyze(failedHeel).failedSections.length, 1)
assert.equal(heelPlan.status, "fix")
assert.match(heelPlan.headline, /niespełnione przekroje/i)
assert.equal(heelPlan.steps.length, 0)
const gradeA = copy(failedHeel, "pierwszy")
gradeA.failedDimensioningRows = []
gradeA.geometry.area = 3
const gradeB = copy(failedHeel, "drugi")
gradeB.parentId = gradeA.id
gradeB.geometry.area = 2
for (const run of [gradeA, gradeB]) {
  for (const key of CONDITION_KEYS) run.conditions[key].cases = [{label: "Faza 1 · K1", utilization:80}]
}
const comparisonWithFailedSection = compare(gradeA, gradeB)
assert.equal(comparisonWithFailedSection.better, "A")
assert.match(comparisonWithFailedSection.verdict, /odsadzki tylnej/)
assert.equal(comparisonWithFailedSection.criteria.find(c => c.label.includes("Przekroje"))?.b, "1")
gradeA.failedDimensioningRows = gradeB.failedDimensioningRows
assert.equal(compare(gradeA, gradeB).better, "none")
const corrected = manual([60,74,80,86,60])
corrected.conditions.przesuw.manual = true
corrected.conditions.przesuw.correction = { original:108, value:74, author:"X", reason:"Sprawdzono", at:"2026-11-30" }
corrected.conditions.przesuw.cases = [{label:"K1", utilization:108, satisfied:false}]
assert.equal(analyze(corrected).status,"failed")
assert.equal(analyze(corrected).complete,false)

const missingBending = manual([80,81,88,98,77])
assert.equal(evaluateRules(missingBending).find(r=>r.id==="A3")?.active,false)
assert.ok(evaluateRules(missingBending).find(r=>r.id==="A3")?.unknown)
const hypotheses = optimizationPlan(a)
assert(!JSON.stringify(hypotheses).includes("0,1 m"))
assert(!hypotheses.steps.some(s=>s.rules.includes("A3")))

const legacy = copy(a)
legacy.source = "pdf"
legacy.reviewVersion = undefined
assert.equal(analyze(legacy).complete,false)

const geoA = manual([80,81,83,87,79])
geoA.geometry.stemTop = 0.4
geoA.geometry.area = 2.60
const geoB = copy(geoA)
geoB.geometry.stemTop = 0.55
geoB.geometry.area = 2.56
assert(compare(geoA,geoB).changes.some(x=>x.includes("0,55")))
assert.equal(compare(geoA,geoB).criteria.find(c=>c.label==="Pole przekroju")?.result,"better")
geoB.conditions.trzon.decisive = "przekrój 2 · ścinanie"
geoA.conditions.trzon.decisive = "przekrój 1 · zginanie"
assert(compare(geoA,geoB).caseChanges.some(x=>x.includes("ścinanie")))
geoA.conditions.przesuw.decisive = "Analiza 1 · Kombinacja 1"
geoA.forces = [{title:"Analiza 1", combo:"Kombinacja 2", page:4, rows:[{name:"Parcie wody", fhor:2,zhor:0,fvert:0,xvert:0}]}]
assert.equal(dataHints(geoA).length, 0)
console.log("OK: granice, remisy, konflikty, podsprawdzenia, częściowe dane, dawne PDF, hipotezy i porównanie A/B.")
