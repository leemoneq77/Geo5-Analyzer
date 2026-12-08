import { motion } from "motion/react"
import { Tabs as TabsPrimitive } from "radix-ui"
import { useEffect, useId, useRef, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import { EASE_OUT, SPRING } from "./motion"

export interface PageTab<T extends string> {
  id: T
  label: string
  /** Krótka informacja przy nazwie, np. liczba elementów albo status. */
  badge?: ReactNode
}

/**
 * Podzakładki ekranu: naraz widać jeden temat. Poziomo — pasek z podkreśleniem;
 * pionowo — lista po lewej (na telefonie przewijany pasek nad treścią);
 * `pills` — rząd przycisków do wyboru wewnątrz zakładki (np. jednego z pięciu warunków).
 */
export function PageTabs<T extends string>({ tabs, value, onChange, children, vertical = false, pills = false, label, numbered = false }: {
  tabs: PageTab<T>[]
  value: T
  onChange: (id: T) => void
  children: ReactNode
  vertical?: boolean
  pills?: boolean
  numbered?: boolean
  label: string
}) {
  const id = useId()
  // Kierunek wejścia treści: zakładka w prawo — treść wjeżdża z prawej, w lewo — z lewej.
  const index = tabs.findIndex(t => t.id === value)
  const previous = useRef(index)
  const direction = index === previous.current ? 0 : index > previous.current ? 1 : -1
  useEffect(() => { previous.current = index }, [index])
  const offset = vertical ? { y: 12 * (direction || 1) } : { x: 24 * direction }
  return (
    <TabsPrimitive.Root value={value} onValueChange={v => onChange(v as T)} orientation={vertical ? "vertical" : "horizontal"} activationMode="manual"
      className={cn(vertical ? "grid gap-8 xl:grid-cols-[250px_minmax(0,1fr)] xl:gap-12" : pills ? "space-y-6" : "space-y-10")}>
      <TabsPrimitive.List aria-label={label}
        className={cn("flex [scrollbar-width:none] overflow-x-auto [&::-webkit-scrollbar]:hidden",
          vertical ? "gap-1 xl:sticky xl:top-24 xl:flex-col xl:self-start xl:overflow-visible" : pills ? "gap-2 sm:flex-wrap" : "gap-2 border-b")}>
        {tabs.map((t, i) => (
          <TabsPrimitive.Trigger key={t.id} value={t.id}
            className={cn("group relative isolate shrink-0 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 data-[state=active]:text-foreground",
              vertical
                ? "flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-muted/60 data-[state=active]:hover:bg-transparent xl:w-full"
                : pills
                ? "flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:bg-muted/60 data-[state=active]:border-transparent data-[state=active]:text-background data-[state=active]:hover:bg-transparent"
                : "-mb-px flex items-center gap-2 rounded-t-md px-3 pt-2 pb-3.5 text-[15px] font-medium")}>
            {/* Wskaźnik aktywnej zakładki przesuwa się między pozycjami (wspólny layoutId). */}
            {t.id === value && <motion.span layoutId={`${id}-active`} transition={SPRING} aria-hidden="true"
              className={cn("absolute -z-10", vertical ? "inset-0 rounded-lg bg-muted" : pills ? "inset-0 rounded-full bg-foreground" : "inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground")} />}
            {numbered && <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums group-data-[state=active]:border-foreground group-data-[state=active]:bg-foreground group-data-[state=active]:text-background">{i + 1}</span>}
            <span className="whitespace-nowrap">{t.label}</span>
            {t.badge != null && <span className={cn("ml-auto rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
              pills ? "bg-muted text-muted-foreground group-data-[state=active]:bg-background/20 group-data-[state=active]:text-background" : "bg-muted text-muted-foreground group-data-[state=active]:bg-background")}>{t.badge}</span>}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      <TabsPrimitive.Content value={value} className="min-w-0 overflow-x-clip outline-none">
        <motion.div key={value} initial={{ opacity: 0, ...offset }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ duration: 0.32, ease: EASE_OUT }}
          className={pills ? "space-y-6" : "space-y-10"}>
          {children}
        </motion.div>
      </TabsPrimitive.Content>
    </TabsPrimitive.Root>
  )
}

/** Nagłówek tematu wewnątrz podzakładki: tytuł i jedno-dwa zdania wyjaśnienia. */
export function TabIntro({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl space-y-2">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {children && <p className="text-[15px] leading-relaxed text-muted-foreground">{children}</p>}
      </div>
      {action}
    </div>
  )
}
