import assert from "node:assert/strict"
import { analyze } from "../src/domain/assessment/analysis"
import { compare } from "../src/domain/comparison/compare"
import { outcome, refreshedPdfCondition, stemComparisonNote } from "../src/domain/comparison/caseComparison"
import { dimensioningAdvice } from "../src/domain/optimization/dimensioningAdvice"
import { emptyRun } from "../src/domain/report/parser"
import { modelDifferences, multipleInputChanges } from "../src/domain/comparison/scenarioReview"
import { CONDITION_KEYS, type Run } from "../src/domain/types"

const str3 = {page:3,text:"Rozstaw l = 5,00 m"}
function baseline() {
  const run = emptyRun("wariant.pdf","pdf")
  run.reviewVersion = 8
  run.geometrySource = {page:3,text:"Geometria"}
  Object.assign(run.geometry,{ heel:1.7, toe:0.4, baseWidth:2.5 })
  for (const key of CONDITION_KEYS) {
    Object.assign(run.conditions[key],{
      utilization:80, geo5Verdict:true, cases:[{label:"K1", utilization:80, satisfied:true, source:str3}],
    })
  }
  return run
}

const a = baseline(), b = baseline()
b.ribs = {type:"żebra z tyłu",source:{page:3,text:"Rodzaj : żebra z tyłu"},spacing:{value:5,source:str3}}
b.settings.push({label:"Rodzaj",value:"żebra z tyłu"})
Object.assign(b.geometry,{ heel:2.5, toe:0.8, baseWidth:3.7 })
let differences = modelDifferences(a,b)
const spacing = differences.find(c => c.key === "ribs/spacing")!
assert.deepEqual([spacing.before,spacing.after,spacing.beforeSource,spacing.afterSource],["brak zapisu","5 m",undefined,str3])
assert.equal(differences.filter(c => c.after.includes("żebra z tyłu")).length,1)
assert.equal(multipleInputChanges(differences),true)
const onlyHeel = structuredClone(a)
Object.assign(onlyHeel.geometry,{ heel:2.5, baseWidth:3.3, area:5.5 })
assert.equal(multipleInputChanges(modelDifferences(a,onlyHeel)),false)
const old = structuredClone(b)
old.reviewVersion = 7
delete old.ribs
differences = modelDifferences(old,b)
assert.deepEqual(differences.map(c => c.key),["ribs/spacing"])

const row = "Sprawdzenie trzonu - poziome zbrojenie tylne"
const section = { scope: "Wymiarowanie 1", row, location: "4,60 m", source: str3, satisfied: false }
b.dimensioningVerdicts = [section]
a.failedDimensioningRows = [{scope: section.scope, row, source: str3,
  sections: ["2,30 m", "4,60 m"].map(location => ({location, evidence: [], verdicts: [str3]}))}]
assert.deepEqual(dimensioningAdvice(a.failedDimensioningRows[0]).map(x => x.location), ["2,30 m", "4,60 m"])
a.conditions.trzon.cases[0].label = "Wymiarowanie 1 · trzonu - zbrojenie tylne · zginanie"
const scope = compare(a,b).rows.find(r => r.key === "trzon")!.scope
assert.match(stemComparisonNote(a,b,scope)!,/po zmianie GEO5 osobno sprawdza pręty pionowe i poziome/)
assert.match(stemComparisonNote(b,a,scope)!,/przed zmianą GEO5 osobno sprawdza pręty pionowe i poziome/)

function reprint(u: number | null, previous: Run["conditions"]["przesuw"]) {
  const fresh = baseline().conditions.przesuw
  fresh.utilization = u
  fresh.cases = u == null ? [] : [{label:"K1",utilization:u,satisfied:u<=100,source:str3}]
  fresh.geo5Verdict = u == null ? null : u<=100
  return refreshedPdfCondition(previous,fresh)
}
const refreshed = baseline()
const edited = {...refreshed.conditions.przesuw,utilization:97,manual:true,
  correction:{original:110,value:97,author:"Autor",reason:"Powód",at:"2026-11-30"}}
refreshed.conditions.przesuw = reprint(99,edited)
assert.equal(outcome(refreshed,"przesuw").pdf,99)
assert.equal(outcome(refreshed,"przesuw").current,97)
assert.equal(refreshed.conditions.przesuw.correction?.original,110)
assert.ok(!analyze(refreshed).failedKeys.includes("przesuw"))
refreshed.conditions.przesuw = reprint(null,edited)
assert.equal(outcome(refreshed,"przesuw").pdf,null)
assert.equal(outcome(refreshed,"przesuw").current,97)
refreshed.conditions.przesuw = reprint(99,{...edited,manual:false,utilization:110})
assert.equal(outcome(refreshed,"przesuw").current,99)
assert.equal(outcome(refreshed,"przesuw").manual,false)
console.log("Porównanie raportów i historia korekt: OK.")
