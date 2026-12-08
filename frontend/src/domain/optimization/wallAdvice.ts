import { analyze, fmt, pct } from "../assessment/analysis"
import { CONDITIONS } from "../assessment/conditions"
import { geo5, terrainFields, toothAction, type ScreenField } from "../geo5/geo5Controls"
import type { CheckCase, ConditionKey, ConditionResult, Run, SourceRef } from "../types"

export interface WallOption {
  title: string
  text: string
  path: string
  screen?: string
  screenField?: ScreenField
  source?: SourceRef
}

interface WallCaseAdvice {
  label?: string
  basis: string
  finding?: string
  detail: string
  source?: SourceRef
  options: WallOption[]
}

export interface WallAdvice extends WallCaseAdvice {
  sources: Array<{ title: string; url: string }>
  otherCases?: WallCaseAdvice[]
}

type WallKey = Exclude<ConditionKey, "trzon">
type ExtraCheck = NonNullable<ConditionResult["extraChecks"]>[number]

const fhwa = { title: "FHWA · Soils and Foundations, rozdz. 10", url: "https://www.fhwa.dot.gov/engineering/geotech/pubs/nhi06089.pdf" }
const fine = (title: string, page: string) => ({ title: "GEO5 · " + title, url: "https://www.finesoftware.eu/help/geo5/en/" + page + "/" })

function footing(run: Run, side: "heel" | "toe", caseLabel: string | undefined, purpose: string): WallOption {
  const heel = side === "heel"
  const length = run.geometry[side]
  const current = length != null ? ` Obecny wymiar to ${fmt(length, 2)} m.` : ""
  const related = relatedFootingRows(run, side, caseLabel)
  return {
    title: heel ? "Długość pięty pod zasypką (v₂)" : "Długość przedniej odsadzki (v₁)",
    text: (heel ? "Pole v₂ na tym szkicu określa długość pięty, czyli części podstawy pod zasypką." : "Pole v₁ na tym szkicu określa długość części podstawy przed ścianą.") + current +
      " " + purpose +
      (related.length ? " Raport wykazuje także przekroczenia dla " + (heel ? "odsadzki tylnej" : "odsadzki przedniej") + " – " + related.join(" oraz ") + "." : ""),
    path: heel ? geo5.heel : geo5.toe,
    screen: "geometria", screenField: side,
  }
}

function relatedFootingRows(run: Run, side: "heel" | "toe", caseLabel?: string): string[] {
  if (run.source !== "pdf" || !caseLabel || !run.failedDimensioningRows?.length) return []
  const phase = (label: string) => label.match(/^Faza\s+(\d+)(?:\s*·|$)/i)?.[1]
  const casePhase = phase(caseLabel)
  // Oddzielna analiza zbocza może drukować numery faz, których nie drukuje część ścianowa.
  if (!casePhase && (run.failedDimensioningRows.some(row => phase(row.scope)) ||
    (["obrot", "przesuw", "nosnosc", "trzon"] as const).some(key => run.conditions[key].cases.some(c => phase(c.label))))) return []
  const prefix = side === "heel" ? "Sprawdzenie odsadzki tylnej" : "Sprawdzenie odsadzki przedniej"
  const rows = run.failedDimensioningRows.filter(row => phase(row.scope) === casePhase && row.row.startsWith(prefix))
  const severalScopes = new Set(rows.map(row => row.scope)).size > 1
  return rows.map(row => {
    const part = row.row.slice(prefix.length).replace(/^\s*[-–]\s*/, "") || row.row.toLowerCase()
    return (severalScopes ? row.scope + " · " : "") + part + " (str. " + row.source.page + ")"
  })
}

const lighterFill: WallOption = {
  title: "Materiał zasypki",
  text: "Jeśli możesz zastosować lżejszą zasypkę, wybierz jej kształt i materiał w polu „Przyporządkowany grunt”. Nowy materiał wprowadzisz przez „Dodaj grunt”, korzystając z jego rzeczywistych parametrów. Lżejsza zasypka mniej obciąża zbocze. Zmniejsza się też ciężar nad piętą ściany.",
  path: geo5.fill, screen: "zasyp", screenField: "backfillSoil",
}

// Dane wejściowe modelu (np. głębokość ZWG) mogą nie mieć zapisanego identyfikatora fazy.
function hasUnambiguousPhase(run: Run) {
  return new Set(Object.values(run.conditions)
    .flatMap(check => check.cases.map(item => item.label.match(/^Faza \d+/i)?.[0]).filter(Boolean))).size <= 1
}

function modelSetting(run: Run, label: string) {
  if (!hasUnambiguousPhase(run)) return undefined
  const values = new Set(run.settings.filter(s => s.label === label).map(s => s.value))
  return values.size === 1 ? [...values][0] : undefined
}

/** Kontekst tabeli sił wolno przypisać do przypadku tylko przy jednoznacznym dopasowaniu. */
function loadOptions(run: Run, entry: CheckCase | undefined, slopeInputsMatch: boolean): WallOption[] {
  const options: WallOption[] = []
  const tables = run.forces.filter(t => `${t.title} · ${t.combo}` === entry?.label)
  const rows = tables.length === 1 ? tables[0].rows : []
  const earthDirections = new Set(rows.filter(r => /parcie (?:czynne|spoczynkowe|zwiększone)/i.test(r.name) && r.fhor !== 0).map(r => Math.sign(r.fhor)))
  const actsWithEarth = (fhor: number) => earthDirections.size === 1 && earthDirections.has(Math.sign(fhor))
  const water = rows.filter(r => /parcie wody/i.test(r.name) && !/przed (?:ścianą|konstrukcją)/i.test(r.name) && actsWithEarth(r.fhor))
  const groundwaterInSlope = slopeInputsMatch && run.waterDepth != null && !/brak wody|bez wpływu wody/i.test(run.waterText)
  if (water.length || groundwaterInSlope) {
    const evidence = water.length === 1
      ? ` W tej kombinacji woda i grunt pchają ścianę w tę samą stronę. Pozioma siła od wody wynosi ${fmt(Math.abs(water[0].fhor), 2)} kN/m.` : ""
    const depth = run.waterDepth != null && hasUnambiguousPhase(run) ? ` Raport podaje ${fmt(run.waterDepth, 2)} m.` : ""
    const pressureTable = hasUnambiguousPhase(run) && /pełnego nasycenia|definiowanie ciśnienia porowego/i.test(run.waterText)
    const knownLevel = !!depth && !pressureTable
    options.push({ title: "Poziom wody za ścianą", text: pressureTable
      ? "W „Definiowanie ciśnienia porowego” wybierz „Za konstrukcją”. Wprowadź rozkład dla zaprojektowanego odwodnienia w kolumnach „Głębokość” i „Parcie”. Pole „Poziom pełnego nasycenia za konstrukcją” (h₁) określa głębokość pełnego nasycenia. Przelicz także przypadek niesprawnego drenażu." + evidence
      : "Pole „ZWG za konstrukcją” (h₁) oznacza głębokość wody za ścianą." + depth +
      " Jeśli zaprojektowany drenaż obniży wodę, wpisz głębokość osiągalną dzięki odwodnieniu. W schemacie z wodą po obu stronach ustaw także „ZWG przed konstrukcją” (h₂). Jeśli poziomy wody są różne, ustaw również „Wypór w poziomie fundam. wynikający z różnicy ZWG”, gdy wybrany schemat udostępnia to pole. Uwzględnij też wariant, w którym drenaż przestaje działać." + evidence,
      path: pressureTable ? "Tryby → Woda → Definiowanie ciśnienia porowego → Za konstrukcją" : knownLevel ? geo5.water : "Tryby → Woda",
      screen: pressureTable ? undefined : "woda", screenField: knownLevel ? "waterBehind" : undefined })
  }
  // Obciążenie może mieć korzystną składową pionową. Nie odejmujemy go od wyniku ręcznie.
  const localizedLoads = run.surcharges.filter(s => s.x != null && s.x >= 0 && s.length != null && s.length > 0 && s.value != null && s.value > 0)
  const loads = slopeInputsMatch ? localizedLoads : localizedLoads.filter(s => rows.some(r => actsWithEarth(r.fhor) && s.name === r.name))
  if (loads.length) {
    const names = loads.map(s => `„${s.name}” (x = ${fmt(s.x, 2)} m)`).join(", ")
    options.push({
      title: "Odległość obciążenia od ściany",
      text: `W tabeli „Obciążenie” wybierz ${names}. Jeśli w projekcie możesz odsunąć to obciążenie od ściany, zwiększ „Początek” (x). W ten sposób odsuniesz początek obciążonego pasa. Jego długość i wartość zostaw takie jak w raporcie.`,
      path: geo5.loadStart, screen: "obciazenie", screenField: "surchargeStart",
      source: !slopeInputsMatch && tables.length === 1 ? { page: tables[0].page, text: loads.map(load => load.name).join(", ") } : undefined,
    })
  }
  return options
}

/** Położenie pasa można powiązać z przesuwem, jeśli znana jest kombinacja oraz obciążenie w tej fazie. */
export function surchargeForSliding(run: Run) {
  const check = run.conditions.przesuw
  if (run.source !== "pdf" || check.manual || !hasUnambiguousPhase(run)) return
  const matches = check.cases.filter(c => c.label === check.decisive)
  if (matches.length !== 1 || matches[0].ambiguous || !matches[0].source) return
  if (new Set(run.surcharges.map(load => load.name)).size !== run.surcharges.length) return
  const entry = matches[0]
  const option = loadOptions(run, entry, false).find(o => o.screenField === "surchargeStart")
  if (option) return { option, entry }
}

/** Propozycje prób dla potwierdzonych przekroczeń. Każda zmiana wymaga ponownego obliczenia wariantu. */
export function wallAdvice(run: Run, key: ConditionKey): WallAdvice | null {
  if (key === "trzon") return null
  const assessment = analyze(run)
  const name = CONDITIONS[key].name
  if (!assessment.failedKeys.includes(key) || assessment.conflicts.some(v => v.startsWith(name + ":") || v.startsWith(name + ","))) return null
  const condition = run.conditions[key]
  const fromPdf = run.source === "pdf" && !condition.manual && (run.reviewVersion ?? 0) >= 2
  if (run.source === "pdf" && !condition.manual && !fromPdf) return null
  const entries = fromPdf ? condition.cases.filter(v => !v.ambiguous && v.source && Number.isFinite(v.utilization) && v.utilization > 100 &&
    !condition.incompleteCases?.some(item => item.label === v.label)).sort((a, b) => b.utilization - a.utilization) : []
  const eccentricities = new Map<string, ExtraCheck>()
  if (fromPdf && key === "nosnosc") {
    for (const check of condition.extraChecks ?? []) {
      if (check.satisfied || !/mimośród|mimośrodu/i.test(check.label) ||
          condition.incompleteCases?.some(item => item.label === check.scopeLabel && item.missing.some(m => /sprzeczn.*mimośrodu/i.test(m)))) continue
      // GEO5 może drukować parę e / ealw i słowny werdykt tego samego sprawdzenia.
      const scope = check.scopeLabel ?? check.label + " · str. " + check.source.page
      if (!eccentricities.has(scope)) eccentricities.set(scope, check)
    }
  }
  const cases: WallCaseAdvice[] = []
  if (fromPdf && key === "nosnosc") {
    for (const item of condition.incompleteCases ?? []) {
      if (!item.missing.some(reason => reason === "R musi być dodatnie" || reason === "Rd musi być dodatnie")) continue
      const zero = /\bRd?\s*=\s*[+-]?0+(?:[,.]0+)?\s*\[?(?:kPa|MPa|Pa|kN\/m[2²])\]?\s*$/i.test(item.source.text)
      const detail = zero ? "GEO5 przyjęło nośność podłoża równą 0 kPa." : "Przyjęta nośność podłoża nie jest dodatnia."
      cases.push({
        label: item.label,
        detail,
        basis: `${item.label}. ${detail} GEO5 potrzebuje rzeczywistej nośności gruntu, żeby porównać ją z naciskiem pod podstawą.`,
        source: item.source,
        options: [{ title: "Wyznaczyć nośność podłoża pod fundamentem", text: "Zaznacz „Definiuj nośność podłoża gruntowego” i w polu „Nośność gruntu pod fundamentem” wpisz R w kPa wyznaczone dla tej podstawy i warstwy. Jeśli wykonujesz obliczenie w GEO5, wybierz „Analiza posadowienia programem Fundamenty bezpośrednie”, uzupełnij długość fundamentu i użyj „Uruchom program”.",
          path: geo5.bearing, screen: "nosnosc", screenField: "bearingValue" }],
      })
    }
  }
  for (const entry of entries) {
    const unique = condition.cases.filter(item => item.label === entry.label).length === 1
    const extra = unique ? eccentricities.get(entry.label) : undefined
    if (extra) eccentricities.delete(entry.label)
    cases.push(adviceForCase(run, key, entry, extra))
  }
  for (const extra of eccentricities.values()) cases.push(adviceForCase(run, key, undefined, extra))
  if (!cases.length) {
    if (condition.incompleteCases?.length || (condition.utilization == null && !fromPdf)) return null
    cases.push(adviceForCase(run, key))
  }
  const [primary, ...otherCases] = cases
  const sources = [fhwa]
  switch (key) {
    case "obrot": sources.push(fine("Obrót i przesuw", "verification-01")); break
    case "przesuw": sources.push(fine("Geometria ściany", "geometry-02"), fine("Typ fundamentu i kontakt podstawy z gruntem", "foundation-01"), fine("Obliczanie oporu zęba", "wall-analysis-01")); break
    case "nosnosc": sources.push(fine("Nacisk i mimośród pod podstawą", "bearing-capacity-of-foundation-soil-01")); break
    case "statecznosc": sources.push(fine("Stateczność ogólna ściany", "stability-01")); break
  }
  if (cases.some(item => item.options.some(option => option.screen === "woda"))) sources.push(fine("Parcie wody i wypór", "water-02"))
  if (run.settings.some(setting => /\bEN\s*1997\b/i.test(setting.value)))
    sources.push({ title: "JRC · Eurokod 7, przykład obliczeń ściany oporowej", url: "https://eurocodes.jrc.ec.europa.eu/publications/retaining-structures-i-design-gravity-walls" })
  return { ...primary, sources, ...(otherCases.length ? { otherCases } : {}) }
}

function adviceForCase(run: Run, key: WallKey, entry?: CheckCase, eccentricity?: ExtraCheck): WallCaseAdvice {
  const condition = run.conditions[key]
  const u = eccentricity ? null : condition.utilization
  const caseLabel = entry?.label ?? eccentricity?.scopeLabel
  const utilizationText = entry ? `Wykorzystanie ${pct(entry.utilization, 2)}.`
    : u != null && u > 100 ? `Wykorzystanie ${pct(u, 2)}.` : ""
  let detail = ""
  let finding: string | undefined
  if (entry?.acting != null && entry.resisting != null && Number.isFinite(entry.acting) && Number.isFinite(entry.resisting) && entry.unit) {
    const acting = fmt(entry.acting, 2) + " " + entry.unit
    const resisting = fmt(entry.resisting, 2) + " " + entry.unit
    switch (key) {
      case "obrot": detail = `Moment obracający ścianę wynosi ${acting}, a utrzymujący ${resisting}.`; break
      case "przesuw":
        detail = `Siła przesuwająca ścianę wynosi ${acting}, a siła utrzymująca ją w miejscu ${resisting}.`
        if (entry.acting > entry.resisting && entry.resisting >= 0) {
          finding = "Za mały opór na przesuw"
          detail += ` Brakuje ${fmt(entry.acting - entry.resisting, 2)} ${entry.unit} oporu.`
        }
        break
      case "nosnosc": detail = `Nacisk pod podstawą wynosi ${acting}, a przyjęta nośność podłoża ${resisting}.`; break
      case "statecznosc": detail = entry.actingLabel === "SF_req"
        ? `Wymagany współczynnik stateczności wynosi ${fmt(entry.acting, 2)}, a obliczony ${fmt(entry.resisting, 2)}.`
        : `Moment powodujący zsuw wynosi ${acting}, a przeciwdziałający zsuwowi ${resisting}.`; break
    }
  }
  if (eccentricity) {
    const values = eccentricity.label.match(/^Mimośród \|e\| = ([\d.]+) · dopuszczalny ([\d.]+)$/)
    const numbers = values ? ` Mimośród względny wynosi ${values[1].replace(".", ",")}, a dopuszczalny ${values[2].replace(".", ",")}.` : ""
    detail += ` Wypadkowa obciążeń leży za daleko od środka podstawy (str. ${eccentricity.source.page}).${numbers}`
  }
  detail = detail.trim()
  if (!detail && !utilizationText) detail = "GEO5 wskazuje przekroczenie. Raport nie podaje liczb pozwalających ustalić jego wielkość."
  const basis = [caseLabel && caseLabel + ".", utilizationText, detail].filter(Boolean).join(" ")
  // Profil, ZWG i tabela obciążeń w zapisanym modelu nie mają przypisania do poszczególnych faz.
  const slopeInputsMatch = key === "statecznosc" && hasUnambiguousPhase(run)
  const fromProfile = /z profilu geologicznego/i.test(modelSetting(run, "Typ fundamentu") ?? "")
  const toothMethod = modelSetting(run, "Odsadzka fundamentu")
  const options: WallOption[] = []
  switch (key) {
    case "obrot":
      options.push(
        footing(run, "heel", caseLabel, "Na dłuższej pięcie spoczywa więcej gruntu. Jego ciężar pomaga utrzymać ścianę przy obrocie."),
        footing(run, "toe", caseLabel, "Ściana może obracać się wokół przedniej krawędzi podstawy. Wydłużenie tej części odsuwa krawędź od ściany i może zwiększyć opór na obrót."),
      )
      break
    case "przesuw":
      options.push(
        footing(run, "heel", caseLabel, "Ciężar gruntu nad dłuższą piętą może zwiększyć opór tarcia. Zmienia się również nacisk na podłoże."),
        { title: run.geometry.tooth ? "Zagłębienie zęba pod stopą" : "Kształt podstawy z zębem",
          text: "Ząb to betonowy występ pod stopą. Grunt przed nim może zwiększyć opór przy przesuwie ściany. " + toothAction(run.geometry.tooth?.depth) +
            (toothMethod ? `\nW tym wariancie GEO5 przyjmuje ustawienie „${toothMethod}”.` : "\nSposób obliczania oporu zęba określa „Ustawienia → Odsadzka fundamentu”."),
          path: geo5.tooth, screen: "geometria", screenField: "tooth" },
        { title: "Tarcie między podstawą a gruntem",
          text: (fromProfile ? "W tym wariancie wybrano „grunt - z profilu geologicznego”. " : "") +
            "Jeśli projekt przewiduje inny sposób wykonania podstawy i znasz tarcie na jej styku z gruntem, wybierz „grunt - definiuj parametry kontaktu”. Podaj kąt tarcia ψ lub współczynnik tarcia μ oraz spójność a dla tego styku. GEO5 wykorzysta je do obliczenia oporu na przesuw.",
          path: geo5.contact, screen: "fundament", screenField: "foundationType" },
      )
      break
    case "nosnosc":
      options.push(
        footing(run, "toe", caseLabel, eccentricity
          ? "Tę próbę wykonaj, jeśli na rysunku w zakładce „Nośność” wypadkowa jest przesunięta ku przedniej krawędzi podstawy."
          : "Większa powierzchnia kontaktu z gruntem może zmniejszyć nacisk pod podstawą."),
      )
      if (!eccentricity || entry) options.push({ title: "Warstwa gruntu pod podstawą", text: "Jeśli projekt przewiduje wymianę gruntu, w „Profil” użyj „Dodaj” i wpisz grubość wymienianej warstwy w „Miąższość warstwy” (t). W „Przyporządkowanie” wybierz dla niej nowy grunt.\nW „Nośność” wybierz „Fundamenty bezpośrednie”, podaj długość fundamentu i kliknij „Uruchom program”. Jeśli podajesz nośność ręcznie, w polu „Nośność gruntu pod fundamentem” wpisz R obliczone dla nowego podłoża.",
        path: geo5.profile, screen: "profil", screenField: "layerThickness" })
      else options.push(footing(run, "heel", caseLabel, "Wydłużenie pięty zmienia położenie środka podstawy i ciężar gruntu nad stopą."))
      break
    case "statecznosc": {
      const level = /(?:poziomy|płaski)/i.test(run.terrain)
      if (slopeInputsMatch && !level && run.terrain) options.push({ title: "Nachylenie skarpy za ścianą",
        text: terrainFields + " Łagodniejsza skarpa może odciążyć górną część zbocza.",
        path: geo5.terrain, screen: "teren", screenField: "terrainSlope" })
      options.push(lighterFill, { title: "Grunt w strefie poślizgu",
        text: "W programie „Stateczność zbocza” otwórz „Obliczenia”. Linia poślizgu pokazuje, którędy może zsunąć się grunt. Jeśli w tym miejscu zaprojektowano wzmocnienie, zaznacz jego granice w „Warstwa”. W „Grunty” wpisz parametry wzmocnionego materiału, a w „Przyporządkowanie” wybierz go dla tego obszaru.",
        path: "Tryby → Stateczność" })
      break
    }
  }
  const uniqueEntry = entry && condition.cases.filter(item => item.label === entry.label).length === 1 ? entry : undefined
  options.push(...loadOptions(run, uniqueEntry, slopeInputsMatch))
  return { label: caseLabel, basis, finding, detail: detail || utilizationText, source: entry?.source ?? eccentricity?.source ?? condition.source,
    options }
}
