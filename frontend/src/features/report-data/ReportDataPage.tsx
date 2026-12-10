import { FileSearch, FileText } from "lucide-react"
import { useState, type ReactNode } from "react"
import { NoRun } from "@/components/common/NoRun"
import { CollapsibleSection, KV, PageHeader, Section } from "@/components/common/page"
import { SourceLink, Sym } from "@/components/common/source"
import { Metric } from "@/components/common/status"
import { HorizontalShare } from "@/components/charts/charts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PageTabs } from "@/components/common/PageTabs"
import { Stagger } from "@/components/common/motion"
import { WorkflowNav } from "@/app/layout/WorkflowNav"
import { fmt, pct } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import { symbol } from "@/domain/assessment/walkthrough"
import { surchargeValue } from "@/domain/comparison/scenarioReview"
import { geo5 } from "@/domain/geo5/geo5Controls"
import { runName } from "@/domain/iterations/progress"
import { CONDITION_KEYS, type ConditionKey, type Run, type SourceRef } from "@/domain/types"
import { openSource, useActiveRun, useSubTab } from "@/state/store"
import { ConditionReview, type ReviewSelection } from "./components/ConditionReview"
import { ReadIssues } from "./components/ReadIssues"
import { RefreshReport } from "./components/RefreshReport"
import { ReportGeometry } from "./components/ReportGeometry"

const num = (v: number | null | undefined, digits = 2, unit = "") => v == null ? "—" : `${fmt(v, digits)}${unit ? " " + unit : ""}`

function DataTable({ head, rows, empty = "Brak danych w raporcie." }: { head: ReactNode[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader><TableRow>{head.map((h, i) => <TableHead key={i} className={i ? "text-right" : undefined}>{h}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className={j ? "text-right tabular-nums" : "whitespace-normal font-medium"}>{c}</TableCell>)}</TableRow>)}</TableBody>
      </Table>
    </div>
  )
}

function Geometry({ run }: { run: Run }) {
  const g = run.geometry
  const src = <SourceLink runId={run.id} source={run.geometrySource} />
  const rows: Array<[string, string, string]> = [
    ["Wysokość ściany H", num(g.height, 2, "m"), geo5.geometry],
    ["Szerokość podstawy B", num(g.baseWidth, 2, "m"), "v₁ + trzon + v₂"],
    ["Pięta (za trzonem) v₂", num(g.heel, 2, "m"), geo5.heel],
    ["Palec (przed trzonem) v₁", num(g.toe, 2, "m"), geo5.toe],
    ["Grubość trzonu u góry k", num(g.stemTop, 2, "m"), geo5.stem],
    ["Grubość trzonu u dołu", num(g.stemBottom, 2, "m"), "wynika z k i pochylenia lica"],
    ["Grubość płyty fundamentowej xx", num(g.footingThickness, 2, "m"), geo5.slab],
    ["Ząb pod płytą (szer. × głęb.)", g.tooth ? `${fmt(g.tooth.width, 2)} × ${fmt(g.tooth.depth, 2)} m` : g.points.length >= 3 ? "brak" : "—", geo5.tooth],
    ["Pole przekroju (beton na 1 m)", num(g.area, 2, "m²"), "miara zużycia materiału"],
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Section title="Przekrój ściany" contentClassName="flex flex-1 flex-col"><ReportGeometry run={run} /></Section>
      <Section title="Wymiary" description={<>Wymiary wyznaczone z punktów geometrii w raporcie {src}. Kolumna po prawej wskazuje pole w GEO5.</>}>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Element</TableHead><TableHead className="text-right">Wartość</TableHead><TableHead>Gdzie w GEO5</TableHead></TableRow></TableHeader>
            <TableBody>{rows.map(([l, v, p]) => <TableRow key={l}>
              <TableCell className="font-medium">{l}</TableCell>
              <TableCell className="text-right tabular-nums">{v}</TableCell>
              <TableCell className="whitespace-normal text-xs text-muted-foreground">{p}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
        </div>
      </Section>
    </div>
  )
}

function SoilsWater({ run }: { run: Run }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-2">
      <Section className="xl:col-span-2" title="Grunty" description="Parametry gruntów zdefiniowane w modelu (Tryby → Grunty).">
        <DataTable head={["Grunt", "Rodzaj", <>φ<sub>ef</sub> [°]</>, <>c<sub>ef</sub> [kPa]</>, "γ [kN/m³]", <>γ<sub>sat</sub> [kN/m³]</>, "δ [°]"]}
          rows={run.soils.map(s => [s.name, s.type ?? "—", num(s.phi, 1), num(s.c, 1), num(s.gamma, 1), num(s.gammaSat, 1), num(s.delta, 1)])} />
      </Section>
      <Section title="Profil geologiczny" description="Warstwy i przypisane grunty (Tryby → Profil, Przyporządkowanie).">
        <DataTable head={["Warstwa", "Grunt", "Od [m]", "Do [m]", "Miąższość [m]"]}
          rows={run.profile.map(l => [`${l.nr}`, l.soil, num(l.from), l.to == null ? "∞" : num(l.to), l.thickness == null ? "—" : num(l.thickness)])} />
      </Section>
      <Section title="Woda, teren i odpór">
        <div className="divide-y">
          <KV label="Zwierciadło wody za ścianą" value={run.waterDepth != null ? `${fmt(run.waterDepth, 2)} m p.p.t.` : run.waterText || "brak odczytu"} />
          {run.waterText && <KV label="Opis z raportu" value={run.waterText} />}
          <KV label="Teren za ścianą" value={run.terrain || "—"} />
          <KV label="Grunt przed ścianą" value={run.frontSoil ? `${run.frontSoil.soil}, h = ${fmt(run.frontSoil.h, 2)} m` : "—"} />
        </div>
      </Section>
    </div>
  )
}

function LoadsForces({ run }: { run: Run }) {
  const [index, setIndex] = useState(0)
  const table = run.forces[index] ?? run.forces[0]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-2">
      <Section className="xl:col-span-2" title="Obciążenia naziomu" description="Tryby → Obciążenie.">
        <DataTable head={["Nazwa", "q [kPa]", "Początek x [m]", "Długość [m]", "Działanie", "Głębokość", "Źródło"]}
          rows={run.surcharges.map(s => [s.name, surchargeValue(s) == null ? "do sprawdzenia" : num(s.value) + (s.value2 != null ? ` → ${fmt(s.value2, 2)}` : ""), num(s.x), num(s.length), s.action || "—", s.depth || "—", <SourceLink key="src" runId={run.id} source={s.source} />])}
          empty="Raport nie zawiera obciążeń naziomu." />
      </Section>
      <Section className="xl:col-span-2" title="Siły działające na ścianę"
        description="Składowe sił z raportu dla wybranej analizy i kombinacji. Udział sił poziomych pokazuje, co najbardziej obciąża ścianę."
        action={table && run.forces.length > 1 ? <select className="max-w-[320px] rounded-md border bg-background px-2 py-1.5 text-sm" aria-label="Analiza i kombinacja"
          value={String(run.forces.indexOf(table))} onChange={e => setIndex(Number(e.target.value))}>
          {run.forces.map((f, i) => <option key={i} value={i}>{f.title} · {f.combo}</option>)}
        </select> : undefined}>
        {table ? <div className="space-y-4">
          <HorizontalShare table={table} />
          <DataTable head={["Składnik", <>F<sub>hor</sub> [kN/m]</>, <>z<sub>hor</sub> [m]</>, <>F<sub>vert</sub> [kN/m]</>, <>x<sub>vert</sub> [m]</>]}
            rows={table.rows.map(r => [r.name, num(r.fhor), num(r.zhor), num(r.fvert), num(r.xvert)])} />
          <p className="text-xs text-muted-foreground">{table.title} · {table.combo} · <button type="button" className="underline" onClick={() => openSource(run.id, table.page)}>str. {table.page}</button></p>
        </div> : <p className="text-sm text-muted-foreground">Raport nie zawiera tabeli sił.</p>}
      </Section>
    </div>
  )
}

function Results({ run, onReview }: { run: Run; onReview: (s: ReviewSelection) => void }) {
  const b = run.bearing, stem = run.stem, st = run.stability
  const [selected, setSelected] = useState<ConditionKey>("obrot")
  return (
    <PageTabs pills label="Warunek" value={selected} onChange={setSelected}
      tabs={CONDITION_KEYS.map(k => ({ id: k, label: CONDITIONS[k].name, badge: run.conditions[k].utilization == null ? "—" : `${fmt(run.conditions[k].utilization!)}%` }))}>
      {[selected].map(key => {
        const c = run.conditions[key]
        const cases = c.cases
        return (
          <Section key={key} title={<span className="flex flex-wrap items-center gap-2">{CONDITIONS[key].name}<Badge variant="outline" className="font-normal">{CONDITIONS[key].group}</Badge></span>}
            description={<>Wzór: <Sym text={c.formula} /> · {CONDITIONS[key].formulaText}</>}
            action={<Button size="sm" variant="ghost" onClick={() => onReview(key)}><FileSearch />Szczegóły odczytu</Button>}>
            <DataTable head={["Przypadek", "Oddziaływanie", "Opór / nośność", "Wykorzystanie", "Werdykt GEO5", "Źródło"]}
              rows={cases.map(cs => [
                <>{cs.label}{cs.label === c.decisive && <Badge className="ml-2">decyduje</Badge>}</>,
                cs.acting != null ? <><Sym text={symbol(cs.actingLabel)} /> = {fmt(cs.acting, 2)} {cs.unit}</> : "—",
                cs.resisting != null ? <><Sym text={symbol(cs.resistingLabel)} /> = {fmt(cs.resisting, 2)} {cs.unit}</> : "—",
                <strong key="u">{pct(cs.utilization)}</strong>,
                cs.satisfied == null ? "—" : cs.satisfied ? "spełnia" : "nie spełnia",
                <SourceLink key="src" runId={run.id} source={cs.source} />,
              ])}
              empty={c.manual || run.source === "manual" ? `Wartość wpisana ręcznie: ${pct(c.utilization)}.` : "Brak przypadków w odczycie."} />
            {c.extraChecks?.length ? <ul className="mt-3 space-y-1 text-sm">{c.extraChecks.map(x => <li key={x.label} className="flex flex-wrap items-center gap-2">
              <Badge variant={x.satisfied ? "secondary" : "destructive"}>{x.satisfied ? "spełnia" : "nie spełnia"}</Badge>{x.label}<SourceLink runId={run.id} source={x.source} /></li>)}</ul> : null}
            {key === "nosnosc" && (b.sigma != null || b.e != null) && <div className="mt-3 grid gap-x-8 divide-y sm:grid-cols-2 sm:divide-y-0">
              <KV label="Naprężenie σ / nośność R_d" value={`${num(b.sigma)} / ${num(b.rd)} kPa`} />
              <KV label="Mimośród e / dopuszczalny" value={`${num(b.e, 3)} / ${num(b.eAlw, 3)}`} />
            </div>}
            {key === "trzon" && stem && <div className="mt-3 grid gap-x-8 sm:grid-cols-2">
              <KV label="Przekrój roboczy" value={stem.section || "—"} />
              <KV label="Zbrojenie" value={stem.reinforcement || "—"} />
              <KV label="Pole zbrojenia wymagane / przyjęte" value={`${num(stem.asReq, 1)} / ${num(stem.asProv, 1)} mm²`} />
              <KV label="Stopień zbrojenia ρ / ρ_min" value={`${num(stem.rho)} / ${num(stem.rhoMin)} %`} />
              <KV label="Oś obojętna x / x_max" value={`${num(stem.x, 3)} / ${num(stem.xMax, 3)} m`} />
              <KV label="Przekrój b × h" value={`${num(stem.width)} × ${num(stem.height)} m`} />
            </div>}
            {key === "statecznosc" && st && <div className="mt-3 grid gap-x-8 sm:grid-cols-2">
              <KV label="Metoda" value={st.method || "—"} />
              <KV label="Środek okręgu poślizgu (x, z)" value={`${num(st.centerX)}, ${num(st.centerZ)} m`} />
              <KV label="Promień" value={num(st.radius, 2, "m")} />
              <KV label="Kąty α₁ / α₂" value={`${num(st.alpha1)} / ${num(st.alpha2)}°`} />
            </div>}
          </Section>
        )
      })}
    </PageTabs>
  )
}

function Settings({ run }: { run: Run }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-2">
      <Section title="Ustawienia obliczeń">
        <div className="divide-y">{run.settings.length ? run.settings.map(s => <KV key={s.label} label={s.label} value={s.value} />) : <p className="text-sm text-muted-foreground">Brak w raporcie.</p>}</div>
      </Section>
      <Section title="Materiały">
        <div className="divide-y">{run.materials.length ? run.materials.map(s => <KV key={s.label} label={s.label} value={s.value} />) : <p className="text-sm text-muted-foreground">Brak w raporcie.</p>}</div>
      </Section>
      {run.partialFactors.length > 0 && <CollapsibleSection className="xl:col-span-2" title="Współczynniki częściowe" summary={`Pozycji: ${run.partialFactors.length}. Współczynniki γ i ψ z raportu.`}>
        <DataTable head={["Grupa", "Współczynnik", "Symbol", "Wartości"]}
          rows={run.partialFactors.map(f => [f.group, f.label, f.symbol, f.values.join(" / ")])} />
      </CollapsibleSection>}
    </div>
  )
}

export function ReportDataPage() {
  const run = useActiveRun()
  return run ? <ReportData key={run.id} run={run} /> : <NoRun />
}

const TABS = ["wyniki", "geometria", "grunty", "obciazenia", "ustawienia"] as const

function ReportData({ run }: { run: Run }) {
  const [review, setReview] = useState<ReviewSelection>(null)
  const [tab, setTab] = useSubTab(TABS, "wyniki")
  const first: SourceRef = { page: 1, text: "" }
  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Krok 2 z 5" title="Dane z raportu"
        description="Wszystko, co program odczytał z raportu GEO5. Sprawdź, czy liczby zgadzają się z modelem — każda ma odnośnik do strony PDF."
        actions={<>
          {run.source === "pdf" && <Button variant="outline" onClick={() => openSource(run.id, first.page)}><FileText />Podgląd PDF</Button>}
          <RefreshReport run={run} />
          <Button onClick={() => setReview("overview")}><FileSearch />Sprawdź odczyt wyników</Button>
        </>} />

      <Stagger className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <Metric label="Wariant" value={<span className="break-words text-base">{runName(run)}</span>} hint={run.fileName} />
        <Metric label="Zadanie" value={<span className="text-base">{run.meta.task || "—"}</span>} hint={run.meta.author || undefined} />
        <Metric label="Data raportu" value={<span className="text-base">{run.meta.date || "—"}</span>} />
        <Metric label="Program" value={<span className="text-base">{run.meta.program || (run.source === "manual" ? "wpis ręczny" : "—")}</span>} hint={run.meta.version ? `wersja ${run.meta.version}` : undefined} />
        <Metric label="Strony PDF" value={run.source === "pdf" ? run.pageCount : "—"} hint={run.source === "pdf" ? "kliknij „str. N”, aby otworzyć stronę" : undefined} />
      </Stagger>

      <ReadIssues run={run} />

      <PageTabs label="Dane z raportu" value={tab} onChange={setTab} tabs={[
        { id: "wyniki", label: "Wyniki sprawdzeń" },
        { id: "geometria", label: "Geometria" },
        { id: "grunty", label: "Grunty i woda" },
        { id: "obciazenia", label: "Obciążenia i siły" },
        { id: "ustawienia", label: "Ustawienia i materiały" },
      ]}>
        {tab === "wyniki" && <Results run={run} onReview={setReview} />}
        {tab === "geometria" && <Geometry run={run} />}
        {tab === "grunty" && <SoilsWater run={run} />}
        {tab === "obciazenia" && <LoadsForces run={run} />}
        {tab === "ustawienia" && <Settings run={run} />}
      </PageTabs>

      <WorkflowNav current="data" nextHint="Dane się zgadzają?" />
      <ConditionReview run={run} selection={review} onSelect={setReview} />
    </div>
  )
}
