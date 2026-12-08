import * as pdfjs from "pdfjs-dist"
import workerSource from "pdfjs-dist/build/pdf.worker.min.mjs?raw"
import { findFigures } from "./figures"
import { itemsToLines, parseReport, type TextItemLite } from "./parser"
import type { Run } from "../types"

// Worker osadzony w kodzie i uruchamiany z Bloba — działa też po otwarciu pliku HTML z dysku (file://).
pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }))

/** Wczytuje PDF z GEO5 i zwraca odczytany przebieg (M3B). */
export async function readReport(file: File): Promise<{ run: Run; data: ArrayBuffer }> {
  const data = await file.arrayBuffer()
  const task = pdfjs.getDocument({ data: data.slice(0) })
  const doc = await task.promise
  const pages: TextItemLite[][] = []
  const graphics: Array<{ items: TextItemLite[]; ops: { fnArray: number[]; argsArray: unknown[][] } }> = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const tc = await page.getTextContent()
    const items = tc.items
      .filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => "str" in i)
      .map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height }))
    pages.push(items)
    const ops = items.some(it => /^(?:Nazwa|Name)\s*:\s*\S/i.test(it.str.trim()))
      ? await page.getOperatorList().catch(() => ({ fnArray: [], argsArray: [] }))
      : { fnArray: [], argsArray: [] }
    graphics.push({ items, ops: ops as { fnArray: number[]; argsArray: unknown[][] } })
  }
  const run = parseReport(itemsToLines(pages), file.name, doc.numPages)
  try {
    run.figures = findFigures(graphics)
  } catch {
    run.figures = []
  }
  await task.destroy()
  return { run, data }
}

/** Renderuje stronę raportu do canvasa (podgląd źródła liczby). */
export async function renderPage(data: ArrayBuffer, page: number, canvas: HTMLCanvasElement, width: number) {
  const task = pdfjs.getDocument({ data: data.slice(0) })
  const doc = await task.promise
  const p = await doc.getPage(Math.min(Math.max(1, page), doc.numPages))
  const base = p.getViewport({ scale: 1 })
  const scale = (width / base.width) * (window.devicePixelRatio || 1)
  const viewport = p.getViewport({ scale })
  canvas.width = viewport.width
  canvas.height = viewport.height
  canvas.style.width = `${width}px`
  canvas.style.height = `${(viewport.height / viewport.width) * width}px`
  await p.render({ canvas, viewport }).promise
  const n = doc.numPages
  void task.destroy()
  return n
}

/** Renderuje wycinek strony PDF (współrzędne PDF) do canvasa — oryginalny rysunek z raportu. */
export async function renderCrop(data: ArrayBuffer, pageNo: number, box: [number, number, number, number], canvas: HTMLCanvasElement, cssWidth: number) {
  const task = pdfjs.getDocument({ data: data.slice(0) })
  const doc = await task.promise
  const page = await doc.getPage(pageNo)
  const [x0, y0, x1, y1] = box
  const dpr = window.devicePixelRatio || 1
  const scale = (cssWidth / (x1 - x0)) * dpr
  const viewport = page.getViewport({ scale })
  const pageH = page.view[3]
  canvas.width = Math.round((x1 - x0) * scale)
  canvas.height = Math.round((y1 - y0) * scale)
  canvas.style.width = `${cssWidth}px`
  canvas.style.height = `${((y1 - y0) / (x1 - x0)) * cssWidth}px`
  // Przesunięcie, aby lewy górny róg wycinka trafił w (0, 0) canvasa.
  await page.render({ canvas, viewport, transform: [1, 0, 0, 1, -x0 * scale, -(pageH - y1) * scale] }).promise
  void task.destroy()
}
