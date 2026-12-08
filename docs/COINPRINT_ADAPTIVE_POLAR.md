# CoinPrint: obrazové pásmo, švy a spravodlivé rozpočty

Samostatný draft nad PR #36, základ `7d5f8fdc730024f9178d369fde7615624a64c4b7`. Nemení živú stanicu, archivačné API, modely ani závislosti. Vývoj neotvára skutočnú fotografiu, ľudský predzáznam, zbierku alebo H:. Všetky nové obrazy sú generované. Reálna presnosť zostáva **NOT_MEASURED**.

## Výber radiálneho pásma bez textovej odpovede

Po pôvodnej lokalizácii disku sa z nemodifikovaných sivých pixelov pracovnej oblasti vypočíta profil tangenciálneho kontrastu: 64 radiálnych binov × 256 uhlov. Hľadá sa zmena intenzity **po obvode**, nie iba silný kruhový lem. Pevná skúmaná doména je 0,45–0,97 odhadnutého polomeru; mimo nej sa úplnosť nesľubuje.

Susedné aktívne biny tvoria obrazové hypotézy. Dve podobne silné oddelené pásma, široká nerozlíšiteľná textúra alebo nedostatočný signál vrátia neistotu a nespustia OCR. Nie je tu tichý návrat k pevnému pásmu z PR #36. Zvolené pásmo má rezervu okolo profilu a minimálnu šírku 0,22 polomeru, aby sa nevyrezal len najsilnejší okraj ťahu. Označenie `selected` nie je dôkazom, že ide o text: ornament alebo poškodenie môže vytvoriť podobný signál.

Uhlový profil v zvolenom pásme určí nízkokontrastnú polohu dvoch protiľahlých švov. Neobsahuje OCR, slovník, šablónu slova, krajinu, rok ani údaj zo zbierky. Záznam obsahuje zdrojový SHA-256, radiálny/uhlový profil, kandidátov, parametre, fázu a hashe profilu aj celého plánu. Rodič overuje ich konzistenciu.

## Hranice pásov a poradie

Štyri odvodenia zostávajú: dve protiľahlé polovice × dva párové smery uhla/polomeru. Každá polovica má prekrytie 20° na oboch koncoch; výsledný rozsah je 220°, šírka zostáva najviac 1600 px. Párová zmena smeru otočí obraz a nesmie zrkadliť znaky.

Švy sa najprv posunú do obrazových medzier a prekrytie umožňuje prečítať časť prekračujúcu pôvodnú hranicu v jednom celistvom obraze. Dlhé slovo bez dostatočnej medzery sa môže stále rozdeliť; tento stav sa neskrýva. Slová pri fyzickom okraji pásu alebo radiálnej oblasti majú `clipped_uncertain`. Nie sú v návrhu čítacej cesty.

Každý doslovný návrh má uhlový interval, radiálny interval, zdrojový polygón a presné parametre spätnej mapy. Jadrové vlastníctvo podľa uhlovej polohy odlišuje susedné prekryté pásy. `reading_paths` zachováva poradie uhlov osobitne pre oba smery; **nikdy neobracia znaky v reťazci**. Alternatívy z rovnakého miesta zostávajú surové návrhy, nie nové nezávislé dôkazy alebo hlasovanie. Priestorovo blízke rozdielne čítania sú zaznamenané ako možné rozpory z toho istého zdroja.

Fragmenty sa **nelepujú** na slovo podľa podobnosti alebo očakávania. Prekryté hypotézy sa evidujú odkazmi na pôvodný pás a slovo. Čítacia cesta nie je potvrdený prepis nápisu.

## Rovnakých 128 skupín, bez vyhladovania posledného pásu

Výsledky všetkých štyroch oddelených geometrických procesov sa najprv získajú v pôvodnom procesnom limite. Až potom sa spoločných 128 výstupných miest pridelí deterministicky po jednom v kolách, najviac do počtu dostupných skupín každého pásu. Nevyužité miesta sa vrátia ostatným pásom.

Príklady:

| Dostupné skupiny v pásoch | Zachované skupiny |
| --- | --- |
| 52, 53, 23, 25 | 40, 40, 23, 25 |
| 128, 128, 128, 128 | 32, 32, 32, 32 |
| 0, 2, 128, 128 | 0, 2, 63, 63 |

Rovnaké rozdeľovanie sa používa aj pre spoločný limit 128 OCR slov. Nevyberá sa podľa očakávaného textu ani najpríťažlivejšieho skóre; zachová sa príslušný prefix každého pásu. Počty vynechaných skupín, neúplnosť a samostatné dôvody limitu parsera/spoločného rozpočtu sú explicitné. Rodič prepočíta kvóty a odmietne nesúlad. Ani rovnomerné prerozdelenie nerobí zo zahodeného konca overený obsah.

Každý pôvodný geometrický proces stále spracúva najviac 128 skupín. Pre rozdelenie sa dočasne držia najviac štyri takéto ohraničené zoznamy; výstupné skupiny spolu nikdy neprekročia 128. Celkových **5 s geometrie** sa naďalej delí medzi štyri procesy, s pôvodnými 64 MiB/8 MiB a watchdogom. Počet transformácií a OCR volaní sa nezvyšuje.

## Reliéf, svetlo a zachovanie podkladov

Jednostranné rezíduum môže odstrániť svetlý ťah. Nová príprava preto vytvorí samostatnú tmavú aj svetlú zložku lokálneho rezídua (sigma 15, gain 3) a binduje ich SHA-256. Podľa obrazovej polarity pozadia a počtu silných kladných/záporných rezíduí volí tmavú, svetlú alebo obojstrannú pracovnú podobu. Pri rozhodovaní sa nepoužíva výsledok OCR.

Pre každý pás je rozhodnutie a dôvod reprodukovateľný z uložených parametrov a pôvodného obrazu. Hashy oboch zložiek zostávajú aj vtedy, keď OCR použije len jednu. Táto heuristika nesľubuje zachovanie každej slabej čiary v zvolenom obraze: pôvodné sivé pixely zostávajú nemenné a **geometria dostáva nenormalizované pixely**, nie obraz upravený pre Tesseract. Pôvodný obraz a obe polarity sa dajú deterministicky znovu odvodiť na kontrolu bez OCR.

## Testovacie vzorky a stav

`adaptive-fixtures.mjs` používa generované nelexikálne reťazce, Noto Sans s existujúcou OFL licenciou a dve vlastné procedurálne mriežkové kresby (bez serifov / so serifmi). Nejde o tri nezávislé fotografické databázy alebo dôkaz typografickej univerzálnosti. Vzorky menia radiálnu polohu, oba švy, opotrebenie, chýbajúce časti znakov a ľavé/pravé/šikmé svetlo. V rozpoznávači nie je očakávaný reťazec, známy nápis, krajina ani používateľský letopočet.

Jednotkové testy overujú výber profilu, odmietnutie prázdnych/konkurenčných pásiem, umiestnenie švov, neobrátenie reťazcov, spätné mapy, zachovanie svetlých/tmavých čiar, hashovú integritu a spravodlivosť rozpočtov. Integračné testy spúšťajú skutočný Tesseract a samostatnú geometriu na generovaných typografických scénach. Základné jednotkové testy nepotrebujú OCR assety.

Ukážka prijíma aj pevné generátorové ID, napr. `node scripts/surface-lab-demo.mjs adaptive:sans-seam-zero`. Nemá vstup pre cestu k súkromnej fotografii. HTML/JSON uloží do nového ignorovaného lokálneho priečinka.

Limity vstupu 10 MiB/25 Mpx, 1600 px, 384 MiB/60 s, 3 MiB stdout, TSV 2 MiB a diagnostické prefixy sa nemenia. Nové profily majú pevnú veľkosť, kandidátov najviac 64 a uhlové plánovanie je obmedzené na 256 vzoriek. Žiadny nový model ani závislosť. Všetky výsledky zostávajú **PARTIAL/BLOCKED**, rok/nominál/identita null, ocenenie a pas zakázané. Reálna presnosť je **NOT_MEASURED**.

## Ďalšie bezpečné testovanie

Najprv nezávisle posúdiť, či obrazovo zvolené pásma a švy na generovaných scénach zachovávajú celé znaky; rozšíriť slepú syntetickú sadu bez pridania slovníka alebo konkrétneho nápisu. Až po samostatnom schválení presného otestovaného commitu možno navrhnúť jeden ďalší reálny pokus: nová privátna C: kópia, read-only baseline originálu/karty/predzáznamu/histórie/záloh, iba `inscription`, jeden beh so štyrmi vopred definovanými transformáciami a žiadne opakovanie. Pásmo musí vybrať samotný obrazový algoritmus; pri neistote OCR nesmie bežať. Výstupy a mapy zobraziť iba miestne a porovnať baseline pred/po. Neposkytnúť modelu predzáznam alebo očakávaný nápis a neodblokovať identitu, cenu či pas.

Pri tomto vývoji sa žiadny ďalší pokus na skutočnej fotografii nevykonal.

Budúci jednorazový kontrolér musí rešpektovať nový plán pásma a rozdelené kvóty. Pri rekonštrukcii zobrazovacích PNG sa použije uložený `radial_band` s hashovou väzbou; helper `makeDerivatives` už pri kruhovom zábere bez platného plánu zámerne odmietne pokračovať. Starý kontrolér zo štvrtej skúšky sa nesmie bez úpravy spustiť proti tejto vetve.
