import { useState } from "react"
import { FileSearch } from "lucide-react"
import { PdfFigure } from "./PdfFigure"
import { wallContour } from "@/components/common/visuals"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { openSource } from "@/state/store"
import { fmt } from "@/domain/assessment/analysis"
import type { Run, SectionPoint } from "@/domain/types"

/** The wall table gives depth. Use the same scale for both axes. */
function WallPlot({ points }: { points: SectionPoint[] }) {
  const xs = points.map(p => p[0]), zs = points.map(p => p[1])
  const left = Math.min(...xs), top = Math.min(...zs), bottom = Math.max(...zs)
  const dx = Math.max(...xs) - left, dz = bottom - top
  if (!points.length || !Number.isFinite(dx + dz) || !(dx || dz)) return null
  const scale = Math.min(dx ? 490 / dx : Infinity, dz ? 178 / dz : Infinity)
  const x0 = (600 - dx * scale) / 2, y0 = (214 - dz * scale) / 2
  const outline = points.map(([x,z]) => [x0 + (x - left) * scale, y0 + (z - top) * scale].join(",")).join(" ")
  return <svg viewBox="0 0 600 244" role="img" aria-label="Obrys ściany w proporcjach modelu" className="block w-full rounded-lg border bg-muted/20">
      <polygon points={outline} fill="currentColor" fillOpacity=".13" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
      <g stroke="currentColor" opacity=".55">
        <path d={'M' + x0 + ' 218v8m0 -4h' + dx*scale + 'm0 -4v8'} />
        <path d={'M' + (x0-12) + ' ' + y0 + 'h8m-4 0v' + dz*scale + 'm-4 0h8'} />
      </g>
      <g fill="currentColor" fontSize="12" textAnchor="middle">
        <text x="300" y="239">{fmt(dx,2)} m</text>
        <text transform={'translate(' + (x0-16) + ' 107) rotate(-90)'}>{fmt(dz,2)} m</text>
      </g>
  </svg>
}

function SourcePage({ run, page, label }: { run: Run; page: number; label: string }) {
  return <Button type="button" variant="outline" size="sm" onClick={() => openSource(run.id,page)}>
    <FileSearch/>{label} · str. {page}
  </Button>
}

const selectStyle = "max-w-full rounded-md border bg-background px-2 py-1.5 text-sm"

export function ReportGeometry({ run }: { run: Run }) {
  const [drawingIndex, setDrawingIndex] = useState(0)
  const manual = run.source === "manual"
  const contour = wallContour(run)
  const valid = contour.length > 0
  const drawings = run.figures?.filter(f => f.kind === "drawing") ?? []
  const drawing = drawings[drawingIndex] ?? drawings[0]
  const wall = <div className="space-y-3">
    {valid ? <WallPlot points={contour}/>
      : <p className="py-4 text-sm">Brakuje danych do narysowania przekroju tej ściany.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      {valid && <span>{manual ? "Szkic z danych wariantu" : "Obrys z punktów geometrii GEO5"}</span>}
      {!manual && <SourcePage run={run} page={run.geometrySource?.page ?? 1} label={run.geometrySource ? "Geometria w PDF" : "Otwórz PDF"}/>}
    </div>
  </div>
  if (manual || !drawing) return wall
  return <Tabs defaultValue="wall">
    <TabsList aria-label="Rysunki wariantu">
      <TabsTrigger value="wall">Ściana</TabsTrigger>
      <TabsTrigger value="drawing">Rysunek z PDF</TabsTrigger>
    </TabsList>
    <TabsContent value="wall">{wall}</TabsContent>
    <TabsContent value="drawing">
      {drawings.length > 1 && <select aria-label="Wybierz rysunek z PDF" className={selectStyle + " mb-2"} value={drawingIndex} onChange={e => setDrawingIndex(Number(e.target.value))}>
        {drawings.map((f, i) => <option key={i} value={i}>{f.label} · str. {f.page}</option>)}
      </select>}
      <PdfFigure key={drawingIndex} run={run} figure={drawing} width={760}/>
    </TabsContent>
  </Tabs>
}
