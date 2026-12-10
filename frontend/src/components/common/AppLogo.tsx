import { motion } from "motion/react"
import { cn } from "@/lib/utils"
import { EASE_OUT } from "./motion"

/** Znak programu: przekrój ściany kątowej z zasypką (jak ikona aplikacji). `draw` rysuje go przy wejściu. */
export function AppLogo({ className, draw = false }: { className?: string; draw?: boolean }) {
  const line = draw
    ? { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.9, ease: EASE_OUT, delay: 0.15 } }
    : {}
  return (
    <span className={cn("relative inline-flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-[24%] bg-gradient-to-b from-zinc-800 to-zinc-950 shadow-sm ring-1 ring-white/10", className)}>
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <defs>
          <linearGradient id="g5a-logo-wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#0ea5e9" /></linearGradient>
          <linearGradient id="g5a-logo-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#38bdf8" stopOpacity="0.06" /><stop offset="1" stopColor="#38bdf8" stopOpacity="0.28" /></linearGradient>
        </defs>
        <motion.path d="M26 18.5h22v22H26z" fill="url(#g5a-logo-soil)" {...(draw ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.6, delay: 0.7 } } : {})} />
        <g fill="none" stroke="url(#g5a-logo-wall)" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round">
          <motion.path d="M23.8 15.5V42.8H47.3" {...line} />
          <motion.path d="M16.5 42.8h7.3" {...line} />
        </g>
      </svg>
    </span>
  )
}
