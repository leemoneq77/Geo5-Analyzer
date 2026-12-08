import { useState } from "react"
import type { ScreenField } from "@/domain/geo5/geo5Controls"

const images = import.meta.glob<string>("../assets/geo5/*.png", {
  eager: true,
  import: "default",
  query: "?url",
})

interface ScreenView {
  tab: string
  description: string
  crop: [left: number, top: number, width: number, height: number]
  imageWidth?: number
}

// Współrzędne paneli w oryginalnych zrzutach, w pikselach.
const screens: Record<string, ScreenView> = {
  geometria: {
    tab: "Geometria",
    description: "Schemat ściany z wymiarami i odpowiadające mu pola k, h, xx, v₁, v₂, x₁, x₂ oraz x₃.",
    crop: [28, 96, 804, 270],
  },
  material: {
    tab: "Materiał",
    description: "Ciężar objętościowy ściany oraz katalogi betonu i zbrojenia podłużnego.",
    crop: [28, 6, 623, 305],
    imageWidth: 1691,
  },
  analiza: {
    tab: "Analiza",
    description: "Tabela sił poziomych i pionowych oraz osobne wyniki sprawdzenia obrotu i przesuwu.",
    crop: [28, 600, 1206, 304],
  },
  nosnosc: {
    tab: "Nośność",
    description: "Metoda analizy, kształt naprężeń, pole nośności gruntu R oraz wyniki dla mimośrodu i nośności podłoża.",
    crop: [7, 602, 893, 325],
    imageWidth: 1895,
  },
  wymiarowanie: {
    tab: "Wymiarowanie",
    description: "Lista sprawdzeń trzonu i odsadzek oraz pola otuliny, liczby i średnicy prętów dla tylnego zbrojenia trzonu.",
    crop: [29, 655, 1239, 279],
  },
  "wymiarowanie-kierunki": {
    tab: "Wymiarowanie",
    description: "Wiersze trzonu, odsadzki i żebra w oknie „Miejsce wymiarowania”.",
    crop: [28, 110, 369, 212],
    imageWidth: 1467,
  },
  woda: {
    tab: "Woda",
    description: "Wybór układu zwierciadła wody, poziomy przed i za konstrukcją oraz ustawienie wyporu.",
    crop: [28, 603, 688, 272],
  },
  obciazenie: {
    tab: "Obciążenie",
    description: "Przycisk Dodaj i tabela obciążeń z rodzajem, oddziaływaniem, początkiem, długością, wartością i jednostką.",
    crop: [28, 602, 1410, 135],
  },
  profil: {
    tab: "Profil",
    description: "Tabela miąższości i głębokości warstw oraz przycisk Dodaj.",
    crop: [28, 604, 456, 123],
  },
  przyporzadkowanie: {
    tab: "Przyporządkowanie",
    description: "Tabela warstw z przyporządkowanym gruntem i oznaczeniami kolorystycznymi.",
    crop: [28, 603, 586, 151],
  },
  fundament: {
    tab: "Fundament",
    description: "Lista Typ fundamentu z przykładowo wybraną opcją pobrania gruntu z profilu geologicznego.",
    crop: [27, 601, 397, 45],
  },
  faza: {
    tab: "Ustawienia fazy",
    description: "Pola sytuacji obliczeniowej, parcia na ścianę, redukcji kąta tarcia i parcia na trzon.",
    crop: [28, 603, 636, 216],
  },
  teren: {
    tab: "Teren",
    description: "Dla pokazanego kształtu dostępne są Długość nasypu, Wysokość nasypu, Nachylenie i Kąt nachylenia.",
    crop: [28, 603, 744, 300],
  },
  zasyp: {
    tab: "Zasyp",
    description: "Schematy zasypu, przyporządkowany grunt i kąt nachylenia α.",
    crop: [28, 603, 613, 190],
  },
  odpor: {
    tab: "Odpór na licu",
    description: "Schematy terenu przed ścianą oraz pola rodzaju odporu, gruntu i miąższości warstwy.",
    crop: [28, 603, 574, 282],
  },
}

// Górna krawędź każdego widocznego wiersza na zrzucie z odpowiedniego modelu.
const simpleRows: Record<string, number> = {
  "sprawdzenie trzonu - zbrojenie przednie": 690,
  "sprawdzenie trzonu - zbrojenie tylne": 725,
  "sprawdzenie odsadzki przedniej": 760,
  "sprawdzenie odsadzki tylnej": 795,
}
const ribbedRows: Record<string, number> = {
  "sprawdzenie trzonu - pionowe zbrojenie tylne": 113,
  "sprawdzenie trzonu - poziome zbrojenie przednie": 148,
  "sprawdzenie trzonu - poziome zbrojenie tylne": 183,
  "sprawdzenie odsadzki tylnej - zbrojenie dolne": 218,
  "sprawdzenie odsadzki tylnej - zbrojenie górne": 253,
  "sprawdzenie żebra": 288,
}

// Współrzędne kontrolek na źródłowym PNG, przed kadrowaniem i powiększeniem.
const controls: Record<ScreenField, { screen: string; name: string; box: [number, number, number, number] }> = {
  heel: { screen: "geometria", name: "v₂", box: [432, 157, 192, 32] },
  toe: { screen: "geometria", name: "v₁", box: [432, 123, 192, 32] },
  tooth: { screen: "geometria", name: "x₁, x₂, x₃", box: [432, 225, 396, 65] },
  stem: { screen: "geometria", name: "k", box: [229, 122, 190, 33] },
  slab: { screen: "geometria", name: "xx", box: [224, 261, 195, 32] },
  terrainSlope: { screen: "teren", name: "Nachylenie (1:s) i Kąt nachylenia (β)", box: [180, 805, 350, 70] },
  layerThickness: { screen: "profil", name: "Miąższość warstwy t [m]", box: [91, 606, 157, 94] },
  waterBehind: { screen: "woda", name: "ZWG za konstrukcją (h₁)", box: [182, 702, 525, 36] },
  foundationType: { screen: "fundament", name: "Typ fundamentu", box: [29, 604, 392, 36] },
  backfillSoil: { screen: "zasyp", name: "Przyporządkowany grunt", box: [29, 703, 375, 35] },
  surchargeStart: { screen: "obciazenie", name: "Początek x w tabeli obciążeń", box: [810, 645, 111, 84] },
  bearingValue: { screen: "nosnosc", name: "Nośność gruntu pod fundamentem R", box: [12, 818, 426, 35] },
}

export function Geo5Screen({ screen, row, field }: { screen: string; row?: string; field?: ScreenField }) {
  const [open, setOpen] = useState(false)
  const [enlarged, setEnlarged] = useState(false)
  const key = row?.toLocaleLowerCase("pl").replace(/\s*[-–—]\s*/g, " - ")
  const ribbedTop = key ? ribbedRows[key] : undefined
  const rowTop = ribbedTop ?? (key ? simpleRows[key] : undefined)
  const asset = ribbedTop != null ? "wymiarowanie-kierunki" : screen
  const view = screens[asset]
  const src = images[`../assets/geo5/${asset}.png`]
  if (!view || !src || (row && rowTop == null)) return null

  const control = field && controls[field].screen === asset ? controls[field] : undefined
  const crop = field === "tooth" && control ? [28, 13, 804, 300] : view.crop
  const [left, top, width, height] = row && asset === "wymiarowanie" ? [31, 687, 313, 143] : crop
  const caption = `Zakładka „${view.tab}” w GEO5`
  const description = row ? `Ramka wskazuje wiersz „${row}”.` : control ? `Zaznaczono „${control.name}”.` : view.description

  return (
    <details
      data-geo5-screen={screen}
      className="min-w-0 max-w-full rounded-lg border bg-background text-sm"
      onToggle={event => {
        setOpen(event.currentTarget.open)
        if (!event.currentTarget.open) setEnlarged(false)
      }}
    >
      <summary className="cursor-pointer rounded-lg px-3 py-2 font-medium focus-visible:outline-2">
        {caption}
      </summary>
      {open && (
        <figure className="min-w-0 space-y-2 px-3 pb-3">
          <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">Ekran przykładowego modelu. {description}</span>
            <button
              type="button"
              className="shrink-0 cursor-pointer rounded-md border px-3 py-2 font-medium hover:bg-muted focus-visible:outline-2"
              aria-pressed={enlarged}
              onClick={() => setEnlarged(current => !current)}
            >
              {enlarged ? "Dopasuj do szerokości" : "Powiększ zrzut"}
            </button>
          </figcaption>
          <div
            className="max-w-full overflow-x-auto overscroll-x-contain rounded-md focus-visible:outline-2"
            role="region"
            aria-label={enlarged ? `Powiększony zrzut. ${caption}. Przewijaj w poziomie.` : caption}
            tabIndex={enlarged ? 0 : undefined}
          >
            <div
              className="relative overflow-hidden rounded-md bg-neutral-900"
              style={{ width: enlarged ? width * 1.5 : `min(100%, ${width}px)`, aspectRatio: `${width} / ${height}` }}
            >
              <img
                src={src}
                alt={`${caption}. ${description}`}
                loading="lazy"
                decoding="async"
                className="absolute h-auto max-w-none"
                style={{
                  width: `${(view.imageWidth ?? 1917) * 100 / width}%`,
                  left: `${-left * 100 / width}%`,
                  top: `${-top * 100 / height}%`,
                }}
              />
              {control && <span aria-hidden="true" data-geo5-highlight={field} className="pointer-events-none absolute rounded-sm border-2 border-cyan-300"
                style={{ left: `${(control.box[0] - left) * 100 / width}%`, top: `${(control.box[1] - top) * 100 / height}%`,
                  width: `${control.box[2] * 100 / width}%`, height: `${control.box[3] * 100 / height}%` }} />}
              {rowTop != null && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 rounded-sm border-2 border-cyan-300"
                style={{ top: `${(rowTop - top) * 100 / height}%`, height: `${32 * 100 / height}%` }} />}
            </div>
          </div>
        </figure>
      )}
    </details>
  )
}
