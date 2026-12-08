import { BarChart3, FileCog, FileStack, FlaskConical, GitCompareArrows, Settings, Wrench, type LucideIcon } from "lucide-react"
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { navigate, useView, type ViewId } from "@/lib/store"

type Entry = { id: ViewId; label: string; hint: string; icon: LucideIcon; step?: number }

const STEPS: Entry[] = [
  { id: "reports", step: 1, label: "Raporty", hint: "wczytaj warianty", icon: FileStack },
  { id: "results", step: 2, label: "Wyniki", hint: "ocena wariantu", icon: BarChart3 },
  { id: "optimize", step: 3, label: "Optymalizacja", hint: "co zmienić", icon: Wrench },
  { id: "variants", step: 4, label: "Pliki GEO5", hint: "warianty .guz i iteracje", icon: FileCog },
  { id: "compare", step: 5, label: "Porównanie", hint: "przed i po zmianie", icon: GitCompareArrows },
]

const EXTRA: Entry[] = [{ id: "sensitivity", label: "Wrażliwość", hint: "φ, woda, naziom", icon: FlaskConical }]

// eslint-disable-next-line react-refresh/only-export-components
export const VIEW_TITLE: Record<ViewId, string> = {
  reports: "1. Raporty", results: "2. Wyniki", optimize: "3. Optymalizacja", variants: "4. Pliki GEO5", compare: "5. Porównanie", sensitivity: "Wrażliwość", settings: "Ustawienia",
}

function Item({ entry, active }: { entry: Entry; active: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={active} tooltip={entry.label} onClick={() => navigate(entry.id)} className="h-auto py-2">
        <entry.icon />
        <span className="flex flex-col leading-tight">
          <span>{entry.step ? `${entry.step}. ` : ""}{entry.label}</span>
          <span className="text-xs font-normal text-muted-foreground">{entry.hint}</span>
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function AppSidebar() {
  const view = useView()
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" onClick={() => navigate("reports")}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <svg viewBox="0 0 32 32" className="size-4" aria-hidden="true"><path d="M12 5v19h14M6 24h6" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">GEO5 Analyzer</span>
                <span className="truncate text-xs text-muted-foreground">Ściana kątowa</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Kroki pracy</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>{STEPS.map(e => <Item key={e.id} entry={e} active={view === e.id} />)}</SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Dodatkowa analiza</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>{EXTRA.map(e => <Item key={e.id} entry={e} active={view === e.id} />)}</SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive={view === "settings"} tooltip="Ustawienia" onClick={() => navigate("settings")}>
              <Settings />
              <span>Ustawienia</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
