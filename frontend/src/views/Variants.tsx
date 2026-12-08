import { CheckCircle2, Download, FileCog, FileUp, GitBranchPlus, Link2, Loader2, Lock, Plus, RotateCcw, Sparkles, Trash2, TriangleAlert, Upload } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { EmptyState, PageHeader, Section } from "@/components/app"
import { axisPoints, ChangesTable, IterationAxisChart, PatchList, PredictionTable, towardBand, UValue } from "@/components/GuzPanels"
import { InfoTip } from "@/components/visuals"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { fmt } from "@/lib/analysis"
import { CONDITIONS, TARGET_MAX, TARGET_MIN } from "@/lib/conditions"
import { calibrationFrom, DIM_LABEL, parseGuz, transformPolygon, wallDims, type GuzField, type GuzGroup, type GuzProject } from "@/lib/guz"
import { importFiles } from "@/lib/importer"
import { navigate, setActive, toast, useRuns } from "@/lib/store"
import { CONDITION_KEYS, type Run } from "@/lib/types"
import { cn } from "@/lib/utils"
import {
  addVariant, basisFor, buildVariant, chainOf, describeChanges, download, generateProposals, importGuz, linkSourceRun, linkVariantRun,
  markDownloaded, matchesGeometry, parseOptions, predictVariant, rebase, removeSource, removeVariant, saveCalibration, sensitivityProposals,
  setActiveSource, sourceBytes, useGuz, variantFileName, type GuzSource, type GuzVariant, type Proposal,
} from "@/lib/variants"

const GROUPS: Array<{ id: GuzGroup; label: string }> = [
  { id: "geometria", label: "Geometria ściany" }, { id: "zbrojenie", label: "Zbrojenie" }, { id: "obciazenie", label: "Obciążenie naziomu" },
  { id: "woda", label: "Woda gruntowa" }, { id: "grunty", label: "Parametry gruntów" },
]

const runName = (r: Run) => r.meta.variant || r.fileName

/* ─────────────────────────── wczytanie pliku ─────────────────────────── */

export async function importGuzFiles(files: FileList | File[], runs: Run[]) {
  const list = Array.from(files).filter(f => /\.guz$/i.test(f.name))
  let last: GuzProject | null = null
  for (const f of list) {
    try {
      const { project, linked } = await importGuz(f, runs)
      last = project
      const editable = project.fields.filter(x => x.editable).length
      toast(`Wczytano ${f.name}`, { tone: "success", text: `${project.program}, GEO5 ${project.version.split(" ")[0]}. Pola do zmiany: ${editable} z ${project.fields.length}.${linked ? ` Powiązano z raportem „${runName(linked)}”.` : " Połącz plik z raportem PDF, aby program mógł liczyć prognozy."}` })
    } catch (e) {
      toast(`Nie wczytano ${f.name}`, { tone: "error", text: e instanceof Error ? e.message : String(e) })
    }
  }
  return last
}

function ImportZone({ compact }: { compact?: boolean }) {
  const runs = useRuns()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const load = async (files: FileList) => { setBusy(true); await importGuzFiles(files, runs); setBusy(false) }
  return <>
    <input ref={input} type="file" accept=".guz" multiple hidden onChange={e => { if (e.target.files) void load(e.target.files); e.target.value = "" }} />
    {compact ? <Button variant="outline" onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}Wczytaj plik .guz</Button>
      : <button type="button" onClick={() => input.current?.click()} onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); void load(e.dataTransfer.files) }}
        className="flex w-full items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 text-sm transition-colors hover:bg-muted/50">
        {busy ? <Loader2 className="size-5 animate-spin text-muted-foreground" /> : <FileUp className="size-5 text-muted-foreground" />}
        <span className="font-medium">Przeciągnij plik projektu GEO5 (*.guz) lub kliknij, aby wybrać</span>
      </button>}
  </>
}

/* ─────────────────────────── widok ─────────────────────────── */

export function Variants() {
  const runs = useRuns()
  const sources = useGuz(s => s.sources)
  const allVariants = useGuz(s => s.variants)
  const activeSource = useGuz(s => s.activeSource)
  const calibration = useGuz(s => s.calibration)
  const source = sources.find(s => s.id === activeSource) ?? sources[0]
  const [bytes, setBytes] = useState<{ id: string; data: Uint8Array } | null>(null)
  const [tab, setTab] = useState("os")
  const [parentId, setParentId] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    if (source) void sourceBytes(source.id).then(d => { if (live) setBytes(d ? { id: source.id, data: d } : null) })
    return () => { live = false }
  }, [source])

  const sourceRun = runs.find(r => r.id === source?.runId) ?? null
  const project = useMemo(() => {
    if (!source || !bytes || bytes.id !== source.id) return null
    try { return parseGuz(bytes.data, source.fileName, { ...parseOptions(sourceRun), calibration }) } catch { return null }
  }, [source, bytes, sourceRun, calibration])
  const variants = useMemo(() => allVariants.filter(v => v.sourceId === source?.id).sort((a, b) => a.iteration - b.iteration || a.createdAt.localeCompare(b.createdAt)), [allVariants, source])

  if (!sources.length || !source) {
    return <div className="space-y-6">
      <PageHeader title="Pliki GEO5" description="Program zmienia plik projektu GEO5 i przygotowuje kolejne warianty do przeliczenia." />
      <Section title="Wczytaj plik projektu" description="Plik *.guz zapisany w GEO5 „Ściana kątowa”. Program zmienia w nim tylko liczby (wymiary, zbrojenie, obciążenie, woda, grunty) i nie rusza struktury pliku.">
        <ImportZone />
      </Section>
      <Card><EmptyState icon={<FileCog className="size-5" />} title="Jak to działa"
        description={<span className="block text-left">1. Wczytaj plik .guz i raport PDF z tego samego projektu.<br />2. Program proponuje zmiany i szacuje ich efekt.<br />3. Pobierasz plik wariantu i liczysz go w GEO5.<br />4. Wczytujesz nowy raport PDF. Oś iteracji pokazuje, co się poprawiło.</span>} /></Card>
    </div>
  }

  const base = variants.find(v => v.iteration === 0)
  const parent = variants.find(v => v.id === parentId) ?? [...variants].reverse().find(v => v.runId) ?? base ?? null

  return <div className="space-y-6">
    <PageHeader title="Pliki GEO5" description="Warianty pliku źródłowego GEO5 ze zmianami wprowadzonymi przez program, prognoza wyników i porównanie kolejnych iteracji."
      actions={<ImportZone compact />} />
    <Alert variant="destructive">
      <TriangleAlert />
      <AlertTitle>GEO5 nie otwiera jeszcze plików zapisanych przez program</AlertTitle>
      <AlertDescription>GEO5 zgłasza „błędny CRC pliku” — plik .guz ma sumę kontrolną, której program jeszcze nie umie przeliczyć. Do czasu poprawki traktuj wariant jako listę wartości do wpisania ręcznie w GEO5 (karta „Co zrobić w GEO5” w szczegółach wariantu). Prognozy, oś iteracji i porównanie działają bez zmian.</AlertDescription>
    </Alert>
    <SourceBar source={source} sources={sources} project={project} runs={runs} />
    {!project ? <Card className="p-6 text-sm text-muted-foreground">{bytes ? "Nie udało się odczytać pliku." : "Wczytywanie pliku…"}</Card> :
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <TabsList>
          <TabsTrigger value="os">Oś iteracji</TabsTrigger>
          <TabsTrigger value="propozycje"><Sparkles className="size-4" />Propozycje</TabsTrigger>
          <TabsTrigger value="edytor"><GitBranchPlus className="size-4" />Nowy wariant</TabsTrigger>
        </TabsList>
        <TabsContent value="os">
          <IterationTab source={source} project={project} bytes={bytes!.data} variants={variants} runs={runs} selected={selected} onSelect={setSelected}
            onBranch={id => { setParentId(id); setTab("edytor") }} onPropose={id => { setParentId(id); setTab("propozycje") }} />
        </TabsContent>
        <TabsContent value="propozycje">
          {parent && <ProposalsTab source={source} project={project} bytes={bytes!.data} parent={parent} variants={variants} runs={runs}
            onParent={setParentId} onCreated={v => { setSelected(v.id); setTab("os") }} />}
        </TabsContent>
        <TabsContent value="edytor">
          {parent && <EditorTab key={parent.id} source={source} project={project} bytes={bytes!.data} parent={parent} variants={variants} runs={runs}
            onParent={setParentId} onCreated={v => { setSelected(v.id); setTab("os") }} />}
        </TabsContent>
      </Tabs>}
  </div>
}

/* ─────────────────────────── plik źródłowy ─────────────────────────── */

function SourceBar({ source, sources, project, runs }: { source: GuzSource; sources: GuzSource[]; project: GuzProject | null; runs: Run[] }) {
  const locked = project?.fields.filter(f => !f.editable) ?? []
  const pdfRuns = runs.filter(r => r.source === "pdf")
  const run = runs.find(r => r.id === source.runId)
  const match = project?.shape && run ? matchesGeometry(project.shape.dims, run) : null
  const groups = project ? GROUPS.map(g => ({ ...g, fields: project.fields.filter(f => f.group === g.id) })).filter(g => g.fields.length) : []
  return <Section title={<span className="flex flex-wrap items-center gap-2"><FileCog className="size-5" />{source.fileName}</span>}
    description={project ? `${project.program} · GEO5 ${project.version} · ${fmt(source.size / 1024, 0)} kB` : undefined}
    action={<div className="flex items-center gap-2">
      {sources.length > 1 && <select value={source.id} onChange={e => setActiveSource(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
        {sources.map(s => <option key={s.id} value={s.id}>{s.fileName}</option>)}
      </select>}
      <Button variant="ghost" size="icon" aria-label="Usuń plik" onClick={() => { if (confirm(`Usunąć „${source.fileName}” i wszystkie jego warianty z programu?`)) void removeSource(source.id) }}><Trash2 /></Button>
    </div>}>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-3">
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <Link2 className="size-4 text-muted-foreground" />Raport PDF tego pliku (podstawa prognoz):
          <select value={source.runId ?? ""} onChange={e => linkSourceRun(source.id, e.target.value || undefined)} className="h-8 max-w-[280px] rounded-md border border-input bg-background px-2">
            <option value="">— brak —</option>
            {pdfRuns.map(r => <option key={r.id} value={r.id}>{runName(r)}{project?.shape && matchesGeometry(project.shape.dims, r) ? " ✓ geometria zgodna" : ""}</option>)}
          </select>
        </label>
        {match === false && <p className="text-sm text-amber-700 dark:text-amber-400">⚠ Wymiary ściany w raporcie różnią się od wymiarów w pliku. Prognozy mogą być błędne.</p>}
        {!run && <p className="text-sm text-muted-foreground">Bez raportu program pokaże tylko kierunek zmian. Wczytaj PDF w zakładce Raporty i wybierz go tutaj.</p>}
        {project?.warnings.map(w => <p key={w} className="text-sm text-amber-700 dark:text-amber-400">⚠ {w}</p>)}
        <div className="flex flex-wrap gap-1.5">
          {groups.map(g => <Badge key={g.id} variant="outline" className="font-normal">{g.label}: {g.fields.filter(f => f.editable).length}/{g.fields.length}</Badge>)}
        </div>
      </div>
      {project?.shape && <WallSketch project={project} />}
    </div>
    {locked.length > 0 && project && <Calibration project={project} locked={locked} />}
  </Section>
}

/** Szkic przekroju z pliku — potwierdza, że program poprawnie odczytał geometrię. */
function WallSketch({ project, compare }: { project: GuzProject; compare?: Array<[number, number]> }) {
  const pts = project.shape!.polygon
  const all = [...pts, ...(compare ?? [])]
  const xs = all.map(p => p[0]), zs = all.map(p => p[1])
  const minX = Math.min(...xs) - 0.3, maxX = Math.max(...xs) + 0.3, minZ = Math.min(...zs) - 0.3, maxZ = Math.max(...zs) + 0.3
  const path = (p: Array<[number, number]>) => p.map(([x, z], i) => `${i ? "L" : "M"}${x} ${z}`).join(" ") + "Z"
  const d = project.shape!.dims
  return <figure className="flex items-center gap-4">
    <svg viewBox={`${minX} ${minZ} ${maxX - minX} ${maxZ - minZ}`} className="h-40 w-auto max-w-[220px] shrink-0" aria-label="Przekrój ściany z pliku">
      {compare && <path d={path(compare)} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.03} strokeDasharray="0.08 0.06" />}
      <path d={path(pts)} className="fill-muted-foreground/25 stroke-foreground" strokeWidth={0.03} />
    </svg>
    <figcaption className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
      {(["h", "stem", "toe", "heel", "footing", "baseWidth", "toothW", "toothD"] as const).filter(k => d[k]).map(k => <span key={k} className="contents"><span>{DIM_LABEL[k]}</span><span className="text-right tabular-nums text-foreground">{fmt(d[k]!, 2)} m</span></span>)}
    </figcaption>
  </figure>
}

function Calibration({ project, locked }: { project: GuzProject; locked: GuzField[] }) {
  const input = useRef<HTMLInputElement>(null)
  const geom = locked.filter(f => f.group === "geometria")
  if (!geom.length) return null
  const load = async (f: File) => {
    try {
      const p = parseGuz(new Uint8Array(await f.arrayBuffer()), f.name)
      const cal = calibrationFrom(p)
      if (!cal) { toast("Nie odczytano bloku wymiarów", { tone: "error" }); return }
      if (p.shape?.shapeType !== project.shape?.shapeType) { toast("Inny kształt ściany", { tone: "error", text: "Plik kalibracyjny musi mieć ten sam typ kształtu ściany co plik źródłowy." }); return }
      if (cal.unresolved.length) { toast("Kalibracja niepełna", { tone: "error", text: `Nadal ${cal.unresolved.length} parametr(y) mają wspólną wartość z innym wymiarem. Ustaw wszystkie wymiary na różne liczby.` }); return }
      saveCalibration(cal.key, cal.mapping)
      toast("Kalibracja zapisana", { tone: "success", text: "Odblokowano wymiary dla tego typu kształtu ściany." })
    } catch (e) { toast("Nie wczytano pliku", { tone: "error", text: e instanceof Error ? e.message : String(e) }) }
  }
  return <details className="mt-4 rounded-lg border bg-muted/30 p-4 text-sm">
    <summary className="flex cursor-pointer select-none items-center gap-2 font-medium"><Lock className="size-4" />Zablokowane wymiary: {geom.map(f => DIM_LABEL[f.id.slice(5) as keyof typeof DIM_LABEL] ?? f.label).join(", ")} — jak odblokować</summary>
    <div className="mt-3 space-y-2 text-muted-foreground">
      <p>W tym pliku kilka wymiarów ma tę samą wartość (np. 0,40 m). Program widzi liczby, ale nie wie, które pole GEO5 przechowuje który wymiar. Zmiana „na ślepo” mogłaby zmienić zły wymiar, więc te pola są zablokowane.</p>
      <p className="text-foreground">Jednorazowa kalibracja (ok. 1 minuty):</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Otwórz plik w GEO5, ramka <b>Geometria</b>.</li>
        <li>Wpisz chwilowo różne wartości, np. grubość trzonu 0,41, palec 0,43, płyta 0,45, ząb 0,37 × 0,39 m (pięta i wysokość mogą zostać).</li>
        <li>Zapisz jako kopię (<i>Plik → Zapisz jako</i>) i wczytaj ją tutaj. Oryginału nie zmieniaj.</li>
      </ol>
      <input ref={input} type="file" accept=".guz" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = "" }} />
      <Button variant="outline" size="sm" onClick={() => input.current?.click()}><Upload />Wczytaj plik kalibracyjny</Button>
    </div>
  </details>
}

/* ─────────────────────────── oś iteracji ─────────────────────────── */

function IterationTab({ source, project, bytes, variants, runs, selected, onSelect, onBranch, onPropose }: {
  source: GuzSource; project: GuzProject; bytes: Uint8Array; variants: GuzVariant[]; runs: Run[]; selected: string | null
  onSelect: (id: string) => void; onBranch: (id: string) => void; onPropose: (id: string) => void
}) {
  const [showSens, setShowSens] = useState(false)
  const shown = variants.filter(v => showSens || v.origin !== "sensitivity")
  const current = variants.find(v => v.id === selected) ?? [...shown].reverse()[0]
  // Oś: ścieżka do wybranego wariantu + jego bezpośrednie rodzeństwo nie zaśmieca wykresu.
  const path = current ? chainOf(current, variants) : []
  const points = axisPoints(path.length > 1 ? path : shown, runs)
  const sensCount = variants.filter(v => v.origin === "sensitivity").length

  return <div className="space-y-6">
    <Section title="Oś iteracji" description={<>Linie ciągłe — wyniki policzone w GEO5. Linie przerywane — prognoza programu dla wariantu, który czeka na obliczenie. Zielony pas: cel 75–95%.</>}
      action={path.length > 1 ? <Badge variant="outline">ścieżka do {current.name.split(" · ")[0]}</Badge> : undefined}>
      {points.length < 2 && !points[0]?.run
        ? <p className="text-sm text-muted-foreground">Połącz plik źródłowy z raportem PDF i utwórz pierwszy wariant (zakładka Propozycje lub Nowy wariant), aby zobaczyć oś iteracji.</p>
        : <IterationAxisChart points={points} />}
    </Section>

    <Section title="Porównanie wariantów" description="Każdy wiersz to plik do policzenia w GEO5. Wartości z „≈” to prognoza, pozostałe pochodzą z raportu GEO5. Δ liczona względem wariantu nadrzędnego."
      action={sensCount > 0 ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showSens} onChange={e => setShowSens(e.target.checked)} />seria wrażliwości ({sensCount})</label> : undefined}>
      <CompactTable variants={shown} all={variants} runs={runs} selected={current?.id} onSelect={onSelect} />
    </Section>

    {current && <VariantDetail key={current.id} source={source} project={project} bytes={bytes} variant={current} variants={variants} runs={runs} onBranch={onBranch} onPropose={onPropose} />}
  </div>
}

function cellValue(v: GuzVariant, runs: Run[], k: (typeof CONDITION_KEYS)[number]) {
  const run = runs.find(r => r.id === v.runId)
  if (run) return { u: run.conditions[k].utilization, predicted: false }
  const p = v.prediction?.rows[k]
  return { u: p ? (p.after ?? (p.method === "bez zmian" ? p.before : null)) : null, predicted: true, dir: p?.dir }
}

function CompactTable({ variants, all, runs, selected, onSelect }: { variants: GuzVariant[]; all: GuzVariant[]; runs: Run[]; selected?: string; onSelect: (id: string) => void }) {
  return <div className="overflow-x-auto">
    <table className="w-full min-w-[860px] text-sm">
      <thead><tr className="border-b text-left text-xs text-muted-foreground">
        <th className="py-2 pr-2 font-medium">Iteracja</th><th className="py-2 pr-3 font-medium">Zmiany</th>
        {CONDITION_KEYS.map(k => <th key={k} className="py-2 pr-3 text-right font-medium">{CONDITIONS[k].short}</th>)}
        <th className="py-2 pr-3 text-right font-medium">max</th><th className="py-2 pr-3 text-right font-medium">w paśmie</th><th className="py-2 font-medium">Status</th>
      </tr></thead>
      <tbody>
        {variants.map(v => {
          const parent = all.find(x => x.id === v.parentId)
          const cells = CONDITION_KEYS.map(k => ({ k, ...cellValue(v, runs, k), prev: parent ? cellValue(parent, runs, k).u : null }))
          const known = cells.filter(c => c.u != null).map(c => c.u!)
          const max = known.length ? Math.max(...known) : null
          const hits = cells.filter(c => c.u != null && c.u >= TARGET_MIN && c.u < TARGET_MAX).length
          const run = runs.find(r => r.id === v.runId)
          const own = parent ? v.changes.filter(c => (parent.values[c.fieldId] ?? c.before) !== c.after) : v.changes
          return <tr key={v.id} onClick={() => onSelect(v.id)} className={cn("cursor-pointer border-b align-top transition-colors hover:bg-muted/40", v.id === selected && "bg-muted/60")}>
            <td className="py-2 pr-2"><span className="font-semibold">W{v.iteration}</span>{v.origin === "sensitivity" && <span className="ml-1 text-xs text-muted-foreground">wraż.</span>}</td>
            <td className="max-w-[260px] py-2 pr-3 text-xs">
              {v.iteration === 0 ? <span className="text-muted-foreground">plik źródłowy</span>
                : own.length ? own.map(c => <div key={c.fieldId} className="truncate" title={c.label}>{c.label.split(":").pop()!.split(" — ")[0].trim()} <span className="tabular-nums text-muted-foreground">{fmt(parent?.values[c.fieldId] ?? c.before, 2)}→</span><b className="tabular-nums">{fmt(c.after, 2)}</b></div>)
                : <span className="text-muted-foreground">jak W{parent?.iteration}</span>}
            </td>
            {cells.map(c => {
              const tone = towardBand(c.prev, c.u)
              const d = c.u != null && c.prev != null ? c.u - c.prev : null
              return <td key={c.k} className="py-2 pr-3 text-right">
                <UValue u={c.u} predicted={c.predicted && c.u != null} />
                {c.u == null && c.predicted && c.dir ? <div className="text-xs text-muted-foreground">{c.dir > 0 ? "↑ wzrośnie" : "↓ zmaleje"}</div> : null}
                {d != null && Math.abs(d) >= 0.05 && <div className={cn("text-xs tabular-nums", tone > 0 ? "text-emerald-700 dark:text-emerald-400" : tone < 0 ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}>{d > 0 ? "+" : "−"}{fmt(Math.abs(d), 1)}</div>}
              </td>
            })}
            <td className="py-2 pr-3 text-right"><UValue u={max} predicted={!run && max != null} /></td>
            <td className="py-2 pr-3 text-right tabular-nums">{hits}/5</td>
            <td className="py-2 text-xs">{run ? <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-3.5" />policzony w GEO5</span>
              : v.iteration === 0 ? <span className="text-muted-foreground">brak raportu</span>
              : <span className="text-muted-foreground">{v.downloadedAt ? "pobrany — czeka na raport" : "do pobrania"}</span>}</td>
          </tr>
        })}
      </tbody>
    </table>
  </div>
}

function VariantDetail({ source, project, bytes, variant, variants, runs, onBranch, onPropose }: {
  source: GuzSource; project: GuzProject; bytes: Uint8Array; variant: GuzVariant; variants: GuzVariant[]; runs: Run[]
  onBranch: (id: string) => void; onPropose: (id: string) => void
}) {
  const pdf = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const parent = variants.find(v => v.id === variant.parentId) ?? null
  const run = runs.find(r => r.id === variant.runId) ?? null
  const parentRun = runs.find(r => r.id === parent?.runId) ?? null
  const ownChanges = describeChanges(rebase(project, parent?.values ?? {}), variant.values)
  const fileName = variantFileName(source, variant)
  const projectNow = useMemo(() => parseGuz(bytes, source.fileName, parseOptions(runs.find(r => r.id === source.runId))), [bytes, source, runs])

  const doDownload = () => {
    const built = buildVariant(bytes, projectNow, variant.values, parseOptions(runs.find(r => r.id === source.runId)))
    if ("error" in built) { toast("Nie zbudowano pliku", { tone: "error", text: built.error }); return }
    if (built.problems.length) { toast("Kontrola pliku nie przeszła", { tone: "error", text: built.problems.join(" ") }); return }
    download(variant.iteration === 0 ? bytes : built.bytes, fileName)
    markDownloaded(variant.id)
  }
  const attach = async (files: FileList) => {
    setBusy(true)
    const ok = await importFiles(files, { parentId: parentRun?.id })
    setBusy(false)
    if (ok[0]) {
      linkVariantRun(variant.id, ok[0].id)
      const poly = transformPreview(projectNow, variant.values)
      if (poly && !matchesGeometry(wallDims(poly), ok[0]))
        toast("Sprawdź, czy to właściwy raport", { tone: "info", text: "Wymiary ściany w raporcie nie odpowiadają wymiarom tego wariantu." })
    }
  }
  const accuracy = run && variant.prediction ? CONDITION_KEYS.map(k => ({ k, p: variant.prediction!.rows[k], a: run.conditions[k].utilization })).filter(x => x.p.method === "model" && x.p.after != null && x.a != null) : []

  return <Section title={<span className="flex flex-wrap items-center gap-2">{variant.name}{variant.origin === "auto" && <Badge variant="secondary">propozycja programu</Badge>}{variant.origin === "sensitivity" && <Badge variant="outline">seria wrażliwości</Badge>}</span>}
    description={variant.reason}
    action={variant.iteration > 0 ? <Button variant="ghost" size="icon" aria-label="Usuń wariant" onClick={() => { if (confirm(`Usunąć ${variant.name} i warianty od niego pochodne?`)) removeVariant(variant.id) }}><Trash2 /></Button> : undefined}>
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button onClick={doDownload}><Download />Pobierz {fileName}</Button>
        <input ref={pdf} type="file" accept="application/pdf,.pdf" hidden onChange={e => { if (e.target.files) void attach(e.target.files); e.target.value = "" }} />
        <Button variant="outline" onClick={() => pdf.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}{run ? "Zmień raport z GEO5" : "Wczytaj raport PDF z GEO5"}</Button>
        <select value={variant.runId ?? ""} onChange={e => linkVariantRun(variant.id, e.target.value || undefined)} className="h-9 max-w-[240px] rounded-md border border-input bg-background px-2 text-sm" aria-label="Powiąż z wczytanym raportem">
          <option value="">— powiąż z wczytanym raportem —</option>
          {runs.filter(r => r.source === "pdf").map(r => <option key={r.id} value={r.id}>{runName(r)}</option>)}
        </select>
        <Button variant="outline" onClick={() => onPropose(variant.id)}><Sparkles />Propozycje od tego wariantu</Button>
        <Button variant="outline" onClick={() => onBranch(variant.id)}><Plus />Własna zmiana od tego wariantu</Button>
        {run && <Button variant="ghost" onClick={() => { setActive(run.id); navigate("results") }}>Pokaż wyniki raportu</Button>}
      </div>

      {variant.iteration > 0 && <div>
        <h3 className="mb-2 font-semibold">Co zmieniono {parent ? `względem ${parent.name.split(" · ")[0]}` : ""}</h3>
        <ChangesTable changes={ownChanges} />
        {ownChanges.length !== variant.changes.length && <p className="mt-2 text-xs text-muted-foreground">Łącznie względem pliku źródłowego: {variant.changes.map(c => `${c.label.split(":").pop()!.trim()} ${fmt(c.before, 2)} → ${fmt(c.after, 2)}`).join("; ")}.</p>}
      </div>}

      {variant.iteration > 0 && variant.prediction && !run && <div>
        <h3 className="mb-2 font-semibold">Co powinno się zmienić po obliczeniu w GEO5</h3>
        <PredictionTable prediction={variant.prediction} basisLabel={variant.prediction.basisRunId ? "Ostatni wynik GEO5" : "Teraz"} />
      </div>}

      {run && variant.iteration > 0 && <div>
        <h3 className="mb-2 font-semibold">Wynik z GEO5 {parentRun ? `w porównaniu z ${parent!.name.split(" · ")[0]}` : ""}</h3>
        <ResultDelta before={parentRun} after={run} />
        {accuracy.length > 0 && <p className="mt-3 text-sm text-muted-foreground">Trafność prognozy: {accuracy.map(x => `${CONDITIONS[x.k].short} ${fmt(x.p.after!, 1)} → ${fmt(x.a!, 1)}% (${x.a! - x.p.after! >= 0 ? "+" : "−"}${fmt(Math.abs(x.a! - x.p.after!), 1)} p.p.)`).join(" · ")}</p>}
      </div>}

      {!run && variant.iteration > 0 && <Geo5Checklist variant={variant} ownChanges={ownChanges} />}
    </div>
  </Section>
}

function ResultDelta({ before, after }: { before: Run | null; after: Run }) {
  const better: string[] = [], worse: string[] = []
  const rows = CONDITION_KEYS.map(k => {
    const a = before?.conditions[k].utilization ?? null, b = after.conditions[k].utilization
    const tone = towardBand(a, b)
    if (tone > 0) better.push(CONDITIONS[k].name.toLowerCase()); if (tone < 0) worse.push(CONDITIONS[k].name.toLowerCase())
    return { k, a, b, tone }
  })
  return <div className="space-y-3">
    <div className="grid gap-2 sm:grid-cols-5">
      {rows.map(r => <Card key={r.k} className={cn("gap-1 px-4 py-3", r.tone > 0 && "border-emerald-500/50", r.tone < 0 && "border-red-500/50")}>
        <p className="text-xs text-muted-foreground">{CONDITIONS[r.k].short}</p>
        <p className="text-sm"><UValue u={r.a} className="text-muted-foreground" /> → <UValue u={r.b} className="font-semibold" /></p>
      </Card>)}
    </div>
    {before && <p className="text-sm">{better.length ? <>Bliżej celu 75–95%: <b>{better.join(", ")}</b>. </> : "Żaden warunek nie zbliżył się do celu. "}{worse.length ? <>Dalej od celu: <b>{worse.join(", ")}</b>.</> : ""}</p>}
  </div>
}

function Geo5Checklist({ variant, ownChanges }: { variant: GuzVariant; ownChanges: ReturnType<typeof describeChanges> }) {
  const all = ownChanges.length ? ownChanges : variant.changes
  return <Alert>
    <TriangleAlert />
    <AlertTitle>Co zrobić w GEO5 z tym wariantem</AlertTitle>
    <AlertDescription>
      <ol className="mt-1 list-decimal space-y-1 pl-5">
        <li>Otwórz w GEO5 „Ściana kątowa” plik źródłowy (pobrany .guz GEO5 odrzuca na razie komunikatem „błędny CRC pliku”) i zapisz go pod nową nazwą.</li>
        <li>Wpisz ręcznie: {all.map(c => <span key={c.fieldId}><b>{c.label}</b> = {fmt(c.after, 2)} {c.unit} <i>({c.geo5})</i>; </span>)}</li>
        <li>Przelicz kolejno: Weryfikacja, Nośność, Wymiarowanie. W ramce <b>Stateczność</b> uruchom program stateczności ponownie — wyniki w pliku pochodzą jeszcze z wersji źródłowej.</li>
        <li>Wydrukuj raport PDF i wczytaj go przyciskiem „Wczytaj raport PDF z GEO5” powyżej.</li>
      </ol>
    </AlertDescription>
  </Alert>
}

/* ─────────────────────────── propozycje ─────────────────────────── */

function ParentPicker({ parent, variants, onParent }: { parent: GuzVariant; variants: GuzVariant[]; onParent: (id: string) => void }) {
  return <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm">Wariant wyjściowy:
    <select value={parent.id} onChange={e => onParent(e.target.value)} className="h-9 min-w-0 max-w-[15rem] truncate rounded-md border border-input bg-background px-2">
      {variants.map(v => <option key={v.id} value={v.id}>{v.name}{v.runId ? " (policzony w GEO5)" : ""}</option>)}
    </select>
  </label>
}

function ProposalsTab({ source, project, bytes, parent, variants, runs, onParent, onCreated }: {
  source: GuzSource; project: GuzProject; bytes: Uint8Array; parent: GuzVariant; variants: GuzVariant[]; runs: Run[]
  onParent: (id: string) => void; onCreated: (v: GuzVariant) => void
}) {
  const basis = basisFor(parent, variants, runs)
  const proposals = useMemo(() => generateProposals(rebase(project, basis.values), parent.values, basis.run), [project, basis.values, basis.run, parent.values])
  const base0 = variants.find(v => v.iteration === 0)!
  const sens = useMemo(() => sensitivityProposals(project, base0.values, runs.find(r => r.id === base0.runId) ?? null), [project, base0, runs])
  const create = (p: Proposal, origin: GuzVariant["origin"], from: GuzVariant, andDownload: boolean) => {
    const v = addVariant({ sourceId: source.id, parentId: from.id, name: `W${from.iteration + 1} · ${p.title}`, origin, reason: p.reason, values: p.values, project, basis: basisFor(from, variants, runs) })
    if (andDownload) {
      const built = buildVariant(bytes, project, v.values, parseOptions(runs.find(r => r.id === source.runId)))
      if ("error" in built || built.problems.length) toast("Nie zbudowano pliku", { tone: "error", text: "error" in built ? built.error : built.problems.join(" ") })
      else { download(built.bytes, variantFileName(source, v)); markDownloaded(v.id) }
    }
    return v
  }
  return <div className="space-y-6">
    <Section title="Propozycje optymalizacji" description={`Program dobiera zmiany prognozą tak, żeby wykorzystanie warunków trafiło w pasmo ${TARGET_MIN}–${TARGET_MAX}% bez przekroczeń. Pokazuje tylko zmiany, które umie zapisać w pliku.`}
      action={<ParentPicker parent={parent} variants={variants.filter(v => v.origin !== "sensitivity")} onParent={onParent} />}>
      {!basis.run ? <Alert><TriangleAlert /><AlertTitle>Brak wyniku z GEO5 dla tej ścieżki</AlertTitle><AlertDescription>Propozycje liczbowe wymagają raportu PDF powiązanego z plikiem źródłowym lub z jednym z wariantów nadrzędnych.</AlertDescription></Alert>
        : !proposals.length ? <p className="text-sm text-muted-foreground">Nie znaleziono zmiany w polach edytowalnych, która poprawia wynik. Warunki są w paśmie lub potrzebna jest zmiana zablokowanego wymiaru (kalibracja w karcie pliku).</p>
        : <div className="grid gap-4 xl:grid-cols-2">
          {proposals.map(p => {
            const changes = describeChanges(rebase(project, parent.values), p.values)
            return <Card key={p.key} className="gap-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div><h3 className="font-semibold">{p.title}</h3><p className="mt-1 text-sm text-muted-foreground">{p.reason}</p></div>
                {p.score != null && <Badge variant="outline" className="shrink-0">w paśmie: {CONDITION_KEYS.filter(k => { const u = p.prediction.rows[k].after ?? p.prediction.rows[k].before; return u != null && u >= TARGET_MIN && u < TARGET_MAX }).length}/5</Badge>}
              </div>
              <ChangesTable changes={changes} compact />
              <MiniPrediction p={p} />
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => onCreated(create(p, "auto", parent, true))}><Download />Utwórz W{parent.iteration + 1} i pobierz .guz</Button>
                <Button variant="outline" onClick={() => onCreated(create(p, "auto", parent, false))}><Plus />Tylko dodaj do osi</Button>
              </div>
            </Card>
          })}
        </div>}
    </Section>

    <Section title="Seria wrażliwości (M21–M23)" description="Sześć plików — każdy zmienia jeden parametr względem modelu nominalnego (W0). Wyniki z GEO5 wczytaj w zakładce Raporty i porównaj w widoku Wrażliwość."
      action={<Button variant="outline" onClick={() => { sens.forEach((p, i) => setTimeout(() => create(p, "sensitivity", base0, true), i * 400)); toast("Tworzenie serii wrażliwości", { text: "Przeglądarka może zapytać o zgodę na pobranie kilku plików." }) }}><Download />Utwórz i pobierz wszystkie ({sens.length})</Button>}>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {sens.map(p => <Card key={p.key} className="flex-row items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0"><p className="truncate text-sm font-medium">{p.title.replace("Wrażliwość: ", "")}</p><p className="truncate text-xs text-muted-foreground">{p.reason}</p></div>
          <Button size="icon" variant="ghost" aria-label="Utwórz i pobierz" onClick={() => create(p, "sensitivity", base0, true)}><Download /></Button>
        </Card>)}
      </div>
    </Section>
  </div>
}

function MiniPrediction({ p }: { p: Proposal }) {
  return <div className="grid grid-cols-5 gap-1.5">
    {CONDITION_KEYS.map(k => {
      const r = p.prediction.rows[k]
      const tone = towardBand(r.before, r.after)
      return <div key={k} className={cn("rounded-md border px-2 py-1.5 text-xs", tone > 0 && "border-emerald-500/60", tone < 0 && "border-red-500/60")}>
        <p className="text-muted-foreground">{CONDITIONS[k].short}</p>
        <p className="tabular-nums">{r.before != null ? fmt(r.before, 1) : "—"} → {r.method === "model" ? <b>{fmt(r.after!, 1)}</b> : r.method === "kierunek" ? (r.dir > 0 ? "↑" : r.dir < 0 ? "↓" : "?") : "="}</p>
      </div>
    })}
  </div>
}

/* ─────────────────────────── edytor ─────────────────────────── */

function EditorTab({ source, project, bytes, parent, variants, runs, onParent, onCreated }: {
  source: GuzSource; project: GuzProject; bytes: Uint8Array; parent: GuzVariant; variants: GuzVariant[]; runs: Run[]
  onParent: (id: string) => void; onCreated: (v: GuzVariant) => void
}) {
  const [values, setValues] = useState<Record<string, number>>(parent.values)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [name, setName] = useState("")
  const basis = basisFor(parent, variants, runs)
  const opts = parseOptions(runs.find(r => r.id === source.runId))
  const parentProject = rebase(project, parent.values)
  const changes = describeChanges(parentProject, values)
  const prediction = useMemo(() => predictVariant(project, values, basis), [project, values, basis])
  const built = useMemo(() => changes.length ? buildVariant(bytes, project, values, opts) : null, [bytes, project, values, changes.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const error = built && "error" in built ? built.error : null
  const problems = built && !("error" in built) ? built.problems : []
  const ok = built && !error && !problems.length
  const autoName = changes.map(c => `${c.label.split(":").pop()!.split(" — ")[0].replace(/^Zbrojenie trzon \(zgodne z raportem\)/, "zbrojenie").trim()} ${fmt(c.after, 2)}`).join(", ")

  const setField = (f: GuzField, raw: string) => {
    setDraft(d => ({ ...d, [f.id]: raw }))
    const v = Number(raw.replace(",", "."))
    if (raw.trim() === "" || !Number.isFinite(v)) return
    setValues(cur => ({ ...cur, [f.id]: v }))
  }
  const reset = () => { setValues(parent.values); setDraft({}) }
  const save = (andDownload: boolean) => {
    if (!ok || !built || "error" in built) return
    const v = addVariant({ sourceId: source.id, parentId: parent.id, name: `W${parent.iteration + 1} · ${name.trim() || autoName}`, origin: "manual", reason: "Zmiana wprowadzona ręcznie w edytorze.", values, project, basis })
    if (andDownload) { download(built.bytes, variantFileName(source, v)); markDownloaded(v.id) }
    onCreated(v)
  }

  return <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
    <Section title="Zmień wartości" description="Pola z kłódką program odczytuje, ale nie może ich bezpiecznie zmienić w tym pliku."
      action={<ParentPicker parent={parent} variants={variants} onParent={onParent} />}>
      <div className="space-y-5">
        {GROUPS.map(g => {
          const fields = project.fields.filter(f => f.group === g.id)
          if (!fields.length) return null
          return <fieldset key={g.id} className="space-y-1.5">
            <legend className="mb-1 text-sm font-semibold">{g.label}</legend>
            {fields.map(f => {
              const pv = parent.values[f.id] ?? f.value
              const cur = values[f.id] ?? f.value
              const changed = Math.abs(cur - pv) > 1e-9
              return <div key={f.id} className={cn("grid grid-cols-[minmax(0,1fr)_120px_52px] items-center gap-2 rounded-md px-2 py-1", changed && "bg-sky-500/10")}>
                <span className="flex min-w-0 items-center gap-1.5 text-sm">
                  {!f.editable && <Lock className="size-3.5 shrink-0 text-muted-foreground" />}
                  <span className="truncate" title={f.label}>{f.label}</span>
                  {(f.lockedReason || f.note || f.confidence === "prawdopodobne") && <InfoTip>{f.lockedReason ?? <>{f.confidence === "prawdopodobne" && <>Położenie w pliku rozpoznane heurystycznie — po otwarciu sprawdź w GEO5: {f.geo5}. </>}{f.note}</>}</InfoTip>}
                </span>
                <Input type="number" inputMode="decimal" step={f.step} min={f.min} max={f.max} disabled={!f.editable} value={draft[f.id] ?? String(cur)}
                  onChange={e => setField(f, e.target.value)} className={cn("h-8 text-right tabular-nums", changed && "font-semibold")} aria-label={f.label} />
                <span className="text-xs text-muted-foreground">{f.unit}</span>
              </div>
            })}
          </fieldset>
        })}
      </div>
    </Section>

    <div className="space-y-6">
      <Section title="Co zmieniono" description={`Względem ${parent.name}.`} action={changes.length ? <Button variant="ghost" size="sm" onClick={reset}><RotateCcw />Cofnij</Button> : undefined}>
        <ChangesTable changes={changes} />
        {project.shape && changes.some(c => c.group === "geometria") && !error && <div className="mt-4"><WallSketch project={{ ...project, shape: { ...project.shape, polygon: transformPreview(project, values) ?? project.shape.polygon } }} compare={rebasedPolygon(project, parent.values)} /></div>}
      </Section>
      <Section title="Co powinno się zmienić po obliczeniu w GEO5" description={basis.run ? `Prognoza liczona od wyniku GEO5 wariantu ${basis.variant?.name.split(" · ")[0]} (${runName(basis.run)}).` : "Brak raportu na tej ścieżce — tylko kierunki zmian."}>
        {changes.length ? <PredictionTable prediction={prediction} basisLabel="Ostatni wynik GEO5" /> : <p className="text-sm text-muted-foreground">Zmień wartość po lewej, aby zobaczyć prognozę.</p>}
      </Section>
      {changes.length > 0 && <Section title="Kontrola pliku">
        {error ? <p className="text-sm text-red-700 dark:text-red-400">✕ {error}</p>
          : problems.length ? <ul className="text-sm text-red-700 dark:text-red-400">{problems.map(p => <li key={p}>✕ {p}</li>)}</ul>
          : built && !("error" in built) && <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" />Plik poprawny: ta sama długość ({fmt(bytes.length, 0)} B), zapisane zmiany: {built.patches.length}, ponowny odczyt daje nowe wartości.</p>
            <details className="text-sm"><summary className="cursor-pointer select-none text-muted-foreground">Zmienione liczby w pliku ({built.patches.length})</summary><div className="mt-2"><PatchList patches={built.patches} /></div></details>
            <div className="flex flex-wrap items-center gap-2">
              <Input value={name} onChange={e => setName(e.target.value)} placeholder={autoName || "nazwa wariantu"} className="h-9 max-w-xs" aria-label="Nazwa wariantu" />
              <Button onClick={() => save(true)}><Download />Zapisz jako W{parent.iteration + 1} i pobierz</Button>
              <Button variant="outline" onClick={() => save(false)}>Tylko zapisz</Button>
            </div>
          </div>}
      </Section>}
    </div>
  </div>
}

function transformPreview(project: GuzProject, values: Record<string, number>) {
  const shape = project.shape
  if (!shape) return null
  const dims = Object.fromEntries(Object.entries(values).filter(([k]) => k.startsWith("geom.")).map(([k, v]) => [k.slice(5), v]))
  const r = transformPolygon(shape.polygon, dims)
  return "error" in r ? null : r.polygon
}
function rebasedPolygon(project: GuzProject, values: Record<string, number>) {
  return transformPreview(project, values) ?? project.shape!.polygon
}
