const rtf = new Intl.RelativeTimeFormat("pl", { numeric: "auto" })

const STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["second", 60], ["minute", 60], ["hour", 24], ["day", 7], ["week", 4.35], ["month", 12], ["year", Infinity],
]

/** „przed chwilą”, „5 minut temu”, „wczoraj”… */
export function relativeTime(when: number | string) {
  const time = typeof when === "number" ? when : Date.parse(when)
  if (!Number.isFinite(time)) return ""
  let value = (time - Date.now()) / 1000
  if (Math.abs(value) < 45) return "przed chwilą"
  for (const [unit, size] of STEPS) {
    if (Math.abs(value) < size) return rtf.format(Math.round(value), unit)
    value /= size
  }
  return ""
}

/** 1 wariant, 2 warianty, 5 wariantów. */
export function variantsLabel(count: number) {
  if (count === 0) return "brak wariantów"
  const last = count % 10, tens = count % 100
  const word = count === 1 ? "wariant" : last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? "warianty" : "wariantów"
  return `${count} ${word}`
}
