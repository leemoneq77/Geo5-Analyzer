"""Chromium offline, via the same file pickers and controls used in the released HTML."""
from argparse import ArgumentParser
from pathlib import Path
import hashlib, json, re, time
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
# W rozpakowanym archiwum dostępne są gotowe kontrolne PDF-y.
PRIVATE_EXAMPLES = Path(__file__).resolve().parents[1] / 'przyklady'
SRC = PRIVATE_EXAMPLES / '20.11-JK.pdf'
OUT = PRIVATE_EXAMPLES / 'kontrolne'
import os
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
parser=ArgumentParser()
parser.add_argument('stage', choices=['baseline','1','2','3','4','5','all','etap1','naprawa','rysunki','odswiezanie','wskazowki'])
parser.add_argument('html',type=Path)
parser.add_argument('--raport',type=Path,help='proba1.pdf dla naprawy, proba 4.pdf dla rysunków lub proba 9.pdf dla odświeżania')
parser.add_argument('--poprzedni-html',type=Path,help='Poprzednia wersja do sprawdzenia odświeżenia zapisanego raportu')
parser.add_argument('--raport-po',type=Path,help='Raport proba 9-2.pdf do sprawdzenia wskazówek dla ściany z żebrami')
parser.add_argument('--raport-10',type=Path,help='Raport proba 10.pdf do sprawdzenia instrukcji edycji modelu w GEO5')
args=parser.parse_args()
url=args.html.resolve().as_uri()
hash_html=lambda: hashlib.sha256(args.html.read_bytes()).hexdigest()
sha_start=hash_html()
evidence_dir=HERE/f'results-{args.stage}'
evidence_dir.mkdir(exist_ok=True)
checks=[]; failures=[]; blocked=[]; errors=[]
def check(label, condition, detail=None):
    item=dict(check=label, passed=bool(condition), details=detail)
    checks.append(item)
    print(('PASS' if condition else 'FAIL'),label,detail if detail is not None else '')
    if not condition: failures.append(label)
def get_runs(page):
    return page.evaluate("""() => {
        const runs = new Map((JSON.parse(localStorage.getItem('geo5a.runs.v1')||'[]')).map(r=>[r.id,r]));
        for(const k of Object.keys(localStorage)) if(k.startsWith('geo5a.run.v2.')) {
          const r=JSON.parse(localStorage.getItem(k)); let id=k.slice('geo5a.run.v2.'.length);
          if(r==null)runs.delete(id);else runs.set(id,r);
        }
        return Array.from(runs.values());
    }""")
def wait_runs(page,n):
    end=time.monotonic()+9
    while len(get_runs(page))!=n:
        if time.monotonic()>end:
            print('Storage',page.evaluate("Object.keys(localStorage)"));print(page.locator('body').inner_text()[-500:]); raise AssertionError(f'Waiting for {n} runs')
        page.wait_for_timeout(100)
    return get_runs(page)
def btn(pg,pat):return pg.get_by_role('button',name=re.compile(pat,re.I)).first
def ctx_new(br):
    c=br.new_context(offline=True,viewport={'width':1500,'height':900},accept_downloads=True)
    c.on('request',lambda req:blocked.append(req.url) if req.url.startswith(('http://','https://')) else None)
    return c
def open_page(c, address=None):
    p=c.new_page();p.set_default_timeout(5000)
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(address or url, wait_until='domcontentloaded')
    btn(p,r'^1\. Raporty').wait_for()
    return p
def nav(p,tab):
    btn(p,tab).click()
def read(p,f):
    if not isinstance(f,(tuple,list)):f=[f]
    nav(p,'^1. Raporty')
    p.locator('input[type=file][accept*=pdf]').last.set_input_files([str(v) for v in f])
def view(p,name):
    p.wait_for_timeout(170);s=p.locator('body').inner_text()
    (evidence_dir/(name+'.txt')).write_text(s, encoding='utf-8')
    return s
def form(p,name,vals,project=None):
    nav(p,'^1. Raporty');btn(p,'Wpisz wyniki ręcznie').click();p.locator('#m-var').fill(name)
    if project is not None:p.locator('#m-task').fill(project)
    for k,v in zip(['obrot','przesuw','nosnosc','trzon','statecznosc'],vals):p.locator('#u-'+k).fill(str(v))
    dial=p.get_by_role('dialog')
    dial.get_by_role('button',name=re.compile('Dodaj wariant|Zapisz')).last.click()
    dial.wait_for(state='hidden')
def clean_report(p):
    read(p,SRC)
    r=wait_runs(p,1)[0]
    nav(p,'^2. Wyniki')
    return r
def case(p,k):return p.get_by_role('button',name=re.compile('^'+k,re.I)).first

def tabs(br,baseline=False):
    c=ctx_new(br);p,q=open_page(c),open_page(c)
    check('Najpierw otwarto dwie puste karty',len(get_runs(p))==len(get_runs(q))==0)
    read(p,SRC);wait_runs(p,1)
    nav(q,'^Ustawienia')
    p.reload()
    btn(p,'^1. Raporty').wait_for()
    nav(p,'^1. Raporty')
    s=view(p,'tabs-refresh')
    visible=p.get_by_role('button',name='Akcje',exact=True).count()
    check('Oryginał traci raport' if baseline else 'Raport zachowuje się po kliknięciu starej karty i F5',visible==(0 if baseline else 1) and (baseline or '20.11-JK' in s),{'visible_variants':visible,'storage_runs':len(get_runs(p))})
    if not baseline:
        q.reload();nav(q,'^2. Wyniki')
        btn(q,'^Przesuw').click()
        q.get_by_role('dialog').last.get_by_role('button',name='str. 4',exact=True).first.click()
        q.get_by_text(re.compile('Strona 4 z 10')).first.wait_for()
        cv=q.get_by_role('dialog').last.locator('canvas').evaluate('c=>[c.width,c.height]')
        check('W drugiej karcie po F5 zapisany, oryginalny PDF otwiera się na stronie 4',cv==[680,962],cv)
        view(q,'second-tab-source')
        q.reload()
        # Each tab opens the same original, then adds a different manual variant.
        form(q,'Dodany w B',[70,71,72,73,74]);wait_runs(q,2)
        form(p,'Dodany w A',[80,81,82,83,84]);wait_runs(p,3)
        q.reload();nav(q,'^1. Raporty');v=view(q,'tabs-both-writers')
        check('Edycja różnych rekordów z dwóch kart zachowuje oba',all(t in v for t in ['20.11-JK','Dodany w A','Dodany w B']))
    c.close()
def record_case(p,name):
    view(p,name)
def openshow(p):
    nav(p,'^2. Wyniki')
    # Probe after the change; an always visible section is also accepted.
    t=p.get_by_role('button',name=re.compile('Sprawdź odczyt',re.I))
    if t.count() and p.get_by_role('dialog').count()==0:t.first.click()

def review(br):
    c=ctx_new(br);p=open_page(c);r=clean_report(p);openshow(p)
    s=view(p,'reference')
    vals=[r['conditions'][k]['utilization'] for k in ['obrot','przesuw','nosnosc','trzon','statecznosc']]
    check('Oryginalne pięć warunków', [round(v,1) for v in vals]==[47.6,93.5,89.1,86.4,69.0],vals)
    check('Widoczna kontrola odczytu','Sprawdź odczyt' in s)
    overview=p.get_by_role('dialog').last
    check('Wszystkie pięć warunków osiągalnych z tabeli weryfikacji',all(overview.get_by_role('button',name=re.compile('^'+k)).count() for k in ['Obrót','Przesuw','Nośność','Wymiarowanie trzonu','Stateczność']))
    overview.get_by_role('button',name='Przesuw',exact=True).click()
    detail=p.get_by_role('dialog').last.inner_text().replace('\xa0',' ')
    (evidence_dir/'two-combinations.txt').write_text(detail)
    check('K1/K2 i cztery siły widoczne w otwartym oknie',all(x in detail for x in ['83,79','109,04','71,47','76,44','kN/m','76,84','93,50']),detail[:200])
    p.get_by_role('dialog').last.get_by_role('button',name=re.compile(r'str\. 4')).first.click()
    p.get_by_text(re.compile('Strona 4 z 10')).first.wait_for()
    source=p.get_by_role('dialog').last
    cv=source.locator('canvas').evaluate("c=>[c.width,c.height]")
    check('Kliknięcie źródła pokazuje oryginalną stronę 4 z 10, z wyrenderowanym obrazem',cv[0]>100 and cv[1]>100,cv)
    source.get_by_role('button',name='Zamknij',exact=True).click()
    for name, expected, page_num in [
        ('Obrót',['119,45','265,91','106,29','223,44','kNm/m'],3),
        ('Nośność podłoża',['155,89','175,00','kPa','Mimośród'],5),
        ('Wymiarowanie trzonu',['146,88','169,92','112,87','139,83','kNm','kN','3,60'],5),
        ('Stateczność ogólna',['Bishop','67,','69,','str. 9','str. 10'],10),
    ]:
        dl=p.get_by_role('dialog').last
        dl.get_by_role('button',name='Wszystkie warunki').click()
        dl.get_by_role('button',name=name,exact=True).click()
        txt=dl.inner_text().replace('\xa0',' ')
        (evidence_dir/('source-'+name+'.txt')).write_text(txt)
        check('Warunek '+name+' pokazuje własne przypadki i dane',all(x in txt for x in expected),expected)
        dl.get_by_role('button',name=f'str. {page_num}',exact=True).first.click()
        p.get_by_text(re.compile(f'Strona {page_num} z 10')).first.wait_for()
        check(f'{name} otwiera stronę {page_num} raportu',p.get_by_role('dialog').last.locator('canvas').evaluate('c=>c.width>100&&c.height>100'))
        p.get_by_role('dialog').last.get_by_role('button',name='Zamknij',exact=True).click()
    d=r['conditions']['przesuw']
    check('Dwa oddzielne przypadki przesuwu i wartości źródłowe',[(v['acting'],v['resisting'],v['source']['page']) for v in d['cases']]==[(83.79,109.04,4),(71.47,76.44,4)])
    (evidence_dir/'reference.json').write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf-8')
    c.close()
    for filename,key,desc in [('K2-bez-Hact','przesuw','Brak Hact nie zastępuje K2 wynikiem K1'),('Dwie-analizy','nosnosc','Nie połączono naprężenia 250 i nośności 100 z niezależnych analiz'),('K2-konflikt','przesuw','Rozbieżny werdykt GEO5 widoczny użytkownikowi'),('Dwa-przekroje','trzon','Rozpoznanie dwóch przekrojów i braku ścinania w drugim')]:
        c=ctx_new(br);p=open_page(c);read(p,OUT/(filename+'.pdf'));r=wait_runs(p,1)[0];openshow(p);name={'przesuw':'Przesuw','nosnosc':'Nośność podłoża','trzon':'Wymiarowanie trzonu'}[key]
        p.get_by_role('dialog').last.get_by_role('button',name=name,exact=True).click()
        s=view(p,filename);d=r['conditions'][key]
        (evidence_dir/(filename+'.json')).write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf-8')
        inc=d.get('incompleteCases',[])
        if filename=='K2-bez-Hact':
            check(desc,d['utilization'] is None and len(d['cases'])==1 and 'Hact' in s,{'valid':len(d['cases']),'incomplete':inc})
        if filename=='Dwie-analizy':
            check(desc,not any(abs(v['utilization']-250)<1e-9 for v in d['cases']) and len(inc)>=2,inc)
        if filename=='K2-konflikt':
            check(desc,d['geo5Verdict'] is False and bool(re.search('sprzecz|rozbież|konflikt',s,re.I)),d['geo5Verdict'])
        if filename=='Dwa-przekroje':
            check(desc,any(abs(v['utilization']-120)<1e-9 and '2,40' in v['label'] for v in d['cases']) and bool(inc),{'cases':[(v['label'],v['utilization']) for v in d['cases']],'incomplete':inc})
        c.close()
    c=ctx_new(br);p=open_page(c);read(p,OUT/'Statecznosc-dwa-procenty.pdf');r=wait_runs(p,1)[0];openshow(p)
    p.get_by_role('dialog').last.get_by_role('button',name='Stateczność ogólna',exact=True).click()
    s=view(p,'ambiguous-stability')
    d=r['conditions']['statecznosc']
    check('Sprzeczne 120 i 50% tego samego przypadku stateczności wymagają wyjaśnienia',d['utilization'] is None and d.get('incompleteCases') and bool(re.search(r'niejednoznac|powtórz|różne|więcej niż|sprzeczn',s,re.I)),d.get('incompleteCases'))
    c.close()
    c=ctx_new(br);p=open_page(c);read(p,OUT/'Przesuw-prog-w-PDF.pdf');r=wait_runs(p,1)[0];openshow(p)
    p.get_by_role('dialog').last.get_by_role('button',name='Przesuw',exact=True).click()
    s=view(p,'100-04-PDF')
    check('Odczytane z PDF 100,04% widoczne w trybie przekroczenia',abs(r['conditions']['przesuw']['utilization']-100.04)<1e-6 and '100,04' in s and 'Przekroczenie' in s)
    c.close()
    c=ctx_new(br);p=open_page(c);form(p,'Kontrola-progu',[80,'100,04',85,85,85]);wait_runs(p,1);openshow(p);s=view(p,'100-04')
    check('Wpis ręczny 100,04 procent widoczny jako przekroczenie','100,04' in s and bool(re.search(r'przekrocz|nie spełni',s,re.I)))
    c.close()

def explanation(br):
    for filename, expected in [
        (SRC,['76,84','93,50','4,97','kN/m','14,7','29,9']),
        (OUT/'Przesuw-decyduje-K1.pdf',['76,84','65,41','25,25','kN/m']),
        (OUT/'Przesuw-obie-rowne.pdf',['Wspólne maksimum','76,84']),
        (OUT/'K2-bez-Hact.pdf',['Nie można jeszcze wskazać','Hact']),
    ]:
        c=ctx_new(br);p=open_page(c);read(p,filename);wait_runs(p,1);openshow(p)
        p.get_by_role('dialog').last.get_by_role('button',name='Przesuw',exact=True).click()
        block=p.locator('details').filter(has=p.get_by_text('Dlaczego ten przypadek decyduje?', exact=True)).first
        block.locator('summary').click()
        s=block.inner_text().replace('\xa0',' ')
        (evidence_dir/(filename.stem+'.txt')).write_text(s, encoding='utf-8')
        check('Wyjaśnienie dopasowane do PDF '+filename.name, all(t in s for t in expected),s[:500])
        if filename==SRC:
            link=block.get_by_role('button',name=re.compile(r'str\. 4'))
            check('Oba odczyty w wyjaśnieniu mają źródło na str. 4',link.count()==2)
            link.last.click()
            p.get_by_text(re.compile('Strona 4 z 10')).first.wait_for()
            check('Strona źródłowa dostępna bezpośrednio z wyjaśnienia',p.get_by_role('dialog').last.locator('canvas').evaluate('c=>c.width>100&&c.height>100'))
        c.close()
def compare_ui(br):
    def figure(page):
        return page.get_by_role('list',name='Wykorzystanie warunków przed i po zmianie')
    c=ctx_new(br);p=open_page(c)
    form(p,'A 1 z 5',[110,50,60,70,80]);wait_runs(p,1)
    form(p,'B 5 z 5',[115,115,115,115,115]);wait_runs(p,2)
    nav(p,'^4. Porównanie');s=view(p,'both-fail')
    check('Pogorszenie 1 do 5 przekroczeń nie dostaje komunikatu o poprawie','Zmiana poprawiła projekt' not in s and bool(re.search(r'przekrocz|nie\s*spełni',s,re.I)),s[300:720])
    notice=p.get_by_role('alert').first.inner_text().replace('\xa0',' ')
    check('Porównanie podaje konkretne niespełnione warunki przed i po zmianie', 'Przed zmianą: obrót.' in notice and 'Po zmianie: obrót, przesuw, nośność podłoża, wymiarowanie trzonu, stateczność ogólna.' in notice,notice)
    c.close()
    c=ctx_new(br);p=open_page(c);read(p,[SRC,OUT/'K2-bez-Hact.pdf']);wait_runs(p,2)
    nav(p,'^4. Porównanie');s=view(p,'missing-B')
    notice=p.get_by_role('alert').first.inner_text()
    check('Porównanie z niepełnym przesuwem wstrzymuje ranking',bool(re.search('brakuje|brakuj|uzupełni|niepełn',notice,re.I)) and 'Zmiana poprawiła' not in notice,notice)
    slip=figure(p).get_by_role('listitem').filter(has=p.get_by_role('heading',name='Przesuw',exact=True))
    check('Brak wyniku przesuwu jest opisany przy pasku', 'Brak danych' in slip.inner_text() and 'Różny zakres' in slip.inner_text())
    c.close()
    c=ctx_new(br);p=open_page(c)
    form(p,'A w granicy',[99]*5,'QA');wait_runs(p,1)
    form(p,'B poza granicą',[100.04]*5,'QA');wait_runs(p,2)
    nav(p,'^4. Porównanie')
    n=p.get_by_role('alert').first.inner_text()
    check('B ma pięć przekroczeń po 100,04% i zerowy rozrzut, A pięć spełnionych; B traci', 'Po zmianie pojawiło się przekroczenie' in n and 'Przed zmianą wszystkie warunki były spełnione' in n,n)
    chart=figure(p)
    check('Nowe przekroczenie 100,04% jest widoczne w każdym z pięciu warunków',
          chart.get_by_text('Nowe przekroczenie',exact=True).count()==5 and '100,04' in chart.inner_text())
    p.get_by_role('button',name='Zamień',exact=True).click()
    n=p.get_by_role('alert').first.inner_text()
    check('Zamiana A i B daje poprawne pięć spełnionych warunków', 'Po zmianie wszystkie pięć warunków jest spełnionych' in n,n)
    check('Zamiana wariantów aktualizuje również interpretację na wykresie',
          chart.get_by_text('Powrót poniżej 100%',exact=True).count()==5)
    c.close()
    if args.raport and args.raport_po:
        c=ctx_new(br);p=open_page(c)
        read(p,args.raport);wait_runs(p,1)
        nav(p,r'Optymalizacja')
        with p.expect_file_chooser() as chooser:
            p.get_by_role('button',name='Wczytaj raport po zmianie').click()
        chooser.value.set_files(str(args.raport_po))
        chart=figure(p);chart.wait_for()
        card=chart.locator('xpath=ancestor::div[@data-slot="card"][1]')
        p.locator('[data-sonner-toast]').first.wait_for(state='hidden',timeout=12000)
        for width,theme in [(1500,'dark'),(390,'light')]:
            p.set_viewport_size({'width':width,'height':900})
            current=p.locator('html').evaluate("e => e.classList.contains('dark')")
            if current!=(theme=='dark'): p.get_by_role('button',name='Przełącz motyw').click()
            p.evaluate('document.fonts.ready')
            check(f'Pełne nazwy, oba wyniki i schemat każdego warunku przy {width} px',
                  chart.get_by_role('heading',level=3).count()==5 and chart.locator('[data-mechanizm]').count()==5 and
                  chart.get_by_text('Przed',exact=True).count()==5 and chart.get_by_text('Po zmianie',exact=True).count()==5 and
                  card.evaluate('el => [el,...el.querySelectorAll("h3,dl,li")].every(e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right<=innerWidth+1)'))
            card.screenshot(path=str(evidence_dir/f'porownanie-warunkow-{width}.png'))
        if args.raport.name == 'proba 10.pdf' and args.raport_po.name == 'proba 10-1.pdf':
            reserves = p.locator('[data-reserve-review]')
            keys = reserves.locator('[data-reserve]').evaluate_all("rows => rows.map(r => r.dataset.reserve)")
            check('10-1 pokazuje wszystkie cztery rezerwy od największej', keys == ['obrot','nosnosc','trzon','statecznosc'], keys)
            body = reserves.inner_text().replace('\u00a0',' ')
            check('10-1 podaje zmianę rozrzutu i wskazuje konkretne pręty',
                  all(x in body for x in ['93,5','6,5','70,6','61,7','1570,8','982,1','Sprawdzenie trzonu - zbrojenie tylne','Liczba prętów / Średnica pręta','mniejszą liczbę prętów albo mniejszą średnicę','3,60 m','Ø20'])
                  and 'z 5 na 4' not in body and '1256,6' not in body, body)
            toe = reserves.locator('[data-reserve-trial]').filter(has=p.locator('[data-geo5-path]').filter(has_text='v₁'))
            check('10-1 pozwala zmienić przednią odsadzkę, pokazując wpływ na przesuw',
                  toe.count()==1 and 'przesuw' in toe.locator('[data-reserve-coupling]').inner_text().lower())
            if toe.count()==1:
                target = '#' + toe.get_attribute('id')
                check('10-1 łączy rezerwę stateczności ogólnej z tą samą próbą geometrii',
                      reserves.locator('[data-reserve="statecznosc"] a[href="'+target+'"]').count()==1)
            p.get_by_role('button',name='Zamień',exact=True).click()
            check('Po odwróceniu pary 10 jako wariant niespełniony nie ma zaleceń oszczędzania', not p.locator('[data-reserve-trial]').count())
        c.close()
def sens_ui(br):
    c=ctx_new(br);p=open_page(c)
    read(p,[SRC,OUT/'phi-minus.pdf',OUT/'phi-plus.pdf',OUT/'phi-i-q.pdf'])
    runs=wait_runs(p,4);(evidence_dir/'series.json').write_text(json.dumps(runs,indent=2,ensure_ascii=False),encoding='utf-8')
    nav(p,'^Wrażliwość');s=view(p,'series-initial')
    base=next(r for r in runs if r['fileName']==SRC.name)
    p.get_by_label('Raport odniesienia').select_option(value=base['id'])
    s=view(p,'series')
    def series_row(filename):
        return p.get_by_role('row').filter(has=p.get_by_role('button',name=filename,exact=True)).inner_text()
    no_minus=series_row('phi-minus')
    no_plus=series_row('phi-plus')
    mixed=series_row('phi-i-q')
    check('Obie zmiany samego kąta φ rozpoznane osobno', 'φ − 2°' in no_minus and 'φ + 2°' in no_plus,[no_minus,no_plus])
    check('Zmiana φ i q ma osobną etykietę i obie przyczyny', 'Zmiana wieloparametrowa' in mixed and '12' in mixed and '30' in mixed,mixed)
    rank=p.locator('li').filter(has_text='Największa zaobserwowana zmiana').all_text_contents()
    check('W rankingu tylko kąt, dwie strony i przesuw ok. 5 p.p.',len(rank)==1 and all(x in rank[0] for x in ['2/2','Przesuw']) and bool(re.search(r'4[,.]99|5[,.]00|5 p.p.',rank[0])),rank)
    p.get_by_role('button',name='phi-i-q',exact=True).click()
    check('Z tabeli można przejść do wyników wybranego raportu','phi-i-q' in view(p,'mixed-opened'))
    c.close()
    c=ctx_new(br);p=open_page(c);read(p,[SRC,OUT/'phi-i-q.pdf']);runs=wait_runs(p,2)
    nav(p,'^Wrażliwość')
    p.get_by_label('Raport odniesienia').select_option(value=next(r['id'] for r in runs if r['fileName']==SRC.name))
    s=view(p,'mixed-alone')
    check('Sama kombinacja φ i q nie tworzy żadnego wiersza rankingu', 'Zmiana wieloparametrowa' in s and 'Brak porównywalnych par' in s and not p.locator('li').filter(has_text='Największa zaobserwowana zmiana').count())
    c.close()
def etap1(br):
    c=ctx_new(br); p=open_page(c)
    read(p,[OUT/'Dwie-fazy-i-przekroje.pdf',SRC]); wait_runs(p,2)
    nav(p,'^4. Porównanie')
    for missing in ['B','A']:
        if missing=='A':
            p.get_by_role('button',name='Zamień').click()
        notice=p.get_by_role('alert').first.inner_text()
        shared=p.locator('details').filter(has=p.locator('summary',has_text='Wymiarowanie trzonu · wspólne przypadki'))
        if shared.count() and shared.get_attribute('open') is None:
            shared.locator('summary').click()
        body=view(p,'zakres-'+missing)
        check('Czytelne podsumowanie i osobne szczegóły różnic w '+missing,
              'porównanie częściowe' in notice.lower() and 'wymiarowanie trzonu' in notice.lower()
              and 'brak odpowiednika' not in notice and ('tylko w wariancie '+('przed zmianą' if missing=='B' else 'po zmianie')) in body and '2,40' in body,notice)
        check('Wspólny przekrój 3,60 m ma obie pary wyników, przy braku w '+missing,
              shared.count()==1 and all(x in shared.inner_text() for x in ['3,60','ścinanie','zginanie','zmiana o 0,000']))
    c.close()

    c=ctx_new(br); p=open_page(c)
    read(p,[SRC,OUT/'phi-plus.pdf']); reports=wait_runs(p,2)
    base=next(r for r in reports if r['fileName']==SRC.name)
    nav(p,'^Wrażliwość')
    p.get_by_label('Raport odniesienia').select_option(value=base['id'])
    rank=p.locator('li').filter(has_text='Największa zaobserwowana zmiana')
    check('Ranking z dwóch oryginalnych PDF daje 4,997 p.p.', '4,997' in rank.inner_text(),rank.inner_text())
    nav(p,'^1. Raporty')
    p.locator('div[role=button]').filter(has_text='phi-plus').get_by_role('button',name='Akcje').click()
    p.get_by_role('menuitem',name='Edytuj').click()
    p.locator('#u-przesuw').fill('35')
    p.locator('#edit-reason').fill('Próba kontrolna')
    p.get_by_role('dialog').get_by_role('button',name='Zapisz').click()
    p.get_by_role('dialog').wait_for(state='hidden')
    nav(p,'^Wrażliwość')
    body=view(p,'ranking-po-korekcie')
    ranked=rank.all_text_contents()
    check('Korekta 35% poza rankingiem, z powodem przy komórce i osobnym odczytem PDF',
          len(ranked)==1 and '4/5' in ranked[0] and '58,498' not in ranked[0] and '4,997' in body
          and 'Niezweryfikowana korekta' in body and 'poza rankingiem' in body and 'PDF' in body,ranked)
    nav(p,'^4. Porównanie')
    row=p.get_by_role('row').filter(has=p.get_by_role('rowheader',name='Przesuw',exact=True)).inner_text()
    check('Porównanie przesuwu rozróżnia PDF i wpis 35%',all(s in row for s in ['4,997','PDF','35','58,498']),row)
    c.close()

    for empty in [True,False]:
        c=ctx_new(br); p=open_page(c)
        read(p,OUT/('Parking-q-'+('brak' if empty else 'zero')+'.pdf'))
        r=wait_runs(p,1)[0]; load=r['surcharges'][0]
        notes=[i for i in r['issues'] if i.get('field')=='surcharges']
        check('Parking z pustym q' if empty else 'Parking z jawnym zerem',
              load['name']=='Parking' and load['value']==(None if empty else 0) and load['x']==0
              and load['length']==5 and load.get('value2') is None and load['action']=='stałe'
              and load['depth']=='na powierzchni' and bool(notes)==empty and
              (not empty or any(i.get('source',{}).get('page')==3 and 'Parking' in i['message'] for i in notes))
              and abs(r['conditions']['przesuw']['utilization']-93.498)<0.001, [load,notes])
        c.close()

def plan_naprawy(br):
    if not args.raport:
        raise ValueError('Podaj --raport ze ścieżką do proba1.pdf')
    c=ctx_new(br)
    with TemporaryDirectory() as folder:
        target=Path(folder)/'Analyzer.html'
        target.write_bytes((args.poprzedni_html or args.html).read_bytes())
        p=open_page(c,target.as_uri())
        read(p,args.raport)
        initial=wait_runs(p,1)[0]
        if args.poprzedni_html:
            check('Poprzednia wersja pominęła rysunek i zgłaszała braki trzonu',
                  not initial['figures'] and bool(initial['conditions']['trzon'].get('incompleteCases')))
            target.write_bytes(args.html.read_bytes())
            # Keep the old evidence visible while the automatic PDF read is in progress.
            p.add_init_script("""const originalRead = File.prototype.arrayBuffer;
                const gate = new Promise(resolve => { window.finishPdfRead = resolve });
                File.prototype.arrayBuffer = async function () { await gate; return originalRead.call(this) };""")
            p.reload()
            nav(p,'^2. Wyniki')
            warnings=p.get_by_role('region',name='Uwagi do odczytu raportu')
            summaries=warnings.locator('summary')
            check('Siedem starszych uwag w trzech tematach bez powtórzonych opisów',
                  '7 uwag' in warnings.inner_text() and warnings.locator(':scope > ul > li').count()==3 and
                  summaries.count()==2 and warnings.locator('details[open]').count()==0 and
                  'Do sprawdzenia:' not in warnings.inner_text())
            summaries.filter(has_text='siłę tnącą').click()
            shear=warnings.locator('details[open]')
            check('Ścinanie grupuje trzy miejsca i zachowuje strony 6 i 7',
                  shear.get_by_role('button',name='Str. 6',exact=True).count()==2 and
                  shear.get_by_role('button',name='Str. 7',exact=True).count()==1 and
                  '20,00 m' in shear.inner_text())
            shear.get_by_role('button',name='Str. 7',exact=True).click()
            p.get_by_text(re.compile('Strona 7 z 15')).first.wait_for()
            p.get_by_role('dialog').last.get_by_role('button',name='Zamknij',exact=True).click()
            warnings.screenshot(path=str(evidence_dir/'uwagi-rozwiniete.png'))
            p.set_viewport_size({'width':390,'height':844})
            check('Przy szerokości 390 px uwagi mieszczą się w widoku i zachowują link do PDF',
                  warnings.evaluate('el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth') and
                  shear.get_by_role('button',name='Str. 7',exact=True).is_visible())
            p.set_viewport_size({'width':1500,'height':900})
            check('Starszy odczyt aktualizuje się automatycznie',p.get_by_role('button',name='Odczytywanie…').is_disabled())
            p.evaluate('window.finishPdfRead()')
            p.get_by_text(re.compile('Zapisano odczyt')).first.wait_for()
        nav(p,'^2. Wyniki')
        run=wait_runs(p,1)[0]; stem=run['conditions']['trzon']
        check('Ten sam wariant, odczytane cztery werdykty bez pełnego U',
              run['id']==initial['id'] and not stem.get('incompleteCases') and stem['utilization'] is None and
              [(s['source']['page'],s['satisfied']) for s in stem['reportedSections']]==[(6,True),(7,False),(8,False),(8,False)])
        check('Poprawny odczyt nie pokazuje pustej sekcji uwag',p.get_by_role('region',name='Uwagi do odczytu raportu').count()==0)
        check('Wysoka ściana ma własny obrys wraz z zębem',p.get_by_role('img',name='Obrys ściany w proporcjach modelu').locator('polygon').evaluate('p=>p.points.length')==11)
        p.get_by_role('tab',name='Rysunek z PDF').click()
        image=p.locator('canvas[aria-label^="Rysunek 01"]')
        image.wait_for(state='visible')
        has_color=image.evaluate('c=>{let d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]&&d[i+2]-d[i+1]>30)n++;return n>100}')
        check('Na stronie 5 wyświetlono kolorowy rysunek wektorowy i odsyłacz do PDF',
              has_color and any(f['kind']=='drawing' and f['page']==5 for f in run['figures']))
        image.screenshot(path=str(evidence_dir/'rysunek-str-5.png'))
        p.get_by_role('button',name='Strona',exact=True).first.click()
        p.get_by_text(re.compile('Strona 5 z 15')).first.wait_for()
        p.get_by_role('dialog').last.get_by_role('button',name='Zamknij',exact=True).click()
        stability=run['conditions']['statecznosc']
        check('Stateczność Bishopa 111,7% pochodzi ze strony 15',
              abs(stability['utilization']-111.7)<1e-9 and 'Bishop' in stability['decisive'] and stability['source']['page']==15)
        nav(p,'^Otwórz plan naprawy')
        body=view(p,'plan')
        check('Plan zawiera pięć prób i przypadek zginania z odczytu PDF',
              p.get_by_role('heading',name=re.compile('Próba w GEO5')).count()==5 and
              all(s in body for s in ['516,06','20,00 m','561,11','108,73']))
        for key in ['obrot','przesuw','nosnosc','statecznosc']:
            advice=p.locator('[data-wall-advice="'+key+'"]')
            check('Warunek geotechniczny wskazuje pole i podstawę w PDF: '+key,
                  advice.count()==1 and '→' in advice.inner_text() and
                  advice.get_by_role('button',name=re.compile(r'str\. [0-9]+')).count()>=1)
        card=p.locator('[data-slot="card"]').filter(has=p.get_by_role('heading',name=re.compile('Próba w GEO5 — wymiarowanie trzonu$'))).last
        guide=card.locator('.geo5-guide')
        if guide.get_attribute('open') is None: guide.locator(':scope > summary').click()
        detail=card.get_by_role('link',name=re.compile('Zobacz przyczynę'))
        section=p.locator(detail.get_attribute('href'))
        check('Instrukcja trzonu prowadzi do przyczyny i zmiany dla odpowiedniego kierunku',
              'Miejsce wymiarowania → Sprawdzenie trzonu - pionowe zbrojenie tylne' in guide.inner_text() and
              section.get_attribute('data-dimensioning-row')=='Sprawdzenie trzonu - pionowe zbrojenie tylne' and
              all(label in section.inner_text() for label in ['561,11','108,73','zbrojen']))
        rows=p.locator('[data-slot="card"]').filter(has=p.get_by_role('heading',name='Niespełnione przekroje według PDF')).last
        for section_name in ['trzonu - poziome zbrojenie tylne','odsadzki tylnej - zbrojenie górne','odsadzki tylnej - zbrojenie dolne','żebra']:
            check('Raport wskazuje dokładny wiersz i źródło: '+section_name,
                  rows.get_by_role('button',name=re.compile('^Sprawdzenie '+section_name+', werdykt na stronie')).count()==1)
        dimension=p.locator('.geo5-guide [data-geo5-screen="wymiarowanie"]').first
        dimension.locator('summary').click()
        example_row=dimension.get_by_role('img')
        example_row.scroll_into_view_if_needed()
        example_row.evaluate('img => img.decode()')
        check('Kierunkowy wiersz ma odpowiedni zrzut i oznaczenie',
              'pionowe zbrojenie tylne' in example_row.get_attribute('alt') and
              example_row.evaluate('img => img.naturalWidth === 1467 && img.nextElementSibling.offsetHeight > 0'))
        reference=p.locator('[data-wall-advice] [data-geo5-screen="geometria"]').first
        reference.locator('summary').click()
        example=reference.locator('img')
        example.scroll_into_view_if_needed()
        example.evaluate('img => img.decode()')
        check('Zrzut Geometrii pochodzi z osadzonego PNG i ma pełną rozdzielczość',
              example.evaluate('img => img.src.startsWith("data:image/png;") && img.naturalWidth > 1500'))
        p.set_viewport_size({'width':390,'height':844})
        reference.get_by_role('button',name='Powiększ zrzut').click()
        check('Powiększenie na telefonie przewija sam zrzut w obrębie karty',
              reference.get_by_role('region').evaluate('el => el.scrollWidth > el.clientWidth && el.getBoundingClientRect().right <= innerWidth'))
        reference.get_by_role('button',name='Dopasuj do szerokości').click()
        p.set_viewport_size({'width':1500,'height':900})
        reference.evaluate('el => el.scrollIntoView({block:"center"})')
        reference.screenshot(path=str(evidence_dir/'instrukcja-geometria.png'))
        check('Plan nie zawiera panelu Znajdź pole w GEO5',
              p.get_by_text('Znajdź pole w GEO5', exact=True).count()==0)
        check('Optymalizacja nie wymaga opisywania próby',
              'Karta następnej próby' not in body and 'Wpisz do karty' not in body and
              not p.get_by_role('textbox').count())
        with p.expect_file_chooser() as chooser:
            p.get_by_role('button',name='Wczytaj raport po zmianie').click()
        chooser.value.set_files(str(OUT/'Parking-q-brak.pdf'))
        p.get_by_role('heading',name='Przed i po zmianie').wait_for()
        after=next(r for r in wait_runs(p,2) if r['id']!=run['id'])
        check('Import nowego PDF prosto z planu otwiera porównanie obu raportów',
              after.get('parentId')==run['id'] and not after.get('testedPlan') and
              all(s in p.locator('main').inner_text() for s in ['proba1','Parking-q-brak']))
        nav(p,'^2. Wyniki')
        warnings=p.get_by_role('region',name='Uwagi do odczytu raportu')
        check('Pojedyncza uwaga wskazuje wiersz, parametr i stronę bez rozwijania',
              'Sprawdź q w wierszu „Parking”' in warnings.inner_text() and warnings.locator('summary').count()==0)
        warnings.get_by_role('button',name='Str. 3').click()
        p.get_by_text(re.compile('Strona 3 z')).first.wait_for()
        c.close()

def rysunki(br):
    if not args.raport: raise ValueError('Podaj --raport ze ścieżką do proba 4.pdf')
    c=ctx_new(br)
    with TemporaryDirectory() as folder:
        target=Path(folder)/'Analyzer.html'
        target.write_bytes((args.poprzedni_html or args.html).read_bytes())
        p=open_page(c,target.as_uri())
        read(p,args.raport)
        old=wait_runs(p,1)[0]
        nav(p,'^2. Wyniki')
        if args.poprzedni_html:
            if old.get('layerTables') and p.get_by_role('tab',name='Warstwy').count():
                p.get_by_role('tab',name='Warstwy').click()
            target.write_bytes(args.html.read_bytes())
            p.reload()
            nav(p,'^2. Wyniki')
            p.get_by_role('img',name='Obrys ściany w proporcjach modelu').wait_for()
            p.get_by_text(re.compile('Zapisano odczyt')).wait_for()
        run=wait_runs(p,1)[0]
        wall=p.get_by_role('img',name='Obrys ściany w proporcjach modelu')
        wall.wait_for()
        check('Przekrój jest widoczny bez zakładki Warstwy ani przełącznika pojedynczego widoku',
              p.get_by_role('tablist',name='Rysunki wariantu').count()==0 and
              p.get_by_role('tab',name='Warstwy').count()==0 and p.get_by_label('Wybierz warstwę').count()==0)
        box=wall.locator('polygon').evaluate('p=>[p.points.length,p.getBBox().width,p.getBBox().height]')
        check('Ten sam wariant, osiem wierzchołków i skala 2,50 × 4,00 m',
              run['id']==old['id'] and box[0]==8 and abs(box[1]/box[2]-2.5/4)<1e-5)
        group=p.get_by_role('group',name='Wybierz warunek na przekroju')
        for name,key in [('Obrót','obrot'),('Przesuw','przesuw'),('Nośność podłoża','nosnosc'),('Wymiarowanie trzonu','trzon'),('Stateczność ogólna','statecznosc')]:
            group.get_by_role('button',name=name,exact=True).click()
            graph=p.get_by_role('img',name='Schemat warunku: '+name,exact=True)
            aspect=graph.locator('polygon').evaluate('p => [p.points.length, p.getBBox().width / p.getBBox().height]')
            check('Podgląd mechanizmu na przekroju raportu — '+name,
                  aspect[0]==8 and abs(aspect[1] - 2.5/4)<1e-5 and graph.locator('[data-mechanizm="'+key+'"] path').count()>0)
        p.locator('[data-slot="card"]').filter(has=group).last.screenshot(path=str(evidence_dir/'miejsce-sprawdzenia.png'))
        p.get_by_role('button',name='Szczegóły odczytu warunku').click()
        details=p.get_by_role('dialog').last
        check('Szczegóły kompletnego wyniku podają wykorzystanie bez ręcznej weryfikacji',
              details.get_by_role('heading',name='Stateczność ogólna').count()>0 and '75,5' in details.inner_text()
              and details.get_by_text('Co wymaga wyjaśnienia',exact=True).count()==0)
        details.get_by_role('button',name='Zamknij',exact=True).click()
        first_trial=p.locator('[data-wall-advice="przesuw"]')
        first_trial.get_by_text('Długość pięty pod zasypką (v₂)',exact=True).click()
        check('Wyniki wskazują edycję pięty dla znanego wyniku przesuwu',
              'v₂' in first_trial.inner_text() and '1,70 m' in first_trial.inner_text() and
              first_trial.get_by_text('Inne możliwe zmiany',exact=True).count()==0)
        check('Żaden wycinek tabeli nie zastępuje ściany',p.get_by_role('tab',name='Rysunek z PDF').count()==0)
        wall.screenshot(path=str(evidence_dir/'przekroj.png'))
        table=run['layerTables'][0]
        expected=[[[-10,-3],[-.4,-3],[-.4,0],[0,0],[12,0]],[[0,0],[0,-3.6],[1.7,-3.6]],
                  [[-10,-4],[-.8,-4],[-.8,-3.6],[-.4,-3.6],[-.4,-3]], [[-.8,-4],[1.7,-4],[1.7,-3.6],[12,-3.6]],[[1.7,-4],[12,-4]]]
        check('Pięć warstw łącznie z wierszami zawiniętymi oraz piątą warstwą na kolejnej stronie',
              table['pages']==[6,7] and [l['points'] for l in table['layers']]==expected)
        p.set_viewport_size({'width':390,'height':844})
        check('Obrys mieści się na telefonie',wall.evaluate('p=>p.getBoundingClientRect().right<=innerWidth'))
        page=run['geometrySource']['page']
        p.get_by_role('button',name=f'Geometria w PDF · str. {page}').click()
        p.get_by_text(re.compile(f'Strona {page} z')).wait_for()
        check('Strona z geometrią otwiera się offline',p.get_by_role('dialog').last.locator('canvas').evaluate('c=>c.width>0 && c.height>0'))
        p.get_by_role('dialog').last.get_by_role('button',name='Zamknij',exact=True).click()
        p.set_viewport_size({'width':1500,'height':900})
        nav(p,'^Otwórz plan naprawy')
        p.get_by_label('Warunek do sprawdzenia').select_option('nosnosc')
        verification=p.locator('.geo5-guide').filter(has=p.get_by_text('Co wymaga wyjaśnienia',exact=True))
        check('Niepełny wynik podłoża wskazuje wadliwe Rd i stronę, bez weryfikacji znanego mimośrodu',
              all(word in verification.inner_text() for word in ['Rd', 'str. 5']) and 'mimośród' not in verification.inner_text().lower())
        form(p,'Ręczny bez geometrii',[75,80,85,90,92])
        nav(p,'^2. Wyniki')
        check('Przy ręcznych wynikach bez geometrii schemat jest wyraźnie oznaczony jako przykładowy',
              p.get_by_text('Przykładowa ściana · brak geometrii wariantu',exact=True).is_visible())
    c.close()

def refresh_saved_report(br):
    if not args.poprzedni_html or not args.raport:
        raise ValueError('Podaj --poprzedni-html i --raport (proba 9.pdf)')
    with TemporaryDirectory() as folder:
        path=Path(folder)/'GEO5-Analyzer.html'
        path.write_bytes(args.poprzedni_html.read_bytes())
        c=ctx_new(br)
        p=open_page(c,path.as_uri())
        read(p,args.raport)
        old=wait_runs(p,1)[0]
        check('Punkt wyjścia: zapisana uwaga o przednim zbrojeniu na str. 6',
              any(s['source']['page']==6 and 'przednie' in s['label'] and 'przekrój roboczy trzonu' in s['missing']
                  for s in old['conditions']['trzon'].get('incompleteCases',[])))
        path.write_bytes(args.html.read_bytes())
        p.reload()
        p.get_by_text(re.compile('Zapisano odczyt')).first.wait_for()
        check('Automatyczny odczyt usuwa uwagę',p.get_by_role('region',name='Uwagi do odczytu raportu').count()==0)
        p.get_by_role('button',name='Odśwież odczyt PDF').click()
        p.get_by_text('Ponownie odczytano ten sam plik. Wyniki bez zmian.',exact=True).wait_for()
        p.reload()
        fresh=wait_runs(p,1)[0]
        check('Po kliknięciu i ponownym otwarciu ten sam wariant zawiera zapis GEO5 ze str. 6',
              fresh['id']==old['id'] and fresh['conditions']['trzon']['unrequiredReinforcement'][0]['source']==
              {'page':6,'text':'Przednie zbrojenie nie jest wymagane.'} and
              p.get_by_text('Sprawdź położenie przekroju roboczego',exact=True).count()==0)
        p.evaluate("""id => new Promise((resolve,reject) => {
            const req=indexedDB.open('geo5a-pdf')
            req.onsuccess=()=>{const db=req.result, tx=db.transaction('files','readwrite')
                tx.objectStore('files').delete(id)
                tx.oncomplete=()=>{db.close();resolve()}; tx.onerror=()=>reject(tx.error)}
            req.onerror=()=>reject(req.error)
        })""",old['id'])
        p.get_by_role('button',name='Odśwież odczyt PDF').click()
        p.get_by_text(re.compile('Brak pliku.*w pamięci tej przeglądarki')).wait_for()
        check('Brak kopii PDF pozostawia dotychczasowe wyniki',get_runs(p)==[fresh])
        c.close()

def sliding_controls_ui(br, pdf):
    with ctx_new(br) as context:
        page=open_page(context)
        read(page,pdf)
        wait_runs(page,1)
        nav(page,r'Optymalizacja')
        sliding=page.locator('[data-wall-advice="przesuw"]')
        sliding.wait_for()
        for heading in sliding.locator(':scope > ul > li > details > summary').all():
            heading.click()
        primary_op=sliding.locator('[data-geo5-operation]').first
        primary=sliding.inner_text()
        check('Próba 10 · edycja pięty wskazuje wymiar z modelu i dane kombinacji 2',
              all(term in primary for term in ['Geometria ściany','1,60 m','Kombinacja 2','81,95','68,53'])
              and re.search(r'v[₂2]',primary,re.I)
              and 'Geometria' in primary_op.locator('[data-geo5-path]').inner_text())
        screen=primary_op.locator('[data-geo5-screen="geometria"]')
        screen.locator('summary').click()
        highlight=screen.locator('[data-geo5-highlight="heel"]')
        highlight.wait_for(state='visible')
        check('Zrzut geometrii zaznacza wymiar pięty',highlight.is_visible())
        screen.locator('summary').click()
        options=sliding.locator(':scope > ul [data-geo5-operation]')
        water=options.filter(has_text=re.compile(r'20,00\s*kN/m'))
        water_text=water.inner_text()
        check('Próba 10 · porada o wodzie obejmuje parametr wody za ścianą, parcie tej kombinacji',
              'ZWG za konstrukcją' in water.locator('[data-geo5-path]').inner_text()
              and re.search(r'h[₁1]',water_text,re.I) and '2,00 m' in water_text and '20,00' in water_text)
        water_screen=water.locator('[data-geo5-screen="woda"]')
        water_screen.locator('summary').click()
        water_highlight=water_screen.locator('[data-geo5-highlight="waterBehind"]')
        water_highlight.wait_for(state='visible')
        check('Zrzut w alternatywie wodnej zaznacza pole h₁',water_highlight.is_visible())
        water_screen.locator('summary').click()
        tooth=options.filter(has_text=re.compile(r'z[aą]b|zęba',re.I)).inner_text()
        check('Próba 10 · dodanie zęba wskazuje wybór kształtu ściany i wymiar na szkicu',
              'Geometria' in tooth and re.search(r'(kształt|przekrój|schemat)',tooth,re.I)
              and all(field in tooth for field in ['x₁','x₂','x₃']))
        foundation=options.filter(has=page.locator('[data-geo5-path]',has_text='Fundament')).inner_text()
        check('Próba 10 · porada o posadowieniu prowadzi do pola Typ fundamentu',
              'Fundament' in foundation and 'grunt' in foundation.casefold() and 'Typ fundamentu' in foundation)
        page.set_viewport_size({'width':390,'height':844})
        check('Próba 10 · rozwinięte instrukcje mieszczą się na telefonie',
              options.count()==4 and options.evaluate_all('rows => rows.every(r => r.scrollWidth <= r.clientWidth + 1 && r.getBoundingClientRect().right <= innerWidth + 1)'))
        check('Podpowiedzi i alternatywy nie zawierają wyboru próby ani instrukcji po przeliczeniu',
              page.get_by_role('button',name=re.compile('Testuję tę zmianę'),include_hidden=True).count()==0 and
              'po przeliczeniu' not in page.locator('main').text_content().casefold())

def advice_ui(br):
    if not args.raport or not args.raport_po:
        raise ValueError('Podaj --raport (proba 9.pdf) i --raport-po (proba 9-2.pdf)')
    if args.raport_10:
        sliding_controls_ui(br,args.raport_10)

    # Porównujemy dane i wskazówki z widoku Optymalizacja z wydrukiem każdego modelu.
    for ribbed, pdf in [(False,args.raport), (True,args.raport_po), (False,SRC)]:
        c=ctx_new(br)
        try:
            page=open_page(c)
            read(page,pdf)
            wait_runs(page,1)
            if pdf!=SRC:
                nav(page,r'^2. Wyniki')
                if ribbed:
                    page.get_by_role('heading',name='Co wymaga poprawy (9)',exact=True).wait_for()
                    for title, count in [('Przesuw',2), ('Stateczność ogólna',1), ('Przekroje konstrukcji',6)]:
                        group=page.get_by_role('heading',name=f'{title} ({count})',exact=True).locator('..')
                        check(f'Wyniki próby 9-2 · {title}, {count} pozycji ze źródłem',
                              group.locator('li').count()==count and group.get_by_role('button',name=re.compile('strona [0-9]+')).count()==count)
                    page.get_by_role('button',name='żebra · Wymiarowanie 1',exact=True).click()
                    page.wait_for_function("document.activeElement?.getAttribute('data-dimensioning-row') === 'Sprawdzenie żebra'")
                    check('Kliknięcie żebra w Wynikach prowadzi do porady dla żebra',True)
                    nav(page,r'^2. Wyniki')
                    page.get_by_role('heading',name='Przesuw (2)',exact=True).locator('..').locator('li').nth(1).get_by_role('button').first.click()
                    page.wait_for_function("document.activeElement?.id === 'wall-przesuw-case-1' && document.activeElement.closest('details')?.open")
                    check('Druga kombinacja przesuwu otwiera własną poradę',True)
                    nav(page,r'^2. Wyniki')
                preview_key='przesuw' if ribbed else 'obrot'
                preview_value='190,83' if ribbed else '438,78'
                preview=page.locator('[data-wall-advice="'+preview_key+'"]')
                check('Wskazówka w Wynikach pochodzi z wybranego raportu '+pdf.name,
                      preview.count()==1 and preview_value in preview.inner_text())
            nav(page,r'Optymalizacja')
            page.get_by_role('heading',name='Optymalizacja',exact=True).wait_for()
            items=page.locator('[data-dimensioning-row]')
            if pdf==SRC:
                check('Raport z pięcioma spełnionymi warunkami nie otrzymuje wskazówek naprawy przekrojów',
                      items.count()==0 and page.get_by_role('heading',name='Niespełnione przekroje według PDF').count()==0)
                main=page.locator('main')
                review=main.locator('[data-reserve-review]')
                toe=review.locator('[data-reserve-trial]').filter(has=page.locator('[data-geo5-path]').filter(has_text='v₁'))
                check('20.11-JK pokazuje przy obrocie przednią odsadzkę i wpływ tej zmiany na przesuw 93,5%',
                      '93,5' in main.inner_text() and '100%' in main.inner_text()
                      and toe.count()==1 and 'przesuw' in toe.locator('[data-reserve-coupling]').inner_text().lower()
                      and review.locator('[data-reserve="obrot"] a[href="#'+toe.get_attribute('id')+'"]').count()==1
                      and not main.locator('#step-przesuw').count())
                continue
            def row(name):
                return page.locator('[data-dimensioning-row="Sprawdzenie '+name+'"]')

            sliding=page.locator('[data-wall-advice="przesuw"]')
            check('Przesuw ma wskazówki dotyczące parametrów dla '+pdf.name,
                  sliding.count()==1 and re.search(r'podstaw|pięt|drena|odwod|zagłębie|zęb|naziom|zasyp',sliding.inner_text(),re.I))
            options=sliding.locator(':scope > ul')
            options.get_by_text('Poziom wody za ścianą',exact=True).click()
            check('Odwodnienie ma uzasadnienie w sile wody z tego raportu',
                  re.search(r'80,00\s*kN/m',sliding.inner_text()) and 'drenaż' in sliding.inner_text().casefold())
            if not ribbed:
                alternative=sliding.locator('details').filter(has=page.locator('summary',has_text='Pozostałe niespełnione przypadki'))
                alternative.locator('summary').first.click()
                check('Druga niespełniona kombinacja przesuwu ma własne siły w planie',
                      all(value in alternative.inner_text() for value in ['Kombinacja 1','227,51','139,36']))
                stem=row('trzonu - zbrojenie tylne').inner_text()
                check('Trzon bez żeber: oba momenty z PDF i kierunek zmiany przekroju lub prętów',
                      '292,97' in stem and '229,19' in stem and re.search(r'pręt|średnic|gruboś',stem,re.I))
                check('Wiersz bez opisu kierunku nie przypisuje wyniku pionowym ani poziomym prętom',
                      'Raport nie podaje kierunku prętów' in stem)
                check('Model bez żeber nie otrzymuje instrukcji naprawy żebra',row('żebra').count()==0)
                for key in ['obrot','nosnosc','statecznosc']:
                    check('Niespełniony warunek ma własną wskazówkę: '+key,
                          page.locator('[data-wall-advice="'+key+'"]').count()==1)
                # Stary zapis o planowanym drenażu nie potwierdza zmiany w następnym PDF.
                page.evaluate("""() => {
                    const key = Object.keys(localStorage).find(k => k.startsWith('geo5a.run.v2.'));
                    const run = JSON.parse(localStorage.getItem(key));
                    run.trialPlan = {parameter:'Drenaż',hypothesis:'Dawny wybór',before:'',after:'',unit:''};
                    localStorage.setItem(key, JSON.stringify(run));
                }""")
                page.reload()
                nav(page,r'Optymalizacja')
                check('Wcześniejszy wybór pozostaje w zapisanym raporcie i nie wymaga obsługi',
                      get_runs(page)[0]['trialPlan']['parameter']=='Drenaż' and
                      'Dawny wybór' not in page.locator('main').text_content() and
                      page.get_by_role('button',name='Usuń wybór próby').count()==0)
                with page.expect_file_chooser() as chooser:
                    page.get_by_role('button',name='Wczytaj raport po zmianie').click()
                chooser.value.set_files(str(args.raport_po))
                page.get_by_role('heading',name='Przed i po zmianie').wait_for()
                after=next(r for r in wait_runs(page,2) if r.get('parentId'))
                heel=page.get_by_role('row').filter(has=page.get_by_role('rowheader',name='Pięta',exact=True))
                check('Sam import wykrywa zmianę pięty między raportami',
                      not after.get('testedPlan') and not page.get_by_test_id('tested-trial').count() and
                      '1,7 m' in heel.inner_text() and '2,5 m' in heel.inner_text()
                      and 'Tryby → Geometria → Geometria ściany' in heel.inner_text())
                slip=page.locator('details').filter(has=page.locator('summary',has_text='Przesuw · wspólne przypadki'))
                slip.locator('summary').click()
                pair=slip.locator('li').filter(has_text='Analiza 1 · Kombinacja 2')
                check('Obie siły dla przesuwu są odczytane w kombinacji 2 z obu raportów',
                      all(label in pair.inner_text() for label in ['Siła przesuwająca','Siła utrzymująca','kN/m','zmiana o']) and
                      pair.get_by_role('button',name=re.compile(r'str\.')).count()>=2)
                comparison=page.locator('main').inner_text()
                spacing=page.get_by_role('row',name=re.compile('Rozstaw żeber')).inner_text()
                check('Porównanie częściowe pokazuje tylne żebra i rozstaw z raportu B',
                      '4 z 5' in comparison and 'żebra z tyłu' in comparison.casefold() and
                      'brak zapisu' in spacing and re.search(r'\b5(?:[,.]0+)?\s*m\b',spacing) and
                      'str. 3' in spacing, spacing)
                nav(page,r'^2. Wyniki')
                nav(page,r'^4. Porównanie')
                page.get_by_role('button',name='żebra · Wymiarowanie 1',exact=True).click()
                page.wait_for_function("document.activeElement?.getAttribute('data-dimensioning-row') === 'Sprawdzenie żebra'")
                check('Z Porównania można otworzyć dokładny wiersz żebra w wariancie po zmianie',
                      'Geometria → Żebra → b' in page.locator('[data-dimensioning-row="Sprawdzenie żebra"]').inner_text())
                continue
            options.get_by_text('Długość pięty pod zasypką (v₂)',exact=True).click()
            check('Zmiana pięty uwzględnia obydwie niespełnione warstwy i nacisk na podłoże',
                  all(term in sliding.inner_text() for term in ['2,50 m', 'zbrojenie górne (str.', 'zbrojenie dolne (str.', 'nacisk na podłoże']))
            for part,ratio,area in [('trzonu - poziome zbrojenie przednie','0,09','2152,8'),('trzonu - poziome zbrojenie tylne','0,09','2522,7'),
                                    ('odsadzki przedniej - zbrojenie dolne','0,12','1768,0'),('odsadzki tylnej - zbrojenie dolne','0,05','4420,0'),
                                    ('odsadzki tylnej - zbrojenie górne','0,05','4420,0')]:
                advice=row(part).inner_text().replace('\xa0','').replace('\u202f','')
                check('Brak minimum i zmiana zbrojenia dla '+part,
                      ratio in advice and '0,13' in advice and area in advice and
                      re.search(r'pręt|średnic',advice,re.I) and 'strzemion' not in advice.casefold())
                operation=row(part).locator('[data-geo5-operation]').first
                path=operation.locator('[data-geo5-path]').inner_text()
                check('Opcja wymiarowania 9-2 podaje wiersz oraz pola prętów: '+part,
                      'Sprawdzenie '+part in path and 'Wymiarowanie' in path and
                      'Liczba prętów' in advice and 'Średnica pręta' in advice and
                      'po przeliczeniu' not in operation.text_content().casefold())
            rib=row('żebra').inner_text()
            rear=row('trzonu - poziome zbrojenie tylne').inner_text()
            check('Pręty tylne poziome mają własne dane wyjściowe i szerokość przekroju',
                  re.search(r'5\s*[×x]\s*[Øø⌀]\s*20', rear) and '4,60' in rear)
            check('Żebro wyraźnie rozróżnia zbrojenie podłużne i na ścinanie',
                  'podłużn' in rib.casefold() and 'ścinani' in rib.casefold())
            across_pages=row('trzonu - poziome zbrojenie tylne')
            check('Pole wymagane na str. 8 oraz stopień zbrojenia na str. 9 mają odsyłacze',
                  all(across_pages.get_by_role('button',name=f'str. {number}',exact=True).count() for number in [8,9]))
            check('Ścinanie żebra ma własną parę sił i wskazówkę o zbrojeniu poprzecznym',
                  '968,70' in rib and '200,63' in rib and re.search(r'strzem|poprzeczn',rib,re.I))
            rib_path=row('żebra').locator('[data-geo5-path]').first.inner_text()
            check('Wskazówka żebra prowadzi do geometrii i podaje głębokość z PDF',
                  rib_path.endswith('Geometria → Żebra → b') and '4,60 m' in rib)
            check('Dobór strzemion jest opisany osobno w FIN EC i nie prowadzi do pól prętów podłużnych',
                  'FIN EC' in rib and
                  not re.search(r'→\s*(rozstaw strzemion|średnica strzemion|liczba prętów|średnica pręta)',rib_path,re.I))
            check('W żadnym z przekrojów nie ma przycisku wyboru próby ani polecenia porównania po przeliczeniu',
                  items.get_by_role('button',name=re.compile('Testuję tę zmianę'),include_hidden=True).count()==0 and
                  all('po przeliczeniu' not in text.casefold() for text in items.all_text_contents()))
            check('Spełniony pionowy trzon jest pomijany wśród niespełnionych przekrojów',
                  row('trzonu - pionowe zbrojenie tylne').count()==0)
            check('Spełniony obrót nie otrzymuje instrukcji naprawy',
                  page.locator('[data-wall-advice="obrot"]').count()==0)
            page.set_viewport_size({'width':390,'height':844})
            check('Przy szerokości 390 px tekst i źródło mieszczą się w wierszu przekroju',
                  items.evaluate_all('rows => rows.every(r => r.scrollWidth <= r.clientWidth + 1 && r.getBoundingClientRect().right <= innerWidth + 1)'))
            row('żebra').get_by_role('button',name=re.compile(r'werdykt na stronie 11')).click()
            page.get_by_text(re.compile(r'Strona 11 z ')).first.wait_for()
            check('Odsyłacz od żebra prowadzi do jego obliczeń w aktualnym PDF',
                  page.get_by_role('dialog').last.locator('canvas').count()==1)
        finally:
            c.close()

with sync_playwright() as w:
    br=w.chromium.launch(executable_path=os.environ.get('GEO5_TEST_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    try:
        if args.stage in ['baseline','1','all']:tabs(br,args.stage=='baseline')
        if args.stage in ['2','all']:review(br)
        if args.stage in ['3','all']:explanation(br)
        if args.stage in ['4','all']:compare_ui(br)
        if args.stage in ['5','all']:sens_ui(br)
        if args.stage=='etap1':etap1(br)
        if args.stage=='naprawa':plan_naprawy(br)
        if args.stage=='rysunki':rysunki(br)
        if args.stage=='odswiezanie':refresh_saved_report(br)
        if args.stage=='wskazowki':advice_ui(br)
    except Exception as err:
        check('Przeszły wszystkie przewidziane kroki w przeglądarce',False,str(err))
        raise
    finally:
        br.close()
        check('Niezmieniony SHA-256 podczas uruchomienia',sha_start==hash_html(),sha_start)
        check('Brak żądań HTTP(S)',not blocked,blocked[:3])
        check('Brak nieobsłużonych wyjątków JS',not errors,errors[:6])
        (evidence_dir/'summary.json').write_text(json.dumps({'file':args.html.name,'sha256':sha_start,'checks':checks,'errors':errors,'http':blocked},ensure_ascii=False,indent=2),encoding='utf-8')
if failures:raise SystemExit('failed: '+', '.join(failures))
