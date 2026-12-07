import { AlertTriangle, Info, XCircle } from "lucide-react"
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BANDS, bandOf, CONDITIONS } from "@/lib/conditions"
import { emptyRun } from "@/lib/parser"
import { addRuns, toast, updateRun } from "@/lib/store"
import { CONDITION_KEYS, type ConditionKey, type Run } from "@/lib/types"
import { parseInput, validateLength, validateUtilizations } from "@/lib/validate"
import { cn } from "@/lib/utils"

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
  const [touched, setTouched] = useState(false)
  const v = useMemo(() => validateUtilizations(util), [util])
  const geomIssues = GEOM_FIELDS.map(f => validateLength(f.label, geom[f.key])).filter(i => i != null)
  const errors = v.issues.filter(i => i.level === "error").length + geomIssues.filter(i => i.level === "error").length

  const save = () => {
    setTouched(true)
    if (errors) { toast("Popraw dane", { text: "Formularz zawiera błędy.", tone: "error" }); return }
    const next: Run = run ? structuredClone(run) : emptyRun(meta.variant || "Wariant ręczny", "manual")
    if (!run && base) {
      // Nowy wariant dziedziczy dane modelu z poprzedniego — zmieniamy tylko to, co wpisano.
      Object.assign(next, { soils: base.soils, profile: base.profile, waterDepth: base.waterDepth, waterText: base.waterText, surcharges: base.surcharges, frontSoil: base.frontSoil, settings: base.settings, materials: base.materials, parentId: base.id })
      // Odsadzka (ząb) przechodzi z wariantu bazowego; punktów i pola przekroju nie znamy po zmianie wymiarów.
      next.geometry = { ...base.geometry, points: [], area: null }
    }
    next.meta = { ...next.meta, ...meta }
    for (const f of GEOM_FIELDS) {
      const val = parseInput(geom[f.key])
      next.geometry[f.key] = val == null || Number.isNaN(val) ? null : val
    }
    for (const k of CONDITION_KEYS) {
      const val = v.parsed[k]!
      const prev = run?.conditions[k].utilization
      next.conditions[k] = { ...next.conditions[k], utilization: val, manual: !!run?.conditions[k].manual || prev == null || Math.abs(prev - val) > 1e-9 }
    }
    next.issues = next.issues.filter(i => !(i.field && CONDITION_KEYS.includes(i.field as ConditionKey)))
    if (run) { updateRun(run.id, next); toast("Zapisano zmiany", { tone: "success" }) }
    else { addRuns([next]); toast("Dodano wariant", { text: next.meta.variant, tone: "success" }) }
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
            {GEOM_FIELDS.map(f => (
              <div key={f.key} className="grid grid-cols-[1fr_100px] items-center gap-3"><Label htmlFor={`g-${f.key}`} className="font-normal">{f.label}</Label><Input id={`g-${f.key}`} inputMode="decimal" className="text-right tabular-nums" value={geom[f.key]} onChange={e => setGeom({ ...geom, [f.key]: e.target.value })} placeholder="—" /></div>
            ))}
            <div className="space-y-1">{geomIssues.map((i, n) => <IssueLine key={n} level={i.level} message={i.message} />)}</div>
          </div>
          <div className="space-y-4">
            <p className="text-sm font-medium">Wykorzystanie warunków [%]</p>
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
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Anuluj</Button>
          <Button onClick={save}>{run ? "Zapisz" : "Dodaj wariant"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
