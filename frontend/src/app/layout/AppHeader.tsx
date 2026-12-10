import { FileUp, Moon, Sun } from "lucide-react"
import { useRef } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { analyze, analysisStatusLabel } from "@/domain/assessment/analysis"
import { runName } from "@/domain/iterations/progress"
import { importFiles } from "@/state/importer"
import { navigate, setActive, useActiveRun, useRuns, useTheme, useView } from "@/state/store"
import { centerOf, switchTheme } from "@/app/themeTransition"
import { VIEW_TITLE, WORKFLOW, stepOf } from "@/app/navigation"

const dot = (status: string) => status === "failed" ? "bg-red-500" : status === "passed" ? "bg-emerald-500" : "bg-amber-500"

export function AppHeader() {
  const view = useView()
  const runs = useRuns()
  const active = useActiveRun()
  const theme = useTheme()
  const input = useRef<HTMLInputElement>(null)
  const step = stepOf(view)
  return (
    <header className="sticky top-(--titlebar-height) z-20 flex h-16 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur md:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      <span className="hidden truncate text-sm sm:inline">
        {step && <span className="text-muted-foreground">Krok {step} z {WORKFLOW.length} · </span>}
        <span className="font-medium">{VIEW_TITLE[view]}</span>
      </span>
      <div className="ml-auto flex items-center gap-2">
        {runs.length > 0 && (
          <Select value={active?.id ?? ""} onValueChange={setActive}>
            <SelectTrigger size="sm" className="w-[170px] sm:w-[260px]" aria-label="Aktywny raport">
              <span className="hidden text-muted-foreground sm:inline">Raport:</span><SelectValue placeholder="Wybierz raport" />
            </SelectTrigger>
            <SelectContent>
              {runs.map(r => {
                const a = analyze(r)
                return <SelectItem key={r.id} value={r.id}>
                  <span className={`size-2 rounded-full ${dot(a.status)}`} aria-label={analysisStatusLabel[a.status]} />{runName(r)}
                </SelectItem>
              })}
            </SelectContent>
          </Select>
        )}
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => {
          if (e.target.files) void importFiles(e.target.files).then(ok => { if (ok.length) navigate("assessment") })
          e.target.value = ""
        }} />
        <Button size="sm" onClick={() => input.current?.click()} aria-label="Wczytaj raport"><FileUp /><span className="hidden sm:inline">Wczytaj raport</span></Button>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Przełącz motyw" onClick={e => switchTheme(theme === "dark" ? "light" : "dark", centerOf(e.currentTarget))}>
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
      </div>
    </header>
  )
}
