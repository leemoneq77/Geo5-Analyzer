import { fmt, type Analysis, type PlanStep } from "../assessment/analysis"
import { CONDITIONS } from "../assessment/conditions"
import { dimensioningRow } from "../report/dimensioning"
import { geo5, sectionGeometry, terrainFields, toothAction, type ScreenField } from "./geo5Controls"
import type { ConditionKey, Run } from "../types"

export interface Geo5Instruction {
  path: string
  text: string
  screen?: string
  field?: ScreenField
  row?: string
}

const dimensioning = "Tryby → Wymiarowanie"
const sectionMenu = geo5.design

function instruction(path: string, text: string, screen?: string, field?: ScreenField): Geo5Instruction {
  return { path, text, screen, field }
}

const verificationLocation: Record<ConditionKey, { path: string; screen?: string }> = {
  obrot: { path: "Tryby → Analiza → Szczegółowo", screen: "analiza" },
  przesuw: { path: "Tryby → Analiza → Szczegółowo", screen: "analiza" },
  nosnosc: { path: "Tryby → Nośność → Szczegółowo", screen: "nosnosc" },
  trzon: { path: dimensioning + " → Szczegółowo" },
  statecznosc: { path: "Tryby → Stateczność" },
}

export function geo5Verification(run: Run, key: ConditionKey, analysis: Analysis): Geo5Instruction[] {
  const result = run.conditions[key]
  const { path, screen } = verificationLocation[key]
  const instructions: Geo5Instruction[] = []
  for (const item of result.incompleteCases ?? []) {
    const reasons = item.missing.join(", ")
    if (reasons === "powtórzony opis przypadku") {
      const match = result.cases.find(c => c.ambiguous && c.label === item.label && c.source?.page === item.source.page && c.source?.text === item.source.text)
      instructions.push(instruction(path, `${item.label} · str. ${item.source.page}${match ? " · " + fmt(match.utilization, 3) + "%" : ""}. Powtórzony opis. Do przypisania wyniku potrzebna jest faza lub inna nazwa analizy.`, screen))
      continue
    }
    const message = "Do oceny tego przypadku brakuje poprawnych danych: " + reasons + "." + (key === "nosnosc" && item.missing.some(reason => reason === "R musi być dodatnie" || reason === "Rd musi być dodatnie")
      ? " W „Nośność” wybierz „Definiuj nośność podłoża gruntowego” i podaj wyznaczone R w polu „Nośność gruntu pod fundamentem” albo uruchom analizę posadowienia przyciskiem „Uruchom program” po wyborze opcji „Fundamenty bezpośrednie”." : "")
    const row = key === "trzon" ? dimensioningRow(item.label) : undefined
    instructions.push({
      path: row ? sectionMenu + " → " + row + " → Szczegółowo" : path,
      text: `${item.label} (str. ${item.source.page}). ${message}`,
      screen: row ? "wymiarowanie" : screen, row,
    })
  }
  const name = CONDITIONS[key].name
  for (const conflict of analysis.conflicts) {
    if (conflict.startsWith(name + ",") || conflict.startsWith(name + ":"))
      instructions.push(instruction(path, conflict, screen))
  }
  if (!instructions.length && result.utilization == null && !result.reportedSections?.length) {
    const message = run.source === "pdf"
      ? `Aplikacja nie odczytała wykorzystania dla warunku „${name}”. Dołącz raport ze szczegółowym wynikiem tego warunku.`
      : `Uzupełnij wykorzystanie dla warunku „${name}” w danych wariantu.`
    instructions.push(instruction(run.source === "pdf" ? path : "GEO5 Analyzer · Raporty", message, run.source === "pdf" ? screen : undefined))
  }
  return instructions
}

/** Pola zmieniane w kopii wariantu. Wynik wyjściowy jest już widoczny na karcie. */
export function geo5Guide(step: PlanStep): Geo5Instruction[] {
  switch (step.key) {
    case "obrot":
    case "przesuw": {
      if (step.element === "Odsadzka pionowa (ząb)")
        return [instruction(geo5.tooth, toothAction(step.before), "geometria", "tooth")]
      const current = step.before != null ? ` Obecny wysięg wynosi ${fmt(step.before, 2)} m.` : ""
        return [instruction(geo5.heel, "Na pokazanym szkicu v₂ określa długość pięty pod zasypką. Zmiana tego wymiaru wpływa na ilość gruntu nad podstawą." + current, "geometria", "heel")]
    }
    case "nosnosc": {
      const current = step.before != null ? ` Obecny wysięg wynosi ${fmt(step.before, 2)} m.` : ""
      return [instruction(geo5.toe, "W pokazanym kształcie v₁ to długość części podstawy przed ścianą." + current + " Jeśli jest miejsce, zwiększ v₁, aby poszerzyć podstawę.", "geometria", "toe")]
    }
    case "trzon": {
      const label = step.caseLabel ?? ""
      const row = dimensioningRow(label)
      const location = row ? sectionMenu + " → " + row : sectionMenu
      const directionNote = row && /trzonu/i.test(row) && !/pionow|poziom/i.test(row)
        ? " Raport nie podaje kierunku prętów. Jeśli w GEO5 widzisz osobne wiersze dla zbrojenia pionowego i poziomego, ten zapis nie rozstrzyga, który wybrać." : ""
      const stemTrial = step.kind !== "fix" && step.element === "Grubość trzonu"
      if (stemTrial && step.direction === "decrease")
        return [instruction(geo5.stem, "Zmniejsz k, czyli grubość trzonu u góry." +
          (step.before != null ? ` W tym wariancie k wynosi ${fmt(step.before, 2)} m.` : "") +
          " W ścianie o stałej grubości zmniejszy się również grubość u podstawy.", "geometria", "stem")]
      if (stemTrial || /· ścinanie$/i.test(label)) {
        const size = sectionGeometry(row ?? (stemTrial ? "trzonu" : ""))
        if (size) {
          const field = size.path === geo5.slab ? "slab" : size.path === geo5.stem ? "stem" : undefined
          return [instruction(size.path, size.action, field ? "geometria" : undefined, field)]
        }
      }
      if (!row) return [instruction(dimensioning + " → Szczegółowo", "Raport nie podaje pełnej nazwy wiersza „Miejsce wymiarowania”. W „Wymiarowanie” otwórz „Szczegółowo” dla rozpatrywanego przypadku, aby ustalić element i stronę zbrojenia.")]
      if (/· zginanie$/i.test(label))
        return [{ path: location + " → " + geo5.bars, row, screen: "wymiarowanie",
          text: "W tym wierszu zwiększ „Liczba prętów” albo wybierz większą średnicę w polu „Średnica pręta”. Więcej stali może pomóc temu przekrojowi przenieść większy moment zginający." + directionNote }]
      return [{ path: location, row, screen: "wymiarowanie",
        text: "Raport podaje ocenę tego przekroju bez przyczyny. W GEO5 otwórz ten wiersz i kliknij „Szczegółowo”, aby zobaczyć, które sprawdzenie przekracza limit." + directionNote }]
    }
    case "statecznosc":
      return step.element === "Parametry zasypki"
        ? [instruction(geo5.fill, "W polu „Przyporządkowany grunt” wybierz materiał przewidziany dla zasypki. Jeśli brakuje go na liście, użyj „Dodaj grunt”.", "zasyp", "backfillSoil")]
        : [instruction(geo5.terrain, terrainFields, "teren", "terrainSlope")]
  }
}
