# Kontrola radiálneho odrezávania a polôh vynechaní

Samostatná vývojová vetva nad PR #37, základ `bd1f3d524bb59dbb4ec1e231a9518aab93e5c6c6`. Zistenia vizuálneho auditu (560/2240 vonkajších a 856/3595 vnútorných podporných pixelov mimo kandidáta) sú regresné vstupy, nie akceptovateľná strata. Žiadny piaty reálny pokus nie je schválený ani spustený.

## Obrazová kontrola pred OCR

`deriveCoinRegion` zachová sivé pixely **pred bielou maskou**, samostatne ich hashuje a poskytne iba izolovanému rozpoznávaču. Originál ostáva nezmenený. Pôvodný tangenciálny profil navrhne pásmo; nový kontrolór ho preverí na nemaskovanom sivom rastri.

Kontrolór vytvorí integrálny obraz a meria absolútne rezíduum voči lokálnemu priemeru 11×11 (prah 8 úrovní sivej). Spojené kontrastné pixely majú ohraničené komponenty a tangenciálny signál. Pri komponentoch zasahujúcich pásmo alebo jeho malú rezervu sa získajú celé dostupné radiálne rozsahy a obrazové obálky. Nečíta sa OCR, šablóna, očakávaný text, katalóg, krajina ani používateľský predzáznam.

Pásmo sa môže iba rozšíriť podľa dostupných kontrastných pixelov, s malou obrazovou rezervou. Bezpečná doména spracovania **ostáva 0,45–0,97**, šírka najviac 0,48. Kontrolný raster skúma širšie okolie 0,30–1,02, aby videl pokračovanie aj za hranicou kandidáta. Rozšírenie za bezpečnú doménu, nejednoznačne široká podpora, slabá podpora, drobné kontrastné fragmenty pri hranici alebo vyčerpanie kontrolného rozpočtu znamenajú `uncertain` a **žiadne OCR**. Nie je tu tichý návrat k užšiemu pásmu.

Oba problémové krajné generované vstupy sa odmietajú ako `radial_support_outside_safe_domain`. V zvyšných prijatých dopredne vytvorených scénach sa nezávislé masky pôvodných znakov uložia pred inferenciou a každý ich viditeľný podporný pixel musí zostať v prijatom pásme. Samostatný test príliš úzkeho pásma overuje bezpečné rozšírenie na svetlých i tmavých ťahoch.

### Limity a záruky

- Raster najviac 1600² pixelov, 3000 komponentov, 64 výstupných obálok. Integrálny obraz, bitmapa a front majú pevný rozpočet úmerný existujúcemu rastru. Vyčerpanie nepovyšuje neúplný sken na úplný.
- Pôvodné limity zostávajú: 10 MiB/25 Mpx vstup, 384 MiB/60 s izolovaného procesu, 3 MiB stdout, štyri transformácie do 1600 px, 5 s spoločnej geometrie s pôvodnými 64 MiB/8 MiB procesmi a watchdogom.
- Diagnostika obsahuje SHA-256 nemaskovaných pixelov, pôvodné/navrhnuté pásmo, obálky, neznáme pokrytie, politiku a hash celého záznamu. Výberový hash aj každý odvodený pás bindujú tento záznam. Rodič overuje hashe, parametre, nemaskovaný zdroj a existujúce mapy.
- Ide o kontrolu **viditeľného kontrastu**, nie o dôkaz sémanticky celého písmena. Veľmi slabé alebo oddelené časti, opotrebenie, odlesk a nesprávna pôvodná lokalizácia zostávajú riziká. Nečitateľné časti sa nekreslia ani neodhadujú. `selected` nie je ľudské vizuálne schválenie.

## Priestorová diagnostika vynechaných skupín

Po pôvodnej nezávislej geometrii sa nezvyšuje počet ponechaných rozpoznávacích skupín: spolu najviac **128**, spravodlivo medzi štyri pásy. `spatial_diagnostics` zachová iba normalizované obdĺžniky už nájdených, kvótou vynechaných skupín, **bez ich textov a skóre**. Žiadna nová segmentácia, opakovanie geometrie alebo textové hlasovanie.

Každý pôvodný geometrický proces už má najviac 128 kandidátov. Preto diagnostika môže mať najviac 128 jednoduchých štvoríc súradníc na pás (všetky štyri najviac 512 štvoríc; reálny maximálny počet vynechaných je 384 pri nasýtení rozpočtu). Tento malý metadátový záznam zostáva v pôvodnom 3 MiB výstupnom limite. Nie sú to ďalšie rozpoznané skupiny ani dôkazy. Nový test overuje, že diagnostika pri 128 pozíciách ostáva pod 10 KiB na pás.

Obdĺžniky sú viazané na SHA-256 celého odvodeného mapovania, majú vlastný hash a presný počet. Polárna spätná mapa zostáva parametrická; obdĺžnik pásu sa nesmie zameniť za obdĺžnik originálu. Rodič validuje počty, rozsah, hash, neprítomnosť textových polí a mapovateľnosť. Pri časovom limite, páde alebo neúplnej segmentácii, keď pôvodné hranice **nie sú dostupné**, sa výslovne zaznamená `unknown_coverage=true`, `candidate_scan_complete=false`, `coverage=unknown`. Prázdny zoznam neznamená overené prázdne miesto.

Obrazový stres 64/64/64/64 zachová 32/32/32/32 skupín a všetkých ďalších 128 polôh. UI ukazuje zelené ponechané a oranžové vynechané oblasti.

## Overenie a miestna kontrola

Lokálne spustenie so skutočným offline Tesseractom a samostatnými geometrickými procesmi: `NUMIS_OCR_INTEGRATION=1`, potom `node --test --test-concurrency=1 test/offline-coinprint.test.js test/offline-reference-followup.test.js test/component-isolation.test.js test/coin-region.test.js test/surface-analysis.test.js test/adaptive-polar.test.js test/radial-coverage.test.js test/local-coinprint.test.js`.

Generátor `node scripts/radial-coverage-review.mjs <číslo_PR>` vyžaduje čistý commit a prijíma iba číslo PR, nikdy cestu k fotografii. Vytvorí osem dopredných scén, pôvodné masky pred inferenciou, prehľad obálok a odmietnutí, porovnania sivá/tmavá/svetlá, zväčšené fyzické hranice, skutočný obrazový stres kvót, 4096 nezávislých rozpočtových porovnaní, technický report a kontrolné súčty. Všetky odkazy sú relatívne, stránka nekomunikuje po sieti.

Podľa `AGENTS.md` sa po dokončení výsledky zabalia do jedného ZIP na pracovnú plochu, bez zdrojového kódu alebo súkromných údajov; hotové položky sa čítaním ZIP znova overia pomocou SHA-256. Existujúci ZIP sa neprepisuje. Ľudské posúdenie stále čaká.

## Ďalší reálny pokus

Najprv nezávisle posúdiť novú syntetickú kontrolu. Až po samostatnom výslovnom schválení presného overeného commitu možno pripraviť nový jednorazový kontrolér, novú súkromnú kópiu na C: a pred/po baseline chránených dát. Starý kontrolér bez nových väzieb `stroke_coverage`/`radial_coverage_sha256` a `spatial_diagnostics` nepoužiť. Neistá kontrola pásma musí skončiť pred OCR. **PARTIAL/BLOCKED**, null identita/rok/nominál, zakázané ocenenie a pas; presnosť **NOT_MEASURED**. Žiadna zmena živej stanice, zbierky alebo H:.
