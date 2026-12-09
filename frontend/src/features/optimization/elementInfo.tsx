import type { ReactNode } from "react"
import { fmt } from "@/domain/assessment/analysis"
import { CONDITIONS } from "@/domain/assessment/conditions"
import type { ConditionGoal, Move } from "@/domain/optimization/strategy"
import { CONDITION_KEYS, type ConditionKey } from "@/domain/types"

/**
 * Objaśnienia elementów ściany do dymków ⓘ w krokach planu. Opisy mechanizmów są
 * ogólne (kierunek, nie wartość), a liczby i kierunek zmiany dobiera program
 * z bieżącego raportu i wybranego kroku.
 */
interface ElementDoc {
  what: string
  /** Dlaczego ten element wpływa na dany warunek. Zgodne z macierzą INFLUENCE. */
  why: Partial<Record<ConditionKey, string>>
}

const DOCS: Record<string, ElementDoc> = {
  "Szerokość pięty": {
    what: "Pięta to część płyty fundamentowej za trzonem, pod zasypką.",
    why: {
      obrot: "moment utrzymujący rośnie wraz z ilością gruntu leżącego nad piętą",
      przesuw: "tarcie pod podstawą rośnie wraz z ciężarem pionowym",
      nosnosc: "im szersza podstawa, tym na większą powierzchnię rozkłada się nacisk na grunt",
      statecznosc: "zmienia się ciężar i szerokość podstawy, ale ten wpływ jest słabszy",
    },
  },
  "Szerokość palca": {
    what: "Palec to część płyty fundamentowej przed trzonem, po stronie, w którą ściana mogłaby się przewrócić. Wokół jego przedniej krawędzi ściana się obraca.",
    why: {
      obrot: "ramię sił pionowych względem krawędzi obrotu rośnie wraz z długością palca",
      nosnosc: "im dłuższy palec, tym mniejszy mimośród siły (leży bliżej środka podstawy) i tym większa powierzchnia docisku",
      statecznosc: "zmienia się szerokość podstawy, ale ten wpływ jest słabszy",
      przesuw: "prawie nie zmienia oporu poślizgu",
    },
  },
  "Grubość trzonu": {
    what: "Trzon to pionowa część ściany. Jego grubość mierzona u góry to parametr k.",
    why: {
      trzon: "nośność na zginanie rośnie wraz z wysokością użyteczną przekroju, czyli z grubością trzonu",
      obrot: "moment utrzymujący rośnie wraz z ciężarem trzonu",
    },
  },
  "Grubość stopy": {
    what: "Płyta fundamentowa to pozioma płyta pod całą ścianą: palec, trzon i pięta razem. Jej grubość to parametr xx.",
    why: {
      obrot: "moment utrzymujący rośnie wraz z ciężarem płyty",
      przesuw: "tarcie pod podstawą rośnie wraz z ciężarem",
      nosnosc: "ten sam ciężar zwiększa też naprężenie w gruncie, więc efekt jest odwrotny niż dla obrotu i przesuwu",
      statecznosc: "zmienia się ciężar ściany, ale ten wpływ jest słabszy",
    },
  },
  "Odsadzka pionowa (ząb)": {
    what: "Ząb to betonowy występ pod spodem płyty, wchodzący w grunt.",
    why: {
      przesuw: "opór rośnie wraz z głębokością zęba: grunt przed nim stawia dodatkowy opór, a powierzchnia ścinania jest dłuższa",
      statecznosc: "ząb zmienia przebieg możliwej powierzchni poślizgu, ale ten wpływ jest słabszy",
    },
  },
  "Zbrojenie trzonu": {
    what: "Zbrojenie to stalowe pręty w trzonie, które przenoszą rozciąganie przy zginaniu.",
    why: {
      trzon: "zmienia tylko nośność przekroju żelbetowego, a nie siły działające na ścianę ani opór gruntu",
    },
  },
  "Głębokość posadowienia": {
    what: "Głębokość posadowienia to zagłębienie podstawy płyty pod terenem przed ścianą.",
    why: {
      statecznosc: "im głębiej leży podstawa, tym głębsza jest powierzchnia poślizgu i tym większy odpór gruntu przed ścianą",
      przesuw: "odpór gruntu przed ścianą rośnie wraz z głębokością posadowienia",
      nosnosc: "nośność podłoża rośnie wraz z nadkładem gruntu przed ścianą",
    },
  },
  "Drenaż (niższe ZWG)": {
    what: "Drenaż odprowadza wodę zza ściany i obniża zwierciadło wody gruntowej (ZWG).",
    why: {
      obrot: "im niżej leży zwierciadło wody, tym mniejsze parcie hydrostatyczne, które działa w całości poziomo",
      przesuw: "to samo poziome parcie wody zmniejsza opór poślizgu",
      nosnosc: "mniejsze obciążenie poziome daje mniejszy mimośród siły",
      trzon: "mniejsze parcie daje mniejsze momenty w trzonie",
      statecznosc: "mniej wody w zasypce poprawia warunki gruntowe",
    },
  },
}

export function hasElementInfo(element: string) {
  return element in DOCS
}

const strength = (e: number) => Math.abs(e) > 1 ? " mocno" : ""

/** Dymek dla jednego kroku: opis elementu i dynamiczny skutek dla każdego warunku w bieżącym raporcie. */
export function ElementInfo({ move, goals }: { move: Move; goals: ConditionGoal[] }): ReactNode {
  const doc = DOCS[move.element]
  if (!doc) return null
  const rows = CONDITION_KEYS.filter(k => move.effect[k] !== 0 && doc.why[k])
  return (
    <>
      <b>{move.element}:</b> {doc.what}
      {move.current && <><br /><b>W tym raporcie:</b> {move.current.label} {fmt(move.current.value, 2)} {move.current.unit}.</>}
      {rows.length > 0 && <>
        <br /><b>Co zmieni ten krok ({move.title.toLowerCase()}):</b>
        {rows.map(k => {
          const e = move.effect[k], g = goals.find(x => x.key === k)
          const verdict = move.helps.includes(k) ? " — zbliża do celu" : move.hurts.includes(k) ? " — oddala od celu" : ""
          return <span key={k} className="block">
            • {CONDITIONS[k].short}{g ? ` (${fmt(g.u)}%)` : ""}: wykorzystanie {e > 0 ? "wzrośnie" : "zmaleje"}{strength(e)}{verdict}. Powód: {doc.why[k]}.
          </span>
        })}
      </>}
      <br /><i>Pokazuje kierunek zmiany, nie jej wielkość. O wyniku decyduje przeliczenie w GEO5.</i>
    </>
  )
}
