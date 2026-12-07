/** Warunki oceniane dla każdego wariantu ściany. */
export type ConditionKey = "obrot" | "przesuw" | "nosnosc" | "trzon" | "statecznosc"

export const CONDITION_KEYS: ConditionKey[] = ["obrot", "przesuw", "nosnosc", "trzon", "statecznosc"]

/** Miejsce w raporcie, z którego pochodzi liczba (M3B: weryfikacja odczytu). */
export interface SourceRef {
  page: number
  text: string
}

export interface FailedDimensioningRow {
  scope: string
  row: string
  source: SourceRef
  sections?: Array<{ location: string; evidence: SourceRef[]; verdicts: SourceRef[] }>
}

/** Jedno sprawdzenie w danej kombinacji obciążeń, np. przesuw w kombinacji 2. */
export interface CheckCase {
  ambiguous?: boolean
  combinations?: string[]
  id?: string
  scopeId?: string
  actingSource?: SourceRef
  resistingSource?: SourceRef
  label: string
  utilization: number
  resisting?: number
  acting?: number
  resistingLabel?: string
  actingLabel?: string
  unit?: string
  satisfied?: boolean | null
  source?: SourceRef
}

export interface IncompleteCase {
  label: string
  missing: string[]
  source: SourceRef
}

export interface ConditionResult {
  /** Bieżący odczyt PDF dla warunku z korektą, również gdy parser nie wyznaczył U. */
  pdfUtilization?: number | null
  unrequiredReinforcement?: Array<{ label: string; source: SourceRef }>
  reportedSections?: Array<{ label: string; satisfied: boolean; source: SourceRef; observations: SourceRef[] }>
  correction?: { original: number | null; value: number | null; author: string; reason: string; at: string }
  incompleteCases?: IncompleteCase[]
  decisiveId?: string
  extraChecks?: Array<{ label: string; scopeLabel?: string; satisfied: boolean; source: SourceRef }>
  key: ConditionKey
  /** Wykorzystanie decydujące w % (maksimum z kombinacji). */
  utilization: number | null
  /** Werdykt zapisany przez GEO5 („SPEŁNIA WYMAGANIA”), jeśli znaleziony. */
  geo5Verdict: boolean | null
  cases: CheckCase[]
  /** Opis wzoru, np. „M_ovr / M_res”. */
  formula: string
  decisive?: string
  source?: SourceRef
  /** Wartość wpisana lub poprawiona ręcznie (M3A). */
  manual?: boolean
}

export interface Soil {
  name: string
  phi: number | null
  c: number | null
  gamma: number | null
  gammaSu: number | null
  delta: number | null
  gammaSat: number | null
  type?: string
}

export interface ProfileLayer {
  nr: number
  thickness: number | null
  from: number
  to: number | null
  soil: string
}

export interface Surcharge {
  source?: SourceRef
  name: string
  value: number | null
  value2?: number | null
  action: string
  x: number | null
  length: number | null
  depth: string
}

export interface ForceRow {
  name: string
  fhor: number
  zhor: number
  fvert: number
  xvert: number
}

export interface ForceTable {
  title: string
  combo: string
  rows: ForceRow[]
  page: number
}

export interface BearingRow {
  nr: number
  moment: number
  normal: number
  shear: number
  eccentricity: number
  stress: number
}

export interface Geometry {
  points: Array<[number, number]>
  area: number | null
  /** Wymiary wyznaczone z punktów konstrukcji (M2). */
  height: number | null
  totalDepth: number | null
  baseWidth: number | null
  heel: number | null
  toe: number | null
  stemTop: number | null
  stemBottom: number | null
  footingThickness: number | null
  tooth: { width: number; depth: number; x: number } | null
}

export type SectionPoint = [number, number]
export interface LayerDrawing {
  number: number
  page: number
  points: SectionPoint[]
  incomplete?: boolean
}
export interface LayerTable {
  pages: number[]
  layers: LayerDrawing[]
}

export interface StemCheck {
  label?: string
  source?: SourceRef
  section: string
  reinforcement: string
  asProv: number | null
  asReq: number | null
  width: number | null
  height: number | null
  rho: number | null
  rhoMin: number | null
  x: number | null
  xMax: number | null
  vRd: number | null
  vEd: number | null
  mRd: number | null
  mEd: number | null
  satisfied: boolean | null
}

export interface StabilityResult {
  method: string
  centerX: number | null
  centerZ: number | null
  radius: number | null
  alpha1: number | null
  alpha2: number | null
  weight: number | null
  combos: Array<{ label: string; fa: number | null; fp: number | null; ma: number | null; mp: number | null; utilization: number; satisfied: boolean | null }>
}

export interface Meta {
  task: string
  author: string
  date: string
  variant: string
  program: string
  version: string
}

export type ScenarioKind = "nominal" | "phi-" | "phi+" | "water-" | "water+" | "q-" | "q+" | "c-" | "c+" | "variant" | "none"

export interface TrialPlan {
  parameter: string
  path?: string
  before: string
  after: string
  unit: string
  hypothesis: string
  condition?: ConditionKey
  geometryField?: "heel" | "toe"
  sectionRow?: string
  location?: string
  scope?: string
  source?: SourceRef
}

export interface Run {
  failedDimensioningRows?: FailedDimensioningRow[]
  dimensioningVerdicts?: Array<{ scope: string; row: string; location: string; satisfied: boolean; source: SourceRef }>
  trialPlan?: TrialPlan
  testedPlan?: TrialPlan
  reviewVersion?: number
  id: string
  fileName: string
  importedAt: string
  source: "pdf" | "manual"
  pageCount: number
  meta: Meta
  settings: Array<{ label: string; value: string }>
  partialFactors: Array<{ group: string; label: string; symbol: string; values: string[] }>
  materials: Array<{ label: string; value: string }>
  geometry: Geometry
  geometrySource?: SourceRef
  ribs?: { type: string; source: SourceRef; spacing?: { value: number; source: SourceRef } }
  layerTables?: LayerTable[]
  soils: Soil[]
  profile: ProfileLayer[]
  waterDepth: number | null
  waterText: string
  surcharges: Surcharge[]
  frontSoil: { soil: string; h: number | null } | null
  terrain: string
  forces: ForceTable[]
  bearing: { rows: BearingRow[]; e: number | null; eAlw: number | null; sigma: number | null; rd: number | null }
  stem: StemCheck | null
  stability: StabilityResult | null
  conditions: Record<ConditionKey, ConditionResult>
  /** Ostrzeżenia z odczytu (M4). */
  issues: Issue[]
  scenario: ScenarioKind
  notes: string
  /** Wariant, z którego powstał ten przebieg (iteracja „przed”). */
  parentId?: string
  /** Rysunki znalezione w raporcie PDF (wycinki stron do wyrenderowania z oryginału). */
  figures?: Figure[]
}

/** Obszar strony PDF z rysunkiem — współrzędne PDF [pt], początek w lewym dolnym rogu. */
export interface Figure {
  page: number
  box: [number, number, number, number]
  kind: "wall" | "model" | "image" | "drawing"
  label: string
}

export interface Issue {
  source?: SourceRef
  level: "error" | "warning" | "info"
  field?: string
  message: string
}
