import { OPS } from "pdfjs-dist"
import type { Figure } from "../types"
import type { TextItemLite } from "./parser"

type Box = [number, number, number, number]

interface OperatorListLite { fnArray: number[]; argsArray: unknown[][] }

/** Obwiednie ścieżek wektorowych na stronie (we współrzędnych PDF). */
function pathBoxes(ops: OperatorListLite): Box[] {
  let ctm = [1, 0, 0, 1, 0, 0]
  const stack: number[][] = []
  const paths: Box[] = []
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
      if (mm && mm.length === 4) paths.push(boxOf([apply(mm[0], mm[1]), apply(mm[0], mm[3]), apply(mm[2], mm[1]), apply(mm[2], mm[3])]))
    }
  }
  return paths
}

const area = (b: Box) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1])

/** Jedynie podpisane ramki z rysunkami są dostępne jako wycinki oryginalnego PDF. */
export function findFigures(pages: Array<{ items: TextItemLite[]; ops: OperatorListLite }>): Figure[] {
  const out: Figure[] = []
  pages.forEach(({ items, ops }, idx) => {
    const page = idx + 1
    const paths = pathBoxes(ops)
    // Eksport GEO5 umieszcza rysunek wektorowy w ramce pod podpisem zadania.
    // Wymiary wycinka odczytujemy ze ścieżki PDF, niezależnie od numeru strony.
    for (const title of items.filter(i => /^(?:Nazwa|Name)\s*:\s*\S/i.test(i.str.trim()))) {
      const caption = items.find(i => Math.abs(i.y-title.y) <= Math.max(title.h, 4) &&
        /(?:zadanie|task).*(?:faza|stage).*(?:obliczenia|analysis|calculation)/i.test(i.str))
      if (!caption) continue
      const frames = paths.filter(b => Math.abs(b[0]-title.x) <= Math.max(10,title.h) &&
        b[2] >= caption.x + caption.w - 5 && b[3] <= title.y + 2 && title.y-b[3] <= Math.max(12,title.h*1.5) &&
        b[2]-b[0] >= 140 && b[3]-b[1] >= 60)
      const frame = frames.sort((a,b) => area(b)-area(a))[0]
      if (frame) out.push({page, kind:"drawing", box:frame, label:`Rysunek ${title.str.replace(/^[^:]+:\s*/, "")} · ${caption.str}`})
    }
  })
  return out
}
