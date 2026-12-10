import { AnimatePresence, motion } from "motion/react"
import { useEffect, useState } from "react"
import { AppLogo } from "@/components/common/AppLogo"
import { EASE_OUT } from "@/components/common/motion"
import { BANDS, bandOf, CONDITIONS } from "@/domain/assessment/conditions"
import { CONDITION_KEYS, type ConditionKey } from "@/domain/types"

/** Trzy przeliczenia w GEO5: od niespełnionego przesuwu do wszystkich warunków w paśmie 75–95%. */
const ITERATIONS: Array<{ title: string; text: string; u: Record<ConditionKey, number> }> = [
  { title: "Odczyt raportu PDF z GEO5", text: "Pięć warunków nośności z jednego pliku — z odnośnikiem do strony raportu przy każdej liczbie.", u: { obrot: 47.6, przesuw: 104.2, nosnosc: 89.1, trzon: 58.4, statecznosc: 69.0 } },
  { title: "Plan zmian krok po kroku", text: "Co zmienić w GEO5 i w jakiej kolejności, żeby poprawić jeden warunek bez psucia pozostałych.", u: { obrot: 63.8, przesuw: 96.4, nosnosc: 91.2, trzon: 72.1, statecznosc: 74.6 } },
  { title: "Iteracje aż do celu", text: "Kolejne raporty łączą się w ścieżkę. Widać, co dała każda zmiana i ile brakuje do 75–95%.", u: { obrot: 78.2, przesuw: 88.7, nosnosc: 90.4, trzon: 81.9, statecznosc: 79.8 } },
]

const SCALE = 115
const at = (u: number) => `${(Math.min(u, SCALE) / SCALE) * 100}%`

/** Prawa kolumna instalatora: animowany wykres wykorzystania i zmieniające się hasła. */
export function Showcase({ fast }: { fast: boolean }) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setIndex(i => (i + 1) % ITERATIONS.length), fast ? 2400 : 3600)
    return () => window.clearInterval(timer)
  }, [fast])
  const it = ITERATIONS[index]
  const allInTarget = CONDITION_KEYS.every(k => bandOf(it.u[k]) === "optimal")

  return (
    <section className="dark relative flex flex-col overflow-hidden bg-zinc-950 text-zinc-50" aria-hidden="true">
      {/* Tło: delikatna siatka i poświata w kolorze znaku. */}
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.035)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.035)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_80%)]" />
      <motion.div className="absolute -top-40 -right-24 size-[520px] rounded-full bg-sky-500/20 blur-3xl" animate={{ scale: [1, 1.12, 1], opacity: [0.7, 1, 0.7] }} transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }} />
      <motion.div className="absolute -bottom-48 -left-24 size-[460px] rounded-full bg-emerald-500/10 blur-3xl" animate={{ scale: [1.1, 1, 1.1] }} transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }} />

      <div className="relative flex flex-1 items-center justify-center px-12 pt-12">
        <motion.div initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.25 }}
          className="w-full max-w-[400px] rounded-2xl border border-white/10 bg-zinc-900/70 p-6 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold">Wykorzystanie warunków</p>
            <AnimatePresence mode="wait">
              <motion.span key={index} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.25 }}
                className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-zinc-300 tabular-nums">Iteracja {index + 1}</motion.span>
            </AnimatePresence>
          </div>

          <div className="relative mt-5 space-y-3.5">
            {/* Pasmo docelowe 75–95% za paskami. */}
            <div className="pointer-events-none absolute inset-y-[-6px] right-[60px] left-[92px]">
              <div className="absolute inset-y-0 rounded-md border-x border-dashed border-emerald-400/40 bg-emerald-400/[0.07]" style={{ left: at(75), width: `calc(${at(95)} - ${at(75)})` }} />
              <div className="absolute inset-y-0 border-l border-red-400/40" style={{ left: at(100) }} />
            </div>
            {CONDITION_KEYS.map(key => {
              const u = it.u[key]
              const color = BANDS[bandOf(u)].color
              return (
                <div key={key} className="relative flex items-center gap-3">
                  <span className="w-20 shrink-0 truncate text-[12px] text-zinc-400">{CONDITIONS[key].short}</span>
                  <div className="relative h-2.5 flex-1 rounded-full bg-white/[0.06]">
                    <motion.div className="absolute inset-y-0 left-0 rounded-full" animate={{ width: at(u), backgroundColor: color }} transition={{ duration: 1.1, ease: EASE_OUT }} />
                  </div>
                  <motion.span className="w-12 shrink-0 text-right text-[12px] font-semibold tabular-nums" animate={{ color }} transition={{ duration: 1.1 }}>
                    {u.toFixed(1).replace(".", ",")}%
                  </motion.span>
                </div>
              )
            })}
          </div>

          <div className="mt-6 flex items-center gap-2 border-t border-white/[0.07] pt-4 text-[12px]">
            <motion.span className="size-2 rounded-full" animate={{ backgroundColor: allInTarget ? BANDS.optimal.color : BANDS.fail.color }} />
            <AnimatePresence mode="wait">
              <motion.span key={String(allInTarget) + index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="text-zinc-400">
                {allInTarget ? "Wszystkie warunki w zakresie 75–95%" : `Warunek ograniczający: ${CONDITIONS[CONDITION_KEYS.reduce((a, b) => it.u[a] > it.u[b] ? a : b)].name.toLowerCase()}`}
              </motion.span>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      <div className="relative px-12 pb-10">
        <AnimatePresence mode="wait">
          <motion.div key={index} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.5, ease: EASE_OUT }}>
            <p className="text-xl font-semibold tracking-tight">{it.title}</p>
            <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-400">{it.text}</p>
          </motion.div>
        </AnimatePresence>
        <div className="mt-5 flex items-center justify-between">
          <div className="flex gap-1.5">
            {ITERATIONS.map((item, i) => <span key={item.title} className={`h-[3px] rounded-full transition-all duration-500 ${i === index ? "w-6 bg-white/80" : "w-3 bg-white/20"}`} />)}
          </div>
          <span className="flex items-center gap-2 text-xs font-medium text-zinc-500"><AppLogo className="size-4 ring-0" />GEO5 Analyzer</span>
        </div>
      </div>
    </section>
  )
}
