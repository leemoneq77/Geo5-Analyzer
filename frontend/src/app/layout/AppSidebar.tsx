import { Check, Settings } from "lucide-react"
import { motion } from "motion/react"
import { SPRING } from "@/components/common/motion"
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { KNOWLEDGE, TOOLS, WORKFLOW, type NavEntry } from "@/app/navigation"
import { navigate, useRuns, useView } from "@/state/store"
import { cn } from "@/lib/utils"

/** Tło aktywnej pozycji menu — przesuwa się płynnie do nowo wybranej pozycji. */
function ActiveBackground({ active }: { active: boolean }) {
  return active ? <motion.span layoutId="sidebar-active" transition={SPRING} aria-hidden="true" className="absolute inset-0 rounded-md bg-sidebar-accent" /> : null
}

const BUTTON = "relative data-[active=true]:bg-transparent data-[active=true]:hover:bg-transparent"

function Item({ entry, active, done }: { entry: NavEntry; active: boolean; done?: boolean }) {
  return (
    <SidebarMenuItem>
      <ActiveBackground active={active} />
      <SidebarMenuButton isActive={active} tooltip={entry.label} onClick={() => navigate(entry.id)} className={cn("h-auto py-2", BUTTON)}>
        {entry.step ? (
          <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular-nums",
            active ? "border-primary bg-primary text-primary-foreground" : done ? "border-emerald-600/50 text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
            {done && !active ? <Check className="size-3" aria-label="dostępne" /> : entry.step}
          </span>
        ) : <entry.icon />}
        <span className="flex flex-col leading-tight">
          <span>{entry.label}</span>
          <span className="text-xs font-normal text-muted-foreground">{entry.hint}</span>
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function AppSidebar() {
  const view = useView()
  const hasRuns = useRuns().length > 0
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" onClick={() => navigate("start")}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <svg viewBox="0 0 32 32" className="size-4" aria-hidden="true"><path d="M12 5v19h14M6 24h6" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">GEO5 Analyzer</span>
                <span className="truncate text-xs text-muted-foreground">Optymalizacja ściany kątowej</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Przepływ pracy</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>{WORKFLOW.map(e => <Item key={e.id} entry={e} active={view === e.id} done={e.id === "start" && hasRuns} />)}</SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Narzędzia</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>{TOOLS.map(e => <Item key={e.id} entry={e} active={view === e.id} />)}</SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Wiedza</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>{KNOWLEDGE.map(e => <Item key={e.id} entry={e} active={view === e.id} />)}</SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <ActiveBackground active={view === "settings"} />
            <SidebarMenuButton isActive={view === "settings"} tooltip="Ustawienia" onClick={() => navigate("settings")} className={BUTTON}>
              <Settings />
              <span>Ustawienia</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
