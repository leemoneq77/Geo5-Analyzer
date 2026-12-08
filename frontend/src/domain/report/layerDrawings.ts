import type { Line } from "./parser"
import type { LayerDrawing, LayerTable } from "../types"

/** Read the ordered x,z pairs under the layer-location heading, including wrapped rows. */
export function readLayerTables(lines: Line[]): LayerTable[] {
  const tables: LayerTable[] = []
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i]
    if (!/\b(?:Lokalizacja warstwy|Layer location)\b/i.test(header.text)) continue
    const table: LayerTable = { pages: [header.page], layers: [] }
    const axis = lines.slice(i, i + 4).find(line => line.page === header.page && /^(?:x\s+z)(?:\s+x\s+z)*$/i.test(line.text))
    const centers = axis?.items?.map(it => it.x + it.w / 2) ?? []
    if (axis && centers.length >= 2 && centers.length % 2 === 0) {
      const left = centers[0] - (centers[1] - centers[0]) / 2
      const bounds = [left, ...centers.slice(1).map((x, j) => (x + centers[j]) / 2)]
      let layer: LayerDrawing | undefined
      for (let j = lines.indexOf(axis, i) + 1; j < lines.length && lines[j].page === header.page; j++) {
        const items = lines[j].items ?? []
        const labels = items.filter(it => it.x + it.w / 2 < left)
        if (labels.length) {
          const id = labels[0].str.trim()
          if (labels.length !== 1 || !/^\d+$/.test(id)) break
          layer = { number: Number(id), page: header.page, points: [] }
          table.layers.push(layer)
        }
        if (!layer) break
        const cells: (number | undefined)[] = []
        for (const item of items) {
          const col = bounds.findLastIndex(x => item.x + item.w / 2 >= x)
          if (col < 0) continue
          const token = item.str.trim().replace(/[−–]/g, "-").replace(",", ".")
          if (!/^-?\d+(?:\.\d+)?$/.test(token) || cells[col] !== undefined) layer.incomplete = true
          cells[col] = Number(token)
        }
        for (let k = 0; k < cells.length; k += 2) {
          const x = cells[k], z = cells[k + 1]
          if (x == null || z == null || !Number.isFinite(x) || !Number.isFinite(z)) layer.incomplete = true
          else layer.points.push([x, z])
        }
      }
    }
    for (const layer of table.layers) {
      if (layer.points.length < 2) layer.incomplete = true
      if (layer.incomplete) layer.points = []
    }
    const last = tables.at(-1)
    const lastLayer = last?.layers.at(-1)
    if (last && lastLayer && last.pages.at(-1) === header.page - 1 && table.layers[0]?.number === lastLayer.number + 1) {
      last.pages.push(header.page)
      last.layers.push(...table.layers)
    } else tables.push(table)
  }
  return tables
}
