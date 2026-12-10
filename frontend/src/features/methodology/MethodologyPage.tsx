import type { ReactNode } from "react"
import { PageHeader, Section } from "@/components/common/page"
import { PageTabs } from "@/components/common/PageTabs"
import { Sym } from "@/components/common/source"
import { BandPill } from "@/components/common/status"
import { InfoTip } from "@/components/common/visuals"
import { RULE_INFO, ruleNote, withNote } from "@/features/assessment/ruleInfo"
import { InfluenceMatrix } from "@/components/charts/charts"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { analyze, evaluateRules } from "@/domain/assessment/analysis"
import { BANDS, CONDITIONS, type Band } from "@/domain/assessment/conditions"
import { emptyRun } from "@/domain/report/parser"
import { CONDITION_KEYS } from "@/domain/types"
import { useActiveRun, useSubTab } from "@/state/store"

const TOC = [
  ["zasady", "Zasady pracy programu"],
  ["warunki", "Pięć warunków nośności"],
  ["pasma", "Pasma wykorzystania i cel 75–95%"],
  ["reguly", "Reguły oceny R1–R10"],
  ["wlasne", "Reguły doboru zmian A1–A5"],
  ["strategia", "Jak powstaje plan optymalizacji"],
  ["postep", "Jak oceniamy postęp iteracji"],
  ["granice", "Ograniczenia"],
] as const

type TopicId = typeof TOC[number][0]

/** Jeden temat metodyki — widoczny tylko, gdy jest wybrany w liście po lewej. */
function Block({ id, tab, n, title, children }: { id: TopicId; tab: TopicId; n: number; title: string; children: ReactNode }) {
  if (id !== tab) return null
  return <Section title={<span className="flex items-center gap-3"><span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground">{n}</span><span className="text-xl tracking-tight">{title}</span></span>}
    contentClassName="text-[15px] leading-relaxed [&_li]:leading-relaxed">{children}</Section>
}

const rules = evaluateRules(emptyRun("metodyka", "manual"))

export function MethodologyPage() {
  const [tab, setTab] = useSubTab(TOC.map(([id]) => id), "zasady")
  // Dopiski „W tym raporcie” w dymkach reguł: z aktywnego raportu (bez raportu dymki są ogólne).
  const run = useActiveRun()
  const live = run ? { rules: evaluateRules(run), rows: analyze(run).rows } : null
  const tip = (id: string) => RULE_INFO[id] && <InfoTip>{withNote(RULE_INFO[id], live ? ruleNote(live.rules.find(x => x.id === id), live.rows).general : null)}</InfoTip>
  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Wiedza" title="Warunki i metodyka"
        description="Wszystkie zasady, których używa program — od odczytu raportu, przez ocenę pięciu warunków, po plan zmian i ocenę kolejnych iteracji." />

      <PageTabs vertical numbered label="Tematy metodyki" value={tab} onChange={setTab} tabs={TOC.map(([id, label]) => ({ id, label }))}>

      <Block tab={tab} id="zasady" n={1} title="Zasady pracy programu">
        <ol className="list-decimal space-y-4 pl-5">
          <li><b>Liczby tylko z raportu.</b> Program odczytuje wyniki z raportu PDF wygenerowanego w GEO5 (moduł „Ściana kątowa” i „Stateczność zbocza”) albo z wpisu ręcznego. Przy każdej liczbie z PDF podaje numer strony, którą można otworzyć.</li>
          <li><b>Wykorzystanie u</b> to stosunek oddziaływania do oporu (nośności) w procentach. Zapas do granicy to <span className="tabular-nums">100 − u</span> punktów procentowych (p.p.).</li>
          <li><b>Decyduje najgorszy przypadek.</b> Gdy raport zawiera kilka analiz, kombinacji, faz lub przekrojów, o wyniku warunku decyduje przypadek z największym wykorzystaniem.</li>
          <li><b>Braki i sprzeczności są zgłaszane, nie zgadywane.</b> Jeśli liczba przeczy werdyktowi GEO5 („SPEŁNIA / NIE SPEŁNIA”) albo brakuje wartości, program to pokazuje i wstrzymuje wnioski zależne od tej liczby.</li>
          <li><b>Program podpowiada, GEO5 liczy.</b> Każda propozycja zmiany wymaga przeliczenia w GEO5. Wynik nowego raportu jest jedynym potwierdzeniem jej skutku.</li>
        </ol>
      </Block>

      <Block tab={tab} id="warunki" n={2} title="Pięć warunków nośności">
        <div className="grid gap-5 xl:grid-cols-2">
          {CONDITION_KEYS.map((k, i) => {
            const c = CONDITIONS[k]
            return <article key={k} className="space-y-3 rounded-xl border p-6 text-sm">
              <header className="flex flex-wrap items-center gap-2"><span className="font-semibold">{i + 1}. {c.name}</span><Badge variant="outline" className="font-normal">{c.group}</Badge></header>
              <p className="text-muted-foreground">{c.what}</p>
              <p><span className="font-mono"><Sym text={c.formula} /></span> <span className="text-muted-foreground">— {c.formulaText}</span></p>
              <details><summary className="cursor-pointer font-medium">Co wpływa na wynik (pola w GEO5)</summary>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">{c.drivers.map(d => <li key={d}>{d}</li>)}</ul></details>
            </article>
          })}
        </div>
      </Block>

      <Block tab={tab} id="pasma" n={3} title="Pasma wykorzystania i cel 75–95%">
        <p className="mb-6 text-muted-foreground">Cel projektu z wytycznych: każdy warunek w zakresie 75–95%. Poniżej 75% konstrukcja ma niewykorzystany zapas (więcej materiału niż potrzeba), powyżej 95% zapas bezpieczeństwa jest mały, powyżej 100% warunek nie jest spełniony.</p>
        <Table>
          <TableHeader><TableRow><TableHead>Pasmo</TableHead><TableHead>Zakres</TableHead><TableHead>Znaczenie</TableHead><TableHead>Reguła</TableHead></TableRow></TableHeader>
          <TableBody>{(Object.keys(BANDS) as Band[]).map(b => <TableRow key={b}>
            <TableCell><BandPill band={b} /></TableCell><TableCell className="tabular-nums">{BANDS[b].range}</TableCell>
            <TableCell className="whitespace-normal">{BANDS[b].hint}</TableCell><TableCell className="font-mono">{BANDS[b].rule}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </Block>

      <Block tab={tab} id="reguly" n={4} title="Reguły oceny R1–R10">
        <Table>
          <TableHeader><TableRow><TableHead className="w-16">Reguła</TableHead><TableHead>Nazwa</TableHead><TableHead>Kiedy działa</TableHead><TableHead>Co oznacza</TableHead></TableRow></TableHeader>
          <TableBody>{rules.filter(r => r.id.startsWith("R")).map(r => <TableRow key={r.id}>
            <TableCell className="font-mono font-semibold">{r.id}</TableCell><TableCell className="whitespace-normal font-medium"><span className="flex items-center justify-between gap-3"><span>{r.title}</span>{tip(r.id)}</span></TableCell>
            <TableCell className="whitespace-normal">{r.condition}</TableCell><TableCell className="whitespace-normal text-muted-foreground">{r.action}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </Block>

      <Block tab={tab} id="wlasne" n={5} title="Reguły doboru zmian A1–A5">
        <Table>
          <TableHeader><TableRow><TableHead className="w-16">Reguła</TableHead><TableHead>Zmiana</TableHead><TableHead>Kiedy działa</TableHead><TableHead>Uzasadnienie i źródło</TableHead></TableRow></TableHeader>
          <TableBody>{rules.filter(r => r.id.startsWith("A")).map(r => <TableRow key={r.id}>
            <TableCell className="font-mono font-semibold">{r.id}</TableCell><TableCell className="whitespace-normal font-medium"><span className="flex items-center justify-between gap-3"><span>{r.title}</span>{tip(r.id)}</span></TableCell>
            <TableCell className="whitespace-normal">{r.condition}</TableCell>
            <TableCell className="whitespace-normal text-muted-foreground">{r.because && r.because[0].toLocaleUpperCase("pl") + r.because.slice(1)}{r.source && <><br /><span className="text-xs">Źródło: {r.source}</span></>}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </Block>

      <Block tab={tab} id="strategia" n={6} title="Jak powstaje plan optymalizacji">
        <ol className="mb-8 list-decimal space-y-4 pl-5">
          <li><b>Cel dla każdego warunku:</b> napraw (u &gt; 100%), obniż (95–100%), utrzymaj (75–95%), podnieś (u &lt; 75%).</li>
          <li><b>Przekroczenia najpierw.</b> Dla niespełnionego warunku program wskazuje konkretne pole w GEO5 na podstawie przypadku, który decyduje o wyniku.</li>
          <li><b>Kierunek wpływu</b> każdej zmiany (pięta, palec, trzon, płyta, ząb, zbrojenie) pochodzi z macierzy poniżej: + zwiększa zapas warunku (wykorzystanie maleje), − zmniejsza zapas.</li>
          <li><b>Ocena zmiany = korzyści − szkody − ryzyko.</b> Korzyść to ruch warunku w stronę celu (waga 3 dla naprawy, 2 dla obniżenia, 1 dla podniesienia). Ryzyko liczy się, gdy warunek w zakresie zbliżyłby się do 95% (mniej niż 5 p.p. — pełna kara, 5–10 p.p. — połowa).</li>
          <li><b>Odblokowanie.</b> Jeśli dobrą zmianę blokuje warunek tuż pod 95%, program proponuje wcześniejszy krok, który ten warunek odciąży (np. ząb pod płytą przed skróceniem pięty).</li>
          <li><b>Pomiar z Twoich iteracji.</b> Gdy dwa kolejne raporty różnią się dokładnie jednym parametrem, program oblicza zmierzony wpływ (p.p. na metr) i liniowo szacuje, ile można jeszcze zmienić, zanim inny warunek osiągnie 95%.</li>
        </ol>
        <InfluenceMatrix />
      </Block>

      <Block tab={tab} id="postep" n={7} title="Jak oceniamy postęp iteracji">
        <ul className="list-disc space-y-4 pl-5">
          <li><b>Odległość od celu</b> warunku to liczba punktów procentowych poza zakresem 75–95% (0 w zakresie). Odległość iteracji to suma dla pięciu warunków.</li>
          <li><b>Lepsza iteracja</b>: najpierw mniej niespełnionych warunków, potem mniejsza odległość od celu, potem więcej warunków w zakresie. Iteracje bez pełnych pięciu wyników nie biorą udziału w rankingu.</li>
          <li><b>Poprawa warunku</b> oznacza ruch w stronę zakresu 75–95%. Wzrost z 48% do 60% to poprawa, wzrost z 93% do 97% to pogorszenie, zmiana w obrębie zakresu jest neutralna. Zmiany poniżej 0,05 p.p. traktujemy jako brak zmiany.</li>
          <li><b>Wpływ parametru</b> program przypisuje tylko wtedy, gdy między raportami zmienił się dokładnie jeden parametr. Przy kilku zmianach naraz pokazuje różnice, ale nie przypisuje wyniku żadnej z nich.</li>
        </ul>
      </Block>

      <Block tab={tab} id="granice" n={8} title="Ograniczenia">
        <ul className="list-disc space-y-4 pl-5 text-muted-foreground">
          <li>Macierz wpływu opisuje typowe kierunki zmian dla ściany kątowej. W nietypowym modelu (inne obciążenia, grunty, fazy) kierunek może być inny — wtedy decyduje raport z GEO5, a program pokazuje rozbieżność.</li>
          <li>Szacunki z iteracji są liniowe i dotyczą otoczenia zmierzonego punktu. Duże zmiany wymagają kilku mniejszych kroków.</li>
          <li>Program nie sprawdza wymagań konstrukcyjnych spoza raportu (minimalne wymiary, otulina, rozstaw prętów, warunki wykonawcze).</li>
          <li>Wnioski wymagają weryfikacji przez inżyniera i ponownego przeliczenia w GEO5.</li>
        </ul>
      </Block>
      </PageTabs>
    </div>
  )
}
