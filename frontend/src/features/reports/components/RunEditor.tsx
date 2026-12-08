import { AlertTriangle, Info, XCircle } from "lucide-react"
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BANDS, bandOf, CONDITIONS } from "@/domain/assessment/conditions"
import { emptyRun } from "@/domain/report/parser"
import { addRuns, toast, updateRun } from "@/state/store"
import { CONDITION_KEYS, type ConditionKey, type Run } from "@/domain/types"
import { parseInput, validateLength, validateUtilizations } from "@/domain/report/validate"
import { cn } from "@/lib/utils"
import { outcome } from "@/domain/comparison/caseComparison"

const GEOM_FIELDS = [
  { key: "height", label: "Wysokość ściany H" },
  { key: "baseWidth", label: "Szerokość podstawy B" },
  { key: "heel", label: "Szerokość pięty" },
  { key: "toe", label: "Szerokość palca" },
  { key: "stemBottom", label: "Grubość trzonu (dół)" },
  { key: "stemTop", label: "Grubość trzonu (góra)" },
  { key: "footingThickness", label: "Grubość stopy" },
] as const

type GeomKey = (typeof GEOM_FIELDS)[number]["key"]

function copyModelInputs(source: Run, target: Run) {
  const { soils, profile, waterDepth, waterText, surcharges, frontSoil, settings, materials, terrain, partialFactors } = source
  Object.assign(target, structuredClone({ soils, profile, waterDepth, waterText, surcharges, frontSoil, settings, materials, terrain, partialFactors }))
}

function IssueLine({ level, message }: { level: "error" | "warning" | "info"; message: string }) {
  const Icon = level === "error" ? XCircle : level === "warning" ? AlertTriangle : Info
  const tone = level === "error" ? "text-destructive" : level === "warning" ? "text-amber-600 dark:text-amber-500" : "text-muted-foreground"
  return <p className="flex items-start gap-2 text-sm text-muted-foreground"><Icon className={cn("mt-0.5 size-4 shrink-0", tone)} />{message}</p>
}

const str = (v: number | null | undefined) => (v != null ? String(v).replace(".", ",") : "")

/**
 * Formularz wariantu: metadane, geometria i pięć wykorzystań z walidacją.
 * `run` = edycja istniejącego; `base` = nowy wariant na podstawie poprzedniego (np. „po zmianie”).
 */
export function RunEditor({ open, onOpenChange, run, base, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; run?: Run | null; base?: Run | null; onSaved?: (run: Run) => void }) {
  const src = run ?? base ?? null
  const [meta, setMeta] = useState(() => ({ task: src?.meta.task ?? "", author: src?.meta.author ?? "", date: run?.meta.date ?? new Date().toLocaleDateString("pl-PL"), variant: run?.meta.variant ?? (base ? `${base.meta.variant || "wariant"} — po zmianie` : "") }))
  const [geom, setGeom] = useState<Record<GeomKey, string>>(() => Object.fromEntries(GEOM_FIELDS.map(f => [f.key, str(src?.geometry[f.key])])) as Record<GeomKey, string>)
  const [util, setUtil] = useState<Record<ConditionKey, string>>(() => Object.fromEntries(CONDITION_KEYS.map(k => [k, run ? str(run.conditions[k].utilization) : ""])) as Record<ConditionKey, string>)
  const [reason, setReason] = useState("")
  const [touched, setTouched] = useState(false)
  const v = useMemo(() => validateUtilizations(util), [util])
  const geomIssues = GEOM_FIELDS.map(f => validateLength(f.label, geom[f.key])).filter(i => i != null)
  const readonlyGeometry = run?.source === "pdf"
  const changedPdf = run?.source === "pdf" && CONDITION_KEYS.some(k => (v.parsed[k] ?? null) !== run.conditions[k].utilization)
  const complete = CONDITION_KEYS.every(k => v.parsed[k] != null)
  const inputIssues = v.issues.filter(i => util[i.field].trim() !== "")
  const lengths = Object.fromEntries(GEOM_FIELDS.map(f => [f.key, parseInput(geom[f.key])])) as Record<GeomKey, number | null>
  if (!readonlyGeometry) {
    if (["baseWidth", "height", "footingThickness", "stemBottom", "stemTop"].some(key => lengths[key as GeomKey] === 0)) {
      geomIssues.push({ level: "error", message: "Szerokość podstawy, wysokość i grubości muszą być dodatnie. Nieznany wymiar pozostaw pusty." })
    }
    if (lengths.baseWidth != null && [lengths.toe, lengths.heel, lengths.stemBottom].some(value => value != null && value > lengths.baseWidth!)) {
      geomIssues.push({ level: "error", message: "Element podstawy nie może być szerszy od całej podstawy." })
    }
    if (lengths.footingThickness != null && lengths.height != null && lengths.footingThickness > lengths.height) {
      geomIssues.push({ level: "error", message: "Grubość stopy przekracza wysokość ściany." })
    }
  }
  const errors = inputIssues.some(i => i.level === "error") || (!readonlyGeometry && geomIssues.some(i => i.level === "error"))

  const save = () => {
    setTouched(true)
    if (errors) { toast("Popraw dane", { text: "Formularz zawiera błędy.", tone: "error" }); return }
    if (changedPdf && (!reason.trim() || !meta.author.trim())) {
      toast("Uzupełnij autora i powód korekty", { text: "Te informacje zostaną zapisane przy wartościach z raportu.", tone: "error" })
      return
    }
    const next: Run = run ? structuredClone(run) : emptyRun(meta.variant || "Wariant ręczny", "manual")
    if (!run && base) {
      copyModelInputs(base, next)
      next.parentId = base.id
      next.geometry = structuredClone(base.geometry)
    }
    next.meta = { ...next.meta, ...meta }
    for (const f of GEOM_FIELDS) {
      const val = parseInput(geom[f.key])
      next.geometry[f.key] = val == null || Number.isNaN(val) ? null : val
    }
    const changedGeometry = src && !readonlyGeometry && GEOM_FIELDS.some(f => lengths[f.key] !== src.geometry[f.key])
    if (changedGeometry) {
      next.geometry.points = []
      next.geometry.area = null
      next.geometry.totalDepth = null
    }
    if (run?.source === "manual" && changedGeometry) {
      // The original manual results correspond to the previous shape. Start a new draft.
      const draft = emptyRun(meta.variant || "Szkic geometrii", "manual")
      copyModelInputs(run, draft)
      draft.parentId = run.id
      draft.meta = { ...meta, program: "", version: "", variant: (meta.variant || run.fileName) + " — szkic geometrii" }
      draft.geometry = next.geometry
      if (!addRuns([draft])) return
      toast("Zapisano szkic nowej geometrii", { text: "Uzupełnij wyniki z przebiegu GEO5 dla nowych wymiarów." })
      onSaved?.(draft)
      onOpenChange(false)
      return
    }
    for (const k of CONDITION_KEYS) {
      const val = v.parsed[k] ?? null
      const condition = next.conditions[k]
      if (condition.utilization === val) continue
      if (next.source === "pdf") {
        const original = outcome(next,k).pdf
        condition.pdfUtilization = original
        condition.correction = { original, value: val, author: meta.author.trim(), reason: reason.trim(), at: new Date().toISOString() }
        condition.manual = val !== original
      } else {
        condition.manual = val != null
      }
      condition.utilization = val
    }
    if (run) {
      if (!updateRun(run.id, next, run)) return
      toast(complete ? "Zapisano zmiany" : "Zapisano częściowe dane", { tone: "success" })
    } else {
      if (!addRuns([next])) return
      toast(complete ? "Dodano wariant" : "Zapisano szkic", { text: next.meta.variant, tone: "success" })
    }
    onSaved?.(next)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{run ? "Edycja wariantu" : base ? "Wariant po zmianie — wyniki z GEO5" : "Nowy wariant — wyniki wpisane ręcznie"}</DialogTitle>
          <DialogDescription>Liczby można wpisać z przecinkiem lub kropką. Wykorzystanie podaj w procentach, tak jak w GEO5.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-4">
            <p className="text-sm font-medium">Opis</p>
            <div className="space-y-2"><Label htmlFor="m-var">Nazwa wariantu</Label><Input id="m-var" value={meta.variant} onChange={e => setMeta({ ...meta, variant: e.target.value })} placeholder="np. B — krótszy palec" /></div>
            <div className="space-y-2"><Label htmlFor="m-task">Projekt</Label><Input id="m-task" value={meta.task} onChange={e => setMeta({ ...meta, task: e.target.value })} /></div>
            <div className="space-y-2"><Label htmlFor="m-author">Autorzy</Label><Input id="m-author" value={meta.author} onChange={e => setMeta({ ...meta, author: e.target.value })} /></div>
            <div className="space-y-2"><Label htmlFor="m-date">Data</Label><Input id="m-date" value={meta.date} onChange={e => setMeta({ ...meta, date: e.target.value })} /></div>
          </div>
          <div className="space-y-4">
            <p className="text-sm font-medium">Geometria [m]</p>
            {readonlyGeometry && <p className="text-xs text-muted-foreground">Wymiary z PDF. Aby sprawdzić nową geometrię, użyj akcji „Utwórz wariant na podstawie” na liście raportów.</p>}
            {GEOM_FIELDS.map(f => (
              <div key={f.key} className="grid grid-cols-[1fr_100px] items-center gap-3"><Label htmlFor={`g-${f.key}`} className="font-normal">{f.label}</Label><Input id={`g-${f.key}`} readOnly={readonlyGeometry} inputMode="decimal" className="text-right tabular-nums" value={geom[f.key]} onChange={e => setGeom({ ...geom, [f.key]: e.target.value })} placeholder="—" /></div>
            ))}
            <div className="space-y-1">{geomIssues.map((i, n) => <IssueLine key={n} level={i.level} message={i.message} />)}</div>
          </div>
          <div className="space-y-4">
            <p className="text-sm font-medium">Wykorzystanie warunków [%]</p>
            <p className="text-xs text-muted-foreground">Brakujące wyniki zostaw puste. Możesz zapisać dane częściowe.</p>
            {CONDITION_KEYS.map(k => {
              const val = v.parsed[k]
              const err = touched && v.issues.some(i => i.field === k && i.level === "error")
              return (
                <div key={k} className="grid grid-cols-[1fr_100px] items-center gap-3">
                  <Label htmlFor={`u-${k}`} className="font-normal">
                    <span className="size-2 rounded-full" style={{ background: val != null && !Number.isNaN(val) ? BANDS[bandOf(val)].color : "var(--border)" }} />
                    {CONDITIONS[k].name}
                  </Label>
                  <Input id={`u-${k}`} inputMode="decimal" aria-invalid={err} className="text-right tabular-nums" value={util[k]} onChange={e => setUtil({ ...util, [k]: e.target.value })} placeholder="0,0" />
                </div>
              )
            })}
            <div className="space-y-1">{v.issues.filter(i => touched || i.level !== "error").map((i, n) => <IssueLine key={n} level={i.level} message={i.message} />)}</div>
          </div>
        </div>
        {changedPdf && <div className="space-y-1"><Label htmlFor="edit-reason">Powód korekty wyniku z PDF</Label><Input id="edit-reason" value={reason} onChange={e => setReason(e.target.value)} placeholder="Np. ręczny odczyt tabeli na str. 4" /></div>}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Anuluj</Button>
          <Button onClick={save}>{run ? "Zapisz" : "Dodaj wariant"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
