import type { ConditionKey } from "./types"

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
  relieve: string[]
  reduceIfReserve: string[]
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
    drivers: ["szerokość pięty i podstawy", "ciężar gruntu nad piętą", "wysokość ściany", "parcie wody i obciążenie naziomu"],
    relieve: ["poszerzyć piętę (dociążenie gruntem zwiększa moment utrzymujący)", "wydłużyć palec (dłuższe ramię sił pionowych)", "obniżyć zwierciadło wody drenażem za ścianą"],
    reduceIfReserve: ["skrócić palec", "zmniejszyć grubość stopy"],
  },
  przesuw: {
    key: "przesuw",
    name: "Przesuw",
    short: "Przesuw",
    group: "Stan graniczny GEO · cała ściana",
    what: "Sprawdzenie, czy ściana nie przesunie się po podłożu. Siła utrzymująca to opór tarcia (i spójności) w podstawie fundamentu, siła przesuwająca to suma poziomych składowych parcia gruntu, wody i obciążenia naziomu.",
    formula: "u = H_act / H_res",
    formulaText: "siła przesuwająca ÷ siła utrzymująca",
    drivers: ["siła pionowa w podstawie (ciężar)", "kąt tarcia podłoża", "parcie wody", "obciążenie naziomu", "odsadzka (ząb) pod stopą"],
    relieve: ["dodać lub pogłębić odsadzkę pionową (ząb) pod stopą", "poszerzyć piętę — większy ciężar gruntu zwiększa tarcie", "obniżyć zwierciadło wody (drenaż) — parcie wody działa w całości poziomo", "zastosować zasypkę o większym kącie tarcia φ"],
    reduceIfReserve: ["zmniejszyć głębokość odsadzki", "zmniejszyć szerokość podstawy"],
  },
  nosnosc: {
    key: "nosnosc",
    name: "Nośność podłoża",
    short: "Nośność",
    group: "Stan graniczny GEO · podłoże pod fundamentem",
    what: "Sprawdzenie, czy maksymalne naprężenie w poziomie posadowienia nie przekracza obliczeniowej nośności podłoża R_d. GEO5 sprawdza też mimośród siły normalnej względem dopuszczalnego (0,333).",
    formula: "u = σ / R_d",
    formulaText: "naprężenie w podstawie ÷ nośność obliczeniowa",
    drivers: ["szerokość podstawy", "mimośród siły normalnej", "głębokość posadowienia", "parametry gruntu pod stopą"],
    relieve: ["poszerzyć stopę (większa powierzchnia kontaktu)", "wydłużyć palec — zmniejsza mimośród", "posadowić głębiej lub wzmocnić podłoże"],
    reduceIfReserve: ["zwęzić stopę", "skrócić piętę"],
  },
  trzon: {
    key: "trzon",
    name: "Wymiarowanie trzonu",
    short: "Trzon",
    group: "Stan graniczny STR · przekrój żelbetowy",
    what: "Sprawdzenie przekroju roboczego trzonu (u podstawy) wg EN 1992-1-1: nośność na zginanie M_Rd względem M_Ed, nośność na ścinanie V_Rd względem V_Ed, minimalny stopień zbrojenia i położenie osi obojętnej.",
    formula: "u = max(M_Ed / M_Rd, V_Ed / V_Rd)",
    formulaText: "większe z: moment obliczeniowy ÷ niszczący, siła tnąca ÷ graniczna",
    drivers: ["grubość trzonu u podstawy", "pole zbrojenia", "klasa betonu", "parcie spoczynkowe na trzon"],
    relieve: ["pogrubić trzon u podstawy (większa wysokość użyteczna)", "zwiększyć zbrojenie (średnica lub rozstaw prętów)", "zastosować wyższą klasę betonu"],
    reduceIfReserve: ["zmniejszyć grubość trzonu", "zmniejszyć zbrojenie"],
  },
  statecznosc: {
    key: "statecznosc",
    name: "Stateczność ogólna",
    short: "Stateczność",
    group: "Stan graniczny GEO · zbocze z konstrukcją",
    what: "Analiza stateczności zbocza razem ze ścianą (metoda Bishopa, kołowa powierzchnia poślizgu po optymalizacji). Porównuje moment sił przesuwających z momentem sił utrzymujących wzdłuż najbardziej niekorzystnej powierzchni.",
    formula: "u = M_a / M_p",
    formulaText: "moment przesuwający ÷ moment utrzymujący (wynik GEO5)",
    drivers: ["głębokość posadowienia", "parametry gruntów", "ciężar zasypki", "zwierciadło wody", "obciążenie naziomu"],
    relieve: ["posadowić ścianę głębiej", "zastosować lżejszą zasypkę", "wzmocnić podłoże lub obniżyć wodę"],
    reduceIfReserve: ["spłycić posadowienie (z kontrolą nośności)"],
  },
}

/** Skala interpretacji wykorzystania (wytyczne, slajd 8). */
export type Band = "strong" | "moderate" | "optimal" | "near" | "fail"

export const BANDS: Record<Band, { label: string; range: string; hint: string; rule: string; color: string }> = {
  strong: { label: "Silne przewymiarowanie", range: "< 60 %", hint: "Możliwa dalsza optymalizacja", rule: "R3", color: "#2a78d6" },
  moderate: { label: "Umiarkowane przewymiarowanie", range: "60–75 %", hint: "Warto rozważyć optymalizację", rule: "R4", color: "#eda100" },
  optimal: { label: "Zakres optymalny", range: "75–95 %", hint: "Cel projektowy", rule: "R5", color: "#0ca30c" },
  near: { label: "Blisko granicy", range: "95–100 %", hint: "Nie zmniejszać dalej geometrii", rule: "R2", color: "#ec835a" },
  fail: { label: "Warunek niespełniony", range: "> 100 %", hint: "Natychmiastowa korekta projektu", rule: "R1", color: "#d03b3b" },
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
