# CoinPrint: izolovaný offline prototyp

Nadväzujúca implementácia schémy `/2`, lokalizácia pracovnej oblasti a spracovanie limitu slov sú opísané v [COINPRINT_COIN_REGION.md](COINPRINT_COIN_REGION.md). Nasledujúci text zachováva východiskový návrh PR #33.

Stav 7. 12. 2026. Vetva nad draft PR #32, základ `567e951b4ddedfbe07bd9ebbae3abacfd299ba83`. Živá fotografická stanica sa na tento kód neprepína. Ukážka neotvára skutočnú zbierku, telefón ani disk so zálohami.

## Čo už vykonáva

`offline-recognition/analyze.mjs` prijíma iba Buffer obrázka. Samostatný proces dekóduje JPEG/PNG/WebP, aplikuje orientáciu EXIF, vytvorí obmedzený pracovný obraz, zmeria kontrast/ostrosť a spustí skutočný Tesseract. Výstup obsahuje návrhy textu, letopočtu, nominálu, krátkych doslovných značiek a normalizované polohy `x,y,width,height`. Ku slovám a časti obrazových komponentov vráti výrezy a SHA-256. Originál neprepisuje a neprijíma URL ani cestu k súboru.

Druhý postup samostatne lokalizuje komponenty, riadky a medzery, segmentuje znaky a porovná ich s geometrickými šablónami ASCII. Nedostáva text, výrezy ani očakávaný ročník z Tesseractu. Až hotové výsledky sa priestorovo spoja pomocou IoU. Nejasný znak ostáva `null`; nepodopretý návrh letopočtu/nominálu je neistý. Ďalšie čítanie Tesseractu v režime AUTO hľadá rozpory, ale stále je to ten istý engine.

**Dva algoritmy neznamenajú dva nezávislé fotografické dôkazy.** Zdrojová fotografia sa počíta raz. Nezávislosť tréningových dát nie je preukázaná. Zhoda je predbežné pozorovanie, nie autentifikácia. Písmená MK sa nepriraďujú automaticky mincovni. Význam symbolov, motív, hrana, hmotnosť a priemer ostávajú neoverené alebo prázdne. Geometria označená `star_like_geometry` tiež nie je potvrdená hviezda na minci.

Všetky výsledky majú `identity=null`, `valuation_allowed=false`, `passport_issuance_allowed=false`, `decision=BLOCKED`. Presnosť je `NOT_MEASURED`, slepý test reálnych fotografií neprebehol.

## Technológie, licencie a požiadavky

| Možnosť | Licencia / pôvod | Požiadavky a overovanie | Rozhodnutie |
| --- | --- | --- | --- |
| Tesseract.js 7.0.0 + core 7.0.0 | Apache-2.0; [projekt](https://github.com/naptha/tesseract.js), [lokálne použitie](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) | CPU/WASM, tento prototyp vyžaduje Node ≥22 a root závislosť sharp. Fixný npm lock a SHA každého evidovaného súboru enginu. Model sa načíta výhradne lokálne. | Hlavné OCR. Bez GPU/Pythonu/cloudového OCR. |
| `tessdata_fast/eng` | Apache-2.0; [oficiálne modely](https://tesseract-ocr.github.io/tessdoc/Data-Files.html) | Jeden model, 4 113 088 bajtov. Pin na commit aj SHA-256. Anglické dáta nepokrývajú všetky diakritické znaky a reliéf mince. | Jediný získaný OCR model. |
| Vlastná kontrola komponentov a IoU glyfov | Kód projektu; [Noto font OFL-1.1](https://github.com/notofonts/noto-fonts/blob/ffebf8c1ee449e544955a7e813c54f9b73848eac/LICENSE); [opentype.js 1.3.4 MIT](https://github.com/opentypejs/opentype.js/blob/1.3.4/LICENSE) | CPU, samostatná lokalizácia; pevná abeceda 0–9/A–Z. Obrysy z pripnutého fontu, bez systémovej zámeny fontu. Žiadny druhý učený model. | Druhý algoritmus. Spoľahlivosť pre zakrivený/reliéfny text mince nie je overená. |
| Windows.Media.Ocr | Súčasť licencovaného Windows; [obmedzenie MSIX](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr?view=winrt-26100) | Microsoft vyžaduje identitu balíka pre desktopové použitie. Miestny diagnostický probe našiel jazyk `sk`, ale proces nemá identitu MSIX. | Nie je aktívnym providerom. Natívny guard odmieta rozpoznávanie ešte pred načítaním obrázka. Žiadna registrácia balíka ani certifikátu. |
| PaddleOCR | Apache-2.0 repozitár; [oficiálne OCR pipeline](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/pipeline_usage/OCR.en.md) | Ďalší runtime a modely; licencie konkrétnych váh treba posúdiť osobitne, nezávislosť dát doložiť. | Nesťahovaný. V tejto etape nepridávať veľké modely. |
| EasyOCR | Apache-2.0 repozitár; [oficiálne požiadavky](https://github.com/JaidedAI/EasyOCR) | Python/PyTorch a váhy; automatické sťahovanie treba výslovne vypnúť. | Neinštalovaný, váhy nesťahované. |

`offline-recognition/package-lock.json` je oddelený od archivačného balíka. Jeho závislosti deklarujú Apache-2.0, MIT alebo BSD-2-Clause; pôvodné licencie ostávajú v npm balíkoch. `opencollective-postinstall` sa nespúšťa (`--ignore-scripts`). Root sharp a jeho existujúce natívne knižnice sa nemenia. Pri budúcom distribuovaní binárnej aplikácie treba pribaliť všetky príslušné licencie/NOTICE vrátane licenčných podmienok libvips a fontu; tento PR nepublikuje zostavený binárny balík.

Model, font a licencie spolu: 4 698 031 bajtov. Model má limit 5 MiB. Balík WASM enginu má približne 45 MB rozbaleného kódu; nie je to ďalší učený model. Vývojové npm závislosti boli získané osobitne. Nie je použitá platená služba.

Model SHA-256: `7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2`.
Font SHA-256: `b85c38ecea8a7cfb39c24e395a4007474fa5a4fc864f6ee33309eb4948d232d5`.
Všetky zdrojové URL, commity, veľkosti, licencie a hashe sú v `offline-recognition/assets.json`. Inventár kódu/WASM je v `runtime-integrity.json`. Ide o kontrolu zhody s pripnutými podkladmi, nie o Authenticode podpis alebo dôkaz bezchybnosti dodávateľa.

## Spustenie pripraveného exemplára

Dvojklik na `NUMIS-VIA-COINPRINT-DEMO.cmd` v tejto vývojovej kópii otvorí samostatnú ukážku na loopback porte 47851. Opakované spustenie overí identitu existujúcej ukážky a otvorí ju. Neotvára port stanice a nesmie ukončovať cudzí proces pri kolízii portu. Existujúci zástupca Fotografickej stanice sa nemení.

Ukážka má pevný zoznam šiestich generovaných vstupov: čitateľný text, dva roky, cudzia krajina/COPY, rozmazanie, prázdny a neúplný obraz. Rozpoznávanie prebehne až tlačidlom **Analyzovať lokálne**. Zobrazuje výrezy, doslovné návrhy oboch algoritmov, chýbajúce dôkazy, rozpory a referenčnú maticu. Nemá upload, výber súkromných súborov, zápis karty, import ani zálohovanie. Zobrazovanie súkromných fotografií do chatu sa nevyžaduje.

Pre čistú vývojovú kópiu pripraví vývojár závislosti týmito explicitnými krokmi (v aktuálnom lokálnom exemplári sú už vykonané):

```text
npm ci
npm ci --prefix offline-recognition --ignore-scripts
node scripts/setup-offline-ocr.mjs
node scripts/launch-offline-demo.mjs
```

Setup sťahuje iba štyri manifestom určené malé súbory z pripnutých oficiálnych commitov, bez presmerovaní, s presnou veľkosťou a SHA-256. Chybný existujúci súbor neprepisuje. Rozpoznávač setup nikdy nevolá; pri chýbajúcich alebo poškodených dátach skončí chybou.

## Izolácia a limity

- Obrázok najviac 10 MiB / 25 miliónov vstupných pixelov, jeden statický záber; pracovná plocha najviac 1600 × 1600. APNG sa odmietne kontrolou PNG chunkov ešte pred OCR, pretože statický dekóder môže zamlčať ďalšie rámce. Viacrámcový WebP sa odmietne podľa počtu strán. Obe situácie majú skutočné viacrámcové syntetické fixture. SVG/PDF/URL/videá nie sú obrazovým vstupným API.
- Samostatný proces, časový limit 60 sekúnd, 384 MiB limit JS heapu, obmedzený vstup a výstup; sharp cache vypnutá a concurrency 1. Heap limit nie je OS limitom celej natívnej/WASM pamäte ani plnohodnotným sandboxom.
- Obrazové výrezy sú len odvodeniny; majú spoločný zdrojový SHA. Súradnice patria orientovanému pracovnému obrazu, nie pôvodným neotočeným pixelom.
- Aplikačný transport guard blokuje fetch/HTTP/TLS/socket/UDP vo výpočtovom procese aj OCR workeri. Nie je to firewall ani ochrana proti ľubovoľnému škodlivému natívnemu kódu. OS ochrany sa nemenia. Kontrolovaný engine používa lokálny model, žiadny CDN/cache download.
- Web má loopback bind, token v hlavičke, kontrolu Host/Origin, CSP, `no-store`, pevné syntetické ID, najviac jednu súbežnú analýzu a výstup cez `textContent`.
- Prahy ostrosti, OCR skóre a geometrickej podobnosti sú heuristiky, nie kalibrovaná pravdepodobnosť. Reliéf, lesk, zakrivený text, uhol, korózia a odlišné písmo môžu vrátiť prázdny výsledok alebo chybný doslovný návrh. Ani vysoké skóre neodblokuje identitu.
- Syntetické vstupy aj šablóny používajú ten istý font. Úspech týchto testov meria funkciu pipeline, NIE zovšeobecnenie na mince.

## Testy a referencie

Bez modelu spustí `node --test` bežné regresie a preskočí tri explicitne označené integračné skupiny. Pre skutočný offline výpočet sa nastaví iba premenná procesu `NUMIS_OCR_INTEGRATION=1` a spustí `node --test test/offline-coinprint.test.js test/offline-reference-followup.test.js`. Nemení to Windows ExecutionPolicy.

Testy zahŕňajú skutočný Tesseract/WASM, samostatné tvary a lokalizáciu, nejednoznačné a cudzie údaje, chybný dekóder/vstup, limity, falošnú zhodu, priestorovú väzbu nominálu, blokované sieťové transporty, neporušenosť súborov a lokálne HTTP hranice. CI dopĺňa celý Linux regresný beh a túto OCR sadu na Windows/Linux Node 22/24. Staré bezpečnostné testy ani platformové guardy sa neoslabujú.

Pokračovanie zdrojov je v [dossier](../data/pilot/evidence-audit/source-review-2026-12-07.json) a [poznámke k referenciám](evidence-audit/FOLLOWUP_2026-12-07.md). Stav: 0/9 kompletných variantov; 0 VERIFIED, 138 čiastočných, 9 nedoložených a 6 rozporných buniek. Generované obrázky OCR nedopĺňajú dôkazy o exemplároch.

## Bezpečný plán prvého reálneho testu — zatiaľ nevykonaný

1. Po samostatnom schválení zvoliť jednu existujúcu mincu a konkrétne archivované fotografie iba na čítanie. Overiť kartu/originály a SHA bez spustenia importu či konštruktora živej stanice.
2. Vytvoriť nový súkromný NTFS koreň `NUMIS-VIA-CoinPrint-BlindTest-UUID` v LocalAppData s ACL iba používateľ/SYSTEM, cez už existujúce bezpečné API. Ide výlučne o nový koreň; existujúce oprávnenia sa nemenia. Zapísať exkluzívne kontrolné kópie, porovnať SHA, ponechať pôvodné časy a obsah originálov nedotknuté. Žiadny zápis na záložný disk.
3. Na kópiách spustiť tento Buffer-only modul. Uložiť report a odvodeniny iba do nového koreňa. Žiadny text fotografie nesmie meniť pravidlá programu. Aj zhoda zostane blokovaná.
4. Nezávislý človek vopred označí skutočne čitateľné znaky/polohy a neistoty bez znalosti výstupu algoritmu. Neodhadne neviditeľný ročník podľa katalógu. Výsledok jednej mince slúži iba na technickú skúšku a nemeria presnosť.
5. Pred vyhlásením presnosti zmraziť model/kód/prahy a oddeliť slepý súbor podľa fyzických mincí, nie podľa orezov alebo opakovaných záberov. Navrhovaný prvý rozsah: najmenej tri rôzne mince každého z deviatich variantov, samostatné národné/spoločné strany, detail roka/značiek a negatívne vstupy z iných krajín, rokov, poškodené, nečitateľné aj tlačené imitácie. Tento rozsah sám nezaručuje štatistickú presnosť.
6. Vyhodnotiť presnosť jednotlivých polí, chybné prijatia, pokrytie, neisté odpovede a rozpory voči zadržaným nezávislým anotáciám. Uviesť počty a intervaly neistoty podľa fyzických mincí. Po ladení je potrebná nová nedotknutá slepá sada. Závislé úpravy fotografie nezvyšujú počet dôkazov.
7. Pred aj po teste porovnať originálne SHA, kartu, stav relácie a zálohu. Akákoľvek nezhoda zastaví test. Identita, ocenenie a pas zostávajú blokované aj po úspešnej technickej skúške; referencie a nezávislé posúdenie majú vlastné nezmiernené podmienky.
