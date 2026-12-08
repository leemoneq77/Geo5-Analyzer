/**
 * Prognoza wyników wariantu przed przeliczeniem w GEO5.
 *
 * Model jest kalibrowany na raporcie PDF tego samego projektu: korzysta z sił
 * z tabel GEO5 (ciężary, parcie, obciążenie), z momentów i sił w sprawdzeniach
 * oraz z wyników wymiarowania przekroju. Liczy tylko przyrosty względem raportu,
 * więc błąd uproszczeń dotyczy samej zmiany, a nie całego wyniku.
 * Wynik jest szacunkiem — rozstrzyga obliczenie w GEO5.
 */
import { CONDITIONS } from "./conditions"
import { INFLUENCE } from "./analysis"
import type { GuzProject } from "./guz"
import { CONDITION_KEYS, type ConditionKey, type ForceTable, type Run } from "./types"

export type PredictMethod = "model" | "kierunek" | "bez zmian"

export interface ConditionPrediction {
  before: number | null
  after: number | null
  dir: -1 | 0 | 1
  method: PredictMethod
  note: string
}

export interface Prediction {
  basisRunId: string | null
  rows: Record<ConditionKey, ConditionPrediction>
  assumptions: string[]
  warnings: string[]
}

export interface ChangeSet {
  heel?: number
  toe?: number
  stem?: number
  footing?: number
  h?: number
  toothW?: number
  toothD?: number
  water?: number
  q?: number
  rebar?: { count: number; dia: number; cover: number }
  soils: Array<{ name: string; prop: string; delta: number; backfill: boolean; base: boolean }>
}

const toRad = (d: number) => (d * Math.PI) / 180

/** Różnice wartości wariantu względem pliku źródłowego. */
export function changeSet(project: GuzProject, values: Record<string, number>): ChangeSet {
  const out: ChangeSet = { soils: [] }
  const backfillName = project.soils[0]?.name
  for (const f of project.fields) {
    const v = values[f.id]
    if (v == null || Math.abs(v - f.value) < 1e-9) continue
    const d = v - f.value
    if (f.id.startsWith("geom.")) (out as unknown as Record<string, number>)[f.id.slice(5)] = d
    else if (f.id.startsWith("water.")) out.water = d
    else if (f.id.startsWith("surcharge.")) out.q = f.value ? v / f.value : NaN
    else if (f.id.startsWith("soil.")) {
      const [, n, prop] = f.id.split(".")
      const soil = project.soils[Number(n) - 1]
      out.soils.push({ name: soil?.name ?? n, prop, delta: d, backfill: soil?.name === backfillName, base: Number(n) > 1 })
    }
  }
  const rebarFields = project.fields.filter(f => f.group === "zbrojenie" && f.label.includes("trzon"))
  const get = (s: string) => rebarFields.find(f => f.id.endsWith(s))
  const [cnt, dia, cov] = [get(".count"), get(".dia"), get(".cover")]
  if (cnt && dia && cov) {
    const now = { count: values[cnt.id] ?? cnt.value, dia: values[dia.id] ?? dia.value, cover: values[cov.id] ?? cov.value }
    if (now.count !== cnt.value || now.dia !== dia.value || now.cover !== cov.value) out.rebar = now
  }
  return out
}

/* ─────────────────────────── pomocnicze dane z raportu ─────────────────────────── */

function material(run: Run, label: RegExp, fallback: number) {
  const m = run.materials.find(x => label.test(x.label))?.value.match(/-?\d+(?:,\d+)?/)
  return m ? Number(m[0].replace(",", ".")) : fallback
}

function soilAt(run: Run, depth: number) {
  const layer = run.profile.find(l => depth >= l.from - 1e-6 && (l.to == null || depth < l.to - 1e-6)) ?? run.profile[run.profile.length - 1]
  return run.soils.find(s => s.name === layer?.soil) ?? run.soils[0]
}

/** Ciężar pionowego słupa gruntu nad piętą na wysokości y nad płytą (z wodą). */
function unitWeight(run: Run, depth: number) {
  const s = soilAt(run, depth)
  const gamma = s?.gamma ?? 18
  const under = run.waterDepth != null && depth > run.waterDepth
  return under ? (s?.gammaSu ?? ((s?.gammaSat ?? gamma) - 10)) : gamma
}

/** Klin odłamu nad piętą: trójkąt o podstawie L i nachyleniu θ (ograniczony wysokością trzonu). */
function wedge(run: Run, L: number, theta: number, h: number) {
  const Hw = Math.min(h, L * Math.tan(theta))
  const n = 240
  let W = 0, M = 0
  for (let i = 0; i < n; i++) {
    const y = ((i + 0.5) / n) * Hw
    const width = L * (1 - y / (L * Math.tan(theta)))
    const g = unitWeight(run, h - y)
    const dW = g * width * (Hw / n)
    W += dW
    M += dW * width / 2
  }
  return { W, xc: W ? M / W : 0 }
}

function solveTheta(run: Run, L: number, h: number, target: number) {
  let lo = toRad(5), hi = toRad(89.5)
  if (wedge(run, L, hi, h).W < target) return null
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (wedge(run, L, mid, h).W < target) lo = mid; else hi = mid
  }
  return (lo + hi) / 2
}

const isWeight = (name: string) => /^Ciężar/i.test(name)
const isActive = (name: string) => /^Parcie czynne/i.test(name)

interface CaseState { label: string; mres: number; movr: number; hres: number; hact: number; nsum: number; kp: number; table: ForceTable }

function tableFor(run: Run, label: string) {
  return run.forces.find(t => label === `${t.title} · ${t.combo}`) ?? run.forces.find(t => label.endsWith(t.combo) && !/Wymiarowanie/i.test(t.title))
}

/** Współczynnik obciążeń parcia w danej kombinacji, odtworzony z momentu utrzymującego. */
function pressureFactor(t: ForceTable, mres: number) {
  const wM = t.rows.filter(r => isWeight(r.name)).reduce((s, r) => s + r.fvert * r.xvert, 0)
  const pM = t.rows.filter(r => !isWeight(r.name)).reduce((s, r) => s + r.fvert * r.xvert, 0)
  const k = pM > 0 ? (mres - wM) / pM : 1
  return k > 0.8 && k < 2 ? k : 1
}

/** Tarcie i spójność w podstawie: dopasowanie γφ do H_res z raportu. */
function baseFriction(run: Run, nsum: number, hres: number, B: number) {
  const s = soilAt(run, (run.geometry.height ?? 0) + 1e-3)
  if (!s?.phi) return { mu: nsum ? hres / nsum : 0, c: 0, fitted: false }
  let best = { mu: 0, c: 0, err: Infinity }
  for (const g of [1, 1.25, 1.4]) {
    const mu = Math.tan(Math.atan(Math.tan(toRad(s.phi)) / g)), c = (s.c ?? 0) / g
    const err = Math.abs(nsum * mu + c * B - hres) / hres
    if (err < best.err) best = { mu, c, err }
  }
  return best.err < 0.08 ? { mu: best.mu, c: best.c, fitted: true } : { mu: nsum ? hres / nsum : 0, c: 0, fitted: false }
}

/* ─────────────────────────── wymiarowanie przekroju (EN 1992-1-1) ─────────────────────────── */

export function sectionCapacity(o: { b: number; h: number; count: number; dia: number; cover: number; fck: number; fyk: number }) {
  const As = o.count * Math.PI * o.dia ** 2 / 4 // mm²/m
  const d = o.h - o.cover / 1000 - o.dia / 2000 // m
  const fyd = o.fyk / 1.15, fcd = o.fck / 1.5
  const F = As * fyd / 1000 // kN
  const x = F / (0.8 * fcd * 1000 * o.b) // m
  const mRd = F * (d - 0.4 * x)
  const k = Math.min(2, 1 + Math.sqrt(0.2 / d))
  const rho = Math.min(0.02, As / (o.b * 1e6 * d))
  const vmin = 0.035 * k ** 1.5 * Math.sqrt(o.fck)
  const vRd = Math.max(0.12 * k * Math.cbrt(100 * rho * o.fck), vmin) * o.b * d * 1000
  return { As, d, x, mRd, vRd, rho: rho * 100 }
}

/* ─────────────────────────── prognoza ─────────────────────────── */

export function predict(project: GuzProject, values: Record<string, number>, run: Run | null): Prediction {
  const cs = changeSet(project, values)
  const rows = {} as Record<ConditionKey, ConditionPrediction>
  for (const k of CONDITION_KEYS) rows[k] = { before: run?.conditions[k].utilization ?? null, after: run?.conditions[k].utilization ?? null, dir: 0, method: "bez zmian", note: "Zmiana nie wpływa bezpośrednio na ten warunek." }
  const pred: Prediction = { basisRunId: run?.id ?? null, rows, assumptions: [], warnings: [] }
  const any = Object.keys(cs).some(k => k !== "soils" && (cs as unknown as Record<string, unknown>)[k] != null) || cs.soils.length
  if (!any) { for (const k of CONDITION_KEYS) rows[k].note = "Brak zmian względem pliku źródłowego."; return pred }

  // Kierunki z jakościowej macierzy wpływu (gdy brak modelu liczbowego).
  const dirs: Record<ConditionKey, number> = { obrot: 0, przesuw: 0, nosnosc: 0, trzon: 0, statecznosc: 0 }
  const notes: Record<ConditionKey, string[]> = { obrot: [], przesuw: [], nosnosc: [], trzon: [], statecznosc: [] }
  const influence = (element: string, sign: number, why: string) => {
    const row = INFLUENCE.find(r => r.element === element)
    if (!row) return
    for (const k of CONDITION_KEYS) if (row.effect[k]) { dirs[k] += -Math.sign(row.effect[k]) * sign; notes[k].push(why) }
  }
  if (cs.heel) influence("Szerokość pięty", Math.sign(cs.heel), `pięta ${cs.heel > 0 ? "dłuższa" : "krótsza"}`)
  if (cs.toe) influence("Szerokość palca", Math.sign(cs.toe), `palec ${cs.toe > 0 ? "dłuższy" : "krótszy"}`)
  if (cs.stem) influence("Grubość trzonu", Math.sign(cs.stem), `trzon ${cs.stem > 0 ? "grubszy" : "cieńszy"}`)
  if (cs.footing) influence("Grubość stopy", Math.sign(cs.footing), `płyta ${cs.footing > 0 ? "grubsza" : "cieńsza"}`)
  if (cs.toothD || cs.toothW) influence("Odsadzka pionowa (ząb)", Math.sign((cs.toothD ?? 0) + (cs.toothW ?? 0)), "większy ząb")
  if (cs.h) for (const k of CONDITION_KEYS) { dirs[k] += Math.sign(cs.h); notes[k].push(`ściana ${cs.h > 0 ? "wyższa" : "niższa"}`) }
  if (cs.water) for (const k of CONDITION_KEYS) { dirs[k] -= Math.sign(cs.water); notes[k].push(cs.water > 0 ? "woda niżej (mniejsze parcie wody)" : "woda wyżej (większe parcie wody)") }
  if (cs.q && cs.q !== 1) for (const k of CONDITION_KEYS) { dirs[k] += Math.sign(cs.q - 1); notes[k].push(cs.q > 1 ? "większe obciążenie naziomu" : "mniejsze obciążenie naziomu") }
  for (const s of cs.soils) {
    const helps = (s.prop === "phi" || s.prop === "c" || s.prop === "delta") ? Math.sign(s.delta) : s.prop === "gamma" || s.prop === "gammaSat" ? (s.backfill ? -Math.sign(s.delta) : Math.sign(s.delta)) : 0
    const keys: ConditionKey[] = s.base ? ["przesuw", "nosnosc", "statecznosc"] : ["obrot", "przesuw", "nosnosc", "trzon", "statecznosc"]
    for (const k of keys) { dirs[k] -= helps; notes[k].push(`${s.name.split(" - ")[0]}: ${s.prop} ${s.delta > 0 ? "↑" : "↓"}`) }
  }
  if (cs.rebar) { dirs.trzon += 0; notes.trzon.push("zmiana zbrojenia trzonu") }

  for (const k of CONDITION_KEYS) {
    if (!notes[k].length) continue
    const d = Math.sign(dirs[k]) as -1 | 0 | 1
    rows[k] = { ...rows[k], after: null, dir: d, method: "kierunek",
      note: (d > 0 ? "Wykorzystanie powinno wzrosnąć" : d < 0 ? "Wykorzystanie powinno zmaleć" : "Efekty się znoszą — wynik trudno przewidzieć") + ` (${[...new Set(notes[k])].join(", ")}).` }
  }

  if (!run) {
    pred.warnings.push("Brak powiązanego raportu PDF — prognoza pokazuje tylko kierunki zmian. Połącz plik z raportem tego samego wariantu, aby dostać liczby.")
    return pred
  }

  /* ── model liczbowy: obrót i przesuw ── */
  const g = run.geometry
  const B = g.baseWidth ?? 0, t = g.footingThickness ?? 0, stemB = g.stemBottom ?? 0, toe = g.toe ?? 0, heel = g.heel ?? 0
  const hStem = (g.height ?? 0) - t
  const gc = material(run, /Ciężar objętościowy konstrukcji/i, 25)
  const onlyModelled = !cs.stem && !cs.footing && !cs.h && !cs.toothD && !cs.toothW && !cs.water && !cs.soils.length
  const tooth = g.tooth
  const toothAtHeel = tooth != null && Math.abs(tooth.x + tooth.width - (g.points.length ? Math.max(...g.points.map(p => p[0])) : 0)) < 1e-6
  const toothW = tooth ? tooth.width * tooth.depth * gc : 0
  const front = run.frontSoil
  const frontSoil = run.soils.find(s => s.name === front?.soil)
  const assumptions = new Set<string>()

  const states: CaseState[] = []
  for (const key of ["obrot", "przesuw"] as const) {
    for (const c of run.conditions[key].cases) {
      if (c.acting == null || c.resisting == null) continue
      const tb = tableFor(run, c.label)
      if (!tb) continue
      let st = states.find(s => s.label === c.label)
      if (!st) {
        st = { label: c.label, mres: NaN, movr: NaN, hres: NaN, hact: NaN, nsum: 0, kp: 1, table: tb }
        states.push(st)
      }
      if (key === "obrot") { st.mres = c.resisting; st.movr = c.acting } else { st.hres = c.resisting; st.hact = c.acting }
    }
  }
  for (const st of states) {
    st.kp = Number.isFinite(st.mres) ? pressureFactor(st.table, st.mres) : 1
    st.nsum = st.table.rows.reduce((s, r) => s + r.fvert * (isWeight(r.name) ? 1 : st.kp), 0)
  }

  const canModel = states.length > 0 && B > 0 && onlyModelled
  if (canModel) {
    for (const st of states) {
      const fr = Number.isFinite(st.hres) ? baseFriction(run, st.nsum, st.hres, B) : { mu: 0, c: 0, fitted: false }
      if (!fr.fitted) assumptions.add("Opór podstawy zmienia się proporcjonalnie do sumy sił pionowych (nie udało się odtworzyć φd i cd z raportu).")
      let dM = 0, dN = 0, dH = 0
      if (cs.heel) {
        const L1 = heel + cs.heel
        // Płyta pod nową częścią pięty i przesunięty ząb.
        const strip = cs.heel * t * gc
        dM += strip * (B + cs.heel / 2) + (toothAtHeel ? toothW * cs.heel : 0)
        dN += strip
        // Klin odłamu nad piętą — nachylenie odtworzone z ciężaru w tabeli GEO5.
        const wRow = st.table.rows.find(r => /klin/i.test(r.name))
        if (wRow && heel > 0) {
          const theta = solveTheta(run, heel, hStem, wRow.fvert)
          if (theta) {
            const w0 = wedge(run, heel, theta, hStem), w1 = wedge(run, L1, theta, hStem)
            const toBack = toe + stemB
            const cal = wRow.xvert / (toBack + w0.xc)
            dM += w1.W * (toBack + w1.xc) * cal - wRow.fvert * wRow.xvert
            dN += w1.W - wRow.fvert
            assumptions.add(`Klin odłamu: nachylenie ${(theta * 180 / Math.PI).toFixed(1)}° odtworzone z ciężaru ${wRow.fvert.toFixed(2)} kN/m w raporcie.`)
          }
        } else {
          const col = Array.from({ length: 40 }, (_, i) => unitWeight(run, (i + 0.5) / 40 * hStem)).reduce((s, v) => s + v, 0) / 40 * hStem
          dM += col * cs.heel * (B + cs.heel / 2); dN += col * cs.heel
          assumptions.add("Grunt nad piętą liczony jako pionowy słup (raport nie podaje klina odłamu).")
        }
        // Pionowa składowa parcia działa dalej od krawędzi palca.
        const pv = st.table.rows.filter(r => isActive(r.name)).reduce((s, r) => s + r.fvert, 0)
        dM += pv * st.kp * cs.heel
        dH += fr.c * cs.heel
        assumptions.add("Pozioma składowa parcia czynnego po zmianie pięty — bez zmian (przybliżenie).")
      }
      if (cs.toe) {
        // Wszystkie ramiona sił pionowych rosną o ΔT względem nowej krawędzi palca.
        const strip = cs.toe * t * gc + cs.toe * Math.max(0, (front?.h ?? 0) - t) * (frontSoil?.gamma ?? 18)
        dM += st.nsum * cs.toe + strip * cs.toe / 2
        dN += strip
        dH += fr.c * cs.toe
      }
      if (cs.q && cs.q !== 1 && Number.isFinite(cs.q)) {
        const names = run.surcharges.map(s => s.name)
        for (const r of st.table.rows.filter(r => names.includes(r.name))) {
          const f = cs.q - 1
          st.movr += f * r.fhor * Math.abs(r.zhor) * st.kp
          st.hact += f * r.fhor * st.kp
          dM += f * r.fvert * r.xvert * st.kp
          dN += f * r.fvert * st.kp
        }
        assumptions.add("Siły od obciążenia naziomu skalowane proporcjonalnie do wartości q.")
      }
      st.mres += dM
      st.nsum += dN
      st.hres += fr.mu * dN + dH
    }
    const max = (vals: number[]) => vals.length ? Math.max(...vals) : null
    const uO = max(states.filter(s => Number.isFinite(s.mres) && s.mres > 0).map(s => (s.movr / s.mres) * 100))
    const uP = max(states.filter(s => Number.isFinite(s.hres) && s.hres > 0).map(s => (s.hact / s.hres) * 100))
    if ((cs.heel || cs.toe || (cs.q && cs.q !== 1)) && uO != null) rows.obrot = { ...rows.obrot, after: uO, dir: Math.sign(uO - (rows.obrot.before ?? uO)) as -1 | 0 | 1, method: "model", note: "M_ovr / M_res po przeliczeniu sił z tabel GEO5 dla każdej kombinacji." }
    if ((cs.heel || cs.toe || (cs.q && cs.q !== 1)) && uP != null) rows.przesuw = { ...rows.przesuw, after: uP, dir: Math.sign(uP - (rows.przesuw.before ?? uP)) as -1 | 0 | 1, method: "model", note: "H_act / H_res; opór podstawy z tarcia i spójności dopasowanych do raportu." }

    /* ── nośność podłoża ── */
    const br = run.bearing
    const row = [...br.rows].sort((a, b) => b.stress - a.stress)[0]
    if ((cs.heel || cs.toe) && row && br.rd && B > 0) {
      const gF = 1.35
      const e0 = row.eccentricity * B
      const cal = row.stress / (row.normal / (B - 2 * e0))
      let N = row.normal, M = N * e0, Bn = B
      const st0 = states[0]
      if (cs.heel) {
        const wRow = st0?.table.rows.find(r => /klin/i.test(r.name))
        const dW = cs.heel * t * gc + (wRow ? Math.max(0, wedgeDelta(run, heel, cs.heel, hStem, wRow.fvert)) : 0)
        const pv = st0?.table.rows.filter(r => isActive(r.name)).reduce((s, r) => s + r.fvert, 0) ?? 0
        M = M + N * cs.heel / 2 - gF * dW * B / 2 - gF * pv * cs.heel
        N += gF * dW
        Bn += cs.heel
      }
      if (cs.toe) {
        const dW = cs.toe * t * gc + cs.toe * Math.max(0, (front?.h ?? 0) - t) * (frontSoil?.gamma ?? 18)
        M = M - N * cs.toe / 2 + gF * dW * Bn / 2
        N += gF * dW
        Bn += cs.toe
      }
      const e = Math.abs(M / N)
      const sigma = cal * N / Math.max(0.05, Bn - 2 * e)
      const u = (sigma / br.rd) * 100
      rows.nosnosc = { ...rows.nosnosc, after: u, dir: Math.sign(u - (rows.nosnosc.before ?? u)) as -1 | 0 | 1, method: "model",
        note: `σ ≈ ${sigma.toFixed(1)} kPa przy R_d = ${br.rd} kPa; mimośród e/B ≈ ${(e / Bn).toFixed(3)}${br.eAlw ? ` (dopuszczalny ${br.eAlw})` : ""}.` }
      if (br.eAlw && e / Bn > br.eAlw) pred.warnings.push(`Mimośród po zmianie (e/B ≈ ${(e / Bn).toFixed(3)}) może przekroczyć wartość dopuszczalną ${br.eAlw}.`)
      assumptions.add("Nośność: prostokątny rozkład naprężeń, współczynnik 1,35 dla dodanych ciężarów, kalibracja do σ z raportu.")
    }
  } else if (states.length && !onlyModelled) {
    pred.assumptions.push("Ten wariant zmienia wymiary lub parametry, których model liczbowy nie obejmuje. Dla obrotu, przesuwu i nośności pokazano kierunek zmiany.")
  }

  /* ── wymiarowanie trzonu ── */
  const s = run.stem
  if (s && s.mEd && s.vEd && s.height && (cs.rebar || cs.stem || (cs.q && cs.q !== 1))) {
    const fck = material(run, /fck/i, 20), fyk = material(run, /fyk/i, 500)
    const m = s.reinforcement.match(/(\d+)\s*profil\s*(\d+(?:,\d+)?)\s*mm,\s*otulina\s*(\d+(?:,\d+)?)/i)
    const base = m ? { count: Number(m[1]), dia: Number(m[2].replace(",", ".")), cover: Number(m[3].replace(",", ".")) } : null
    if (base) {
      const now = cs.rebar ?? base
      const b0 = sectionCapacity({ b: s.width ?? 1, h: s.height, ...base, fck, fyk })
      const b1 = sectionCapacity({ b: s.width ?? 1, h: s.height + (cs.stem ?? 0), ...now, fck, fyk })
      // Kalibracja do nośności z raportu (różnice w zaokrągleniach i współczynnikach).
      const cm = s.mRd ? s.mRd / b0.mRd : 1, cv = s.vRd ? s.vRd / b0.vRd : 1
      let mEd = s.mEd, vEd = s.vEd
      if (cs.q && cs.q !== 1) {
        const tb = run.forces.find(f => /Wymiarowanie/i.test(f.title))
        const park = tb?.rows.find(r => run.surcharges.some(x => x.name === r.name))
        if (tb && park) {
          const sum = tb.rows.reduce((a, r) => a + r.fhor * Math.abs(r.zhor), 0)
          const k = sum ? s.mEd / sum : 1.35
          mEd += (cs.q - 1) * park.fhor * Math.abs(park.zhor) * k
          vEd += (cs.q - 1) * park.fhor * k
        }
      }
      const uM = mEd / (b1.mRd * cm) * 100, uV = vEd / (b1.vRd * cv) * 100
      const u = Math.max(uM, uV)
      rows.trzon = { ...rows.trzon, after: u, dir: Math.sign(u - (rows.trzon.before ?? u)) as -1 | 0 | 1, method: "model",
        note: `${now.count} × ⌀${now.dia} mm (As = ${b1.As.toFixed(0)} mm²/m): M_Rd ≈ ${(b1.mRd * cm).toFixed(1)} kNm, V_Rd ≈ ${(b1.vRd * cv).toFixed(1)} kN; decyduje ${uM >= uV ? "zginanie" : "ścinanie"}.` }
      if (s.rhoMin && b1.rho < s.rhoMin) pred.warnings.push(`Stopień zbrojenia ≈ ${b1.rho.toFixed(2)}% jest mniejszy od ρmin = ${s.rhoMin}%.`)
      if (s.xMax && b1.x > s.xMax) pred.warnings.push(`Wysokość strefy ściskanej x ≈ ${b1.x.toFixed(3)} m przekracza x_max = ${s.xMax} m.`)
      if (cs.rebar && cs.rebar.count > 0 && 1000 / cs.rebar.count < cs.rebar.dia + 20) pred.warnings.push("Rozstaw prętów jest bardzo mały — sprawdź wykonalność.")
      assumptions.add(`Trzon: EN 1992-1-1, fck = ${fck} MPa, fyk = ${fyk} MPa, M_Ed i V_Ed z raportu${cs.q && cs.q !== 1 ? " (skorygowane o zmianę q)" : ""}.`)
    }
  }

  pred.assumptions.push(...assumptions)
  if (!onlyModelled && states.length) pred.warnings.push("Część zmian ma tylko prognozę kierunku. Liczby poda dopiero GEO5.")
  return pred
}

function wedgeDelta(run: Run, heel: number, d: number, h: number, w0: number) {
  const theta = solveTheta(run, heel, h, w0)
  if (!theta) return 0
  return wedge(run, heel + d, theta, h).W - w0
}

export const methodLabel: Record<PredictMethod, string> = { model: "obliczone", kierunek: "kierunek", "bez zmian": "bez zmian" }

export function predictionSummary(p: Prediction) {
  const items = CONDITION_KEYS.map(k => ({ key: k, name: CONDITIONS[k].short, ...p.rows[k] }))
  return items
}
