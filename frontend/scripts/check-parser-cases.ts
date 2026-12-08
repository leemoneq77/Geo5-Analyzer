import assert from "node:assert/strict"
import { deriveGeometry, parseReport, type Line } from "../src/domain/report/parser"
import { dimensioningAdvice } from "../src/domain/optimization/dimensioningAdvice"
import { analyze, optimizationPlan } from "../src/domain/assessment/analysis"
import { compareScope } from "../src/domain/comparison/caseComparison"
import type { ConditionKey } from "../src/domain/types"

// Minimalne wycinki testowe reprezentują wyłącznie sprawdzany fragment PDF.
const line = (text: string, page = 1): Line => ({ page, text })
const lines = (...words: string[]) => words.map(t => line(t))
const read = (data: Line[]) => parseReport(data, "próba.pdf", Math.max(1, ...data.map(l => l.page)))
const close = (x: number | null, expected: number) => assert.ok(x != null && Math.abs(x - expected) < 1e-8, `${x} ≠ ${expected}`)
function slip(a: string, r: string, reverse = false) {
  const quantities = [line("Hres = " + r, 3), line("Hact = " + a, 4)]
  return [line("Sprawdzenie na przesuw"), ...(reverse ? quantities.reverse() : quantities), line("Przesuw - ściana SPEŁNIA WYMAGANIA")]
}
const forces = (n: number) => line("Wyznaczone siły oddziałujące na konstrukcję - kombinacja " + n)
const two = [line("Analiza Nr 1"), forces(1), ...slip("83,79 kN/m", "109,04 kN/m"), forces(2), ...slip("71,47 kN/m", "76,44 kN/m")]

const tests: Array<[string, () => void]> = [
  ["Nazwy pasów z nagłówków Nr Nazwa i Liczba Nazwa odpowiadają numerom obciążeń", () => {
    for (const header of ["Nr Nazwa", "Liczba Nazwa"]) {
      const run = read(lines("Zdefiniowane obciążenie powierzchniowe",
        "1 Tak stałe 10,00 0,00 5,00", "2 Tak zmienne 12,00 2,00 3,00",
        header, "2 Parking", "1 obciazenie 1", "Odpór na licu konstrukcji"))
      assert.deepEqual(run.surcharges.map(load => load.name), ["obciazenie 1", "Parking"])
    }
  }],
  ["Powtórzony opis zachowuje oba źródła i wstrzymuje poradę tylko dla tej pary", () => {
    const repeated = [line("Analiza Nr 1"), forces(2), line("Sprawdzenie na przesuw"),
      line("Hres = 100 kN/m",11), line("Hact = 105 kN/m",11), line("Przesuw - ściana NIE SPEŁNIA WYMAGANIA",11)]
    const run = read([...two.map(l => line(l.text,4)), ...repeated, ...lines("Analiza Nr 2", "Sprawdzenie na obrót", "Mres = 100 kNm/m", "Movr = 125 kNm/m")])
    const c = run.conditions.przesuw
    assert.equal(c.utilization, null)
    assert.deepEqual(c.cases.filter(item => item.ambiguous).map(item => item.source?.page), [4,11])
    assert.equal(c.cases[0].ambiguous, undefined)
    assert.ok(!analyze(run).failedKeys.includes("przesuw"))
    assert.deepEqual(optimizationPlan(run).steps.map(step => step.key), ["obrot"])
    const scope = compareScope(read(two),run).find(item => item.key === "przesuw")!
    assert.equal(scope.common.length,1)
    assert.match(scope.notes.join(" "), /str\. 4.*str\. 11/)
  }],
  ["PDF dwóch modułów nie przekazuje wyników obcej ściany", () => {
    const wall = line("[GEO5 - Cantilever Wall | version 5.2021]",1)
    const mse = line("[GEO5 - MSE Wall | version 5.2021]",5)
    const mixed = read([wall, ...two, mse, ...two])
    assert.equal(mixed.conditions.przesuw.cases.length, 0)
    assert.match(mixed.issues[0].message, /Cantilever Wall.*str\. 1.*MSE Wall.*str\. 5/)
    const slope = line("[GEO5 - Slope Stability | version 5.2021]",5)
    assert.equal(read([wall,...two,slope]).conditions.przesuw.cases.length,2)
  }],
  ["Starszy raport GEO5 rozpoznaje łacińskie s tylko w podpisanym wierszu naprężenia", () => {
    const start = line("Nośność gruntu", 4)
    const limit = line("Rd = 180,00 kPa", 5)
    const stress = line("Max. naprężenie w poziomie posadowienia s = 106,53 kPa", 5)
    const result = read([start, stress, limit]).conditions.nosnosc
    close(result.utilization, 106.53 / 180 * 100)
    assert.deepEqual(result.cases[0].actingSource, stress)
    assert.equal(read([start, line("s = 106,53 kPa", 5), limit]).conditions.nosnosc.utilization, null)
    const damaged = read([start, line("Max. naprężenie w poziomie posadowienia s = ? kPa", 6), limit]).conditions.nosnosc
    assert.equal(damaged.utilization, null)
    assert.equal(damaged.incompleteCases?.[0].source.page, 6)
    assert.match(damaged.incompleteCases![0].missing.join(" "), /rozpoznano wiersz naprężenia/)
  }],
  ["Starszy układ wymiarowania rozdziela trzon i odsadzki", () => {
    const stem = [...lines("Wymiarowanie Nr 1", "Sprawdzenie trzonu ściany", "Zbrojenie i wymiary przekroju",
      "Liczba prętów = 14", "Średnica pręta = 20,0 mm", "Otulina zbrojenia = 30 mm"),
      line("MRd = 200 kNm > 50 kNm = MEd", 6), line("VRd = 268,85 kN > 148,80 kN = VEd", 6)]
    const run = read([...stem, line("Przekrój SPEŁNIA wymagania.", 6),
      ...lines("Analiza przedniej odsadzki ściany", "Zbrojenie i wymiary przekroju", "MRd = 100 kNm < 200 kNm = MEd",
        "Przekrój NIE SPEŁNIA wymagań.", "Analiza tylnej odsadzki ściany", "Zbrojenie i wymiary przekroju",
        "MRd = 100 kNm > 80 kNm = MEd", "Przekrój SPEŁNIA wymagania.")])
    close(run.conditions.trzon.utilization, 148.8 / 268.85 * 100)
    assert.equal(run.conditions.trzon.cases.length, 2)
    assert.equal(run.conditions.trzon.source?.page, 6)
    assert.match(run.stem!.reinforcement, /14.*20,0.*30/)
    assert.ok(run.failedDimensioningRows?.some(row => /przedniej odsadzki/.test(row.row)))
    assert.equal(read(stem.slice(0, -1)).conditions.trzon.utilization, null)
  }],
  ["Brak Z w tabeli warstw zachowuje stronę PDF i nie tworzy odcinka przez lukę", () => {
    const row = (cells: Array<[number, string]>): Line => ({
      text: cells.map(c => c[1]).join(" "), page: 3,
      items: cells.map(([x,str]) => ({ x, str, y: 0, w: 4, h: 8 })),
    })
    const r = read([line("Liczba Lokalizacja warstwy",3), row([[60,"x"],[100,"z"],[140,"x"],[180,"z"]]),
      row([[10,"1"],[60,"0"],[140,"8"],[180,"4"]]), row([[10,"2"],[60,"0"],[100,"0"],[140,"1"],[180,"0"]])])
    const [table] = r.layerTables!
    assert.deepEqual(table.layers[0],{number:1,page:3,points:[],incomplete:true})
    assert.deepEqual(table.layers[1].points,[[0,0],[1,0]])
  }],
  ["pełna precyzja i obie strony źródłowe", () => {
    const c = read(two).conditions.przesuw
    close(c.utilization, 71.47 / 76.44 * 100)
    assert.equal(c.cases.length, 2)
    const best = c.cases.find(k => k.id === c.decisiveId)!
    assert.equal(best.actingSource?.page, 4); assert.equal(best.resistingSource?.page, 3)
  }],
  ["jednakowe etykiety w oddzielnych analizach mają własne identyfikatory", () => {
    const c = read([...two,...two]).conditions.przesuw
    assert.equal(c.cases[0].scopeId,c.cases[1].scopeId)
    assert.notEqual(c.cases[0].scopeId,c.cases[2].scopeId)
  }],
  ["niedokończona druga kombinacja nie obniża maksimum", () => {
    const c = read(two.filter(l => !l.text.includes("71,47"))).conditions.przesuw
    assert.equal(c.utilization, null); assert.equal(c.cases.length, 1)
    assert.match(c.incompleteCases![0].label, /Kombinacja 2/)
    assert.ok(c.incompleteCases![0].missing.includes("Hact"))
  }],
  ["zniknięcie całego sprawdzenia w wykrytej kombinacji", () => {
    const c = read([...two, forces(3)]).conditions.przesuw
    assert.equal(c.utilization, null)
    assert.match(c.incompleteCases![0].label, /Kombinacja 3/)
  }],
  ["przecinek, grupy tysięcy, NFC i dowolna kolejność składników", () => {
    const c = read(slip("1\u202f071,47 kN/m", "1 176,44 kN/m", true).map(l => ({ ...l, text: l.text.normalize("NFD") }))).conditions.przesuw
    close(c.utilization, 1071.47 / 1176.44 * 100)
  }],
  ["jednostki równoważne i niezgodne wymiary", () => {
    close(read(slip("71 470 N/m", "76,44 kN/m")).conditions.przesuw.utilization, 71.47 / 76.44 * 100)
    assert.equal(read(slip("71,47 kPa", "76,44 kN/m")).conditions.przesuw.utilization, null)
  }],
  ["100,04% i zerowy mianownik", () => {
    close(read(slip("100,04 kN/m", "100 kN/m")).conditions.przesuw.utilization, 100.04)
    assert.equal(read(slip("70 kN/m", "0 kN/m")).conditions.przesuw.utilization, null)
  }],
  ["sprzeczne składniki w tym samym przypadku", () => {
    assert.equal(read(lines("Sprawdzenie na przesuw", "Hres = 100 kN/m", "Hact = 60 kN/m", "Hact = 95 kN/m")).conditions.przesuw.utilization, null)
  }],
  ["nacisk i nośność z różnych analiz", () => {
    const c = read(lines("Analiza Nr 2","Nośność gruntu","Max. naprężenie w poziomie posadowienia σ = 250 kPa", "Analiza Nr 3","Nośność gruntu","Nośność obliczeniowa podłoża gruntowego Rd = 100 kPa")).conditions.nosnosc
    assert.equal(c.utilization, null); assert.equal(c.cases.length, 0); assert.equal(c.incompleteCases!.length, 2)
  }],
  ["osobny werdykt mimośrodu", () => {
    const c = read(lines("Nośność gruntu","Sprawdzenie mimośrodu","Max. mimośród siły normalnej e = 0,420","Maksymalny dozwolony mimośród ealw = 0,333","Mimośród siły normalnej NIE SPEŁNIA WYMAGANIA","Max. naprężenie w poziomie posadowienia σ = 150 kPa","Rd = 0,175 MPa","Nośność gruntu SPEŁNIA WYMAGANIA")).conditions.nosnosc
    close(c.utilization, 150 / 175 * 100); assert.equal(c.geo5Verdict, false)
    assert.ok(c.extraChecks!.some(x => !x.satisfied))
  }],
  ["procent z raportu bez ilorazu", () => {
    close(read(lines("Nośność gruntu", "Wykorzystanie : 89,1 %")).conditions.nosnosc.utilization, 89.1)
  }],
  ...([["120", "50"], ["50", "120"], ["50", "50"]] as const).map(([a,b]): [string, () => void] => [
    `dwa procenty dla jednego przypadku: ${a}%, ${b}%`, () => {
      const examples: Array<[ConditionKey, string[]]> = [
        ["obrot", ["Analiza Nr 1", "Sprawdzenie na obrót"]],
        ["przesuw", ["Analiza Nr 1", "Sprawdzenie na przesuw"]],
        ["nosnosc", ["Nośność gruntu"]],
        ["statecznosc", ["Analiza stateczności zbocza", "Obliczenie 1", "Analiza stateczności zbocza (Bishop)", "Kombinacja 2"]],
      ]
      for (const [key, section] of examples) {
        const r = read([...lines(...section), line("Wykorzystanie : "+a+" %",3),line("Wykorzystanie : "+b+" %",4)])
        const c = r.conditions[key]
        if (a === b) { close(c.utilization, 50); assert.equal(c.cases.length,1); continue }
        assert.equal(c.utilization,null); assert.equal(c.cases.length,0)
        assert.match(c.incompleteCases![0].missing.join(" "),/120%/)
        assert.match(c.incompleteCases![0].missing.join(" "),/50%/)
        assert.ok(r.issues.some(i => i.level === "error" && i.field === key))
      }
    },
  ]),
  ["rozstrzygający przekrój i źródło mechanizmu", () => {
    const hdr = ["Wymiarowanie Nr 1", "Sprawdzenie trzonu - zbrojenie tylne"]
    const r = read([...lines(...hdr,"Sprawdzenie ściany w przekroju roboczym 3,60 m","MRd = 200 kNm > 150 kNm = MEd","VRd = 160 kN > 100 kN = VEd","Sprawdzenie ściany w przekroju roboczym 2,40 m","VRd = 150 kN > 90 kN = VEd"),line("MRd = 100 kNm < 120 kNm = MEd",8)])
    close(r.conditions.trzon.utilization,120); assert.equal(r.stem!.section,"2,40 m"); assert.equal(r.conditions.trzon.source!.page,8)
  }],
  ["przednie zbrojenie niewymagane wprost w PDF", () => {
    const hdr = lines("Wymiarowanie Nr 1", "Sprawdzenie trzonu - zbrojenie przednie")
    const rear = lines("Sprawdzenie trzonu - zbrojenie tylne", "Sprawdzenie ściany w przekroju roboczym 4,60 m",
      "MRd = 100 kNm < 120 kNm = MEd", "VRd = 150 kN > 90 kN = VEd")
    const c = read([...hdr, line("Przednie zbrojenie nie jest wymagane.", 6), ...rear]).conditions.trzon
    assert.equal(c.unrequiredReinforcement?.[0].source.page, 6)
    close(c.utilization, 120); assert.equal(c.incompleteCases, undefined)
    const wrongSide = read([...hdr, line("Tylne zbrojenie nie jest wymagane.", 6), ...rear]).conditions.trzon
    assert.equal(wrongSide.unrequiredReinforcement, undefined); assert.ok(wrongSide.incompleteCases?.length)
  }],
  ["werdykt przekroju nie dotyczy osobno zginania i ścinania", () => {
    const c = read(lines("Wymiarowanie Nr 2","Sprawdzenie trzonu","Sprawdzenie ściany w przekroju roboczym 2,4 m","MRd = 100 kNm < 120 kNm = MEd","VRd = 150 kN > 90 kN = VEd","Przekrój NIE SPEŁNIA WYMAGANIA")).conditions.trzon
    close(c.utilization, 120); assert.equal(c.geo5Verdict,false)
    assert.ok(c.cases.every(k => k.satisfied == null)); assert.equal(c.incompleteCases,undefined)
  }],
  ["sprzeczny werdykt przekroju ma własną stronę", () => {
    const c = read([...lines("Wymiarowanie Nr 2","Sprawdzenie trzonu","Sprawdzenie ściany w przekroju roboczym 2,4 m","MRd = 200 kNm > 120 kNm = MEd","VRd = 150 kN > 90 kN = VEd"), line("Przekrój NIE SPEŁNIA WYMAGANIA", 7)]).conditions.trzon
    assert.equal(c.utilization,null); assert.equal(c.incompleteCases![0].source.page,7)
  }],
  ["źródła momentów stateczności zachowane niezależnie od miejsca U", () => {
    const c = read([...lines("Analiza stateczności zbocza","Obliczenie 1","Analiza stateczności zbocza (Bishop)","Kombinacja 2"),line("Ma = 999 kNm/m", 4),line("Wykorzystanie : 66 %", 5),line("Mp = 1500 kNm/m", 6)]).conditions.statecznosc
    const k = c.cases[0]; assert.equal(k.actingSource?.page,4); assert.equal(k.resistingSource?.page,6)
    assert.equal(k.acting,999); assert.equal(k.resisting,1500); assert.equal(k.source?.page,5)
  }],
  ["kierunek, strona i źródło niespełnionego przekroju w danym wymiarowaniu", () => {
    const failed = "Przekrój NIE SPEŁNIA wymagań."
    const report = read([
      ...lines("Wymiarowanie Nr 1", "Sprawdzenie trzonu - pionowe zbrojenie tylne", "Przekrój SPEŁNIA wymagania.",
        "Sprawdzenie trzonu - poziome zbrojenie tylne"), line(failed, 7),
      ...lines("Sprawdzenie odsadzki tylnej - zbrojenie dolne"), line(failed, 8),
      ...lines("Sprawdzenie odsadzki tylnej - zbrojenie górne"), line(failed, 9),
      ...lines("Sprawdzenie żebra", "Sprawdzenie ściany w przekroju roboczym 4,60 m", "MRd = 100 kNm < 120 kNm = MEd"),
      line(failed, 10), line(failed, 10),
      ...lines("Wymiarowanie Nr 2", "Sprawdzenie żebra"), line(failed, 12),
      ...lines("Sprawdzenie płyty odciążającej"), line(failed,13),
    ])
    assert.deepEqual(report.failedDimensioningRows?.map(({scope,row,source}) => [scope,row,source.page]), [
      ["Wymiarowanie 1","Sprawdzenie trzonu - poziome zbrojenie tylne",7],
      ["Wymiarowanie 1","Sprawdzenie odsadzki tylnej - zbrojenie dolne",8],
      ["Wymiarowanie 1","Sprawdzenie odsadzki tylnej - zbrojenie górne",9],
      ["Wymiarowanie 1","Sprawdzenie żebra",10], ["Wymiarowanie 2","Sprawdzenie żebra",12],
      ["Wymiarowanie 2","Sprawdzenie płyty odciążającej",13],
    ])
    assert.equal(report.conditions.trzon.cases.length, 0)
  }],
  ["odrębne przyczyny i parametry w modelu z żebrem, także między stronami", () => {
    const data = read([
      ...lines("Wymiarowanie Nr 1", "Sprawdzenie trzonu - poziome zbrojenie tylne",
        "Zdefiniowana powierzchnia zbrojenia = 1570,8 mm2", "Wymagany przekrój zbrojenia = 2522,7 mm2"),
      line("Graniczna siła tnąca VRd = 597,68 kN > 462,05 kN = VEd", 9),
      line("Stopień zbrojenia ρ = 0,09 % < 0,13 % = ρmin", 9), line("Przekrój NIE SPEŁNIA wymagań; dodaj zbrojenie.",9),
      ...lines("Sprawdzenie żebra","Moment niszczący MRd = 1894,49 kNm > 1552,77 kNm = MEd"),
      line("VRd = 200,63 kN < 968,70 kN = VEd",11), line("Przekrój NIE SPEŁNIA wymagań; dodaj zbrojenie na ścinanie.",11),
    ])
    const [stem, rib] = data.failedDimensioningRows!.map(dimensioningAdvice)
    assert.equal(stem.length,1); assert.equal(stem[0].source.page,9); assert.match(stem[0].reason,/0,09%.*0,13%.*1570,8.*2522,7/)
    assert.doesNotMatch(stem[0].action,/geometrię|grubość/)
    assert.equal(stem[0].path, "Tryby → Wymiarowanie → Miejsce wymiarowania → Sprawdzenie trzonu - poziome zbrojenie tylne → Dane do wymiarowania → Liczba prętów / Średnica pręta")
    assert.match(stem[0].action,/„Liczba prętów”.*„Średnica pręta”/)
    assert.deepEqual(stem[0].sources.map(ref=>ref.page),[9,1])
    assert.equal(rib.length,1); assert.equal(rib[0].source.page,11); assert.match(rib[0].reason,/968,70.*200,63/); assert.match(rib[0].help!.text!,/strzemion/)
  }],
  ["liczba i średnica prętów oraz szerokość dotyczą tylko bieżącego przekroju", () => {
    const r = read([
      ...lines("Wymiarowanie Nr 1","Sprawdzenie trzonu - poziome zbrojenie tylne"),
      line("5 profil 20,0 mm, otulina 30,0 mm", 8), line("Szerokość przekroju = 4,60 m", 8),
      line("Stopień zbrojenia ρ = 0,09 % < 0,13 % = ρmin", 9), line("Przekrój NIE SPEŁNIA wymagań; dodaj zbrojenie.", 9),
      ...lines("Sprawdzenie odsadzki przedniej - zbrojenie dolne","Przekrój NIE SPEŁNIA wymagań."),
      ...lines("Sprawdzenie odsadzki tylnej - zbrojenie górne","Przekrój SPEŁNIA wymagania."),
      ...lines("Sprawdzenie żebra","Sprawdzenie ściany w przekroju roboczym 4,60 m"),
      line("5 profil 20,0 mm, otulina 30,0 mm", 11), line("Szerokość przekroju = 0,30 m", 11),
      line("Zdefiniowana powierzchnia zbrojenia = 1570,8 mm2", 11), line("Wymagany przekrój zbrojenia = 1280,2 mm2", 11),
      line("MRd = 1894,49 kNm > 1552,77 kNm = MEd",11), line("VRd = 200,63 kN < 968,70 kN = VEd",11),
      line("Przekrój NIE SPEŁNIA wymagań; dodaj zbrojenie na ścinanie.",11),
    ])
    const [stem, toe, rib] = r.failedDimensioningRows!.map(row => dimensioningAdvice(row)[0])
    assert.match(stem.setup!.text, /5 × Ø20 mm.*4,60 m/); assert.equal(stem.setup!.sources[0].page,8)
    assert.equal(stem.source.page,9); assert.equal(toe.setup,undefined); assert.equal(toe.unresolved,true)
    assert.match(rib.setup!.text,/Pręty podłużne żebra.*5 × Ø20 mm.*0,30 m/)
    assert.match(rib.reason,/968,70.*200,63.*Zginanie żebra spełnia.*1570,8.*1280,2/)
    assert.equal(rib.path, "Tryby → Geometria → Żebra → b")
    assert.match(rib.action,/zwiększ grubość b istniejącego żebra/)
    assert.doesNotMatch(rib.action,/strzemion|FIN EC/)
    assert.match(rib.reason,/4,60 m.*968,70.*200,63/)
    assert.match(rib.help!.text!,/pręty podłużne.*FIN EC.*średnicę i rozstaw strzemion/)
    assert.match(rib.help!.url,/data-export-to-fin-ec-programs/)
    assert.equal(stem.help,undefined)
    assert.deepEqual(r.dimensioningVerdicts?.map(v=>v.satisfied),[false,false,true,false])
    assert.equal(r.dimensioningVerdicts?.at(-1)?.location,"4,60 m")
  }],
  ["opis żeber wymaga własnego bloku geometrii i zachowuje źródła", () => {
    const r = read([line("Żebra", 2), line("Rodzaj : żebra z tyłu", 3), line("Rozstaw l = 5,00 m", 3)])
    assert.deepEqual(r.ribs,{ type:"żebra z tyłu", source:line("Rodzaj : żebra z tyłu",3), spacing:{value:5, source:line("Rozstaw l = 5,00 m",3)} })
    assert.equal(read(lines("Sprawdzenie żebra","Rodzaj : żebra z tyłu","Rozstaw l = 5,00 m")).ribs,undefined)
    assert.equal(read(lines("Żebra","Rodzaj : żebra z tyłu","Rozstaw l = 5,00 mm")).ribs?.spacing,undefined)
    assert.equal(read(lines("Żebra","Rodzaj : żebra z tyłu","Rozstaw l = 5 m","Żebra","Rodzaj : żebra z przodu","Rozstaw l = 5 m")).ribs,undefined)
  }],
  ["przekroczenie momentu i drukowana potrzeba strzemion w tym samym przekroju", () => {
    const data = read(lines("Wymiarowanie Nr 1","Sprawdzenie trzonu - zbrojenie tylne",
      "Sprawdzenie ściany w przekroju roboczym 4,60 m", "MRd = 229,19 kNm < 292,97 kNm = MEd",
      "Przekrój należy zazbroić strzemionami pionowymi o przekroju min. 519,0 mm2/m lub ekwiwalentnym",
      "Przekrój NIE SPEŁNIA wymagań; dodaj zbrojenie."))
    const advice = dimensioningAdvice(data.failedDimensioningRows![0])
    assert.equal(advice.length,2); assert.match(advice[0].reason,/4,60 m.*292,97.*229,19/); assert.match(advice[1].reason,/519,0 mm²\/m/)
    assert.match(advice[0].action,/Geometria ściany → k.*stałej grubości.*Trzon/)
  }],
  ["nie przenoś przyczyn z innego przekroju ani z błędną jednostką", () => {
    const data = read(lines("Wymiarowanie Nr 1","Sprawdzenie odsadzki tylnej - zbrojenie górne",
      "Sprawdzenie ściany w przekroju roboczym 1,40 m","VRd = 100,00 kN < 120,00 kN = VEd",
      "Przekrój NIE SPEŁNIA wymagań; zwiększ wymiary przekroju.",
      "Sprawdzenie ściany w przekroju roboczym 2,50 m","MRd = 100,00 kN < 120,00 kN = MEd",
      "Przekrój NIE SPEŁNIA wymagań."))
    const advice = dimensioningAdvice(data.failedDimensioningRows![0])
    assert.equal(advice.length,2); assert.match(advice[0].action,/grubość płyty/); assert.match(advice[1].reason,/2,50 m.*nie rozpoznała/)
    assert.match(dimensioningAdvice({row:"Sprawdzenie trzonu",scope:"",source:line("Przekrój NIE SPEŁNIA wymagań.")})[0].action,/Szczegółowo/)
  }],
  ["odsadzka nie jest trzonem", () => {
    const c = read(lines("Wymiarowanie Nr 1","Sprawdzenie odsadzki","Sprawdzenie ściany w przekroju roboczym 2,40 m","MRd = 100 kNm < 120 kNm = MEd")).conditions.trzon
    assert.equal(c.utilization,null); assert.equal(c.cases.length,0)
  }],
  ["brak ścinania przy znanym przekroczeniu zginania", () => {
    const c = read(lines("Wymiarowanie Nr 1","Sprawdzenie trzonu","Sprawdzenie ściany w przekroju roboczym 2,40 m","MRd = 100 kNm < 120 kNm = MEd")).conditions.trzon
    assert.equal(c.utilization,null); assert.equal(c.cases[0].utilization,120); assert.match(c.incompleteCases![0].label,/ścinanie/)
  }],
  ["metoda, faza, promień i źródło rozstrzygającego przypadku", () => {
    const r = read(lines("Analiza stateczności zbocza","Wyniki (Faza budowy 1)","Obliczenie 1","Promień : R = 5,98 m","Analiza stateczności zbocza (Bishop)","Kombinacja 2","Wykorzystanie : 69,0 %","Wyniki (Faza budowy 2)","Obliczenie 1","Promień : R = 12,00 m","Analiza stateczności zbocza (Spencer)","Kombinacja 2","Wykorzystanie : 50,0 %"))
    close(r.conditions.statecznosc.utilization,69);assert.equal(r.stability?.method,"Bishop");assert.equal(r.stability?.radius,5.98)
    assert.match(r.conditions.statecznosc.decisive!,/Faza 1/); assert.notEqual(r.conditions.statecznosc.cases[0].id,r.conditions.statecznosc.cases[1].id)
  }],
  ["brak wyniku Bishopa w wykrytej kombinacji", () => {
    const c = read(lines("Analiza stateczności zbocza","Obliczenie 1","Analiza stateczności zbocza (Bishop)","Kombinacja 1","Wykorzystanie : 67,2 %","Kombinacja 2","Stateczność zbocza SPEŁNIA WYMAGANIA")).conditions.statecznosc
    assert.equal(c.utilization,null);assert.equal(c.cases[0].utilization,67.2);assert.match(c.incompleteCases![0].label,/Kombinacja 2/)
  }],
  ["utrzymanie kolumn sił przy numerze w nazwie", () => {
    for (const name of ["Parking 2","Parking P2"]) {
      const r=read([line("Analiza Nr 1"),forces(1),...lines("Nazwa Fhor Miej.Przyłoż. Fvert Miej.Przyłoż. Wsp. Wsp. Wsp.", `${name} 12,11 -1,77 10,04 1,65 1,00 1,00 1,00`)])
      assert.deepEqual(r.forces[0].rows[0],{name,fhor:12.11,zhor:-1.77,fvert:10.04,xvert:1.65})
    }
  }],
  ["obrót i odwrócenie kolejności punktów obrysu", () => {
    const pts: Array<[number,number]> = [[0,0],[0,3.6],[1.7,3.6],[1.7,4],[1.7,4.4],[1.3,4.4],[1.3,4],[-.8,4],[-.8,3.6],[-.4,3.6],[-.4,0]]
    for(const p of [pts, [...pts].reverse(), [...pts.slice(2), ...pts.slice(0,2)]]) {
      const g=deriveGeometry(p,null); assert.equal(g.stemBottom,.4); assert.equal(g.heel,1.7); assert.equal(g.toe,.4); assert.equal(g.area,2.6)
    }
  }],
  ["Ściana L bez przedniej odsadzki zachowuje grubość płyty niezależnie od kolejności punktów", () => {
    const heelEdge: Array<[number, number]> = [[0, 0], [0, 3.65], [2.2, 3.65], [2.2, 4]]
    const frontFace: Array<[number, number]> = [[-.4, 4], [-.4, 0]]
    const toothEdges: Array<[number, number]> = [[2.2, 4.25], [1.7, 4.25], [1.7, 4]]
    for (const withTooth of [false, true]) {
      const points = [...heelEdge, ...(withTooth ? toothEdges : []), ...frontFace]
      for (const order of [points, [...points].reverse()]) {
        for (let first = 0; first < order.length; first++) {
          const contour = [...order.slice(first), ...order.slice(0, first)]
          const g = deriveGeometry(contour, null)
          assert.equal(g.footingThickness, .35)
          assert.equal(g.stemTop, .4)
          assert.equal(g.stemBottom, .4)
          assert.equal(g.toe, 0)
          assert.equal(g.heel, 2.2)
          assert.equal(g.baseWidth, 2.6)
          assert.equal(g.height, 4)
          assert.equal(g.totalDepth, withTooth ? 4.25 : 4)
          assert.deepEqual(g.tooth, withTooth ? { x: 1.7, width: .5, depth: .25 } : null)
        }
      }
    }
  }],
  ["Wymiarowanie MEd i VEd zachowuje osobne przekroje oraz werdykt bez VRd", () => {
    const title = "Sprawdzenie trzonu - pionowe zbrojenie przednie"
    const c = read(lines("Wymiarowanie Nr 1",title,title+" - MEd","Sprawdzenie ściany w przekroju roboczym 10 m",
      "MRd = 100 kNm < 140 kNm = MEd","Przekrój NIE SPEŁNIA wymagań.",title+" - VEd",
      "Sprawdzenie ściany w przekroju roboczym 20 m","odgiętym. VEd = 199,41kN","Przekrój SPEŁNIA wymagania.")).conditions.trzon
    assert.equal(c.incompleteCases,undefined); assert.equal(c.utilization,null); assert.equal(c.geo5Verdict,false)
    assert.equal(c.cases.length,1); close(c.cases[0].utilization,140)
    assert.equal(c.reportedSections?.length,1); assert.equal(c.reportedSections[0].satisfied,true)
    assert.match(c.reportedSections[0].observations[0].text,/199,41/)
  }],
  ["Poziome zbrojenie z werdyktem na kolejnej stronie i bez liczbowego U", () => {
    const c = read([...lines("Wymiarowanie Nr 1","Sprawdzenie trzonu - poziome zbrojenie przednie",
      "Zbrojenie i wymiary przekroju","VEd = 199,41kN"),line("Stopień zbrojenia ρ = 0,04 % < 0,15 % = ρmin",8),
      line("Przekrój NIE SPEŁNIA wymagań.",8)]).conditions.trzon
    assert.equal(c.utilization,null); assert.equal(c.incompleteCases,undefined); assert.equal(c.geo5Verdict,false)
    assert.equal(c.reportedSections?.[0].source.page,8)
  }],
  ["pusty lub obrazkowy PDF wymaga uzupełnienia", () => {
    const r=read([])
    const keys: ConditionKey[]=["przesuw","obrot","nosnosc","trzon","statecznosc"]
    for(const key of keys) assert.ok(r.issues.some(i=>i.level==="error"&&i.field===key))
  }],
]
for(const [name,test] of tests) {
  try { test() } catch(err) { throw new Error(name, { cause:err }) }
}
console.log(`Parser: ${tests.length}/${tests.length} prób zakończonych powodzeniem.`)
