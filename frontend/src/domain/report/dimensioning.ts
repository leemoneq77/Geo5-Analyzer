import type { FailedDimensioningRow } from "../types"

/** Nazwa wiersza „Miejsce wymiarowania”, bez numeru fazy, głębokości i mechanizmu. */
export function dimensioningRow(label: string): string | undefined {
  for (const part of label.split(" · ")) {
    const name = part.trim().replace(/^Sprawdzenie\s+/i, "").replace(/\s+[-–—]\s*[MV]Ed$/i, "")
    if (/^(?:trzonu|odsadzki|ściany|przedniej odsadzki|tylnej odsadzki|wspornika|żebra|płyty odciążającej|półki odciążającej)(?:$|\s)/i.test(name)
        && !/\bw przekroju/i.test(name))
      return "Sprawdzenie " + name
  }
}

/** GEO5 może podać werdykt wiersza i osobno wynik liczbowy tego samego przekroju. */
export function hasFailedSectionForCase(label: string, rows: FailedDimensioningRow[]) {
  const parts = label.split(" · ")
  const rowIndex = parts.findIndex(part => !!dimensioningRow(part))
  if (rowIndex < 0) return false
  const row = dimensioningRow(parts[rowIndex])
  const scope = parts.slice(0, rowIndex).join(" · ")
  return rows.some(item => item.scope === scope && item.row === row &&
    (!item.sections?.length || item.sections.some(section => !section.location || parts.includes(section.location))))
}
