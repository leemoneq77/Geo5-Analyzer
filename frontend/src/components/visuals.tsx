import { Info, Scale, ShieldAlert, ShieldCheck, Target, TrendingDown, TrendingUp } from "lucide-react"
import type { ReactNode } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { fmt, pct, type Analysis, type ConditionRow } from "@/lib/analysis"
import { BANDS, bandOf, CONDITIONS, type Band } from "@/lib/conditions"
import type { ConditionKey, Geometry } from "@/lib/types"
import { cn } from "@/lib/utils"

const SCALE_MAX = 110
const SEGMENTS: Array<[number, number, Band]> = [[0, 60, "strong"], [60, 75, "moderate"], [75, 95, "optimal"], [95, 100, "near"], [100, SCALE_MAX, "fail"]]

/** Ikona ⓘ z objaśnieniem w dymku — tekst tylko na żądanie. */
export function InfoTip({ children }: { children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground hover:text-foreground" aria-label="Wyjaśnienie">
          <Info className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-left leading-relaxed">{children}</TooltipContent>
    </Tooltip>
  )
}

/** Prosty pasek 0–110 %: wypełnienie w kolorze zakresu, zielony pas celu 75–95 % i kreska 100 %. */
export function LinearMeter({ value, className }: { value: number | null; className?: string }) {
  const pos = (u: number) => `${(Math.min(Math.max(u, 0), SCALE_MAX) / SCALE_MAX) * 100}%`
  return (
    <div className={cn("relative h-2.5 w-full rounded-full bg-muted", className)}>
      <div className="absolute inset-y-0 bg-emerald-500/20" style={{ left: pos(75), width: `${(20 / SCALE_MAX) * 100}%` }} />
      {value != null && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: pos(value), background: BANDS[bandOf(value)].color }} />}
      <div className="absolute -inset-y-1 w-0.5 rounded bg-foreground/70" style={{ left: pos(100) }} />
    </div>
  )
}

/** Kafelek warunku: nazwa, wartość, prosty pasek i zapas. */
export function ConditionTile({ name, row, onClick }: { name: string; row: ConditionRow | undefined; onClick?: () => void }) {
  const role = row?.limiting ? "ogranicza" : row?.largestReserve ? "rezerwa" : null
  return (
    <button type="button" onClick={onClick} className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/40">
      <p className="min-h-[2.5em] text-sm font-medium leading-tight">{name}</p>
      <p className="text-3xl font-semibold tabular-nums">{row ? fmt(row.u) : "—"}<span className="ml-1 text-base font-normal text-muted-foreground">%</span></p>
      <LinearMeter value={row?.u ?? null} />
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <p className="text-xs text-muted-foreground tabular-nums">{row ? `zapas ${fmt(row.reserve)} p.p.` : "brak wyniku"}</p>
        {role && <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", role === "ogranicza" ? "bg-foreground text-background" : "bg-muted text-muted-foreground")}>{role}</span>}
      </div>
    </button>
  )
}

/* ───────────── Kafelki statusu ───────────── */

export function StatusTiles({ analysis }: { analysis: Analysis }) {
  const lim = analysis.limiting[0]
  const res = analysis.reserve[0]
  const tiles = [
    { icon: analysis.satisfied ? ShieldCheck : ShieldAlert, tone: analysis.satisfied ? "text-emerald-600" : "text-destructive", label: "Bezpieczeństwo", value: analysis.complete ? (analysis.satisfied ? "spełnia" : "przekroczenie") : "brak danych" },
    { icon: TrendingUp, tone: "text-foreground", label: "Ogranicza", value: lim ? `${CONDITIONS[lim.key].short} ${fmt(lim.u)} %` : "—" },
    { icon: TrendingDown, tone: "text-[#2a78d6]", label: "Rezerwa", value: res ? `${CONDITIONS[res.key].short} ${fmt(res.u)} %` : "—" },
    { icon: Scale, tone: analysis.spread > 30 ? "text-amber-600" : "text-emerald-600", label: "Rozrzut", value: `${fmt(analysis.spread)} p.p.` },
    { icon: Target, tone: "text-emerald-600", label: "W celu", value: `${analysis.inTarget} / 5` },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
      {tiles.map(t => (
        <div key={t.label} className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted"><t.icon className={cn("size-5", t.tone)} /></div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className="truncate font-semibold tabular-nums">{t.value}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ───────────── Mini wykres wariantu ───────────── */

/** Pięć pionowych słupków — „odcisk” wariantu na karcie. */
export function MiniBars({ values, height = 56 }: { values: Partial<Record<ConditionKey, number>>; height?: number }) {
  const keys: ConditionKey[] = ["obrot", "przesuw", "nosnosc", "trzon", "statecznosc"]
  return (
    <div className="relative flex items-end gap-1.5" style={{ height }}>
      <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-foreground/30" style={{ bottom: `${(100 / SCALE_MAX) * 100}%` }} />
      <span className="pointer-events-none absolute inset-x-0 bg-emerald-500/10" style={{ bottom: `${(75 / SCALE_MAX) * 100}%`, height: `${(20 / SCALE_MAX) * 100}%` }} />
      {keys.map(k => {
        const u = values[k]
        return (
          <div key={k} className="flex flex-1 flex-col items-center justify-end" style={{ height: "100%" }} title={`${CONDITIONS[k].name}: ${pct(u)}`}>
            <div className="w-full rounded-t-sm" style={{ height: `${u != null ? (Math.min(u, SCALE_MAX) / SCALE_MAX) * 100 : 3}%`, background: u != null ? BANDS[bandOf(u)].color : "var(--border)" }} />
          </div>
        )
      })}
    </div>
  )
}

/* ───────────── Schemat elementu konstrukcji ───────────── */

/** Schemat ściany kątowej z podświetlonym elementem i kierunkiem zmiany. */
export function ElementDiagram({ element, direction, className }: { element: string; direction: "increase" | "decrease"; className?: string }) {
  const hi = "#2a78d6"
  const plus = direction === "increase"
  const sign = plus ? "+" : "−"
  const H = (on: boolean) => (on ? { fill: hi, fillOpacity: 0.85 } : { fill: "var(--muted-foreground)", fillOpacity: 0.25 })
  const is = (name: string) => element.startsWith(name)
  const arrowH = (x1: number, x2: number, y: number) => <line x1={x1} x2={x2} y1={y} y2={y} stroke={hi} strokeWidth={2.5} markerEnd="url(#ed-arrow)" />
  const arrowV = (x: number, y1: number, y2: number) => <line x1={x} x2={x} y1={y1} y2={y2} stroke={hi} strokeWidth={2.5} markerEnd="url(#ed-arrow)" />
  return (
    <svg viewBox="0 0 180 130" className={cn("w-full", className)} aria-label={`${element} ${plus ? "zwiększyć" : "zmniejszyć"}`}>
      <defs><marker id="ed-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill={hi} /></marker></defs>
      {/* grunt za ścianą i woda */}
      <rect x={76} y={14} width={94} height={70} fill="#f2c94c" fillOpacity={0.12} />
      <line x1={76} x2={170} y1={14} y2={14} stroke="var(--muted-foreground)" strokeOpacity={0.6} />
      <line x1={10} x2={60} y1={66} y2={66} stroke="var(--muted-foreground)" strokeOpacity={0.6} />
      {is("Drenaż") ? (
        <g><line x1={78} x2={168} y1={40} y2={40} stroke="#38bdf8" strokeDasharray="4 3" strokeOpacity={0.5} /><line x1={78} x2={168} y1={58} y2={58} stroke="#38bdf8" strokeWidth={2} strokeDasharray="4 3" />{arrowV(150, 42, 55)}</g>
      ) : <line x1={78} x2={168} y1={40} y2={40} stroke="#38bdf8" strokeDasharray="4 3" strokeOpacity={0.6} />}
      {/* trzon, stopa, pięta, palec, ząb */}
      <rect x={62} y={14} width={14} height={70} {...H(is("Grubość trzonu") || is("Zbrojenie"))} />
      <rect x={30} y={84} width={32} height={14} {...H(is("Szerokość palca") || is("Grubość stopy"))} />
      <rect x={62} y={84} width={14} height={14} {...H(is("Grubość stopy"))} />
      <rect x={76} y={84} width={70} height={14} {...H(is("Szerokość pięty") || is("Grubość stopy"))} />
      <rect x={130} y={98} width={16} height={12} {...H(is("Odsadzka"))} />
      {is("Zbrojenie") && <line x1={73} x2={73} y1={18} y2={92} stroke="#fff" strokeWidth={1.5} strokeDasharray="3 2" />}
      {/* strzałki zmian */}
      {is("Szerokość pięty") && (plus ? arrowH(148, 168, 91) : arrowH(168, 150, 91))}
      {is("Szerokość palca") && (plus ? arrowH(28, 10, 91) : arrowH(10, 27, 91))}
      {is("Grubość trzonu") && (plus ? arrowH(60, 46, 40) : arrowH(44, 60, 40))}
      {is("Grubość stopy") && (plus ? arrowV(18, 98, 116) : arrowV(18, 116, 100))}
      {is("Odsadzka") && (plus ? arrowV(138, 111, 126) : arrowV(138, 126, 112))}
      {is("Głębokość posadowienia") && (<g><rect x={30} y={84} width={116} height={14} fill={hi} fillOpacity={0.35} />{plus ? arrowV(100, 100, 124) : arrowV(100, 124, 102)}</g>)}
      <circle cx={162} cy={118} r={10} fill={hi} />
      <text x={162} y={122.5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">{sign}</text>
    </svg>
  )
}

/* ───────────── Przekrój ze schematycznych wymiarów ───────────── */

/** Wielokąt ściany z wymiarów (działa także dla wariantów wpisanych ręcznie). */
export function polygonFromDims(g: Geometry): Array<[number, number]> | null {
  const { height: H, footingThickness: t, heel, toe, stemTop, stemBottom } = g
  if (H == null || t == null || heel == null || toe == null || stemBottom == null) return null
  const st = stemTop ?? stemBottom
  const ft = H - t
  const pts: Array<[number, number]> = [[0, 0], [0, ft], [heel, ft], [heel, H]]
  if (g.tooth && g.tooth.depth > 0) {
    const tx = Math.min(g.tooth.x, heel - g.tooth.width)
    pts.push([tx + g.tooth.width, H], [tx + g.tooth.width, H + g.tooth.depth], [tx, H + g.tooth.depth], [tx, H])
  }
  pts.push([-(stemBottom + toe), H], [-(stemBottom + toe), ft], [-stemBottom, ft], [-st, 0])
  return pts
}

/** Dwa przekroje nałożone na siebie: przed (szary kontur) i po (niebieski). */
export function SectionOverlay({ before, after }: { before: Geometry; after: Geometry }) {
  const pa = polygonFromDims(before)
  const pb = polygonFromDims(after)
  if (!pa || !pb) return <p className="py-8 text-center text-sm text-muted-foreground">Brak wymiarów do narysowania przekroju.</p>
  const all = [...pa, ...pb]
  const minX = Math.min(...all.map(p => p[0])) - 0.4
  const maxX = Math.max(...all.map(p => p[0])) + 0.4
  const maxZ = Math.max(...all.map(p => p[1])) + 0.3
  const W = 400
  const s = W / (maxX - minX)
  const H = (maxZ + 0.3) * s
  const path = (pts: Array<[number, number]>) => pts.map(([x, z]) => `${(x - minX) * s},${(z + 0.3) * s}`).join(" ")
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto h-[280px] w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Przekrój przed i po zmianie">
        <polygon points={path(pa)} fill="var(--muted-foreground)" fillOpacity={0.12} stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="5 4" />
        <polygon points={path(pb)} fill="#2a78d6" fillOpacity={0.18} stroke="#2a78d6" strokeWidth={2} />
      </svg>
      <div className="mt-2 flex justify-center gap-5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2"><span className="h-0 w-5 border-t-2 border-dashed border-muted-foreground" />przed</span>
        <span className="inline-flex items-center gap-2"><span className="h-0 w-5 border-t-2 border-[#2a78d6]" />po</span>
      </div>
    </div>
  )
}

/* ───────────── Wykres hantlowy przed → po ───────────── */

export function Dumbbell({ rows }: { rows: Array<{ key: ConditionKey; name: string; a: number | null; b: number | null; delta: number | null }> }) {
  const W = 720, left = 150, right = 70, rowH = 42, top = 30
  const x = (u: number) => left + (Math.min(Math.max(u, 0), SCALE_MAX) / SCALE_MAX) * (W - left - right)
  const H = top + rows.length * rowH + 24
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Wykorzystanie przed i po zmianie">
      <defs><marker id="db-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--foreground)" /></marker></defs>
      {SEGMENTS.map(([a, b, bd]) => <rect key={bd} x={x(a)} y={top - 8} width={x(b) - x(a)} height={rows.length * rowH} fill={BANDS[bd].color} fillOpacity={0.08} />)}
      {[0, 25, 50, 75, 95, 100].map(v => (
        <g key={v}>
          <line x1={x(v)} x2={x(v)} y1={top - 8} y2={top - 8 + rows.length * rowH} stroke="var(--foreground)" strokeOpacity={v === 100 ? 0.5 : 0.12} />
          <text x={x(v)} y={top - 14} textAnchor="middle" fontSize={12} fill="var(--muted-foreground)">{v}</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = top + i * rowH + rowH / 2 - 8
        const moved = r.a != null && r.b != null && Math.abs(r.b - r.a) >= 0.3
        return (
          <g key={r.key}>
            <text x={left - 16} y={y + 5} textAnchor="end" fontSize={14} fontWeight={600} fill="var(--foreground)">{r.name}</text>
            {r.a != null && r.b != null && moved && <line x1={x(r.a)} x2={x(r.b) + (r.b > r.a ? -9 : 9)} y1={y} y2={y} stroke="var(--foreground)" strokeOpacity={0.6} strokeWidth={2} markerEnd="url(#db-arrow)" />}
            {r.a != null && <circle cx={x(r.a)} cy={y} r={7} fill="var(--card)" stroke="var(--muted-foreground)" strokeWidth={2.5} />}
            {r.b != null && <circle cx={x(r.b)} cy={y} r={8} fill={BANDS[bandOf(r.b)].color} stroke="var(--card)" strokeWidth={2} />}
            <text x={W - right + 14} y={y + 5} fontSize={14} fontWeight={700} fill={r.delta == null ? "var(--muted-foreground)" : r.b != null && r.b > 100 ? BANDS.fail.color : "var(--foreground)"}>
              {r.delta == null ? "—" : Math.abs(r.delta) < 0.05 ? "0" : `${r.delta > 0 ? "+" : ""}${fmt(r.delta)}`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
