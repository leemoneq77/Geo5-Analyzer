import type { ReactNode } from "react"
import { Tabs as TabsPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

export interface PageTab<T extends string> {
  id: T
  label: string
  /** Krótka informacja przy nazwie, np. liczba elementów albo status. */
  badge?: ReactNode
}

/**
 * Podzakładki ekranu: naraz widać jeden temat. Poziomo — pasek z podkreśleniem;
 * pionowo — lista po lewej (na telefonie przewijany pasek nad treścią).
 */
export function PageTabs<T extends string>({ tabs, value, onChange, children, vertical = false, label, numbered = false }: {
  tabs: PageTab<T>[]
  value: T
  onChange: (id: T) => void
  children: ReactNode
  vertical?: boolean
  numbered?: boolean
  label: string
}) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={v => onChange(v as T)} orientation={vertical ? "vertical" : "horizontal"} activationMode="manual"
      className={cn(vertical ? "grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-12" : "space-y-10")}>
      <TabsPrimitive.List aria-label={label}
        className={cn("flex [scrollbar-width:none] overflow-x-auto [&::-webkit-scrollbar]:hidden",
          vertical ? "gap-1 lg:sticky lg:top-24 lg:flex-col lg:self-start lg:overflow-visible" : "gap-2 border-b")}>
        {tabs.map((t, i) => (
          <TabsPrimitive.Trigger key={t.id} value={t.id}
            className={cn("group shrink-0 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:text-foreground",
              vertical
                ? "flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-muted/60 data-[state=active]:bg-muted lg:w-full"
                : "relative -mb-px flex items-center gap-2 rounded-t-md border-b-2 border-transparent px-3 pt-2 pb-3.5 text-[15px] font-medium data-[state=active]:border-foreground")}>
            {numbered && <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums group-data-[state=active]:border-foreground group-data-[state=active]:bg-foreground group-data-[state=active]:text-background">{i + 1}</span>}
            <span className="whitespace-nowrap">{t.label}</span>
            {t.badge != null && <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground group-data-[state=active]:bg-background">{t.badge}</span>}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      <TabsPrimitive.Content value={value} className="min-w-0 space-y-10 outline-none">{children}</TabsPrimitive.Content>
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
