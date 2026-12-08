import { BookOpenText, FileStack, FlaskConical, Gauge, GitCompareArrows, TableProperties, TrendingUp, Wrench, type LucideIcon } from "lucide-react"
import type { ViewId } from "@/state/store"

export interface NavEntry { id: ViewId; label: string; hint: string; icon: LucideIcon; step?: number }

/** Główny przepływ pracy: od raportu do kolejnej iteracji w GEO5. */
export const WORKFLOW: NavEntry[] = [
  { id: "start", step: 1, label: "Raporty", hint: "wczytaj PDF z GEO5", icon: FileStack },
  { id: "data", step: 2, label: "Dane z raportu", hint: "co odczytał program", icon: TableProperties },
  { id: "assessment", step: 3, label: "Ocena warunków", hint: "5 warunków krok po kroku", icon: Gauge },
  { id: "optimization", step: 4, label: "Plan optymalizacji", hint: "co zmienić w GEO5", icon: Wrench },
  { id: "iterations", step: 5, label: "Iteracje i postęp", hint: "kolejne raporty i wykres", icon: TrendingUp },
]

export const TOOLS: NavEntry[] = [
  { id: "compare", label: "Porównanie A/B", hint: "dwa raporty szczegółowo", icon: GitCompareArrows },
  { id: "sensitivity", label: "Wrażliwość", hint: "φ, woda, obciążenie", icon: FlaskConical },
]

export const KNOWLEDGE: NavEntry[] = [
  { id: "methodology", label: "Warunki i metodyka", hint: "skąd biorą się wnioski", icon: BookOpenText },
]

export const VIEW_TITLE: Record<ViewId, string> = {
  start: "Raporty", data: "Dane z raportu", assessment: "Ocena warunków", optimization: "Plan optymalizacji",
  iterations: "Iteracje i postęp", compare: "Porównanie A/B", methodology: "Warunki i metodyka", sensitivity: "Wrażliwość", settings: "Ustawienia",
}

export const stepOf = (view: ViewId) => WORKFLOW.find(e => e.id === view)?.step
