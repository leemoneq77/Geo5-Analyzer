import type { FailedDimensioningRow, SourceRef } from "../types"
import { geo5, sectionGeometry } from "../geo5/geo5Controls"

interface Advice {
  location?: string
  reason: string
  path: string
  action: string
  help?: { title: string; url: string; text?: string }
  source: SourceRef
  sources: SourceRef[]
  setup?: { text: string; sources: SourceRef[] }
  unresolved?: boolean
}

const number = String.raw`(\d+(?:[.,]\d+)?)`
const toNumber = (value: string) => Number(value.replace(",", "."))
const printed = (value: string) => value.replace(".", ",")

/** A pair is accepted only if the units, symbols, printed inequality and values agree. */
function failedPair(evidence: SourceRef[], pattern: RegExp, relation: "smaller" | "larger") {
  for (const source of evidence) {
    const match = pattern.exec(source.text)
    if (!match) continue
    const [, left, right] = match
    if (relation === "smaller" ? toNumber(left) < toNumber(right) : toNumber(left) > toNumber(right))
      return { left: printed(left), right: printed(right), source }
  }
}

const bending = new RegExp(String.raw`\bMRd\s*=\s*${number}\s*kN[·⋅ ]?m\s*<\s*${number}\s*kN[·⋅ ]?m\s*=\s*MEd\b`, "i")
const adequateBending = new RegExp(String.raw`\bMRd\s*=\s*${number}\s*kN[·⋅ ]?m\s*(?:>=?|≥)\s*${number}\s*kN[·⋅ ]?m\s*=\s*MEd\b`, "i")
const shear = new RegExp(String.raw`\bVRd\s*=\s*${number}\s*kN\s*<\s*${number}\s*kN\s*=\s*VEd\b`, "i")
const minimum = new RegExp(String.raw`ρ\s*=\s*${number}\s*%\s*<\s*${number}\s*%\s*=\s*ρ\s*min`, "i")
const compression = new RegExp(String.raw`\bx\s*=\s*${number}\s*m\s*>\s*${number}\s*m\s*=\s*x\s*max`, "i")
const crackWidth = new RegExp(String.raw`\bwk\s*=\s*${number}\s*mm\s*>\s*${number}\s*mm\s*=\s*w\s*(?:max|lim)`, "i")
const area = new RegExp(String.raw`=\s*${number}\s*mm(?:2|²)\s*$`, "i")
const stirrups = new RegExp(String.raw`należy zazbroić strzemionami.*?min\.?\s*${number}\s*mm(?:2|²)\s*\/\s*m\b`, "i")

function printedBarLayout(evidence: SourceRef[], rib: boolean) {
  const bars = evidence.find(s => /^\d+\s+profil\s+\d+(?:[.,]\d+)?\s*mm(?:\s*,|\s*$)/i.test(s.text))
  const width = evidence.find(s => /^Szerokość przekroju\s*=\s*\d+(?:[.,]\d+)?\s*m$/i.test(s.text))
  const layout = bars?.text.match(/^(\d+)\s+profil\s+(\d+(?:[.,]\d+)?)/i)
  const b = width?.text.match(/=\s*(\d+(?:[.,]\d+)?)/)?.[1]
  const parts: string[] = [], sources: SourceRef[] = []
  if (bars && layout) {
    const diameter = toNumber(layout[2]).toLocaleString("pl-PL", { maximumFractionDigits: 3 })
    parts.push((rib ? "Pręty podłużne żebra w tym wariancie: " : "W tym przekroju przyjęto ") + layout[1] + " × Ø" + diameter + " mm.")
    sources.push(bars)
  }
  if (width && b && toNumber(b) > 0) {
    parts.push((rib ? "Szerokość przekroju żebra" : "Szerokość sprawdzanego pasa") + " wynosi " + printed(b) + " m.")
    if (!sources.some(s => s.page === width.page)) sources.push(width)
  }
  return parts.length ? { text: parts.join(" "), sources } : undefined
}

/** Each diagnosis stays within one working section; separate directions and layers have separate rows. */
export function dimensioningAdvice(row: FailedDimensioningRow): Advice[] {
  const result: Advice[] = []
  const size = sectionGeometry(row.row)
  const rib = /żebra/i.test(row.row)
  const rowPath = geo5.design + " → " + row.row
  const barsPath = rowPath + " → " + geo5.bars
  const detailsPath = rowPath + " → Szczegółowo"
  const geometryPath = size?.path ?? detailsPath
  const changeBars = "W tym wierszu zwiększ liczbę w polu „Liczba prętów” albo wybierz grubsze pręty w polu „Średnica pręta”. W ten sposób dodasz stal po stronie wskazanej w nazwie wiersza."
  const changeSize = size?.action ?? "Wybierz ten wiersz i otwórz „Szczegółowo”. Z opisu przekroju w raporcie nie wynika, które pole geometrii go wyznacza."
  const sections = row.sections?.length ? row.sections : [{ location: "", evidence: [], verdicts: [row.source] }]
  for (const { location, evidence, verdicts } of sections) {
    const start = result.length
    function add(reason: string, path: string, action: string, source: SourceRef, ...otherSources: Array<SourceRef | undefined>) {
      const sources = [source]
      for (const ref of otherSources) {
        if (ref && !sources.some(existing => existing.page === ref.page)) sources.push(ref)
      }
      result.push({ location: location || undefined, reason: location ? `Przekrój ${location}. ${reason}` : reason, path, action, source, sources,
        unresolved: !size && path === detailsPath })
    }
    const moment = failedPair(evidence, bending, "smaller")
    const ratio = failedPair(evidence, minimum, "smaller")
    const provided = evidence.find(s => /^Zdefiniowana powierzchnia zbrojenia/i.test(s.text) && area.test(s.text))
    const required = evidence.find(s => /^Wymagany przekrój zbrojenia/i.test(s.text) && area.test(s.text))
    const asProvided = provided?.text.match(area)?.[1]
    const asRequired = required?.text.match(area)?.[1]
    const tooLittleSteel = asProvided && asRequired && toNumber(asProvided) < toNumber(asRequired)
    const steelReasons: string[] = []
    if (moment) steelReasons.push(`Zginanie przekracza limit. Obciążenie daje moment ${moment.right} kNm, a przekrój może przenieść ${moment.left} kNm.`)
    if (ratio) steelReasons.push(`W tym przekroju stal zajmuje ${ratio.left}% jego powierzchni. GEO5 wymaga co najmniej ${ratio.right}%.`)
    if (tooLittleSteel) steelReasons.push(`Przyjęto ${printed(asProvided)} mm² stali, a GEO5 wymaga ${printed(asRequired)} mm².`)
    const x = failedPair(evidence, compression, "larger")
    const sizeVerdict = verdicts.find(s => /zwiększ wymiary przekroju/i.test(s.text))
    if (steelReasons.length) {
      const source = moment?.source ?? ratio?.source ?? required!
      const resize = !!(x || sizeVerdict)
      const action = resize ? changeSize + (size ? ` Dla nowej geometrii dobierz pręty w „Wymiarowanie → ${row.row}”.` : "")
        : changeBars + (moment && size ? ` Możesz też pogrubić przekrój. ${size.path}. ${size.action}` : "")
      add(steelReasons.join(" "), resize ? geometryPath : barsPath, action, source, ratio?.source, tooLittleSteel ? provided : undefined, tooLittleSteel ? required : undefined)
    }
    if (x) add(`Ściskana część przekroju jest za głęboka. Ma ${x.left} m, a granica w GEO5 wynosi ${x.right} m.`,
      geometryPath, changeSize, x.source)
    const force = failedPair(evidence, shear, "smaller")
    const shearVerdict = verdicts.find(s => /dodaj zbrojenie na ścinanie/i.test(s.text))
    const requiredStirrups = evidence.find(s => stirrups.test(s.text))
    if (force || shearVerdict || requiredStirrups) {
      const shearReasons: string[] = []
      if (force) shearReasons.push(`Ścinanie przekracza limit. Siła tnąca wynosi ${force.right} kN, a przekrój może przenieść ${force.left} kN.`)
      if (requiredStirrups) shearReasons.push(`Na ścinanie GEO5 wymaga strzemion o łącznym polu co najmniej ${printed(requiredStirrups.text.match(stirrups)![1])} mm²/m.`)
      if (!shearReasons.length) shearReasons.push("Według GEO5 ten przekrój wymaga dodatkowego zbrojenia na ścinanie.")
      const passed = rib && !moment ? evidence.find(s => {
        const pair = adequateBending.exec(s.text)
        return pair && toNumber(pair[1]) >= toNumber(pair[2])
      }) : undefined
      if (passed) shearReasons.push("Zginanie żebra spełnia wymagania.")
      if (rib && asProvided && asRequired && !tooLittleSteel) shearReasons.push(
        "Dla zbrojenia podłużnego przyjęto " + printed(asProvided) + " mm² przy wymaganych " + printed(asRequired) + " mm².")
      const stirrupDemand = !!(shearVerdict || requiredStirrups)
      const action = changeSize
      add(shearReasons.join(" "), geometryPath, action, force?.source ?? requiredStirrups ?? shearVerdict!, requiredStirrups, shearVerdict, sizeVerdict, passed,
        rib && asProvided && asRequired ? provided : undefined, rib && asProvided && asRequired ? required : undefined)
      if (stirrupDemand && !sizeVerdict) result[result.length - 1].help = {
        title: "Jak wyeksportować przekrój z GEO5 do FIN EC",
        url: "https://www.finesoftware.pl/pomoc/geo5/pl/data-export-to-fin-ec-programs-01/",
        text: "Pola „Liczba prętów” i „Średnica pręta” w tym wierszu opisują pręty podłużne. Jeśli zachowujesz geometrię i masz FIN EC Beton, wyeksportuj przekrój z „Wymiarowanie”. W FIN EC dobierz średnicę i rozstaw strzemion.",
      }
    } else if (sizeVerdict) {
      add("GEO5 wskazuje za małe wymiary przekroju.", geometryPath, changeSize, sizeVerdict)
    }
    const crack = failedPair(evidence, crackWidth, "larger")
    if (crack) add(`Obliczona szerokość rysy ${crack.left} mm przekracza limit ${crack.right} mm.`,
      barsPath, "W tym wierszu zwiększ liczbę w polu „Liczba prętów”. Gęściej rozmieszczone pręty mogą ograniczyć szerokość rys. Pozostaw włączoną „Analizę rozwarcia rys”.",
      crack.source)
    if (result.length === start) {
      const source = verdicts[0] ?? row.source
      if (verdicts.some(s => /dodaj zbrojenie/i.test(s.text)))
        add("GEO5 zaleca dodanie zbrojenia w tym przekroju.", barsPath, changeBars, source)
      else {
        add("GEO5 oznaczył przekrój jako niespełniony. Aplikacja nie rozpoznała, która wartość przekroczyła limit.", detailsPath,
          "W tym wierszu kliknij „Szczegółowo”. Przy pozycji „NIE SPEŁNIA WYMAGAŃ” GEO5 pokazuje, które sprawdzenie nie wyszło.",
          source)
        result[start].unresolved = true
      }
    }
    result[start].setup = printedBarLayout(evidence, rib)
  }
  return result
}
