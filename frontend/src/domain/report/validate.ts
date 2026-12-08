import { CONDITIONS } from "../assessment/conditions"
import { CONDITION_KEYS, type ConditionKey, type Issue } from "../types"

/** Normalizuje liczbę wpisaną ręcznie: przecinek lub kropka, opcjonalny znak %. */
export function parseInput(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, "").replace(/%$/, "").replace(",", ".")
  if (!s) return null
  if (!/^-?\d*\.?\d+$/.test(s)) return NaN
  const value = Number(s)
  return Number.isFinite(value) ? value : NaN
}

/** M4 — walidacja pięciu wykorzystań przed analizą. */
export function validateUtilizations(values: Record<ConditionKey, string>): { issues: Array<Issue & { field: ConditionKey }>; parsed: Partial<Record<ConditionKey, number>> } {
  const issues: Array<Issue & { field: ConditionKey }> = []
  const parsed: Partial<Record<ConditionKey, number>> = {}
  for (const key of CONDITION_KEYS) {
    const name = CONDITIONS[key].name
    const v = parseInput(values[key] ?? "")
    if (v == null) { issues.push({ level: "error", field: key, message: `${name}: brak wartości.` }); continue }
    if (Number.isNaN(v)) { issues.push({ level: "error", field: key, message: `${name}: „${values[key]}” nie jest liczbą.` }); continue }
    if (v < 0) { issues.push({ level: "error", field: key, message: `${name}: wykorzystanie nie może być ujemne.` }); continue }
    if (v > 0 && v <= 1.5) issues.push({ level: "warning", field: key, message: `${name}: ${v} wygląda na ułamek — czy chodziło o ${(v * 100).toFixed(1)} %? Podaj wartość w procentach.` })
    if (v > 300) issues.push({ level: "warning", field: key, message: `${name}: ${v} % to nietypowo dużo — sprawdź jednostkę.` })
    if (v > 100 && v <= 300) issues.push({ level: "info", field: key, message: `${name}: ${v} % > 100 % — warunek niespełniony, trafi do analizy jako przekroczenie (R1).` })
    parsed[key] = v
  }
  return { issues, parsed }
}

/** Walidacja wymiaru geometrii [m]. */
export function validateLength(label: string, raw: string): Issue | null {
  if (raw.includes("%")) return { level: "error", message: `${label}: wpisz długość w metrach.` }
  const v = parseInput(raw)
  if (v == null) return null
  if (Number.isNaN(v)) return { level: "error", message: `${label}: „${raw}” nie jest liczbą.` }
  if (v < 0) return { level: "error", message: `${label}: wymiar nie może być ujemny.` }
  if (v > 30) return { level: "warning", message: `${label}: ${v} m — czy na pewno w metrach (nie w cm/mm)?` }
  return null
}
