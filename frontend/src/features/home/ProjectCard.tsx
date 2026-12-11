import { motion } from "motion/react"
import { Download, FileQuestion, FolderSearch, MoreHorizontal, Pencil, Pin, PinOff, SquareArrowOutUpRight, Trash2, X } from "lucide-react"
import type { ComponentType, ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { EASE_OUT } from "@/components/common/motion"
import { BANDS, bandOf, CONDITIONS } from "@/domain/assessment/conditions"
import { fmt } from "@/domain/assessment/analysis"
import { CONDITION_KEYS } from "@/domain/types"
import { cn } from "@/lib/utils"
import { FILE_MANAGER, isDesktop, type RecentProject } from "@/platform"
import { relativeTime, variantsLabel } from "./format"

export interface CardActions {
  open: () => void
  edit: () => void
  pin: () => void
  forget: () => void
  reveal?: () => void
  exportFile?: () => void
  locate?: () => void
}

const STATUS = {
  passed: { label: "Warunki spełnione", className: "border-emerald-600/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  failed: { label: "Warunek niespełniony", className: "border-red-600/25 bg-red-500/10 text-red-700 dark:text-red-400" },
  incomplete: { label: "Niepełne dane", className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  conflict: { label: "Do sprawdzenia", className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
} as const

/** Pięć pasków wykorzystania ostatniego wariantu — kolor pasma oceny, jak na wykresie w programie. */
function UtilizationStrip({ u }: { u: Partial<Record<string, number>> }) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {CONDITION_KEYS.map((key, i) => {
        const value = u[key]
        const band = value == null ? null : bandOf(value)
        return (
          <Tooltip key={key}>
            <TooltipTrigger asChild>
              <div className="space-y-1.5" data-no-open>
                <div className="relative h-1.5 overflow-hidden rounded-full bg-muted">
                  {value != null && band && (
                    <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: BANDS[band].color }}
                      initial={{ width: 0 }} animate={{ width: `${Math.min(100, value / 1.1)}%` }} transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.15 + i * 0.05 }} />
                  )}
                </div>
                <p className="truncate text-[11px] text-muted-foreground">{CONDITIONS[key].short}</p>
              </div>
            </TooltipTrigger>
            <TooltipContent>{CONDITIONS[key].name}: {value != null ? `${fmt(value)}% · ${band && BANDS[band].label}` : "brak wyniku"}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}

/** Autorzy: inicjały w kółkach i pełne nazwiska obok. */
function Authors({ authors }: { authors: string[] }) {
  if (!authors.length) return <p className="mt-3 h-6 text-xs text-muted-foreground/70">Autorzy nie są podani</p>
  const shown = authors.slice(0, 3)
  return (
    <div className="mt-3 flex h-6 min-w-0 items-center gap-2.5">
      <div className="flex shrink-0 items-center -space-x-1.5">
        {shown.map(name => (
          <span key={name} className="grid size-6 place-items-center rounded-full bg-secondary text-[10px] font-semibold text-secondary-foreground ring-2 ring-card">
            {name.split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}
          </span>
        ))}
      </div>
      <p className="truncate text-xs text-muted-foreground">{authors.join(", ")}</p>
    </div>
  )
}

type Item = { label: string; icon: ComponentType<{ className?: string }>; run: () => void; destructive?: boolean } | "separator"

function menuItems(project: RecentProject, actions: CardActions): Item[] {
  if (project.missing) return [
    ...(actions.locate ? [{ label: "Wskaż plik projektu…", icon: FileQuestion, run: actions.locate }] : []),
    "separator",
    { label: "Usuń z listy", icon: X, run: actions.forget, destructive: true },
  ]
  return [
    { label: "Otwórz", icon: SquareArrowOutUpRight, run: actions.open },
    { label: "Edytuj nazwę i opis…", icon: Pencil, run: actions.edit },
    { label: project.pinned ? "Odepnij" : "Przypnij na górze", icon: project.pinned ? PinOff : Pin, run: actions.pin },
    ...(actions.reveal ? [{ label: `Pokaż w ${FILE_MANAGER}`, icon: FolderSearch, run: actions.reveal }] : []),
    ...(actions.exportFile ? [{ label: "Pobierz plik .g5a", icon: Download, run: actions.exportFile }] : []),
    "separator",
    isDesktop ? { label: "Usuń z listy", icon: X, run: actions.forget, destructive: true } : { label: "Usuń projekt…", icon: Trash2, run: actions.forget, destructive: true },
  ]
}

export function ProjectCard({ project, actions, index }: { project: RecentProject; actions: CardActions; index: number }) {
  const { meta } = project
  const latest = meta.summary.latest
  const items = menuItems(project, actions)
  const status = latest && STATUS[latest.status]
  const inTarget = latest ? Object.values(latest.u).filter(u => u != null && u >= 75 && u < 95).length : 0

  const render = (Item: typeof DropdownMenuItem | typeof ContextMenuItem, Separator: typeof DropdownMenuSeparator | typeof ContextMenuSeparator): ReactNode =>
    items.map((item, i) => item === "separator"
      ? <Separator key={`s${i}`} />
      : <Item key={item.label} variant={item.destructive ? "destructive" : "default"} onSelect={() => item.run()}><item.icon className="size-4" />{item.label}</Item>)

  return (
    <motion.li layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.4, ease: EASE_OUT, delay: Math.min(index, 10) * 0.035, layout: { duration: 0.3, ease: EASE_OUT } }} className="list-none">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <motion.div role="button" tabIndex={0} whileHover={{ y: -3 }} whileTap={{ scale: 0.99 }} transition={{ type: "spring", stiffness: 420, damping: 32 }}
            onClick={e => { if (!(e.target as HTMLElement).closest("[data-no-open], button, [role=menuitem]")) (project.missing ? actions.locate ?? actions.forget : actions.open)() }}
            onKeyDown={e => { if (e.key === "Enter" && e.currentTarget === e.target) actions.open() }}
            className={cn("group relative flex h-full cursor-pointer flex-col rounded-xl border bg-card/55 p-5 backdrop-blur-xl backdrop-saturate-150 text-card-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-200",
              "hover:border-foreground/15 hover:shadow-[0_12px_32px_-12px_rgb(0_0_0/0.18)] focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:hover:shadow-[0_12px_32px_-12px_rgb(0_0_0/0.6)]",
              project.missing && "opacity-70")}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {project.pinned && <Pin className="size-3.5 shrink-0 fill-current text-muted-foreground" aria-label="Przypięty" />}
                  <h3 className="truncate text-[15px] font-semibold tracking-tight">{meta.name}</h3>
                </div>
                <p className={cn("mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground", !meta.description && "italic opacity-70")}>
                  {meta.description || "Bez opisu"}
                </p>
                <Authors authors={meta.authors} />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Więcej działań" className="-mt-1 -mr-2 size-8 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">{render(DropdownMenuItem, DropdownMenuSeparator)}</DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="mt-5 flex-1">
              {project.missing ? (
                <p className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground"><FileQuestion className="size-4 shrink-0" />Nie znaleziono pliku. Mógł zostać przeniesiony albo usunięty.</p>
              ) : latest ? (
                <UtilizationStrip u={latest.u} />
              ) : (
                <p className="rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">Brak raportów — wczytaj pierwszy PDF z GEO5.</p>
              )}
            </div>

            <div className="mt-5 flex items-center gap-3 border-t pt-4">
              {status && !project.missing
                ? <Badge variant="outline" className={cn("h-6 rounded-md", status.className)}>{status.label}</Badge>
                : <span className="text-xs text-muted-foreground">{project.missing ? "Plik niedostępny" : "Nowy projekt"}</span>}
              {latest && !project.missing && (
                <Tooltip>
                  <TooltipTrigger asChild><span data-no-open className="hidden text-xs text-muted-foreground tabular-nums 2xl:inline">{inTarget}/5 w celu</span></TooltipTrigger>
                  <TooltipContent>Warunki ostatniego wariantu w zakresie docelowym 75–95%</TooltipContent>
                </Tooltip>
              )}
              <span className="ml-auto truncate text-xs text-muted-foreground">{variantsLabel(meta.summary.runs)} · {relativeTime(project.openedAt)}</span>
            </div>
          </motion.div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56">{render(ContextMenuItem, ContextMenuSeparator)}</ContextMenuContent>
      </ContextMenu>
    </motion.li>
  )
}
