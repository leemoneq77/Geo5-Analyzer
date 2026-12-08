import type { Run, ScenarioKind, SourceRef, Surcharge } from "../types"
import { CONDITIONS } from "../assessment/conditions"
import { compareScope, type ConditionScope } from "./caseComparison"

export const PARAMS = [
  { id: "phi", label: "Kąt tarcia φ zasypki", short: "φ zasypki", minus: "phi-", plus: "phi+", unit: "°", module: "M21", step: "±2°" },
  { id: "water", label: "Poziom wody za ścianą", short: "poziom wody", minus: "water-", plus: "water+", unit: "m p.p.t.", module: "M22", step: "±1 m" },
  { id: "q", label: "Obciążenie naziomu q", short: "naziom q", minus: "q-", plus: "q+", unit: "kPa", module: "M23", step: "±20%" },
  { id: "c", label: "Spójność gruntu pod stopą", short: "spójność c", minus: "c-", plus: "c+", unit: "kPa", module: "M24 (dodatkowo)", step: "podany w raporcie" },
] as const
export type ParamId = (typeof PARAMS)[number]["id"]
export type Role = (typeof PARAMS)[number]["plus" | "minus"]
export type ScenarioParams = Record<ParamId, number | null>

const numberText = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 6 })
const norm = (s: string | undefined | null) => (s ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pl")
const close = (a: number, b: number) => Math.abs(a - b) < 1e-6
const json = JSON.stringify
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n)
const textOf = (v: unknown) => v == null || v === "" ? "brak" : typeof v === "number" ? numberText.format(v) : String(v)

interface Field {
  label: string
  value: string | number | null
  unit: string
  param?: ParamId
  source?: SourceRef
}

const geometryLabels = {
  height: "Wysokość ściany", totalDepth: "Poziom najgłębszego punktu", baseWidth: "Szerokość podstawy",
  heel: "Pięta", toe: "Palec", stemTop: "Grubość trzonu u góry", stemBottom: "Grubość trzonu u dołu",
  footingThickness: "Grubość stopy", area: "Pole przekroju",
} as const

function referenceLayers(run: Run) {
  const layers = [...run.profile].sort((a,b) => a.from - b.from)
  const footing = run.geometry.height
  const atBase = layers.filter(l => finite(footing) && l.from <= footing && (l.to == null || footing < l.to))
  return { top: layers[0]?.soil, base: atBase.length === 1 ? atBase[0].soil : undefined }
}

export function surchargeValue(s: Surcharge) {
  // Dawny parser dla pustego q zapisywał zero i gubił obie współrzędne wiersza.
  return !s.source && s.value === 0 && s.x == null && s.length == null ? null : s.value
}

export function scenarioParams(run: Run): ScenarioParams {
  const layers = referenceLayers(run)
  const soil = (name?: string) => run.soils.find(s => name != null && norm(s.name) === norm(name))
  return { phi: soil(layers.top)?.phi ?? null, water: run.waterDepth, q: run.surcharges.length === 1 ? surchargeValue(run.surcharges[0]) : null, c: soil(layers.base)?.c ?? null }
}

function inputFields(run: Run) {
  const fields = new Map<string, Field>()
  const gaps: string[] = []
  function put(key: string, label: string, value: Field["value"], unit = "", param?: ParamId, source?: SourceRef) {
    if (fields.has(key)) gaps.push("niejednoznaczna pozycja: " + label)
    fields.set(key, { label, value, unit, param, source })
  }
  const layers = referenceLayers(run)
  put("project", "Projekt", norm(run.meta.task))
  put("program", "Program", norm(run.meta.program))
  put("version", "Wersja GEO5", run.meta.version)
  put("terrain", "Teren", run.terrain)
  put("water", "Głębokość wody za ścianą", run.waterDepth, "m p.p.t.", "water")
  // Wartość głębokości ma osobne pole. Odrębne zapisy o wodzie przed ścianą lub wyporze pozostają w porównaniu.
  const waterMode = (run.waterText ?? "").replace(/ZWG za konstrukcją jest na głębokości\s*[-+]?\d+(?:[.,]\d+)?\s*m\b/gi, "ZWG za konstrukcją")
  put("waterMode", "Opis warunków wodnych", norm(waterMode))
  put("front", "Grunt przed konstrukcją", run.frontSoil ? run.frontSoil.soil + " / " + textOf(run.frontSoil.h) + " m" : null)
  for (const key of Object.keys(geometryLabels) as Array<keyof typeof geometryLabels>) {
    put("geometry/" + key, geometryLabels[key], run.geometry[key], key === "area" ? "m²" : "m", undefined, run.geometrySource)
  }
  put("polygon", "Obrys przekroju", json(run.geometry.points))
  const tooth = run.geometry.tooth
  put("tooth", "Geometria zęba", tooth ? [tooth.x, tooth.width, tooth.depth].map(textOf).join(" / ") : null, "m")
  const legacyRibType = run.source === "pdf" && (run.reviewVersion ?? 0) < 8
    ? run.settings.find(s => norm(s.label) === "rodzaj" && /żebr|żeber/i.test(s.value)) : undefined
  const ribType = run.ribs?.type ?? legacyRibType?.value
  if (ribType) put("ribs/type", "Żebra · rodzaj", norm(ribType), "", undefined, run.ribs?.source)
  if (run.ribs?.spacing) put("ribs/spacing", "Rozstaw żeber", run.ribs.spacing.value, "m", undefined, run.ribs.spacing.source)
  for (const layer of run.profile) {
    put("layer/" + layer.nr, "Warstwa " + layer.nr, [layer.soil, textOf(layer.from), textOf(layer.to), textOf(layer.thickness)].join(" / "))
  }
  for (const soil of run.soils) {
    const id = "soil/" + norm(soil.name) + "/"
    put(id + "phi", "φ · " + soil.name, soil.phi, "°", layers.top && norm(layers.top) === norm(soil.name) ? "phi" : undefined)
    put(id + "c", "c · " + soil.name, soil.c, "kPa", layers.base && norm(layers.base) === norm(soil.name) ? "c" : undefined)
    for (const k of ["gamma", "gammaSat", "gammaSu", "delta", "type"] as const) {
      put(id + k, soil.name + " · " + k, soil[k] ?? null)
    }
  }
  for (const s of run.surcharges) {
    // Różne obciążenia o tej samej nazwie odróżnia ich położenie i zasięg.
    const id = "load/" + json([norm(s.name), s.x, s.length, norm(s.action), norm(s.depth)])
    const label = s.name + (s.x != null ? " (x = " + textOf(s.x) + " m)" : "")
    put(id + "/q", "q · " + label, surchargeValue(s), "kPa", s.value2 == null ? "q" : undefined)
    if (s.value2 != null) put(id + "/q2", "Drugi koniec obciążenia · " + label, s.value2, "kPa")
  }
  for (const [group, list] of [["Ustawienia", run.settings], ["Materiał", run.materials]] as const) {
    for (const item of list) {
      if (group === "Ustawienia" && norm(item.label) === "rodzaj" &&
          (/żebr|żeber/i.test(item.value) || (ribType && norm(item.value) === norm(ribType)))) continue
      put(group + "/" + norm(item.label), group + " · " + item.label, norm(item.value))
    }
  }
  for (const item of run.partialFactors) {
    put("factor/" + json([item.group, item.symbol, item.label]), "Współczynnik " + item.symbol,
      item.values.join(" / "))
  }
  put("stability-method", "Metoda stateczności", run.stability?.method ?? null)
  put("eccentricity-limit", "Dopuszczalny mimośród", run.bearing.eAlw)
  if (run.stem?.reinforcement) put("reinforcement", "Zbrojenie odczytanego przekroju", norm(run.stem.reinforcement))

  if (!norm(run.meta.task)) gaps.push("nazwa projektu")
  if (!norm(run.meta.program) || !norm(run.meta.version)) gaps.push("program i wersja GEO5")
  if (run.soils.some(s => !s.name || !finite(s.phi) || !finite(s.c) || !finite(s.gamma))) gaps.push("φ, spójność i ciężar objętościowy gruntów")
  gaps.push(...surchargeGaps(run))
  if (!(run.geometry.points.length >= 3 || (finite(run.geometry.height) && finite(run.geometry.baseWidth) && finite(run.geometry.stemBottom)))) gaps.push("geometria ściany")
  if (!layers.top || !layers.base || !run.soils.length || run.profile.some(l => !run.soils.some(s => norm(s.name) === norm(l.soil)))) gaps.push("profil i przyporządkowanie gruntów")
  if (!run.settings.length || !run.materials.length) gaps.push("ustawienia obliczeń lub materiały")
  if (!run.waterText && !finite(run.waterDepth)) gaps.push("warunki wodne")
  // Starszy schemat nie rozróżnia jawnego braku obciążeń od pominiętej sekcji PDF.
  if (!run.surcharges.length) gaps.push("obciążenia naziomu")
  if (run.issues.some(i => i.field === "geometry")) gaps.push("odczyt geometrii")
  return { fields, gaps: [...new Set(gaps)] }
}

export function surchargeGaps(run: Run): string[] {
  return run.surcharges.flatMap(s => {
    const fields = [!s.name && "nazwa", !finite(surchargeValue(s)) && "q", !finite(s.x) && "x", !finite(s.length) && "długość"].filter(Boolean)
    return fields.length ? [`${s.name || "Obciążenie"} — ${fields.join(", ")} do sprawdzenia`] : []
  })
}

export interface ModelDifference {
  key: string
  label: string
  before: string
  after: string
  beforeSource?: SourceRef
  afterSource?: SourceRef
}

interface ChangedField extends ModelDifference {
  beforeValue: Field["value"]
  afterValue: Field["value"]
  unit: string
  param?: ParamId
}

function differences(a: Map<string, Field>, b: Map<string, Field>): ChangedField[] {
  const out: ChangedField[] = []
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const left = a.get(key), right = b.get(key)
    const x = left?.value ?? null, y = right?.value ?? null
    if (left && right && (x === y || (finite(x) && finite(y) && close(x, y)))) continue
    const f = right ?? left!
    const display = (v: Field["value"]) => v == null ? "brak zapisu" : textOf(v) + (f.unit ? " " + f.unit : "")
    out.push({ key, label: f.label, before: display(x), after: display(y), beforeValue: x, afterValue: y,
      unit: f.unit, param: left && right && left.param === right.param ? f.param : undefined,
      beforeSource: left?.source, afterSource: right?.source })
  }
  return out
}

export function modelDifferences(a: Run, b: Run): ModelDifference[] {
  return differences(inputFields(a).fields, inputFields(b).fields)
}

/** Obrys, pole i wymiary całkowite mogą zmienić się wskutek jednej edycji geometrii. */
export function multipleInputChanges(changes: ModelDifference[]) {
  const dependent = new Set(["project", "program", "version", "polygon", "geometry/area", "geometry/totalDepth", "geometry/baseWidth"])
  return changes.filter(c => !dependent.has(c.key) && c.before !== "brak zapisu" && c.after !== "brak zapisu").length > 1
}

export type ScenarioState = "eligible" | "mixed" | "step" | "unknown" | "same" | "other"

export interface ScenarioReview {
  state: ScenarioState
  reason: string
  changes: ModelDifference[]
  role?: Role
  param?: ParamId
  target?: string
  targetLabel?: string
  from?: number
  to?: number
}

export function reviewScenario(nominal: Run, run: Run, scope: ConditionScope[] = compareScope(nominal, run)): ScenarioReview {
  const base = inputFields(nominal), other = inputFields(run)
  const changes = differences(base.fields, other.fields)
  const reject = (state: ScenarioState, reason: string): ScenarioReview => ({ state, reason, changes })
  // Samo maksimum z innej liczby kombinacji lub innych przekrojów nie mierzy wpływu zmiany wejścia.
  const mismatches = scope.filter(s => !s.aligned)
  if (mismatches.length) return reject("unknown", "Różny lub niepełny zakres sprawdzeń. " +
    mismatches.map(s => CONDITIONS[s.key].name + " · " + s.notes.join(" ")).join(" "))
  const idsChanged = changes.some(c => c.key === "project")
  if (idsChanged) return reject("other", "Raporty mają różne nazwy projektu.")
  const gaps = [...new Set([...base.gaps, ...other.gaps])]
  if (gaps.length) return reject("unknown", "Potrzebne dane: " + gaps.join(", ") + ".")
  if (!changes.length) return reject("same", "Odczytane dane modelu są zgodne z bazą.")
  if (changes.length > 1) return reject("mixed", "Zmieniono kilka danych modelu.")
  const [change] = changes
  const x = change.beforeValue, y = change.afterValue, id = change.param
  if (!id) return reject("other", "Zmiana poza badaną serią.")
  if (!finite(x) || !finite(y)) return reject("unknown", "Brak wartości liczbowej w jednym z raportów.")
  const diff = y - x
  const param = PARAMS.find(p => p.id === id)!
  const expected = id === "phi" ? 2 : id === "water" ? 1 : id === "q" ? Math.abs(x) * .20 : Math.abs(diff)
  if (!expected || !close(expected, Math.abs(diff))) {
    return reject("step", "Krok poza zakresem serii " + param.step + ".")
  }
  const role = (id === "water" ? -diff : diff) > 0 ? param.plus : param.minus
  return { state: "eligible", reason: "Zgodny krok i pozostałe odczytane dane.", changes, role,
    param: id, target: change.key, targetLabel: change.label, from: x, to: y }
}

export function detectScenario(run: Run, nominal: Run): ScenarioKind {
  if (run.id === nominal.id) return "nominal"
  const review = reviewScenario(nominal, run)
  return review.role ?? (review.changes.length ? "variant" : "none")
}
