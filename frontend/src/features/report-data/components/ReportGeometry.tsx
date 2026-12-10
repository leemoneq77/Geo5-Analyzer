import { useLayoutEffect, useRef, useState } from "react"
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
  const host = useRef<HTMLDivElement>(null)
  // Rysunek dopasowuje się do wolnego miejsca w karcie, więc mierzymy je w pikselach.
  const [size, setSize] = useState({ width: 600, height: 320 })
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const measure = () => { if (el.clientWidth && el.clientHeight) setSize({ width: el.clientWidth, height: el.clientHeight }) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const xs = points.map(p => p[0]), zs = points.map(p => p[1])
  const left = Math.min(...xs), top = Math.min(...zs), bottom = Math.max(...zs)
  const dx = Math.max(...xs) - left, dz = bottom - top
  if (!points.length || !Number.isFinite(dx + dz) || !(dx || dz)) return null
  const { width, height } = size
  // Marginesy zostawiają miejsce na linie wymiarowe i podpisy.
  const pad = { left: 56, right: 56, top: 24, bottom: 56 }
  const availX = Math.max(1, width - pad.left - pad.right), availZ = Math.max(1, height - pad.top - pad.bottom)
  const scale = Math.min(dx ? availX / dx : Infinity, dz ? availZ / dz : Infinity)
  const x0 = pad.left + (availX - dx * scale) / 2, y0 = pad.top + (availZ - dz * scale) / 2
  const outline = points.map(([x,z]) => [x0 + (x - left) * scale, y0 + (z - top) * scale].join(",")).join(" ")
  const baseY = y0 + dz * scale + 22, sideX = x0 - 22
  return <div ref={host} className="relative min-h-80 flex-1 rounded-lg border bg-muted/20">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Obrys ściany w proporcjach modelu" className="absolute inset-0 size-full">
      <polygon points={outline} fill="currentColor" fillOpacity=".13" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
      <g stroke="currentColor" opacity=".55" fill="none">
        <path d={`M${x0} ${baseY - 5}v10m0 -5h${dx * scale}m0 -5v10`} />
        <path d={`M${sideX - 5} ${y0}h10m-5 0v${dz * scale}m-5 0h10`} />
      </g>
      <g fill="currentColor" fontSize="14" textAnchor="middle">
        <text x={x0 + dx * scale / 2} y={baseY + 22}>{fmt(dx,2)} m</text>
        <text transform={`translate(${sideX - 10} ${y0 + dz * scale / 2}) rotate(-90)`}>{fmt(dz,2)} m</text>
      </g>
    </svg>
  </div>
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
  const wall = <div className="flex flex-1 flex-col gap-3">
    {valid ? <WallPlot points={contour}/>
      : <p className="py-4 text-sm">Brakuje danych do narysowania przekroju tej ściany.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      {valid && <span>{manual ? "Szkic z danych wariantu" : "Obrys z punktów geometrii GEO5"}</span>}
      {!manual && <SourcePage run={run} page={run.geometrySource?.page ?? 1} label={run.geometrySource ? "Geometria w PDF" : "Otwórz PDF"}/>}
    </div>
  </div>
  if (manual || !drawing) return wall
  return <Tabs defaultValue="wall" className="flex flex-1 flex-col">
    <TabsList aria-label="Rysunki wariantu">
      <TabsTrigger value="wall">Ściana</TabsTrigger>
      <TabsTrigger value="drawing">Rysunek z PDF</TabsTrigger>
    </TabsList>
    <TabsContent value="wall" className="flex flex-1 flex-col">{wall}</TabsContent>
    <TabsContent value="drawing">
      {drawings.length > 1 && <select aria-label="Wybierz rysunek z PDF" className={selectStyle + " mb-2"} value={drawingIndex} onChange={e => setDrawingIndex(Number(e.target.value))}>
        {drawings.map((f, i) => <option key={i} value={i}>{f.label} · str. {f.page}</option>)}
      </select>}
      <PdfFigure key={drawingIndex} run={run} figure={drawing} width={760}/>
    </TabsContent>
  </Tabs>
}
