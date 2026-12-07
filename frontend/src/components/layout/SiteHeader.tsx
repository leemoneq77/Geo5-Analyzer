import { FileUp, Moon, Sun } from "lucide-react"
import { useRef } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { analyze } from "@/lib/analysis"
import { importFiles } from "@/lib/importer"
import { setActive, setTheme, useActiveRun, useRuns, useTheme, useView } from "@/lib/store"
import { VIEW_TITLE } from "./AppSidebar"

export function SiteHeader() {
  const view = useView()
  const runs = useRuns()
  const active = useActiveRun()
  const theme = useTheme()
  const input = useRef<HTMLInputElement>(null)
  const a = active ? analyze(active) : null
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      <span className="whitespace-nowrap text-sm font-medium">{VIEW_TITLE[view]}</span>
      <div className="ml-auto flex items-center gap-2">
        {runs.length > 0 && (
          <>
            <Select value={active?.id ?? ""} onValueChange={setActive}>
              <SelectTrigger size="sm" className="w-[240px]"><SelectValue placeholder="Wybierz przebieg" /></SelectTrigger>
              <SelectContent>
                {runs.map(r => <SelectItem key={r.id} value={r.id}>{r.meta.variant || r.fileName}</SelectItem>)}
              </SelectContent>
            </Select>
            {a && (
              <Badge variant="outline" className="hidden gap-1.5 md:inline-flex">
                <span className={`size-1.5 rounded-full ${!a.complete ? "bg-amber-500" : a.satisfied ? "bg-emerald-500" : "bg-red-500"}`} />
                {!a.complete ? "Niekompletne" : a.satisfied ? "Spełnia wymagania" : "Nie spełnia"}
              </Badge>
            )}
          </>
        )}
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { if (e.target.files) void importFiles(e.target.files); e.target.value = "" }} />
        <Button size="sm" onClick={() => input.current?.click()}><FileUp />Wczytaj raport</Button>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Przełącz motyw" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
      </div>
    </header>
  )
}
