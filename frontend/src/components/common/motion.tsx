import { motion, type Variants } from "motion/react"
import { Children, type ReactNode } from "react"

/** Wspólne parametry ruchu: szybki start, miękkie wyhamowanie. */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]
/** Wskaźnik aktywnej zakładki i zaznaczenia — sprężyna bez odbicia. */
export const SPRING = { type: "spring", stiffness: 520, damping: 42, mass: 0.9 } as const

const ITEM: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT } },
}

/** Elementy siatki pojawiają się kolejno (karty z liczbami). */
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05 } } }}>
      {Children.map(children, child => child && <motion.div variants={ITEM} className="[&>*]:h-full">{child}</motion.div>)}
    </motion.div>
  )
}

/** Wejście treści po zmianie wyboru (np. innego warunku lub kroku). */
export function FadeIn({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE_OUT, delay }}>
      {children}
    </motion.div>
  )
}
