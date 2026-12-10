import { useId, useRef, useState } from "react"
import { ChevronDown } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { EASE_OUT } from "./motion"
import type { ReactNode } from "react"
import { InfoTip } from "@/components/common/visuals"
import { BANDS, type Band } from "@/domain/assessment/conditions"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

/** Nagłówek strony: tytuł, krótki opis i akcje po prawej. */
export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="min-w-0 space-y-3">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{eyebrow}</p>}
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="max-w-3xl text-base leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Karta sekcji z tytułem, opisem i opcjonalną akcją. */
export function Section({ title, description, action, children, className, contentClassName, info }: { title: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; contentClassName?: string; info?: ReactNode }) {
  return (
    <Card className={cn("gap-6 py-7", className)}>
      <CardHeader className="px-6 md:px-8">
        {/* Akcja przechodzi pod tytuł, gdy brakuje miejsca (telefon). */}
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-64 space-y-2">
            <CardTitle className="flex items-center gap-2 text-lg">{title}{info && <InfoTip>{info}</InfoTip>}</CardTitle>
            {description && <CardDescription className="max-w-3xl leading-relaxed">{description}</CardDescription>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      </CardHeader>
      <CardContent className={cn("px-6 md:px-8", contentClassName)}>{children}</CardContent>
    </Card>
  )
}

/** Karta zwinięta do samego nagłówka; treść rozwija się płynnie po kliknięciu. */
export function CollapsibleSection({ title, summary, children, className }: { title: ReactNode; summary?: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const card = useRef<HTMLDivElement>(null)
  const opening = useRef(false)
  // „nearest”: tyle, żeby było widać dół karty; karta wyższa niż ekran zatrzymuje się na swojej górze.
  const follow = () => { if (opening.current) card.current?.scrollIntoView({ behavior: "instant", block: "nearest" }) }
  return (
    // Marginesy przewijania: górny omija przyklejony nagłówek aplikacji.
    <Card ref={card} className={cn("scroll-mt-20 scroll-mb-6 gap-0 py-0", className)}>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { opening.current = !open; setOpen(!open) }}
          className="flex w-full items-center gap-3 rounded-xl px-6 py-6 text-left hover:bg-muted/40 md:px-8">
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold">{title}</span>
            {summary && <span className="mt-1 block text-sm text-muted-foreground">{summary}</span>}
          </span>
          <span className="text-sm text-muted-foreground">{open ? "Zwiń" : "Rozwiń"}</span>
          <ChevronDown aria-hidden="true" className={cn("size-5 shrink-0 text-muted-foreground transition-transform duration-300", open && "rotate-180")} />
        </button>
      </h3>
      <div id={id}>
        <AnimatePresence initial={false}>
          {open && <motion.div className="overflow-hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.45, ease: EASE_OUT }}
            // Strona przewija się razem z rozwijaniem, bez czekania na koniec animacji.
            onUpdate={follow} onAnimationComplete={follow}>
            <div className="px-6 pb-7 md:px-8">{children}</div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </Card>
  )
}

/** Kafelek z jedną liczbą. */
export function Stat({ label, value, unit, hint, band }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode; band?: Band }) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader className="px-5">
        <CardDescription className="flex items-center gap-2">
          {band && <span className="size-2 rounded-full" style={{ background: BANDS[band].color }} />}
          {label}
        </CardDescription>
        <CardTitle className="text-3xl font-semibold tabular-nums">
          {value}
          {unit && <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>}
        </CardTitle>
      </CardHeader>
      {hint && <CardContent className="px-5 text-xs text-muted-foreground">{hint}</CardContent>}
    </Card>
  )
}

/** Pasmo interpretacji: kropka + etykieta (kolor nigdy nie niesie znaczenia sam). */
export function BandLabel({ band, label, className }: { band: Band; label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap text-sm", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: BANDS[band].color }} />
      {label ?? BANDS[band].label}
    </span>
  )
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icon && <div className="mb-2 flex size-10 items-center justify-center rounded-md border bg-muted text-muted-foreground">{icon}</div>}
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

/** Prosty pasek wykorzystania z podziałką celu 75 / 95 %. */
export function UtilBar({ value, band, className }: { value: number; band: Band; className?: string }) {
  return (
    <div className={cn("relative h-2 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, value)}%`, background: BANDS[band].color }} />
      {[75, 95].map(v => <span key={v} className="absolute top-0 h-full w-px bg-foreground/40" style={{ left: `${v}%` }} />)}
    </div>
  )
}

/** Wiersz „etykieta — wartość”. */
export function KV({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  )
}

/** Pasek „następny krok” na dole ekranu — prowadzi przez kolejne etapy pracy. */
export function NextStep({ text, label, onClick }: { text: ReactNode; label: string; onClick: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed p-5">
      <p className="text-sm text-muted-foreground">{text}</p>
      <button type="button" onClick={onClick} className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
        {label}
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
    </div>
  )
}
