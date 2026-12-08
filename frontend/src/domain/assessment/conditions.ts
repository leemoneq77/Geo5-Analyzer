import type { ConditionKey } from "../types"
import { geo5 } from "../geo5/geo5Controls"

/** Opis każdego warunku: co sprawdza GEO5, jak liczymy wykorzystanie i co na nie wpływa. */
export interface ConditionInfo {
  key: ConditionKey
  name: string
  short: string
  group: string
  what: string
  formula: string
  formulaText: string
  drivers: string[]
}

export const CONDITIONS: Record<ConditionKey, ConditionInfo> = {
  obrot: {
    key: "obrot",
    name: "Obrót",
    short: "Obrót",
    group: "Stan graniczny EQU · cała ściana",
    what: "Sprawdzenie, czy ściana nie obróci się wokół krawędzi palca. GEO5 porównuje moment utrzymujący (ciężar ściany, gruntu na odsadzce, pionowa składowa parcia) z momentem obracającym (parcie czynne, parcie wody, obciążenie naziomu).",
    formula: "u = M_ovr / M_res",
    formulaText: "moment obracający ÷ moment utrzymujący",
    drivers: [geo5.heel + " · wysięg pięty pod zasypką. W pokazanym kształcie v₁ określa wysięg przed trzonem, a h wysokość trzonu nad płytą.", geo5.fill + " · ciężar gruntu nad piętą wpływa na moment utrzymujący.", geo5.water + " · poziom wody wpływa na parcie.", "Tryby → Obciążenie · w wierszu obciążenia porównaj Początek, Długość i Wartość."],
  },
  przesuw: {
    key: "przesuw",
    name: "Przesuw",
    short: "Przesuw",
    group: "Stan graniczny GEO · cała ściana",
    what: "Sprawdzenie, czy ściana nie przesunie się po podłożu. Siła utrzymująca to opór tarcia (i spójności) w podstawie fundamentu, siła przesuwająca to suma poziomych składowych parcia gruntu, wody i obciążenia naziomu.",
    formula: "u = H_act / H_res",
    formulaText: "siła przesuwająca ÷ siła utrzymująca",
    drivers: ["Tryby → Fundament → Typ fundamentu · określa sposób wyznaczenia oporu na styku podstawy z gruntem.", geo5.heel + " · wysięg pięty wpływa na ciężar gruntu nad podstawą.", geo5.tooth + " · pola zęba są dostępne w kształcie z występem pod płytą.", geo5.water + " · głębokość zwierciadła za ścianą.", geo5.loadStart + " · odległość początku pasa obciążenia od ściany."],
  },
  nosnosc: {
    key: "nosnosc",
    name: "Nośność podłoża",
    short: "Nośność",
    group: "Stan graniczny GEO · podłoże pod fundamentem",
    what: "GEO5 porównuje naprężenie w poziomie posadowienia z obliczeniową nośnością podłoża. Osobno sprawdza mimośród względem wartości dopuszczalnej przyjętej w danej analizie.",
    formula: "u = σ / R_d",
    formulaText: "naprężenie w podstawie ÷ nośność obliczeniowa",
    drivers: [geo5.geometry + " → v₁, v₂ · na pokazanym kształcie wysięgi przed i za trzonem wpływają na szerokość podstawy.", geo5.profile + " · położenie warstw względem podstawy.", geo5.assign + " · grunt pod fundamentem.", "Tryby → Nośność → Szczegółowo · wyniki MIMOŚRÓD i NOŚN. PODŁOŻA dla tej podstawy."],
  },
  trzon: {
    key: "trzon",
    name: "Wymiarowanie trzonu",
    short: "Trzon",
    group: "Stan graniczny STR · przekrój żelbetowy",
    what: "Sprawdzenie przekroju roboczego trzonu (u podstawy) wg EN 1992-1-1: nośność na zginanie M_Rd względem M_Ed, nośność na ścinanie V_Rd względem V_Ed, minimalny stopień zbrojenia i położenie osi obojętnej.",
    formula: "u = max(M_Ed / M_Rd, V_Ed / V_Rd)",
    formulaText: "większe z: moment obliczeniowy ÷ niszczący, siła tnąca ÷ graniczna",
    drivers: [geo5.stem + " · grubość trzonu u góry. Przy pochyleniu sprawdź też grubość przy „Trzon”.", geo5.design + " · wybierz wiersz sprawdzenia z raportu. „Liczba prętów” i „Średnica pręta” określają zbrojenie w tym wierszu.", "Tryby → Materiał → Beton → Katalog · klasa betonu ściany.", "Tryby → Ustawienia fazy → Parcie oddziałujące na trzon · rodzaj parcia w tej fazie."],
  },
  statecznosc: {
    key: "statecznosc",
    name: "Stateczność ogólna",
    short: "Stateczność",
    group: "Stan graniczny GEO · zbocze z konstrukcją",
    what: "Analiza obejmuje zbocze razem ze ścianą. Wynik dotyczy powierzchni poślizgu, fazy i metody obliczeń wskazanych w rozpatrywanym przypadku.",
    formula: "u = M_a / M_p",
    formulaText: "moment przesuwający ÷ moment utrzymujący (wynik GEO5)",
    drivers: [geo5.terrain + " · β lub proporcja 1:s w schemacie skarpy, który je udostępnia.", geo5.fill + " · materiał zasypki.", geo5.assign + " · grunty w poszczególnych warstwach.", geo5.water + " · poziom wody.", "Tryby → Obciążenie · rodzaj i wartość obciążenia naziomu.", "Tryby → Stateczność · w otwartym programie „Stateczność zbocza” wynik i powierzchnię poślizgu znajdziesz w „Obliczenia”."],
  },
}

/** Przedziały wykorzystania stosowane w Analyzerze. */
export type Band = "strong" | "moderate" | "optimal" | "near" | "fail"

export const BANDS: Record<Band, { label: string; range: string; hint: string; rule: string; color: string }> = {
  strong: { label: "Silne przewymiarowanie", range: "< 60 %", hint: "Można rozważyć zmniejszenie wymiarów lub ilości stali, uwzględniając pozostałe sprawdzenia.", rule: "R3", color: "#2a78d6" },
  moderate: { label: "Umiarkowane przewymiarowanie", range: "60% ≤ U < 75%", hint: "Sprawdź, który wymiar wpływa również na pozostałe wyniki.", rule: "R4", color: "#eda100" },
  optimal: { label: "Zakres docelowy 75–95%", range: "75% ≤ U < 95%", hint: "Taki poziom wykorzystania jest celem optymalizacji.", rule: "R5", color: "#0ca30c" },
  near: { label: "Blisko granicy spełnienia (100%)", range: "95% ≤ U ≤ 100%", hint: "Mały zapas tego wyniku ogranicza zmiany wymiarów, które na niego wpływają.", rule: "R2", color: "#ec835a" },
  fail: { label: "Warunek niespełniony", range: "> 100 %", hint: "Wykorzystanie przekracza 100%. Ten warunek wymaga poprawy.", rule: "R1", color: "#d03b3b" },
}

export const TARGET_MIN = 75
export const TARGET_MAX = 95

/** Przyjęte przedziały: [0,60) · [60,75) · [75,95) · [95,100] · (100,∞). */
export function bandOf(u: number): Band {
  if (u > 100) return "fail"
  if (u >= 95) return "near"
  if (u >= 75) return "optimal"
  if (u >= 60) return "moderate"
  return "strong"
}
