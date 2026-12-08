# CoinPrint: kruhová pracovná oblasť a ohraničená diagnostika OCR

Samostatný draft nad PR #34, základ `aed5d314d36a56301beefc1e501dfa0b83af2a3c`. Živá stanica, archivačné API, modely a závislosti sa nemenia. Vývoj a testy používajú iba programovo generované pixely. Reálna presnosť zostáva **NOT_MEASURED**.

## Lokalizácia pred OCR

`makeContext` vytvorí orientovaný kontext do 1600 px a rozmazaný sivý detekčný raster do 640 px. Samostatný proces dostane iba tento raster a rozmery. Nemá vstup pre katalóg, nominál, rok, prepis, súkromné cesty ani OCR výsledky.

Detektor navrhuje stredy kruhov podľa smerov intenzitných gradientov. Každú možnú hranicu overuje radiálnym kontrastom, konzistentnou polaritou, podporou obvodu v 12 sektoroch a kontrastom vnútra disku. Posledná kontrola odlišuje bežné kruhové otvory písmen od vyplnenej kruhovej plochy. Blízke návrhy toho istého obvodu sa zoskupujú. Viac odlišných diskov, odrezaná hranica, slabý kontrast, nedostatočné pokrytie alebo vyčerpanie hľadania vrátia `uncertain`, `circle=null`.

**Lokalizovaný disk nie je potvrdená minca.** Jediný kruhový predmet môže byť žetón, podložka alebo nesprávny návrh algoritmu. Prahy a skóre sú heuristiky, nie kalibrovaná pravdepodobnosť. Perspektívna elipsa, veľmi malý objekt, zakrytý obvod, silné odlesky a zložitá štruktúra môžu viesť k odmietnutiu alebo chybnému návrhu. Bez kontroly pôvodného obrazu sa nevydáva žiadny doklad identity.

Pri neistej lokalizácii sa OCR ani geometria **nespustia**; nie je tu záložné čítanie celého pozadia. Výsledok má `PARTIAL/BLOCKED`, `working=null`, `not_run` pre oba OCR režimy aj geometriu a chýbajúci dôkaz `unambiguous_coin_region`.

## Odvodenie a súradnice

Jednoznačný návrh sa prepočíta do pôvodného obrazu po EXIF orientácii. Z pôvodného rozlíšenia sa vyreže obdĺžnik s rezervou troch detekčných pixelov, zmenší do 1600 px bez zväčšenia a pixely mimo **odhadnutého** disku sa nahradia bielou. Originálna fotografia sa nemení. Maska nie je dôkazom presného obvodu a môže skryť kontext; jej neistota a povinnosť kontroly nemaskovaného originálu sú súčasťou výsledku.

Schéma výsledku je `coinprint-offline-observations/2`:

- `input.sha256` viaže pôvodné bajty a zaznamená EXIF orientáciu.
- `localization.context` viaže SHA-256 orientovaného kontextového PNG a sivého detekčného rastra, rozmery a stav hľadania.
- `working` viaže pôvodný hash, oba kontextové hashe, SHA-256 pracovného PNG a sivých pixelov, pôvodný výrez, masku a presné poradie operácií.
- `region` je normalizované `x,y,šírka,výška` v pracovnej oblasti. `source_region` používa celý originál po EXIF orientácii; `encoded_region` používa pôvodné zakódované osi. Všetkých osem EXIF transformácií má testy.
- Súradnice slov, geometrických oblastí aj pozorovaní sú prepočítané rovnakou deklarovanou transformáciou. Rodič overuje ich konzistenciu a hashovú väzbu na vlastný vstup.
- Náhľad a výrezy majú vlastné SHA-256; nejde o nové nezávislé fotografie. Pri prekročení spoločného zobrazovacieho rozpočtu sa ďalší obrázok nepridá.

## Limit slov bez straty celého výsledku

Limit zostáva **128 slov na režim a 80 znakov na slovo**. Parser rozumie štandardnému aj bezhlavičkovému TSV Tesseract.js. Prečíta celý najviac 2 MiB TSV, overí všetky neprázdne slovné riadky vrátane vynechaného konca a ponechá iba prvých 128. Počet návrhov, zachovaných a vynechaných slov je explicitný. Počet návrhov nie je počet skutočných nápisov na minci.

129. slovo spôsobí `status=partial`, `reason=ocr_word_limit`, `coverage_complete=false`. Zachová sa najviac 64 KiB presného UTF-8 prefixu TSV a 16 KiB surového textu na režim, SHA-256 celého výstupu, SHA-256 prefixu, bajtové počty a príznak úplnosti. Ak je celý TSV v diagnostickom rozpočte, zostane zachovaný celý. Ak nie je, report výslovne nesľubuje úplný surový súbor. Diagnostika nekončí v polovici UTF-8 znaku.

Chybná poloha alebo číslo v zahodenom konci sa nesmie skryť za správnym prefixom: je to tvrdá chyba integrity. Rovnako zostávajú tvrdé chyby pre nadmerný TSV, príliš dlhé slovo, poškodený obraz, nezhodné assety a pokus o sieť. Chyby vracajú aj fázu spracovania.

Tesseract SPARSE_TEXT a AUTO dokončia svoje ohraničené čítania a ukončia worker. Potom dostane oddelená geometria iba pixely tej istej pracovnej oblasti a rozmery. Neúplný OCR zoznam ju nezablokuje. Geometria nedostáva text ani polohy Tesseractu. AUTO zostáva tým istým motorom a nie je ďalším nezávislým dôkazom.

Ak lokalizácia, ktorýkoľvek OCR režim alebo geometria nie sú úplné, rok aj nominál sú `null`, všetky `corroborated=false` a rozhodnutie je `BLOCKED`. Počet dokončených algoritmov môže byť 0, 1 alebo 2; čiastočný algoritmus sa nezapočíta ako dokončený. Ani `COMPLETE` nepotvrdzuje identitu, autentickosť, cenu alebo pripravenosť pasu. `identity=null`, `valuation_allowed=false`, `passport_issuance_allowed=false` platia vždy.

## Rozpočty

| Oblasť | Hranica |
| --- | --- |
| Pôvodný vstup | 10 MiB, 25 Mpx, statický JPEG/PNG/WebP; APNG guard zostáva |
| Kontext a pracovný obraz | najviac 1600 × 1600, bez zväčšovania |
| Lokalizácia | 640 × 640, najviac 20 000 vzoriek hrán, 64 návrhov, 2048 hrubých a 1000 zjemňovacích kontrol |
| Proces lokalizácie | V8 old-space 64 MiB / semi-space 8 MiB / najviac 3 s, vstup 600 000 B, stdout/stderr po 64 KiB |
| OCR | 128 slov na režim, 80 znakov, TSV 2 MiB; diagnostické prefixy TSV 64 KiB / text 16 KiB |
| Geometria | pôvodných 3000 kandidátov, 128 skupín, 200 symbolov; 64 MiB / 8 MiB / 5 s |
| Hlavný výpočet | pôvodných 384 MiB old-space, 60 s dohľad a 3 MiB stdout |
| Výrezy a náhľad spolu | 1 MiB binárnych dát; 24 slovných/12 geometrických výrezov, každý do 64 KiB; náhľad do 256 KiB |

Proces lokalizácie má rodičovský dohľad a vlastný watchdog z PR #34. Timeout, pád a chybný protokol nevytvoria falošný výrez. V8 rozpočty nie sú absolútnym OS limitom RSS alebo natívnej pamäte. Ochrana siete zostáva aplikačná a nemení bezpečnostné nastavenia Windows.

## Testy a miestna ukážka

`test/coin-region.test.js` overuje malý disk na členitom pozadí, nerovnomerné osvetlenie, slabý kontrast, dva disky, odrezaný/zakrytý obvod, elipsu a scénu bez disku. Ďalšie polohy, polomery a tmavá polarita znižujú závislosť testu od jednej generovanej scény. Obsahuje aj skutočný lokálny Tesseract na preplnenom disku, limity, integritu prefixov, chybný vynechaný koniec TSV, EXIF transformácie, deterministické hashové odvodenie, pád/timeout/protokol a zákaz potvrdenia neúplných zhodných slov.

Základné jednotkové testy používajú scény bez textu a nevyžadujú OCR model, font ani balík Tesseractu. Skutočné čítanie textových scén vykonáva osobitná integračná sada po explicitnom overenom provisioningu assetov.

Pôvodné geometrické záťažové regresie zostávajú samostatne overené. Pri scéne bez jednoznačného disku sa po novom očakáva vynechanie OCR celého pozadia. Syntetické textové regresie sú umiestnené na generovaný disk; nie sú dodatočnými fotografickými dôkazmi.

Oddelená existujúca ukážka `scripts/offline-coinprint-demo.mjs` prijíma stále len pevné ID generovaných scén. Zobrazuje zvolenú oblasť, odvodený náhľad, polohy skutočných návrhov oboch postupov, výrezy, fázy, limity, neúplnosť a surovú diagnostiku. Nemá import, čítanie súkromnej zbierky ani upload fotografie. Živá stanica sa na ňu neprepína. Presné počty testov a CI SHA sú uvedené v draft PR po dokončení kontrol.

## Návrh tretieho pokusu — vyžaduje samostatné schválenie

1. Schváliť presný nový commit po úspešnom CI; PR sa nezlučuje a živá stanica sa nemení.
2. Iba na čítanie porovnať kartu, fotografiu a pôvodný ľudský predzáznam s existujúcimi SHA-256. Zachovať všetky jeho pôvodné údaje bez opráv podľa OCR alebo katalógu. Snímka stavu zbierky, histórie a záloh slúži iba na následné porovnanie.
3. Existujúcim natívnym bezpečným API vytvoriť nový súkromný testovací koreň na C:. Exkluzívne skopírovať overený vstup a podklady; overiť ich byteovú zhodu. Nemeniť ACL existujúcich súborov a nezapisovať na H:.
4. Jednorazový kontrolér prispôsobiť schéme `/2`, pripnúť schválený commit a uložiť zámer pred jediným volaním rozpoznávača. Jeho jediný vstup zostane buffer fotografie; ľudský predzáznam sa doň neposkytne.
5. Neistá lokalizácia zastaví OCR. Inak vykonať iba jeden ohraničený lokálny výpočet, zachovať surovú diagnostiku a jej úplnosť, hashový reťazec, presné transformácie, výrezy, chyby a stavy jednotlivých algoritmov. Žiadne automatické opakovanie ani zvyšovanie limitov.
6. Výhradne miestne zobraziť nemaskovaný celý originál s lokalizáciou a odvodenú pracovnú oblasť so slovnými/geometrickými oblasťami. Osobitne posúdiť, či maska neodstránila časť mince alebo dôležitý nápis. Fotografiu ani výrezy neposielať do chatu alebo cloudu.
7. Samostatne porovnať strojové výstupy s pôvodným ľudským predzáznamom a potom opäť overiť pôvodné hashe a časové údaje zbierky, histórie a záloh. Všetky rozhodovacie brány ponechať blokované. Ďalšie čítanie tej istej fotografie nie je druhý zdroj ani meranie reálnej presnosti.

Tretí pokus na skutočnej minci pri tomto vývoji **nebol spustený**.
