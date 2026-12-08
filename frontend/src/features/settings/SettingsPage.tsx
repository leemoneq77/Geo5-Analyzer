import { Download, Moon, Sun, Trash2, Upload } from "lucide-react"
import { useRef } from "react"
import { PageHeader, Section } from "@/components/common/page"
import { PageTabs } from "@/components/common/PageTabs"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BANDS, type Band } from "@/domain/assessment/conditions"
import { clearPdfs } from "@/state/pdfstore"
import { switchTheme, type Point } from "@/app/themeTransition"
import { addRuns, clearRuns, toast, useRuns, useSubTab, useTheme, type Theme } from "@/state/store"
import { CONDITION_KEYS, type Run } from "@/domain/types"

const MODULES: Array<[string, string]> = [
  ["1. Raporty", "wczytanie raportu PDF z GEO5 lub wyników wpisanych ręcznie, walidacja danych (M1–M4)"],
  ["2. Wyniki", "spełnienie, wykorzystanie, zapas, ranking, warunek ograniczający, rezerwa, cel 75–95 %, rozrzut, wykres (M5–M15)"],
  ["3. Optymalizacja", "diagnoza, kroki poprawy, ostrzeżenia, reguły R1–R10 i A1–A5 (M16–M19)"],
  ["4. Porównanie", "ocena wariantu przed i po zmianie, ścieżka iteracji (M20)"],
  ["Wrażliwość", "wpływ φ zasypki, poziomu wody, obciążenia naziomu i c podłoża, ranking (M21–M24)"],
]

const TABS = ["ogolne", "skala", "zakres"] as const

export function Settings() {
  const [tab, setTab] = useSubTab(TABS, "ogolne")
  // Punkt ostatniego kliknięcia przełącznika — stamtąd rozchodzi się nowy motyw.
  const pointer = useRef<Point | undefined>(undefined)
  const theme = useTheme()
  const runs = useRuns()
  const input = useRef<HTMLInputElement>(null)

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ app: "geo5-analyzer", version: 1, runs }, null, 2)], { type: "application/json" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `geo5-analyzer-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as { runs?: Run[] }
      if (!Array.isArray(data.runs)) throw new Error("Brak listy przebiegów")
      for (const r of data.runs) {
        if (!r || typeof r.id !== "string" || !r.id || typeof r.importedAt !== "string" ||
          typeof r.fileName !== "string" || !r.meta || typeof r.meta.task !== "string" ||
          !r.geometry || !Array.isArray(r.geometry.points) || !Array.isArray(r.soils) ||
          !Array.isArray(r.profile) || !Array.isArray(r.surcharges) || !Array.isArray(r.settings) ||
          !Array.isArray(r.partialFactors) || !Array.isArray(r.materials) || !Array.isArray(r.forces) ||
          !r.bearing || !Array.isArray(r.issues) || !CONDITION_KEYS.every(k => {
            const c = r.conditions?.[k]
            return c && Array.isArray(c.cases) && (c.utilization === null || (Number.isFinite(c.utilization) && c.utilization >= 0))
          })) throw new Error("Niepełny zapis wariantu. Sprawdź, czy plik pochodzi z eksportu GEO5 Analyzer.")
      }
      const known = new Set(runs.map(r => r.id))
      const fresh = data.runs.filter(r => !known.has(r.id))
      if (!fresh.length) { toast("Brak nowych wariantów", { text: "Identyfikatory tych wariantów są już w projekcie. Ich zapisane wersje pozostały dostępne." }); return }
      if (addRuns(fresh)) toast("Zaimportowano dane", { text: `Nowe warianty: ${fresh.length}. Pominięte istniejące: ${data.runs.length - fresh.length}.`, tone: "success" })
    } catch (e) {
      toast("Nieprawidłowy plik", { text: e instanceof Error ? e.message : String(e), tone: "error" })
    }
  }

  return (
    <div className="space-y-10">
      <PageHeader title="Ustawienia" description="Wygląd aplikacji, kopia danych i skala, według której program ocenia wykorzystanie warunków." />
      <PageTabs label="Ustawienia" value={tab} onChange={setTab} tabs={[
        { id: "ogolne", label: "Wygląd i dane" },
        { id: "skala", label: "Skala oceny" },
        { id: "zakres", label: "Zakres aplikacji" },
      ]}>
      {tab === "ogolne" && <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Wygląd">
          <div className="flex items-center justify-between gap-4">
            <div><p className="text-sm font-medium">Motyw</p><p className="text-sm text-muted-foreground">Zapamiętywany w przeglądarce.</p></div>
            <Tabs value={theme} onValueChange={v => switchTheme(v as Theme, pointer.current)}>
              <TabsList onPointerDown={e => { pointer.current = { x: e.clientX, y: e.clientY } }}>
                <TabsTrigger value="light"><Sun />Jasny</TabsTrigger>
                <TabsTrigger value="dark"><Moon />Ciemny</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </Section>
        <Section title="Dane" description="Przebiegi są zapisane lokalnie w przeglądarce (PDF-y w IndexedDB). JSON przenosi dane liczbowe. Do podglądu stron na drugim komputerze potrzebny jest również oryginalny PDF.">
          <input ref={input} type="file" accept="application/json" hidden onChange={e => { if (e.target.files?.[0]) void importJson(e.target.files[0]); e.target.value = "" }} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportJson} disabled={!runs.length}><Download />Eksportuj JSON ({runs.length})</Button>
            <Button variant="outline" onClick={() => input.current?.click()}><Upload />Importuj JSON</Button>
            <Button variant="destructive" disabled={!runs.length} onClick={() => { if (confirm("Usunąć wszystkie przebiegi i zapisane PDF-y? Tej operacji nie można cofnąć.")) { if (clearRuns()) { void clearPdfs(); toast("Usunięto dane") } } }}><Trash2 />Usuń wszystko</Button>
          </div>
        </Section>
      </div>}

      {tab === "skala" && <Section title="Skala interpretacji wykorzystania" description="Celem projektu jest zakres 75–95%. Od 95% wynik zalicza się do grupy blisko granicy. Przy 100% zapas wynosi zero. Powyżej 100% warunek jest niespełniony." contentClassName="px-0 md:px-0">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6 md:pl-8">Zakres</TableHead><TableHead>Interpretacja</TableHead><TableHead>Zalecenie</TableHead><TableHead className="pr-6 md:pr-8">Reguła</TableHead></TableRow></TableHeader>
          <TableBody>
            {(Object.keys(BANDS) as Band[]).map(b => (
              <TableRow key={b}>
                <TableCell className="pl-6 md:pl-8 font-medium"><span className="inline-flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: BANDS[b].color }} />{BANDS[b].range}</span></TableCell>
                <TableCell>{BANDS[b].label}</TableCell>
                <TableCell className="text-muted-foreground">{BANDS[b].hint}</TableCell>
                <TableCell className="pr-6 md:pr-8 font-mono">{BANDS[b].rule}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>}

      {tab === "zakres" && <Section title="Zakres aplikacji" contentClassName="px-0 md:px-0">
        <Table>
          <TableBody>{MODULES.map(([v, d]) => <TableRow key={v}><TableCell className="w-48 pl-6 md:pl-8 font-medium">{v}</TableCell><TableCell className="pr-6 md:pr-8 whitespace-normal text-muted-foreground">{d}</TableCell></TableRow>)}</TableBody>
        </Table>
      </Section>}
      </PageTabs>
    </div>
  )
}
