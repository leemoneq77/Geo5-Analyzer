import { Download, Moon, Sun, Trash2, Upload } from "lucide-react"
import { useRef } from "react"
import { PageHeader, Section } from "@/components/app"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BANDS, type Band } from "@/lib/conditions"
import { clearPdfs } from "@/lib/pdfstore"
import { addRuns, clearRuns, setTheme, toast, useRuns, useTheme, type Theme } from "@/lib/store"
import type { Run } from "@/lib/types"

const MODULES: Array<[string, string]> = [
  ["1. Raporty", "wczytanie raportu PDF z GEO5 lub wyników wpisanych ręcznie, walidacja danych (M1–M4)"],
  ["2. Wyniki", "spełnienie, wykorzystanie, zapas, ranking, warunek ograniczający, rezerwa, cel 75–95 %, rozrzut, wykres (M5–M15)"],
  ["3. Optymalizacja", "diagnoza, kroki poprawy, ostrzeżenia, reguły R1–R10 i A1–A5 (M16–M19)"],
  ["4. Porównanie", "ocena wariantu przed i po zmianie, ścieżka iteracji (M20)"],
  ["Wrażliwość", "wpływ φ zasypki, poziomu wody, obciążenia naziomu i c podłoża, ranking (M21–M24)"],
]

export function Settings() {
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
      const known = new Set(runs.map(r => r.id))
      const fresh = data.runs.filter(r => !known.has(r.id))
      addRuns(fresh)
      toast("Zaimportowano dane", { text: `${fresh.length} przebiegów.`, tone: "success" })
    } catch (e) {
      toast("Nieprawidłowy plik", { text: e instanceof Error ? e.message : String(e), tone: "error" })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Ustawienia" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Wygląd">
          <div className="flex items-center justify-between gap-4">
            <div><p className="text-sm font-medium">Motyw</p><p className="text-sm text-muted-foreground">Zapamiętywany w przeglądarce.</p></div>
            <Tabs value={theme} onValueChange={v => setTheme(v as Theme)}>
              <TabsList>
                <TabsTrigger value="light"><Sun />Jasny</TabsTrigger>
                <TabsTrigger value="dark"><Moon />Ciemny</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </Section>
        <Section title="Dane" description="Przebiegi są zapisane lokalnie w przeglądarce (PDF-y w IndexedDB). Eksport JSON pozwala przenieść je na inny komputer.">
          <input ref={input} type="file" accept="application/json" hidden onChange={e => { if (e.target.files?.[0]) void importJson(e.target.files[0]); e.target.value = "" }} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportJson} disabled={!runs.length}><Download />Eksportuj JSON ({runs.length})</Button>
            <Button variant="outline" onClick={() => input.current?.click()}><Upload />Importuj JSON</Button>
            <Button variant="destructive" disabled={!runs.length} onClick={() => { if (confirm("Usunąć wszystkie przebiegi i zapisane PDF-y? Tej operacji nie można cofnąć.")) { clearRuns(); void clearPdfs(); toast("Usunięto dane") } }}><Trash2 />Usuń wszystko</Button>
          </div>
        </Section>
      </div>

      <Section title="Skala interpretacji wykorzystania" description="Przyjęte przedziały: [0, 60) · [60, 75) · [75, 95) · [95, 100] · powyżej 100. Wartość 75 % należy do zakresu docelowego, 95 % — do „blisko granicy”." contentClassName="px-0">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Zakres</TableHead><TableHead>Interpretacja</TableHead><TableHead>Zalecenie</TableHead><TableHead className="pr-6">Reguła</TableHead></TableRow></TableHeader>
          <TableBody>
            {(Object.keys(BANDS) as Band[]).map(b => (
              <TableRow key={b}>
                <TableCell className="pl-6 font-medium"><span className="inline-flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: BANDS[b].color }} />{BANDS[b].range}</span></TableCell>
                <TableCell>{BANDS[b].label}</TableCell>
                <TableCell className="text-muted-foreground">{BANDS[b].hint}</TableCell>
                <TableCell className="pr-6 font-mono">{BANDS[b].rule}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <Section title="Zakres aplikacji" contentClassName="px-0">
        <Table>
          <TableBody>{MODULES.map(([v, d]) => <TableRow key={v}><TableCell className="w-48 pl-6 font-medium">{v}</TableCell><TableCell className="pr-6 whitespace-normal text-muted-foreground">{d}</TableCell></TableRow>)}</TableBody>
        </Table>
      </Section>
    </div>
  )
}
