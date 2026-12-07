import { OPS } from "pdfjs-dist"
import type { Figure, Geometry } from "./types"
import type { TextItemLite } from "./parser"

type Box = [number, number, number, number]

interface OperatorListLite { fnArray: number[]; argsArray: unknown[][] }

/** Obwiednie ścieżek wektorowych i obrazów na stronie (we współrzędnych PDF). */
export function graphicBoxes(ops: OperatorListLite): { paths: Box[]; images: Box[] } {
  let ctm = [1, 0, 0, 1, 0, 0]
  const stack: number[][] = []
  const paths: Box[] = []
  const images: Box[] = []
  const apply = (x: number, y: number) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]
  const boxOf = (pts: number[][]): Box => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]
    const a = ops.argsArray[i]
    if (fn === OPS.save) stack.push(ctm.slice())
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm
    else if (fn === OPS.transform) {
      const [a1, b1, c1, d1, e1, f1] = a as number[]
      const [A, B, C, D, E, F] = ctm
      ctm = [A * a1 + C * b1, B * a1 + D * b1, A * c1 + C * d1, B * c1 + D * d1, A * e1 + C * f1 + E, B * e1 + D * f1 + F]
    } else if (fn === OPS.constructPath) {
      const mm = a[a.length - 1] as ArrayLike<number> | null
      if (mm && mm.length === 4) paths.push(boxOf([apply(mm[0], mm[1]), apply(mm[2], mm[3])]))
    } else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      images.push(boxOf([apply(0, 0), apply(1, 0), apply(0, 1), apply(1, 1)]))
    }
  }
  return { paths, images }
}

const inside = (b: Box, c: Box, tol = 1) => b[0] >= c[0] - tol && b[1] >= c[1] - tol && b[2] <= c[2] + tol && b[3] <= c[3] + tol
const area = (b: Box) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1])

/**
 * Szuka rysunku ściany w raporcie GEO5:
 * 1) obrazy dodane do raportu (rastrowe, większe niż miniatura),
 * 2) miniatura z tabeli „Przyporządkowanie i powierzchnie” — wiersz „Materiał konstrukcji”,
 *    w której GEO5 rysuje model z wyróżnioną ścianą; dodatkowo powiększenie samej ściany.
 */
export function findFigures(pages: Array<{ items: TextItemLite[]; ops: OperatorListLite }>, geometry: Geometry): Figure[] {
  const out: Figure[] = []
  pages.forEach(({ items, ops }, idx) => {
    const page = idx + 1
    const { paths, images } = graphicBoxes(ops)
    for (const img of images) {
      if (img[2] - img[0] >= 140 && img[3] - img[1] >= 90) out.push({ page, box: img, kind: "image", label: `Rysunek z raportu, str. ${page}` })
    }
    const header = items.find(i => /Przyporządkowanie i powierzchnie/.test(i.str))
    if (!header) return
    // Wiersz, w którym przypisano „Materiał konstrukcji” (kolumna po prawej stronie tabeli).
    const material = items.find(i => /Materiał konstrukcji/.test(i.str) && i.y < header.y && i.x > 300)
    const nrHeader = items.find(i => i.str.trim() === "Nr" && Math.abs(i.y - header.y) < 40 && i.y < header.y)
    if (!material || !nrHeader) return
    const rowNos = items.filter(i => /^\d+$/.test(i.str.trim()) && Math.abs(i.x - nrHeader.x) < 12 && i.y < nrHeader.y).sort((a, b) => b.y - a.y)
    const row = rowNos.find(r => Math.abs(r.y - material.y) < 4)
    if (!row) return
    const next = rowNos.find(r => r.y < row.y - 4)
    const numbers = items.filter(i => /^-?\d+,\d+$/.test(i.str.trim()) && i.y <= row.y + 2 && i.y > (next ? next.y + 2 : row.y - 90))
    const coordX = numbers.length ? Math.min(...numbers.map(n => n.x)) : nrHeader.x + 200
    const cell: Box = [nrHeader.x + 18, next ? next.y + 12 : row.y - 80, coordX - 8, row.y + 13]
    const inCell = paths.filter(b => inside(b, cell, 2) && area(b) < area(cell) * 0.95)
    if (!inCell.length) return
    const drawing: Box = [Math.min(...inCell.map(b => b[0])), Math.min(...inCell.map(b => b[1])), Math.max(...inCell.map(b => b[2])), Math.max(...inCell.map(b => b[3]))]
    const pad = 3
    out.push({ page, box: [drawing[0] - pad, drawing[1] - pad, drawing[2] + pad, drawing[3] + pad], kind: "model", label: "Model GEO5 z wyróżnioną ścianą" })
    // Ściana = figura o proporcjach szerokość podstawy / całkowita głębokość.
    const ratio = geometry.baseWidth && geometry.totalDepth ? geometry.baseWidth / geometry.totalDepth : null
    if (ratio) {
      const candidates = inCell.filter(b => area(b) > 20 && area(b) < area(drawing) * 0.5)
        .map(b => ({ b, err: Math.abs((b[2] - b[0]) / (b[3] - b[1]) - ratio) / ratio }))
        .filter(c => c.err < 0.15)
        .sort((x, y) => area(y.b) - area(x.b))
      const wall = candidates[0]?.b
      if (wall) {
        const w = wall[2] - wall[0]
        const h = wall[3] - wall[1]
        const crop: Box = [Math.max(drawing[0], wall[0] - 1.6 * w), Math.max(drawing[1], wall[1] - 0.5 * h), Math.min(drawing[2], wall[2] + 2.6 * w), Math.min(drawing[3], wall[3] + 0.15 * h)]
        out.unshift({ page, box: crop, kind: "wall", label: "Ściana — powiększenie rysunku GEO5" })
      }
    }
  })
  return out
}
