import type { Analysis } from "@/lib/analysis"
import { BANDS } from "@/lib/conditions"
import { CONDITION_KEYS, type ConditionKey } from "@/lib/types"

/** Numer warunku w kolejności CONDITION_KEYS (1 obrót … 5 stateczność). */
export const markerNo = (k: ConditionKey) => CONDITION_KEYS.indexOf(k) + 1

/**
 * Stały schemat poglądowy ściany kątowej z miejscami pięciu sprawdzeń.
 * Nie korzysta z geometrii raportu, więc działa dla każdej ściany i każdego wariantu —
 * zmienia się tylko kolor znaczników (zakres wykorzystania).
 */
export function ConditionsSchema({ analysis }: { analysis: Analysis }) {
  const color = (k: ConditionKey) => {
    const r = analysis.rows.find(x => x.key === k)
    return r ? BANDS[r.band].color : "var(--muted-foreground)"
  }
  const badge = (k: ConditionKey, cx: number, cy: number) => (
    <g key={k}>
      <circle cx={cx} cy={cy} r={13} fill={color(k)} stroke="var(--card)" strokeWidth={3} />
      <text x={cx} y={cy + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">{markerNo(k)}</text>
    </g>
  )
  // Wymiary schematu (stałe): trzon 150–172, stopa 90–270 na wysokości 200–224, ząb pod piętą.
  return (
    <svg viewBox="0 0 400 300" className="mx-auto w-full max-w-[520px]" role="img" aria-label="Schemat ściany kątowej z miejscami sprawdzeń">
      <defs>
        <pattern id="cs-soil" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="var(--muted-foreground)" strokeOpacity="0.18" strokeWidth="1.2" />
        </pattern>
        <marker id="cs-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--foreground)" /></marker>
        <clipPath id="cs-ground"><rect x="10" y="40" width="380" height="250" /></clipPath>
      </defs>

      {/* grunt: za ścianą od korony, przed ścianą niżej */}
      <rect x="172" y="40" width="218" height="250" fill="#f2c94c" fillOpacity="0.14" />
      <rect x="10" y="150" width="162" height="140" fill="url(#cs-soil)" />
      <rect x="172" y="40" width="218" height="250" fill="url(#cs-soil)" />
      <line x1="172" x2="390" y1="40" y2="40" stroke="var(--muted-foreground)" strokeOpacity="0.7" />
      <line x1="10" x2="150" y1="150" y2="150" stroke="var(--muted-foreground)" strokeOpacity="0.7" />

      {/* woda i obciążenie naziomu (poglądowo) */}
      <line x1="174" x2="388" y1="110" y2="110" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="6 4" />
      {[200, 230, 260, 290, 320, 350].map(x => <line key={x} x1={x} x2={x} y1="14" y2="36" stroke="#ec835a" strokeWidth="1.5" markerEnd="url(#cs-arrow)" />)}
      <line x1="192" x2="368" y1="14" y2="14" stroke="#ec835a" strokeWidth="1.5" />

      {/* 5 — kołowa powierzchnia poślizgu */}
      <g clipPath="url(#cs-ground)">
        <circle cx="170" cy="-40" r="300" fill="none" stroke={color("statecznosc")} strokeWidth="2.5" strokeDasharray="8 6" />
      </g>

      {/* konstrukcja */}
      <path d="M150 40 H172 V200 H270 V224 H252 V244 H232 V224 H90 V200 H150 Z" fill="var(--muted-foreground)" fillOpacity="0.28" stroke="var(--foreground)" strokeOpacity="0.6" strokeWidth="1.5" strokeLinejoin="round" />

      {/* 4 — przekrój roboczy trzonu */}
      <line x1="146" x2="176" y1="200" y2="200" stroke={color("trzon")} strokeWidth="4" />
      {badge("trzon", 124, 178)}

      {/* 2 — przesuw */}
      <line x1="84" x2="48" y1="212" y2="212" stroke="var(--foreground)" strokeWidth="2" markerEnd="url(#cs-arrow)" />
      {badge("przesuw", 30, 212)}

      {/* 1 — obrót wokół krawędzi palca */}
      <path d="M 70 222 A 20 20 0 0 0 88 244" fill="none" stroke="var(--foreground)" strokeWidth="1.8" markerEnd="url(#cs-arrow)" />
      {badge("obrot", 66, 250)}

      {/* 3 — nośność podłoża */}
      {[120, 165, 205].map(x => <line key={x} x1={x} x2={x} y1="252" y2="228" stroke={color("nosnosc")} strokeWidth="2.5" markerEnd="url(#cs-arrow)" />)}
      {badge("nosnosc", 165, 282)}

      {badge("statecznosc", 330, 214)}
    </svg>
  )
}
