/*
 * Strategia optymalizacji: które zmiany w GEO5 przybliżą wszystkie pięć warunków
 * do zakresu 75–95% i w jakiej kolejności je sprawdzać.
 *
 * Kierunek wpływu każdej zmiany pochodzi z jakościowej macierzy INFLUENCE (reguły
 * inżynierskie). Wielkość zmiany program podaje tylko wtedy, gdy wynika ona
 * z wczytanych iteracji (obserwowany wpływ jednego parametru), i oznacza ją jako
 * szacunek liniowy do sprawdzenia w GEO5.
 */
import { analyze, fmt, INFLUENCE, type Analysis } from "../assessment/analysis"
import { CONDITIONS, TARGET_MAX, TARGET_MIN, type Band } from "../assessment/conditions"
import { geo5 } from "../geo5/geo5Controls"
import type { Observation, TrackedId } from "../iterations/progress"
import { CONDITION_KEYS, type ConditionKey, type Run } from "../types"

/* ───────────────────────────── Cel dla każdego warunku ───────────────────────────── */

export type GoalKind = "fix" | "lower" | "keep" | "raise"

export interface ConditionGoal {
  key: ConditionKey
  name: string
  u: number
  band: Band
  goal: GoalKind
  /** Ile punktów procentowych brakuje do zakresu 75–95% (0 w zakresie). */
  gap: number
  text: string
}

export const GOAL_LABEL: Record<GoalKind, string> = {
  fix: "Napraw — przekroczone 100%",
  lower: "Obniż — za blisko 100%",
  keep: "Utrzymaj — w zakresie docelowym",
  raise: "Podnieś — niewykorzystana rezerwa",
}

const WEIGHT: Record<GoalKind, number> = { fix: 3, lower: 2, keep: 0, raise: 1 }
const WANT: Record<GoalKind, -1 | 0 | 1> = { fix: -1, lower: -1, keep: 0, raise: 1 }

export function goalOf(key: ConditionKey, u: number, band: Band): ConditionGoal {
  const name = CONDITIONS[key].name
  if (u > 100) return { key, name, u, band, goal: "fix", gap: u - TARGET_MAX, text: `Przekroczenie o ${fmt(u - 100)} p.p. Zmiana jest obowiązkowa: wykorzystanie musi spaść poniżej 100%, docelowo poniżej 95%.` }
  if (u >= TARGET_MAX) return { key, name, u, band, goal: "lower", gap: u - TARGET_MAX, text: `Zapas do 100% wynosi tylko ${fmt(100 - u)} p.p. Warto obniżyć wykorzystanie poniżej 95%.` }
  if (u >= TARGET_MIN) return { key, name, u, band, goal: "keep", gap: 0, text: `W zakresie docelowym. Do górnej granicy 95% brakuje ${fmt(TARGET_MAX - u)} p.p., do dolnej 75% — ${fmt(u - TARGET_MIN)} p.p.` }
  return { key, name, u, band, goal: "raise", gap: TARGET_MIN - u, text: `Warunek ma ${fmt(100 - u)} p.p. zapasu. Do zakresu docelowego brakuje ${fmt(TARGET_MIN - u)} p.p. — konstrukcja jest tu przewymiarowana.` }
}

/* ───────────────────────────── Możliwe zmiany ───────────────────────────── */

export type MoveKind = "geometry" | "reinforcement" | "assumption"
export type Direction = "increase" | "decrease"

interface MoveDef {
  element: string
  kind: MoveKind
  tracked?: TrackedId
  path: string
  increase?: { title: string; action: string }
  decrease?: { title: string; action: string; available?: (run: Run) => boolean }
  current?: (run: Run) => { value: number; unit: string; label: string } | null
}

const metres = (label: string, value: number | null | undefined) => value == null ? null : { value, unit: "m", label }

const MOVES: MoveDef[] = [
  {
    element: "Szerokość pięty", kind: "geometry", tracked: "heel", path: geo5.heel,
    increase: { title: "Wydłuż piętę (v₂)", action: "W kopii wariantu zwiększ v₂ — wysięg płyty za trzonem, pod zasypką." },
    decrease: { title: "Skróć piętę (v₂)", action: "W kopii wariantu zmniejsz v₂ — wysięg płyty za trzonem, pod zasypką." },
    current: r => metres("pięta", r.geometry.heel),
  },
  {
    element: "Szerokość palca", kind: "geometry", tracked: "toe", path: geo5.toe,
    increase: { title: "Wydłuż palec (v₁)", action: "W kopii wariantu zwiększ v₁ — wysięg płyty przed trzonem." },
    decrease: { title: "Skróć palec (v₁)", action: "W kopii wariantu zmniejsz v₁ — wysięg płyty przed trzonem." },
    current: r => metres("palec", r.geometry.toe),
  },
  {
    element: "Grubość trzonu", kind: "geometry", tracked: "stem", path: geo5.stem,
    increase: { title: "Zwiększ grubość trzonu (k)", action: "W kopii wariantu zwiększ k — grubość trzonu u góry. Przy pochyleniu lica sprawdź też grubość u dołu." },
    decrease: { title: "Zmniejsz grubość trzonu (k)", action: "W kopii wariantu zmniejsz k — grubość trzonu u góry. Zachowaj otulinę i rozstaw prętów." },
    current: r => metres("trzon u góry", r.geometry.stemTop),
  },
  {
    element: "Grubość stopy", kind: "geometry", tracked: "footing", path: geo5.slab,
    increase: { title: "Zwiększ grubość płyty fundamentowej (xx)", action: "W kopii wariantu zwiększ xx — grubość płyty fundamentowej." },
    decrease: { title: "Zmniejsz grubość płyty fundamentowej (xx)", action: "W kopii wariantu zmniejsz xx — grubość płyty fundamentowej." },
    current: r => metres("płyta", r.geometry.footingThickness),
  },
  {
    element: "Odsadzka pionowa (ząb)", kind: "geometry", tracked: "tooth", path: geo5.tooth,
    increase: { title: "Dodaj lub pogłęb ząb pod płytą", action: "Wybierz kształt ściany z zębem pod płytą albo zwiększ x₁ (od góry płyty do spodu zęba)." },
    decrease: { title: "Zmniejsz ząb pod płytą", action: "W kopii wariantu zmniejsz x₁ lub x₂ zęba.", available: r => !!r.geometry.tooth },
    current: r => r.geometry.tooth ? { value: r.geometry.tooth.depth, unit: "m", label: "głębokość zęba" } : null,
  },
  {
    element: "Zbrojenie trzonu", kind: "reinforcement", path: `${geo5.design} → ${geo5.bars}`,
    increase: { title: "Zwiększ zbrojenie trzonu", action: "W wierszu przekroju z raportu zwiększ liczbę prętów lub ich średnicę." },
    decrease: { title: "Zmniejsz zbrojenie trzonu", action: "W wierszu przekroju z raportu zmniejsz liczbę prętów lub ich średnicę. Pilnuj minimalnego stopnia zbrojenia." },
  },
  {
    element: "Głębokość posadowienia", kind: "assumption", path: `${geo5.geometry} oraz Tryby → Odpór na licu`,
    increase: { title: "Posadów ścianę głębiej", action: "Zwiększ zagłębienie podstawy pod terenem przed ścianą. To zmiana koncepcji — zmienia też wysokość trzonu i ilość wykopu." },
  },
  {
    element: "Drenaż (niższe ZWG)", kind: "assumption", tracked: "water", path: geo5.water,
    increase: { title: "Obniż zwierciadło wody (drenaż)", action: "Tylko jeśli projekt przewiduje skuteczny drenaż za ścianą. Zwiększ głębokość ZWG za konstrukcją (h₁)." },
  },
]

export interface Risk {
  key: ConditionKey
  level: "risk" | "caution"
  text: string
}

export interface Estimate {
  basedOn: string
  perUnit: Partial<Record<ConditionKey, number>>
  unit: string
  /** Ile trzeba zmienić parametr (w kierunku ruchu), aby warunek osiągnął zakres. */
  needed: Array<{ key: ConditionKey; amount: number; text: string }>
  /** Ile można zmienić, zanim inny warunek wyjdzie z zakresu. */
  limits: Array<{ key: ConditionKey; amount: number; text: string }>
  suggestion: string | null
  contradictions: string[]
}

export interface Move {
  id: string
  element: string
  kind: MoveKind
  direction: Direction
  title: string
  action: string
  path: string
  note: string
  current: { value: number; unit: string; label: string } | null
  tracked?: TrackedId
  /** Spodziewana zmiana wykorzystania: + rośnie, − maleje (2 silnie, 1 umiarkowanie). */
  effect: Record<ConditionKey, number>
  helps: ConditionKey[]
  hurts: ConditionKey[]
  risks: Risk[]
  score: number
  /** Najważniejszy cel, któremu służy zmiana. */
  serves: GoalKind
  checks: string[]
  enabler?: { id: string; title: string; blockers: ConditionKey[] }
  estimate?: Estimate
}

export type StrategyStatus = "incomplete" | "fix" | "protect" | "optimize" | "balanced"

export interface Strategy {
  status: StrategyStatus
  headline: string
  goals: ConditionGoal[]
  moves: Move[]
  assumptions: Move[]
  /** Zmiany odrzucone, bo więcej psują niż poprawiają — do wyjaśnienia rankingu. */
  rejected: Move[]
}

function buildMove(def: MoveDef, direction: Direction, run: Run, goals: Map<ConditionKey, ConditionGoal>): Move | null {
  const variant = def[direction]
  if (!variant) return null
  if (direction === "decrease" && def.decrease?.available && !def.decrease.available(run)) return null
  const row = INFLUENCE.find(r => r.element === def.element)
  if (!row) return null
  const sign = direction === "increase" ? 1 : -1
  const effect = {} as Record<ConditionKey, number>
  for (const k of CONDITION_KEYS) effect[k] = -row.effect[k] * sign || 0
  const helps: ConditionKey[] = [], hurts: ConditionKey[] = [], risks: Risk[] = []
  let score = 0, serves: GoalKind = "keep"
  for (const k of CONDITION_KEYS) {
    const e = effect[k], g = goals.get(k)
    if (!e || !g) continue
    const want = WANT[g.goal]
    if (want !== 0) {
      if (Math.sign(e) === want) {
        helps.push(k)
        score += Math.abs(e) * WEIGHT[g.goal]
        if (WEIGHT[g.goal] > WEIGHT[serves]) serves = g.goal
      } else {
        hurts.push(k)
        score -= Math.abs(e) * WEIGHT[g.goal]
      }
      continue
    }
    if (e > 0) {
      const margin = TARGET_MAX - g.u
      if (margin < 5) { risks.push({ key: k, level: "risk", text: `${g.name} (${fmt(g.u)}%) wzrośnie i może przekroczyć 95%.` }); score -= Math.abs(e) }
      else if (margin < 10) { risks.push({ key: k, level: "caution", text: `${g.name} (${fmt(g.u)}%) wzrośnie — kontroluj po przeliczeniu.` }); score -= Math.abs(e) * 0.5 }
    } else {
      const margin = g.u - TARGET_MIN
      if (margin < 5) { risks.push({ key: k, level: "caution", text: `${g.name} (${fmt(g.u)}%) spadnie i może wyjść poniżej 75%.` }); score -= Math.abs(e) * 0.5 }
    }
  }
  return {
    id: `${def.element}:${direction}`, element: def.element, kind: def.kind, direction, title: variant.title, action: variant.action,
    path: def.path, note: row.note, current: def.current?.(run) ?? null, tracked: def.tracked,
    effect, helps, hurts, risks, score, serves,
    checks: CONDITION_KEYS.filter(k => effect[k] !== 0).map(k => CONDITIONS[k].name),
  }
}

/* ───────────────────────────── Szacunek z iteracji ───────────────────────────── */

function estimateFor(move: Move, goals: Map<ConditionKey, ConditionGoal>, observation: Observation): Estimate {
  const sign = move.direction === "increase" ? 1 : -1
  const unit = observation.param.unit
  const amount = (v: number) => `${fmt(v, 2)} ${unit}`
  const perUnit: Partial<Record<ConditionKey, number>> = {}
  const needed: Estimate["needed"] = [], limits: Estimate["limits"] = [], contradictions: string[] = []
  for (const k of CONDITION_KEYS) {
    const s = observation.slope[k]
    const g = goals.get(k)
    if (s == null || !g) continue
    const rate = s * sign
    perUnit[k] = rate
    if (Math.abs(rate) < 1e-6) continue
    const expected = move.effect[k]
    if (expected !== 0 && Math.sign(expected) !== Math.sign(rate) && Math.abs(observation.delta[k] ?? 0) >= 0.5) {
      contradictions.push(`${g.name}: reguła zakłada ${expected > 0 ? "wzrost" : "spadek"}, a Twoje raporty pokazały ${rate > 0 ? "wzrost" : "spadek"}. Decyduje wynik z GEO5.`)
    }
    if (g.goal === "raise" && rate > 0) {
      const need = (TARGET_MIN - g.u) / rate
      needed.push({ key: k, amount: need, text: `${g.name}: ok. ${amount(need)}, aby osiągnąć 75%` })
    }
    if ((g.goal === "lower" || g.goal === "fix") && rate < 0) {
      const need = (g.u - TARGET_MAX) / -rate
      needed.push({ key: k, amount: need, text: `${g.name}: ok. ${amount(need)}, aby zejść do 95%` })
    }
    if (rate > 0 && g.u < TARGET_MAX && g.goal !== "raise") {
      const lim = (TARGET_MAX - g.u) / rate
      limits.push({ key: k, amount: lim, text: `${g.name} osiągnie 95% po ok. ${amount(lim)}` })
    }
    if (rate > 0 && g.goal === "raise" && g.u < TARGET_MAX) {
      const lim = (TARGET_MAX - g.u) / rate
      limits.push({ key: k, amount: lim, text: `${g.name} osiągnie 95% po ok. ${amount(lim)}` })
    }
  }
  limits.sort((a, b) => a.amount - b.amount)
  needed.sort((a, b) => a.amount - b.amount)
  let suggestion: string | null = null
  const firstNeed = needed[0], firstLimit = limits[0]
  if (firstNeed) {
    const step = firstLimit ? Math.min(firstNeed.amount, firstLimit.amount) : firstNeed.amount
    suggestion = firstLimit && firstLimit.amount < firstNeed.amount
      ? `Szacunek liniowy: ${move.title.toLowerCase()} o nie więcej niż ok. ${amount(step)} — dalej ${firstLimit.text.split(" osiągnie")[0].toLowerCase()} przekroczy 95%.`
      : `Szacunek liniowy: ${move.title.toLowerCase()} o ok. ${amount(step)}.`
  }
  const dir = (v: number) => v > 0 ? "zwiększenie" : "zmniejszenie"
  return {
    basedOn: `Iteracje ${observation.fromIndex} → ${observation.toIndex}: ${dir(observation.to - observation.from)} parametru „${observation.param.label}” z ${fmt(observation.from, 2)} na ${fmt(observation.to, 2)} ${unit}.`,
    perUnit, unit, needed, limits, suggestion, contradictions,
  }
}

/* ───────────────────────────── Strategia ───────────────────────────── */

export function strategy(run: Run, a: Analysis = analyze(run), observations: Partial<Record<TrackedId, Observation>> = {}): Strategy {
  const goals = a.rows.map(r => goalOf(r.key, r.u, r.band))
  const byKey = new Map(goals.map(g => [g.key, g]))
  if (a.rows.length < CONDITION_KEYS.length || a.conflicts.length) {
    return { status: "incomplete", headline: "Brakuje pełnych i zgodnych wyników pięciu warunków. Uzupełnij dane w kroku „Dane z raportu”, zanim zaplanujesz zmiany.", goals, moves: [], assumptions: [], rejected: [] }
  }
  const all: Move[] = []
  for (const def of MOVES) for (const dir of ["increase", "decrease"] as const) {
    const m = buildMove(def, dir, run, byKey)
    if (m) all.push(m)
  }
  const useful = (m: Move) => m.helps.length > 0 && m.score > 0
  const rank = (x: Move, y: Move) => WEIGHT[y.serves] - WEIGHT[x.serves] || y.score - x.score
  const design = all.filter(m => m.kind !== "assumption")
  const moves = design.filter(useful).sort(rank)
  const assumptions = all.filter(m => m.kind === "assumption" && useful(m)).sort(rank)
  const rejected = design.filter(m => !useful(m) && m.helps.length > 0)

  // Zmiana zablokowana przez warunek blisko 95%: wskaż wcześniejszy krok, który go odciąży.
  for (const m of moves) {
    const blockers = m.risks.filter(r => r.level === "risk" && m.effect[r.key] > 0).map(r => r.key)
    if (!blockers.length) continue
    const candidates = design
      .filter(c => c.element !== m.element && blockers.every(b => c.effect[b] < 0))
      .filter(c => !CONDITION_KEYS.some(k => c.effect[k] > 0 && (byKey.get(k)!.goal === "fix" || byKey.get(k)!.goal === "lower")))
      .sort((x, y) => blockers.reduce((s, b) => s + x.effect[b] - y.effect[b], 0) || y.score - x.score)
    const best = candidates[0]
    if (best) m.enabler = { id: best.id, title: best.title, blockers }
  }

  for (const m of [...moves, ...assumptions]) {
    const obs = m.tracked ? observations[m.tracked] : undefined
    if (obs) m.estimate = estimateFor(m, byKey, obs)
  }

  const names = (kind: GoalKind) => goals.filter(g => g.goal === kind).map(g => g.name.toLowerCase())
  const fix = names("fix"), lower = names("lower"), raise = names("raise")
  let status: StrategyStatus = "balanced"
  let headline = "Wszystkie pięć warunków mieści się w zakresie 75–95%. Projekt jest zbalansowany — dalsze zmiany nie są potrzebne."
  if (fix.length) { status = "fix"; headline = `Najpierw napraw przekroczenia: ${fix.join(", ")}.` }
  else if (lower.length) { status = "protect"; headline = `Warunki są spełnione, ale ${lower.join(", ")} ${lower.length > 1 ? "mają" : "ma"} mniej niż 5 p.p. zapasu do 100%.` }
  else if (raise.length) { status = "optimize"; headline = `Warunki są spełnione. Rezerwę do wykorzystania ${raise.length > 1 ? "mają" : "ma"}: ${raise.join(", ")}.` }
  if (status !== "balanced" && moves[0]) headline += ` Pierwsza proponowana próba: ${moves[0].enabler ? moves[0].enabler.title.toLowerCase() + ", potem " : ""}${moves[0].title.toLowerCase()}.`
  return { status, headline, goals, moves, assumptions, rejected }
}
