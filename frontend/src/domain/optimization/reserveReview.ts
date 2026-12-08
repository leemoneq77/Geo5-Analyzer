import { fmt, pct, type Analysis } from "../assessment/analysis"
import { TARGET_MIN } from "../assessment/conditions"
import { dimensioningRow } from "../report/dimensioning"
import { geo5, type ScreenField } from "../geo5/geo5Controls"
import { surchargeForSliding } from "./wallAdvice"
import type { ConditionKey, Run, SourceRef } from "../types"

interface Trial {
  forConditions: ConditionKey[]
  title: string
  path: string
  action: string
  coupling?: string
  explanation: string
  source?: SourceRef
  row?: string
  field?: ScreenField
}

function steelTrial(run: Run): Trial | undefined {
  const section = run.stem
  const check = run.conditions.trzon
  if (run.source !== "pdf" || check.manual || !section?.label || !section.source || section.satisfied !== true ||
      !check.decisive?.startsWith(section.label + " · ") || section.asReq == null || section.asReq <= 0 ||
      section.asProv == null || section.asProv <= section.asReq) return
  const row = dimensioningRow(section.label)
  if (!row || !/zbrojenie (tylne|przednie)/i.test(row)) return
  if (section.rho != null && section.rhoMin != null && section.rho <= section.rhoMin) return
  const bar = section.reinforcement?.match(/^(\d+)\s+profil\s+(\d+(?:[,.]\d+)?)\s*mm(?:,?\s+otulina\s+[\d,.]+\s*mm)?\.?$/i)
  const currentBars = bar ? ` (${bar[1]} × Ø${bar[2].replace(".", ",").replace(/,0+$/, "")} mm)` : ""
  return {
    forConditions: ["trzon"], row,
    title: "Mniej stali w trzonie · " + row.replace(/^Sprawdzenie (?:trzonu|ściany)\s*[-–—]\s*/i, ""),
    path: [geo5.design, row, geo5.bars].join(" → "),
    action: "W tym przekroju możesz rozważyć mniejszą liczbę prętów albo mniejszą średnicę. Obie zmiany zmniejszają ilość stali i mogą zmniejszyć zapas nośności przekroju.",
    coupling: check.decisive?.endsWith("· ścinanie")
      ? "O wyniku tego przekroju decyduje ścinanie. Zmiana prętów wpływa na nośność na zginanie. GEO5 oceni też ścinanie i minimalne zbrojenie."
      : "Po zmianie prętów GEO5 oceni nośność na zginanie, ścinanie i minimalne zbrojenie.",
    explanation: `${section.label}. W raporcie przyjęto ${fmt(section.asProv)} mm²${currentBars}, a wymagane jest ${fmt(section.asReq)} mm².`,
    source: section.source,
  }
}

export function reserveReview(run: Run, analysis: Analysis) {
  const reserves = analysis.rows.filter(row => row.u < TARGET_MIN).sort((a, b) => a.u - b.u)
  const high = analysis.rows.filter(row => row.u > 90)
  const trials: Trial[] = []
  const notes: Partial<Record<ConditionKey, string>> = {}
  const corrected = run.source === "pdf" && analysis.rows.some(row => run.conditions[row.key].manual)
  const geometry = run.geometry
  let geometryContext: string | undefined
  const highBase = high.filter(row => row.key !== "trzon")
  const result = () => ({ reserves, notes, geometryContext, trials })
  if (!analysis.satisfied || !reserves.length) return result()
  if (corrected) {
    for (const row of reserves) notes[row.key] = "Część wyników PDF zmieniono ręcznie. Do wskazania konkretnego wymiaru lub zbrojenia potrzebne są zgodne dane z tego samego wariantu."
    return result()
  }

  const below = (key: ConditionKey) => reserves.some(row => row.key === key)
  const hasToe = geometry.toe != null && geometry.toe > 0
  const hasHeel = geometry.heel != null && geometry.heel > 0
  const sliding = analysis.rows.find(row => row.key === "przesuw")!
  const footingReserve = below("obrot") || below("nosnosc")
  const globalTrial = below("statecznosc") && !highBase.length
  if (hasToe && (footingReserve || globalTrial)) {
    trials.push({
      title: "Krótsza przednia odsadzka (v₁)", field: "toe", forConditions: ["obrot", "nosnosc", "statecznosc"],
      path: geo5.toe, source: run.geometrySource,
      action: "Aby zużyć mniej betonu, możesz skrócić część podstawy wystającą przed ścianę. Na pokazanym szkicu to pole v₁." +
        (hasHeel ? " W tej próbie zmienia się tylko przednia odsadzka. Pięta pod zasypką (v₂) ma dotychczasową długość." : ""),
      coupling: `Lżejsza i węższa podstawa może stawiać mniejszy opór na przesuw. W tym wariancie przesuw wykorzystuje ${pct(sliding.u)}. Zmieni się też obciążenie odsadzek płyty.`,
      explanation: `Przednia odsadzka ma ${fmt(geometry.toe, 2)} m.` +
        (geometry.baseWidth != null ? ` Cała podstawa ma ${fmt(geometry.baseWidth, 2)} m.` : "") +
        (hasHeel ? ` Pięta pod zasypką ma ${fmt(geometry.heel, 2)} m.` : ""),
    })
    notes.obrot = "Krótsza przednia odsadzka przybliża krawędź obrotu do trzonu. Ciężar ściany działa wtedy na krótszym ramieniu, więc część zapasu może zostać wykorzystana."
    notes.nosnosc = "Krótsza odsadzka oznacza węższe oparcie na gruncie. Nacisk może wzrosnąć i przesunąć się ku krawędzi. GEO5 sprawdza nacisk i mimośród."
  }
  if (hasHeel && (below("przesuw") || (!hasToe && sliding.u <= 90 && below("obrot") && below("nosnosc")))) {
    trials.push({
      title: "Krótsza pięta pod zasypką (v₂)", path: geo5.heel, field: "heel", forConditions: ["przesuw", "obrot", "nosnosc", "statecznosc"], source: run.geometrySource,
      action: "Możesz skrócić część podstawy po stronie zasypki. Na pokazanym szkicu to pole v₂. Mniejsza płyta wymaga mniej betonu.",
      coupling: "Na krótszej pięcie spoczywa mniej gruntu. Jego ciężar pomaga utrzymać ścianę przy przesuwie i obrocie. Zmieni się też nacisk pod płytą.",
      explanation: `Obecny wysięg pięty wynosi ${fmt(geometry.heel, 2)} m.`,
    })
  }
  if (trials.length && highBase.length) {
    const affected = highBase.map(row => row.name.toLocaleLowerCase("pl") + " (" + pct(row.u) + ")").join(", ")
    geometryContext = `Przy wyborze szerokości podstawy uwzględnij też ${affected}. Nowy raport pokaże, czy węższa podstawa spełnia wymagania.`
  }
  if (below("statecznosc")) notes.statecznosc = trials.length
    ? "Przy zmianie podstawy zmienia się ciężar ściany. W GEO5 zakładka „Stateczność” otwiera analizę zbocza. Tam program ocenia, czy ściana może ześlizgnąć się razem z gruntem. Nowy raport pokaże wpływ zmiany wymiaru."
    : "Ten wynik dotyczy ściany razem z gruntem. Jeżeli projekt dopuszcza zmianę ukształtowania terenu lub położenia obciążenia, możesz porównać taki wariant w GEO5 („Teren” lub „Obciążenie”, następnie „Stateczność”)."
  if (below("trzon")) {
    const steel = steelTrial(run)
    if (steel) trials.push(steel)
    if (geometry.stemTop != null && geometry.stemTop > 0 && reserves.some(row => row.key === "trzon" && row.band === "strong")) {
      trials.push({
        title: "Cieńszy trzon", path: geo5.stem, field: "stem", forConditions: ["trzon"],
        action: "Możesz rozważyć mniejszą grubość trzonu u góry. Na pokazanym szkicu to pole k. W ścianie ze skosem sprawdź na szkicu, która część trzonu stanie się cieńsza.",
        coupling: "Cieńszy trzon zużywa mniej betonu. Jego nośność na zginanie i ścinanie może się zmniejszyć. Lżejsza ściana może też łatwiej się przesunąć lub obrócić.",
        explanation: `Grubość trzonu u góry wynosi ${fmt(geometry.stemTop, 2)} m.`, source: run.geometrySource,
      })
    }
    if (!trials.some(trial => trial.forConditions.includes("trzon"))) notes.trzon = "Do wskazania konkretnych prętów potrzebny jest odczyt pola stali przyjętej i wymaganej w tym samym przekroju oraz zapas względem minimum konstrukcyjnego."
  }
  if (footingReserve && sliding.u > 90) {
    const load = surchargeForSliding(run)
    if (load) trials.push({
      title: "Odsunięcie pasa obciążenia od ściany", field: "surchargeStart", path: load.option.path,
      forConditions: ["obrot", "nosnosc"], action: load.option.text,
      coupling: "Położenie pasa wpływa na siłę, która pcha ścianę, i na jej docisk do gruntu. Jeśli przesuw się poprawi, łatwiej będzie wypróbować węższą podstawę.",
      explanation: `W tabeli sił dla „${load.entry.label}” obciążenie pasa pcha ścianę w tę samą stronę co grunt.`, source: load.option.source,
    })
  }
  for (const row of reserves) {
    if (notes[row.key] || trials.some(trial => trial.forConditions.includes(row.key))) continue
    notes[row.key] = row.key === "przesuw"
      ? "Parametrem do rozważenia jest długość pięty po stronie zasypki (v₂). W tym wariancie brak odczytu dodatniego wysięgu, który można by skrócić."
      : "Zmianę szerokości podstawy można ocenić na podstawie wysięgu przedniej odsadzki i pięty pod zasypką. Dostępne dane nie uzasadniają wskazania konkretnej części do skrócenia."
  }
  return result()
}
