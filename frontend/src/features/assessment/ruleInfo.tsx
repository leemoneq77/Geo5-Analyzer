import type { ReactNode } from "react"
import { fmt, type ConditionRow, type RuleResult } from "@/domain/assessment/analysis"
import { TARGET_MIN } from "@/domain/assessment/conditions"
import type { ConditionKey } from "@/domain/types"

/** Objaśnienia reguł R1–R10 do dymków ⓘ: co oznaczają, jakie mają skutki i co z nimi zrobić. */
const rule = (what: ReactNode, effect: ReactNode, todo: ReactNode) => (
  <>
    <b>Co to znaczy:</b> {what}
    <br /><b>Skutki:</b> {effect}
    <br /><b>Co zrobić:</b> {todo}
  </>
)

export const RULE_INFO: Record<string, ReactNode> = {
  R1: rule(
    "Wykorzystanie powyżej 100% oznacza, że obliczone obciążenie jest większe niż nośność w tym sprawdzeniu.",
    "Według GEO5 warunek nie jest spełniony, więc projekt w tym miejscu nie spełnia wymagań.",
    "Najpierw popraw ten warunek. Dopiero potem szukaj oszczędności. Wskazówki są w kroku „Plan optymalizacji”.",
  ),
  R2: rule(
    "Wykorzystanie 95–100%: warunek jest spełniony, ale zostaje mniej niż 5 p.p. zapasu.",
    "Niewielka zmiana danych (grunt, woda, obciążenie) albo wymiarów może przekroczyć 100%. Program wstrzymuje podpowiedzi zmniejszania wymiarów, które pogorszyłyby ten warunek.",
    "Zostaw ten warunek w spokoju i szukaj oszczędności w warunkach z większym zapasem.",
  ),
  R3: rule(
    "Silne przewymiarowanie: wykorzystanie poniżej 60%, czyli ponad 40 p.p. nośności nie jest używane.",
    "Konstrukcja jest tu mocniejsza, niż trzeba, więc zwykle zużywa więcej betonu lub stali, niż potrzeba. To nie jest błąd ani zagrożenie, tylko zbędny koszt materiału.",
    "Rozważ zmniejszenie elementu, który wpływa na ten warunek. Najpierw sprawdź, czy zmiana nie pogorszy warunku blisko 95% (zob. „Plan optymalizacji”).",
  ),
  R4: rule(
    "Umiarkowane przewymiarowanie: wykorzystanie 60–75%. Zapas jest, ale mniejszy niż przy R3.",
    "Optymalizacja jest możliwa, ale zysk jest mniejszy. O tym, czy warto zmieniać wymiary, decydują też pozostałe sprawdzenia.",
    "Zmieniaj tylko wtedy, gdy zmiana nie pogarsza innych warunków. Cel to zakres 75–95%.",
  ),
  R5: rule(
    "Zakres docelowy: wykorzystanie 75–95%.",
    "Warunek jest bezpieczny i nie ma w nim dużego zbędnego zapasu. To poziom, do którego dąży optymalizacja.",
    "Nic nie trzeba zmieniać. Pilnuj tylko, żeby zmiany w innych miejscach nie wypchnęły go poza ten zakres.",
  ),
  R6: rule(
    "Warunek ograniczający: ma najwyższe wykorzystanie spośród pięciu. Przy remisie reguła oznacza wszystkie takie warunki.",
    "To on pierwszy osiągnie 100%, więc decyduje, jak daleko można zmniejszać wymiary.",
    "Każdą zmianę oceniaj przez pryzmat tego warunku: nie może go pogorszyć ponad 100%.",
  ),
  R7: rule(
    "Największa rezerwa: warunek z najniższym wykorzystaniem, czyli z największym zapasem do 100%.",
    "To miejsce, w którym najłatwiej oszczędzić materiał. Zmiana elementu wpływającego na ten warunek może jednak zmienić także pozostałe.",
    "Zacznij szukać oszczędności tutaj, ale po zmianie przelicz wszystkie pięć warunków w GEO5.",
  ),
  R8: rule(
    "Różnica wykorzystań: rozrzut między najwyższym a najniższym wykorzystaniem przekracza 30 p.p.",
    "Projekt jest niezrównoważony: jeden element pracuje blisko granicy, a inny prawie nie jest wykorzystany. To nie jest błąd, ale zwykle da się lepiej rozłożyć materiał.",
    "Zmniejszanie rozrzutu to jeden z celów optymalizacji. Zob. warunek ograniczający (R6) i największą rezerwę (R7).",
  ),
  R9: rule(
    "Wszystkie pięć warunków mieści się w zakresie docelowym 75–95%.",
    "Projekt jest zrównoważony według kryterium zadania.",
    "Dalsza optymalizacja jest opcjonalna.",
  ),
  R10: rule(
    "Potencjał optymalizacyjny: jednocześnie jeden warunek ma wykorzystanie powyżej 90%, a inny poniżej 60%.",
    "Duża rozbieżność wskazuje, że można przesunąć materiał tam, gdzie go brakuje, kosztem miejsca, gdzie jest nadmiar. Zmiana może pogorszyć warunek powyżej 90%.",
    "Szukaj oszczędności przy warunku poniżej 60%, ale zmieniaj tak, aby nie pogorszyć warunku powyżej 90%. Sprawdź to przeliczeniem w GEO5.",
  ),
  A1: rule(
    "Ząb (odsadzka pionowa) to betonowy występ pod spodem stopy ściany, który wchodzi w grunt. Reguła uruchamia się, gdy przesuw ogranicza projekt i ma co najmniej 95%.",
    "Grunt przed zębem stawia opór przy próbie poślizgu ściany, więc ząb może zwiększyć obliczeniowy opór przeciw przesuwowi. Efekt zależy od ustawień i parametrów gruntu w GEO5. Zmiana wpływa też na obrót i nośność podłoża.",
    "Przelicz w kopii wariant z zębem. Sprawdź przesuw, obrót, nośność podłoża i pozostałe sprawdzenia.",
  ),
  A2: rule(
    "Szersza stopa. Reguła uruchamia się, gdy nośność podłoża ogranicza projekt i ma co najmniej 95%.",
    "Szersza podstawa rozkłada nacisk na większą powierzchnię gruntu, więc może zmniejszyć wykorzystanie nośności podłoża. Efekt zależy też od tego, jak zmieni się mimośród. Wymaga miejsca przed ścianą, dlatego program prosi o jego potwierdzenie.",
    "Przelicz w kopii szerszą stopę, np. dłuższą przednią odsadzkę. Sprawdź nośność podłoża, mimośród, przesuw i obrót.",
  ),
  A3: rule(
    "Grubszy trzon. Reguła uruchamia się, gdy trzon ma co najmniej 95%, a o wyniku decyduje zginanie.",
    "Większa grubość zwiększa wysokość użyteczną przekroju, a z nią nośność na zginanie. Rośnie jednak ilość betonu i ciężar ściany. Gdy decyduje ścinanie, a nie zginanie, reguła się nie uruchamia.",
    "Przelicz w kopii większą grubość trzonu u góry. Sprawdź zginanie, ścinanie, dobór zbrojenia i wszystkie pięć warunków.",
  ),
  A4: rule(
    "Lżejsza zasypka. Reguła uruchamia się, gdy stateczność ogólna ogranicza projekt i ma co najmniej 95%.",
    "Lżejszy grunt za ścianą mniej obciąża zbocze i zmniejsza siły napędzające poślizg. Mniejszy ciężar zasypki zmniejsza jednak dociążenie ściany, co może pogorszyć przesuw i obrót. Wymaga materiału o potwierdzonych parametrach, dlatego program o niego pyta.",
    "Przelicz w kopii wariant z lżejszą zasypką. Sprawdź stateczność ogólną, przesuw, obrót i pozostałe warunki.",
  ),
  A5: rule(
    "Cieńszy trzon. Reguła uruchamia się, gdy trzon ma poniżej 60%, a żaden warunek nie przekracza 90%.",
    "Cieńszy trzon oznacza mniej betonu, ale zmniejsza zapas nośności przekroju i ciężar ściany, co może wpłynąć na przesuw i obrót. Trzeba też zachować otulinę i rozmieszczenie zbrojenia.",
    "Przelicz w kopii cieńszy trzon jako próbę oszczędności. Sprawdź zginanie, ścinanie, zbrojenie, obrót i przesuw.",
  ),
}

/** Warunek, na którym opiera się reguła doboru zmian. */
const A_CONDITION: Record<string, ConditionKey> = { A1: "przesuw", A2: "nosnosc", A3: "trzon", A4: "statecznosc", A5: "trzon" }

const lines = (rows: ConditionRow[], text: (r: ConditionRow) => string) =>
  rows.map(r => <span key={r.key} className="block">• {r.name} {fmt(r.u)}%: {text(r)}</span>)

/**
 * Dopisek zależny od wczytanego raportu. `specific` to liczby, których nie ma na karcie reguły
 * (np. o ile p.p. przekroczono 100%); `general` to pełne podsumowanie „zadziałała / nie zadziałała”
 * dla stron, które pokazują reguły niezależnie od tego, czy się uruchomiły.
 */
export function ruleNote(rule: RuleResult | undefined, rows: ConditionRow[]): { specific: ReactNode | null; general: ReactNode | null } {
  if (!rule) return { specific: null, general: null }
  const band = (b: ConditionRow["band"]) => rows.filter(r => r.band === b)
  let specific: ReactNode | null = null
  const a = A_CONDITION[rule.id] && rows.find(r => r.key === A_CONDITION[rule.id])
  if (rule.active) {
    if (rule.id === "R1") specific = lines(band("fail"), r => `przekroczenie o ${fmt(r.u - 100)} p.p.`)
    else if (rule.id === "R2") specific = lines(band("near"), r => `zapas do 100%: ${fmt(100 - r.u)} p.p.`)
    else if (rule.id === "R3") specific = lines(band("strong"), r => `nieużywane ${fmt(100 - r.u)} p.p. nośności, do zakresu docelowego brakuje ${fmt(TARGET_MIN - r.u)} p.p.`)
    else if (rule.id === "R4") specific = lines(band("moderate"), r => `do zakresu docelowego brakuje ${fmt(TARGET_MIN - r.u)} p.p.`)
  }
  if (a) specific = <span className="block">• {a.name} {fmt(a.u)}%</span>
  const general = rule.active
    ? <>Zadziałała{rule.detail ? <>: {rule.detail}</> : null}.{specific && <><br />{specific}</>}</>
    : <>Nie zadziałała (warunek: {rule.condition}).{specific && <><br />{specific}</>}</>
  return { specific, general }
}

/** Opis reguły z opcjonalnym dopiskiem „W tym raporcie”. */
export const withNote = (base: ReactNode, note: ReactNode | null) => note ? <>{base}<br /><br /><b>W tym raporcie:</b><br />{note}</> : base
