# CoinPrint: izolácia limitov geometrie

Tento dokument zachováva správanie PR #34. Nadväzujúca [lokalizácia mince a čiastočný OCR výstup](COINPRINT_COIN_REGION.md) nahrádzajú pôvodné ukončenie na `ocr_word_limit` a obsahujú návrh ďalšieho schvaľovaného pokusu.

Vývojová vetva nad draft PR #33, presný základ `70fa9d13bec485bc878f27b1008ba755bd93a12c`. Táto oprava nemení živú stanicu ani archivačné API. Pri vývoji sa používajú výlučne generované pixely; žiadna súkromná fotografia, výrez, prepis ani identifikátor mince nie je testovacou fixture.

## Zmena správania

Predtým globálna segmentácia započítala všetky komponenty s aspoň piatimi pixelmi do limitu 3 000 a až potom filtrovala rozmery vhodné pre znaky. Prekročenie limitu pred inicializáciou Tesseractu ukončilo celý výpočet.

Teraz sa rovnaké existujúce rozmerové/plošné filtre aplikujú **pred uložením a započítaním kandidáta**. Množstvo malých nerelevantných ostrovčekov teda nevyčerpá pamäť zoznamu kandidátov. Celý vstupný raster je naďalej obmedzený. Limit kandidátov sa nezvyšuje: pri 3 001. vhodnom kandidátovi je sken neúplný a nesmie predstierať úplné pokrytie.

Tesseract dokončí hlavné aj oponentské čítanie a ukončí svoj worker **pred spustením samostatného procesu geometrie**. Geometria nedostáva text Tesseractu, návrhy rokov, regióny OCR ani katalógové odpovede; vstupom je iba obmedzený sivý obraz a jeho rozmery.

Pri limite kandidátov, počtu skupín, výstupu, času, vyčerpaní heapu, páde alebo porušení protokolu geometrie sa zachová hotový surový OCR výstup. Výsledok má `processing_status=PARTIAL`, dostupný dôvod a `decision=BLOCKED`. Geometrické slová/symboly sa pri neúplnom skene nepoužijú. Rok a nominál zostanú null, `corroborated=false`, dokončený je iba jeden algoritmus a chýbajúci dôkaz je explicitný. Ani dokončenie oboch algoritmov nepotvrdzuje identitu.

Integrita modelu, providerov a zákaz siete ostávajú tvrdými bránami. Ich porušenie sa nevydáva za bežnú neúplnú geometriu. Limity samotného OCR tiež zostávajú účinné: maximálne 128 slov a 80 znakov na slovo; prekročenie má presnejší kód `ocr_word_limit` / `ocr_text_limit`.

## Zachované a samostatné rozpočty

| Oblasť | Limit |
| --- | --- |
| Vstupná fotografia | 10 MiB, 25 miliónov pixelov, jeden statický JPEG/PNG/WebP; existujúci APNG guard |
| Pracovný raster | najviac 1600 × 1600 = 2 560 000 pixelov |
| Hlavný rozpoznávací proces | pôvodný V8 old-space 384 MiB, celkový dohľad 60 s, výstup 3 MiB |
| Kandidáti geometrie | najviac 3 000; nevhodné ostrovčeky sa neukladajú |
| Výstup geometrie | najviac 128 skupín slov, 200 oblastí symbolov; bez tichého odrezania pokrytia |
| Samostatný proces geometrie | old-space 64 MiB, semi-space 8 MiB, najviac 5 s; čas sa skráti podľa zostávajúceho hlavného rozpočtu |
| Prenos do/z geometrie | 4 MiB vstup, 1 MiB výstup, 64 KiB stderr |

Navštívené pixely a BFS front majú pevné polia podľa veľkosti rastra (1 + 4 bajty na pixel, najviac 12,8 MB). Ďalšie sivé/binárne buffery sú tiež viazané týmto rozmerom. Old-space limity nie sú OS limitom celej RSS alebo natívnej pamäte; aplikácia sa nevydáva za OS sandbox. Geometria a Tesseract nemajú súbežne bežiace výpočtové workery. Sieťový guard sa načíta aj v geometrickom procese.

Rodič ukončí vlastný geometrický proces pri prekročení rozpočtu a počká na jeho zatvorenie. Samostatné časovacie vlákno geometrie vie ukončiť iba svoj proces aj pri zablokovaní hlavného JS vlákna alebo zániku dohľadu. Nemení to Windows firewall, Defender, ExecutionPolicy, register ani existujúce oprávnenia. V8 limity a obmedzenia workerov opisuje [oficiálna dokumentácia Node.js](https://nodejs.org/api/worker_threads.html#new-workerfilename-options); menší heap je preto pridelený vlastnému procesu cez CLI, nie spoliehaním sa na `resourceLimits` prepisované zdedeným CLI limitom.

## Syntetické overenie

`test/component-isolation.test.js` zahŕňa:

- viac než 3 000 nerelevantných ostrovčekov a prekročenie limitu skutočných kandidátov;
- hranice rozmerov/pamäte, hustý raster a zachovanie neúplnosti skenu;
- skutočné ukončenie zaseknutého procesu, jeho pád, chybný protokol, zaplnenie stdout a vyčerpanie heapu;
- menší skutočne nameraný limit V8 a vlastný watchdog bez EOF od rodiča;
- zákaz povýšenia podstrčených zhodných slov pri neúplnej geometrii;
- skutočný lokálny Tesseract na texte s drobným šumom a na viac než 3 000 vhodných komponentoch;
- maximálny šachovnicový raster, husté ostrovčeky a deterministický náhodný šum.

Pri texte s drobným šumom očakávame dokončený sken a predbežnú zhodu. Pri prebytku vhodných komponentov očakávame zachované OCR, neúplnú geometriu a null rok/nominál. Náhodný šum môže vyčerpať existujúci 128-slovný OCR rozpočet: tento prípad sa správne skončí `ocr_word_limit`, bez výsledku a bez oslabenia kontroly. Nie každému ľubovoľnému šumu sa sľubuje úspešné OCR.

Integračný beh potrebuje už pripravené pripnuté lokálne assety:

```text
NUMIS_OCR_INTEGRATION=1 node --test test/offline-coinprint.test.js test/offline-reference-followup.test.js test/component-isolation.test.js test/local-coinprint.test.js
```

Riadok ukazuje prostredie procesu; na Windows ho nastaví testovací runner. Používateľ nemusí meniť ExecutionPolicy ani zadávať príkazy. CI vykonáva túto sadu na Windows/Linux × Node 22/24 a celý existujúci Linux regresný beh vrátane auditov. Presné počty a head SHA sú v opise draft PR a v jeho CI logoch. Syntetické testy nie sú meraním presnosti na minciach.

## Návrh bezpečného druhého pokusu — zatiaľ neschválený a nevykonaný

1. Po výslovnom schválení pripnúť presný otestovaný head tejto opravy. Živá stanica sa neprepína a PR sa nezlučuje.
2. Iba čítaním overiť pôvodnú kartu, fotografiu, existujúcu kontrolnú kópiu a východiskové hashe histórie/záloh. Pri chýbajúcej zálohe alebo nezhode zastaviť.
3. Vytvoriť nový súkromný testovací koreň na internom C: cez existujúce natívne API. Nové ACL iba používateľ/SYSTEM; žiadna oprava existujúcich ACL. Exkluzívne skopírovať overený vstup a podklady, porovnať SHA-256. Na H: nezapisovať.
4. Zachovať a opätovne hashovo naviazať existujúci nemenný ľudský predzáznam na tú istú fotografiu. Nevymýšľať ani prepisovať jeho údaje podľa referenčnej sady. Nové ručné vypĺňanie netreba, ak väzba a integrita súhlasia.
5. Zapísať jednorazový zámer a spustiť presne jeden výpočet. Zaznamenať surové slová, polohy a výrezy Tesseractu, stav/dôvod geometrie aj jej rozpočty. Pri neúplnosti musí zostať PARTIAL/BLOCKED bez potvrdeného roku/nominálu. Žiadny automatický ďalší pokus.
6. Celý obraz a výrezy zobraziť iba v miestnom súkromnom prehliadači/okne bez prenosu modelu. Do chatu môže ísť textový technický report. Pôvodnú kartu, originály, reláciu ani zálohy nezapisovať.
7. Pred dokončením porovnať pôvodné hashe a príslušné časové údaje. Identita, oceňovanie aj pas zostanú blokované. Ani druhý pokus tej istej fotografie nie je druhý nezávislý obrazový dôkaz alebo meranie presnosti.
