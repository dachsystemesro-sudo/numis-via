# CoinPrint: oblúkový nápis, reliéfny detail a typ záberu

Nadväzujúci [adaptívny výber pásma, švy a spravodlivé rozpočty](COINPRINT_ADAPTIVE_POLAR.md) nahrádzajú pevné radiálne pásmo a postupné vyčerpanie spoločného limitu opísané v tomto historickom návrhu PR #36.

Izolovaný laboratórny prototyp nad PR #35 (`877efdc68373339831bc81444a0521f58787365d`). Nenahrádza `analyzePhoto` zo schémy `/2`, nepripája sa k živej stanici a nezapisuje kartu, zbierku alebo zálohy. Nový vstup `analyzeSurface(Buffer, options)` neprijíma cestu, URL, očakávaný text, rok ani používateľský prepis. Vývoj používa výlučne generované obrázky. Presnosť na reálnych minciach: **NOT_MEASURED**.

## Návrh architektúry typov záberov

Typ je deklarácia spôsobu snímania, nie potvrdenie obsahu alebo identity. Budúci adaptér stanice musí uchovať pôvodný typ, jeho pôvod a stav kontroly; nesmie automaticky priraďovať národnú/spoločnú stranu alebo rok podľa katalógu.

| Deklarovaný typ | Predspracovanie laboratória | Čo sa nepotvrdzuje |
| --- | --- | --- |
| `obverse`, `reverse` | Pri nápise obrazová lokalizácia úplného disku z PR #35 a štyri polárne pásy | Typ strany, význam nápisu, úplnosť obvodu, identita |
| `detail` | Geometricky zvolená normalizovaná oblasť alebo celý detail; normalizácia osvetlenia a otočenia 0/90/180/270° | Že oblasť skutočne obsahuje letopočet |
| `edge` | Lineárny detail a otočenia; **žiadna požiadavka kruhu** | Druh hrany, rok ani rozmery mince |
| `unknown` | Výsledok `capture_view_required`, bez OCR a bez odhadnutého typu | Automatické rozhodnutie o type |

`purpose=inscription|numerals` volí úlohu, nie jej očakávanú odpoveď. `region` je iba geometrická poloha v origináli po EXIF orientácii a je povolená pre detail/hranu. Pri líci/rube sa plocha odvodí z obrazu, nie z používateľom podsunutej polohy mince. Požiadavka numerálov na celom líci/rube vracia potrebu samostatnej detailovej oblasti. Automatický sémantický výber miesta letopočtu zatiaľ nie je hotový.

Súčasné staršie `analyzePhoto` zostáva laboratóriom plochy mince. Budúca integračná vrstva musí zábery hrany smerovať na novú typovanú cestu, nie na detektor kruhu. Toto PR pripravuje bezpečné rozhranie a návrh; nemení produkčné routovanie ani existujúce capture role kariet.

## Lineárne polárne rozvinutie

Preskúmaný základ je inverzné geometrické mapovanie podľa [oficiálnej dokumentácie OpenCV](https://docs.opencv.org/4.x/da/d54/group__imgproc__transform.html) a [polárneho príkladu](https://docs.opencv.org/4.13.0/d4/d35/samples_2cpp_2polar_transforms_8cpp-example.html). Použitá implementácia je vlastná JavaScriptová bilineárna remapa; OpenCV ani nový model sa neinštalujú.

Pre každý výstupný pixel sa vypočíta uhol `a=start+direction*π*u` a polomer v pásme 0,60–0,96 odhadnutého polomeru mince. Zdrojová poloha je `x=cx+rx*r*cos(a)`, `y=cy+ry*r*sin(a)`. Dve polovice obvodu majú dva párové smery uhla a polomeru. Druhý smer preto otočí čítanie bez toho, aby potichu zrkadlil znaky. Vzorkuje sa stred pixelu; bilineárna podpora mimo obrazu je tvrdá chyba, nie vymyslená biela plocha.

Ide o pevné, kontrolovateľné hypotézy. Pásmo nemusí obsiahnuť všetky nápisy a švy môžu rozdeliť slovo. Výber správneho pásma, nesústredné nápisy, perspektíva, odlesky a reliéf nie sú vyriešené. Úplnosť sa nepredstiera: výsledok je vždy **PARTIAL/BLOCKED**.

## Reliéfne číslice a orientácia

Detail odčíta lokálne široké osvetlenie (Gaussovo rozmazanie sigma 15) a zvýrazní tmavú zložku rezídua so zosilnením 3 na bielom pozadí. Vzniknú štyri pevné orientácie. Zmena smeru svetla môže presunúť tieň na opačnú stranu reliéfu a transformácia môže časť informácie odstrániť. Je to experimentálna pracovná kópia; originál sa nemení.

Zachovávajú sa doslovné OCR návrhy a všetky štvorciferné reťazce ako `unverified_ocr_literal`, bez filtra na konkrétny rok alebo katalógový rozsah. Neúplný reťazec sa nedopĺňa. Na hrane sa štvorciferný text nevydáva ani za kandidáta letopočtu.

Geometria pri detailoch dostáva otočené **pôvodné sivé pixely bez tejto normalizácie**, bez slov a polôh OCR. Pri oblúku dostane iba polárne pixely. Vlastné komponenty a šablóny glyfov sú pôvodný samostatný algoritmus. Doslovné priestorové nezhody aj konkurenčné štvorciferné návrhy sa zaznamenajú. Viac otočení, rovnaký font či oba algoritmy nie sú nezávislé fotografické dôkazy. Žiadny výstup nepovoľuje identitu, cenu alebo pas, ani keď sa reťazce zhodujú.

## Hashy a spätné mapovanie

Každý derivát eviduje SHA-256 originálu, vstupného rámca, sivých pixelov pred normalizáciou, normalizovaných pixelov, skutočných OCR pixelov, verifikačných pixelov a PNG. Pri líci/rube je zachované aj odvodenie ROI z PR #35. Orientácia EXIF, normalizovaný pôvodný výrez, otočenie alebo polárne parametre sú explicitné.

Slovný obdĺžnik v polárnom páse je v origináli sektor, nie obdĺžnik. Výsledok uchováva presný parametrický opis a 34-bodovú aproximáciu hranice na zobrazenie. Uchováva polohy v origináli po orientácii aj v zakódovaných osiach. Zobrazený polygón nie je pixelová segmentácia písmena. Rodič overuje spätné mapy, vstupný hash a hashe náhľadov. Na nezávislé prepočítanie pixelov sú exportované deterministické transformácie.

## Rozpočty a stav

- Pôvodný vstup: 10 MiB, 25 Mpx, statický JPEG/PNG/WebP; APNG guard sa zachováva.
- Samostatný hlavný proces: old-space 384 MiB, 60 s, stdin 15 MiB, stdout 3 MiB, stderr 64 KiB. Žiadne sťahovanie pri inferencii; existujúce hashe modelu a 202 runtime súborov zostávajú.
- Najviac štyri odvodenia do 1600 × 1600; žiadne zväčšovanie zdrojového detailu. Polárna šírka je ohraničená na 1600 a nepridáva skutočné detaily.
- Najviac **128 OCR slov spolu** a **128 verifikačných slov spolu**, bez zvýšenia pôvodného slovného limitu. Celý TSV do 2 MiB sa validuje aj pri zahodenom konci. Prefix TSV do 16 KiB a text do 4 KiB na odvodenie majú hashe celku/prefixu a označenie úplnosti. Neúplný zoznam sa nesmie považovať za úplné pokrytie.
- Geometria sa začne po ukončení Tesseractu. Pôvodných **5 sekúnd sa delí medzi všetky štyri verifikácie**, každý proces má pôvodných 64 MiB/8 MiB a watchdog. Nedostatok času vedie k neúplnosti, nie k odhadu.
- Náhľady: najviac 64 KiB každý, spolu 256 KiB. Nejde o nové dôkazy.

V8 hranice nie sú absolútnym OS limitom RSS. Nový výsledok `coinprint-surface-lab/1` má vždy `processing_status=PARTIAL`, `decision=BLOCKED`, `year=null`, `denomination=null`, `identity=null`, `valuation_allowed=false`, `passport_issuance_allowed=false`, `accuracy=NOT_MEASURED`.

## Reprodukcia a licencie vzoriek

`test/surface-analysis.test.js` overuje matematiku remapy, otočenia, EXIF väzby, nemennosť pixelov, rozpočty, odmietnutie textových nápovedí, neznámy typ, generovaný oblúkový nápis, ploché/reliéfne číslice, tri smery svetla, otočenie, neúplný/rozporný text, prázdny detail a lineárny text hrany bez kruhu. Základné jednotkové testy nevyžadujú OCR assety; integračné majú explicitný provisioning v CI.

Obrazové vzorky vytvára `surface-fixtures.mjs` z vlastných pixelov a obrysov pripnutého Noto fontu s existujúcou OFL-1.1 licenciou. Ide o legálne reprodukovateľné typografické testovacie vzorky, nie cudzie fotografie mincí ani slepý benchmark. Žiadny používateľský prepis, súkromná fotografia alebo známy údaj zo zbierky nie je nápovedou, fixture alebo parametrom rozpoznávača. Závislosti a licencie runtime sa nemenia.

`node scripts/surface-lab-demo.mjs arc` vytvorí iba generovanú miestnu HTML ukážku a JSON v novom `.local-runtime/surface-demo-UUID`. Povolené sú len pevné ID generátorov, žiadna cesta k fotografii. `plain`, `relief-left`, `relief-right`, `relief-top`, `rotated`, `incomplete`, `competing`, `blank`, `edge` ukazujú ďalšie prípady. HTML neobsahuje vzdialené zdroje ani upload. Presné počty testov a head CI sú uvedené v draft PR.

## Návrh ďalšieho bezpečného testu — zatiaľ neschválený

1. Najprv miestne ľudsky skontrolovať už existujúcu lokalizáciu a obvod z tretej skúšky; nevykonať nové OCR. Bez tejto kontroly nesľubovať správny pás.
2. Po samostatnom schválení presného otestovaného commitu iba na čítanie overiť kartu, fotografiu, nemenný predzáznam a baseline histórie/záloh. Predzáznam nesmie vstúpiť do rozpoznávača.
3. Vytvoriť nový súkromný testovací koreň na C: cez existujúce bezpečné API, exkluzívnu kontrolnú kópiu a overiť SHA-256. Na H: nezapisovať a živú stanicu neprepínať.
4. Vopred určiť **jednu** úlohu a typ záberu: oblúkový nápis celého líca/rubu alebo geometricky zvolený detail číslic. Zvolená poloha nie je potvrdenie letopočtu. Zapísať jednorazový zámer a povoliť iba jeden obmedzený výpočet so štyrmi vopred danými transformáciami; bez automatického opakovania.
5. Uložiť výstupy, prefixy a ich úplnosť, odvodenia a mapy. Výhradne miestne porovnať originál, pásy/detail a polygóny OCR/geometrie. Surové texty oddeliť od pôvodného ľudského záznamu. Nečitateľnosť ani nezhodu neopravovať očakávanou odpoveďou.
6. Znovu overiť baseline všetkých chránených súborov a ponechať všetky rozhodovacie brány blokované. Ani štvrtý pokus tej istej fotografie nie je meranie presnosti alebo ďalší nezávislý zdroj.

Pri tomto vývoji sa **žiadny štvrtý pokus na reálnej minci nespúšťa**. Automatická integrácia do živej stanice nie je súčasťou PR.
