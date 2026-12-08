# Malý hraničný fragment: presná diagnostika bez potvrdenia textu

Nová izolovaná vetva nad PR #38 (`7b695062a0437c72e52f5a30cdc769372a71e62f`). Neopakuje piaty pokus, nespracúva jeho fotografiu, neotvára zbierku, živú stanicu ani H:. Preskúmaný bol iba zachovaný číselný diagnostický záznam, nie jeho obrazové dáta.

## Prečo návrh presahoval 0,97

Predošlý číselný záznam uvádzal maximálny polomer podpornej obálky `1.019989878544932`. Kód pridáva rezervu `max(2/min(rx,ry), 0.008)`; v tomto zázname vyšla `0.008`. Súčet je presne `1.027989878544932`. Kontrolný raster vyhľadáva podporu v rozšírenom okolí `0.30–1.02`, aby videl pokračovanie za hranicou kandidáta. Rezerva môže presiahnuť aj tento kontrolný interval.

To **nikdy nebolo prijaté pásmo**: sken skončil ako uncertain na malom fragmente a OCR sa nespustilo. Starší kód až neskôr priraďoval dôvod prekročenia domény, iba ak ešte neexistoval iný dôvod. Preto bol hlavný dôvod `radial_small_boundary_support`, hoci predtým získaný diagnostický návrh presahoval doménu. Presnú polohu starého fragmentu nemožno spätne zistiť zo záznamu, ktorý ju neobsahuje.

Nové `range_proposal` explicitne odlišuje neorezaný rozsah podpory od bezpečnej domény a uvádza veľkosť presahu, rezervu aj vysvetlenie. `proposed_band_accepted=false` a `blocking_reasons` zachovajú hlavný aj súbežný dôvod. Bezpečné maximum zostáva **0.97**, nemení sa vzorkovanie ani prijateľnosť. Návrh sa neoreže tak, aby predstieral zachovanie znakov.

## Ohraničený záznam prvého blokujúceho fragmentu

V pôvodnej vetve `end < 5` sa pred bezpečným zastavením zachová jeden prvý komponent s najviac **4 skutočnými pixelmi**. Žiadny dodatočný sken ani sémantický klasifikátor. Ďalšie fragmenty ostávajú neznáme, `scan_complete=false`, `unknown_coverage=true` a stav ostáva uncertain/PARTIAL/BLOCKED. Neistý fragment sa neignoruje.

Záznam obsahuje pixelovú aj normalizovanú obálku, presné polohy, počet a intenzity pixelov, centroid, radiálny interval, uhol a interval s bezpečným ošetrením švu 0/2π. Pre každý pixel zaznamená znamienkové vzdialenosti od oboch hraníc v normalizovanom polomere aj v pixeloch po radiálnom smere. Kontrastná podpora je skutočné rezíduum voči pôvodnému lokálnemu priemeru 11×11, s pôvodným prahom 8. Záporná vzdialenosť označuje presah, nie pravdepodobnosť.

`semantic_kind` je vždy unknown a `text` null. Nízky počet pixelov sám osebe neoprávňuje vyhlásiť šum, poškodenie, odlesk ani písmeno. Názvy kontextov syntetického generátora sa neprenášajú do algoritmu.

## Hashy a mapovanie

Schéma pokrytia je `radial-stroke-coverage/2`, fragment `small-boundary-fragment/1`. Fragment binduje SHA-256 nemaskovaného spracovaného rastra; jeho vlastný hash je súčasťou hashu celej diagnostiky a existujúceho výberového plánu. Rodič overuje počty a geometriu z presných vzoriek, redundanciu súradníc a kontrastu, hash, masku a rozmery ROI. Odmietne aj nekonzistentné údaje s prepočítaným hashom.

Samostatná hashovaná spätná mapa binduje pôvodný obraz, rámec, nemaskovaný raster, pokrytie aj fragment. Normalizovaná ROI obálka sa cez uložené parametre mapuje do orientovaného originálu a EXIF priestoru; nejde o domyslenú polohu. Rodič mapu znovu vypočíta a porovná. Pri zastavení neexistuje OCR potvrdenie alebo geometrické čítanie.

## Limity a regresie

Zostávajú 1600² pixelov, 3000 komponentov, 64 obálok, 10 MiB/25 Mpx vstup, 384 MiB/60 s izolovaného procesu, 3 MiB stdout, štyri odvodenia do 1600 px, 128 ponechaných OCR/geometrických skupín a spoločných 5 s geometrie s pôvodnými 64 MiB/8 MiB procesmi. Nový záznam má maximálne jeden komponent so štyrmi vzorkami; validácia nealokuje ďalší plný obraz.

Nezávislé dopredné syntetické rastre pokrývajú hypotézy ťahu písmena, lemu, šumu, poškodenia a odlesku, oba okraje a štyri rotácie: **40 variantov**. Všetky ostávajú unknown a blokované. Testy porovnávajú presné pixely s anotáciami vytvorenými pred analýzou, vzdialenosti, uhlový šev, polohy, EXIF mapovanie, zakázaný text a zmenené hashy. Úplná cesta syntetického disku preveruje skutočné API a spätnú mapu bez spustenia čítačov. Ide o pôvodné procedurálne obrazy, nie cudzie ani súkromné fotografie; nie je to meranie presnosti na reálnych minciach.

`node scripts/boundary-fragment-review.mjs <číslo_PR>` vytvorí prenosné offline HTML, zdrojové a anotované obrazy, pixelové zväčšenia bez interpolácie, tabuľky a kontrolné súčty. Po dokončení sa podľa AGENTS.md pripraví ZIP na ploche bez prepísania existujúcich súborov a každá položka sa overí čítaním hotového ZIP. Ľudské vizuálne posúdenie nových výsledkov stále čaká.

Ďalší reálny pokus by vyžadoval osobitné schválenie presného nového overeného commitu, aktualizovaný jednorazový kontrolér a nový preflight. Starý kontrolér PR #38 sa nepoužije bez aktualizácie schémy. Identita, oceňovanie a pas zostávajú BLOCKED. Žiadny merge alebo nasadenie.
