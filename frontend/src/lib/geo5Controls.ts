// Ścieżki odzwierciedlają podpisy w polskim module GEO5 „Ściana kątowa”.
// Ikony bez podpisu i zależności między wymiarami opisujemy w instrukcji obok ścieżki.
const geometry = "Tryby → Geometria → Geometria ściany"
const design = "Tryby → Wymiarowanie → Miejsce wymiarowania"
const soil = "Przyporządkowany grunt"
export type ScreenField = "heel" | "toe" | "tooth" | "stem" | "slab" | "terrainSlope" | "layerThickness" | "waterBehind" | "foundationType" | "backfillSoil" | "surchargeStart" | "bearingValue"
export const geo5 = {
  geometry,
  heel: geometry + " → v₂",
  toe: geometry + " → v₁",
  tooth: geometry + " → x₁, x₂, x₃",
  stem: geometry + " → k",
  slab: geometry + " → xx",
  rib: "Tryby → Geometria → Żebra → b",
  design,
  bars: "Dane do wymiarowania → Liczba prętów / Średnica pręta",
  water: "Tryby → Woda → Parametry zwierciadła wody gruntowej (ZWG) → ZWG za konstrukcją (h₁)",
  fill: "Tryby → Zasyp → " + soil,
  profile: "Tryby → Profil → Miąższość warstwy t [m]",
  assign: "Tryby → Przyporządkowanie → " + soil,
  contact: "Tryby → Fundament → Typ fundamentu → grunt - definiuj parametry kontaktu",
  loadStart: "Tryby → Obciążenie → Początek x [m]",
  terrain: "Tryby → Teren → Parametry terenu",
  bearing: "Tryby → Nośność → Definiuj nośność podłoża gruntowego → Nośność gruntu pod fundamentem R",
} as const

/** Lokalizacja danych modelu odczytanych z raportu. Skrócone do grupy, gdy symbol zależy od kształtu. */
export function modelInputPath(key: string): string | undefined {
  const group = key.split("/")[0]
  switch (group) {
    case "geometry":
    case "tooth": return geo5.geometry
    case "ribs": return key === "ribs/type" ? "Tryby → Geometria → Żebra → Rodzaj" : "Tryby → Geometria → Żebra"
    case "load": return "Tryby → Obciążenie"
    case "soil": return "Tryby → Grunty"
    case "layer": return "Tryby → Profil / Przyporządkowanie"
    case "water":
    case "waterMode": return "Tryby → Woda"
    case "terrain": return "Tryby → Teren"
    case "front": return "Tryby → Odpór na licu"
    case "Materiał": return "Tryby → Materiał"
  }
}

/** W pokazanym kształcie x₁ jest mierzone od góry płyty. */
export function toothAction(depth?: number | null) {
  const shape = depth != null && depth > 0
    ? `Ząb sięga ${depth.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} m pod płytę. Aby go pogłębić przy tej samej grubości płyty, zwiększ x₁.`
    : "W zakładce „Geometria” wybierz ikonę swojego kształtu ściany z zębem pod płytą. Zachowaj wymiary trzonu i ustawienie „Żebra → Rodzaj” z tego wariantu."
  return shape + "\nW pokazanym kształcie pola oznaczają\n• x₁ – odległość od góry płyty do spodu zęba (grubość płyty xx plus zagłębienie zęba).\n• x₂ – szerokość zęba.\n• x₃ – odstęp od zęba do tylnej krawędzi podstawy. Przy 0 m ząb leży na końcu pięty."
}
export const terrainFields = "Jeśli skarpę opisuje „Kąt nachylenia”, zmniejsz kąt β. Jeśli wybrano „Nachylenie” 1:s, zwiększ s. W schemacie z uskokiem możesz wydłużyć skarpę w poziomie (x₂) przy tej samej wysokości (z₁)."

/** Pole dostępne dla danego elementu. Nie przypisujemy symbolu z jednego szablonu innemu. */
export function sectionGeometry(row: string) {
  if (/żebra/i.test(row))
    return { path: geo5.rib, action: "W grupie „Żebra” zwiększ grubość b istniejącego żebra. Zachowaj ustawienie „Rodzaj”." }
  if (/odsadzk/i.test(row))
    return { path: geo5.slab, action: "Zwiększ xx, czyli grubość płyty fundamentowej. W pokazanym kształcie pogrubisz część płyty zarówno przed ścianą, jak i za nią." }
  if (/trzonu|ściany/i.test(row))
    return { path: geo5.stem, action: "Zwiększ k, czyli grubość trzonu u góry. W ścianie o stałej grubości pogrubisz też dół. Jeśli ściana ma skos, na grubość u dołu wpływa również pochylenie s₁ lub s₂. GEO5 pokazuje grubość u dołu w polu „Trzon”." }
  if (/odciążającej/i.test(row))
    return { path: geo5.geometry, action: "Wybierz na szkicu pionowy wymiar między górą a spodem płyty odciążającej. Zwiększ go, aby pogrubić tę płytę." }
}
