# CoinPrint a kompletná fotografická karta – vývojová etapa 7. 12. 2026

Táto etapa je funkčná lokálna príprava, nie hotový rozpoznávač. Súkromná
stanica vie otvoriť kartu, zobraziť všetky archivované fotografie, zaznamenať
pohľady a čitateľnosť, doplniť rovnaký exemplár v ďalšej relácii a vytvoriť
len na čítanie technický report CoinPrint. Identita, ocenenie a vydanie pasu
zostávajú vždy zablokované. Žiadny model ani platená služba sa nevolá.

## Závislosti a zachovanie fungujúcej verzie

Základ je draft #31 na `fc2ff00b403a0766a323c15b38bf69547650a02f`, nad #30
(`43be4d3e3e5c86b9cb662f84c858b380c2c94a2c`) a #27. Obsahuje aj nezmenený
dôkazový doplnok #29 (`92a1fc54fa7d1473e4f72a885560515e04de9b96`); jeho
predkovia #24, #23 a #21 a existujúce bezpečnostné brány zostávajú zachované.
Samostatný návrh nemení hlavy týchto PR ani `main`.

Dve dovtedy len lokálne zmeny sú teraz súčasťou vývojovej histórie:

- Oprava veľkých bezstratových pracovných PNG: pôvodný limit 12 MiB mohol
  odmietnuť bezstratový výstup z JPEG pod 10 MiB. Nový limit 110 MiB má
  spoločnú konštantu pre zápis, čítanie, audit aj obnovu. Zachováva 25M pixelov,
  128 MiB na dávku, 4 GiB na zálohu, presné bajty a SHA-256. Pri veľkých
  snímkach použite menšie dávky v ďalších reláciách tej istej mince.
- Trvalý Windows spúšťač a opätovné použitie overeného procesu a okna.
  [Popis ikony](DESKTOP-SHORTCUT.md) a [opravy PNG](LARGE-WORKING-COPIES.md).

Živá inštalácia, jej ikona, reálne karty, história ani záložný disk sa pri
tejto vývojovej etape neaktualizujú. Na prechod k reálnym zápisom je potrebné
samostatné schválenie. Ukážka používa iný port a nové syntetické dáta.

## Vyskúšanie bez reálnych dát

Po inštalácii pripnutých závislostí stačí dvojklik na
`NUMIS-VIA-COINPRINT-DEMO.cmd`. Vytvorí nový súkromný testovací archív mimo
repozitára a otvorí lokálny prehliadač na porte 47841. Živá stanica používa
47831. Syntetická ukážka nevie čítať Samsung ani nastavovať skutočné zálohy.
Jej tlačidlo pre priečinok vždy vyberá výhradne vlastný testovací zdroj.
Všetky obrázky nesú označenie SYNTHETIC a vznikajú z kódu. Ukončenie servera
je Ctrl+C v jeho okne; testovacie dáta sa automaticky nemažú. Súčasne môže
bežať len jedna ukážka na tomto porte; obsadený port sa nepreberá násilím.

Sú pripravené dve testovacie karty: jedna s jedným neoznačeným záberom a druhá
so siedmimi označenými pohľadmi. Otvorte ich cez „Moja zbierka“. Druhá karta
umožňuje aj prípravu troch obrazových variantov na snímku. V oboch zostáva
výsledok BLOCKED. Pri prvom plnom audite a náhľadoch počkajte na dokončenie
overenia; nové tlačidlá sa počas operácie dočasne zablokujú.

## Postup pre jednu fyzickú mincu po schválení reálneho použitia

1. Vybrať zdroj fotografií a otvoriť existujúcu kartu v zbierke.
2. Skontrolovať interné ID a potvrdiť, že na podložke je tento exemplár.
3. Použiť „Fotografovať ďalšie zábery tejto mince“. Relácia si natrvalo viaže
   ID aj hash aktuálnej karty. Zmena karty iným zápisom zablokuje uloženie;
   cieľ nemožno spätne prepínať medzi mincami.
4. Fotografovať, ukončiť reláciu, skontrolovať vybrané náhľady a znova
   potvrdiť príslušnosť k tej istej fyzickej minci. Toto je vyhlásenie
   zberateľa, nie automatický dôkaz fyzickej identity.
5. Uložiť cez existujúce `addPhotos(..., {coin_id})`. Nová fotografia pridá
   revíziu tej istej karty; presne opakovaný originál sa nedekóduje znova.
   Rovnaké bajty alebo dekódované pixely priradené inej minci sú odmietnuté.
6. Schválené automatické zálohovanie vytvorí novú úplnú zálohu a samostatnú
   obnovu. Zlyhanie zachová uloženú kartu aj povinnosť zálohy a zablokuje
   ďalší import. Rovnaké pravidlo platí po úprave metadát a rolí.
7. Pri každom zábere označiť skutočný pohľad, skutočný čas a čitateľnosť.
   Celá strana sa nepovažuje za makro. Označenie pohľadu neoveruje jeho obsah.
8. Skontrolovať pripravenosť CoinPrint. Report vysvetlí chýbajúce fotografie,
   pozorovania, referencie a nezávislé overenie; nič nepotvrdí podľa skóre.

Konzervatívny pilot vyžaduje národnú a spoločnú stranu, letopočet, motív a
symboly, oblasť mincovnej značky, oblasť značky autora a hranu. Doplnkový
detail je voliteľný. Kým nie je overené, že značka pri danom type neexistuje,
aplikácia ju sama neoznačí za nepotrebnú. Jeden záber hrany ešte nedokazuje
pokrytie celého obvodu; to zostáva samostatnou vecnou kontrolou.

## Karta a report

Pôvodná schéma `private-collection-card/1` a nemenná hashová história sú
zachované. Polia zahŕňajú ID zbierky a mince, revíziu a predchádzajúci hash,
časové údaje, názov, poznámky, predbežný návrh identity, pôvod, práva,
opakované merania s neistotou, dokumenty, originály, pracovné PNG, roly,
technický report a stav revízie pasu. Nové voliteľné pole každej fotografie
je `readability`: `not_reviewed`, `readable`, `unreadable`. Staré karty sa
neprepisujú a chýbajúca hodnota sa pri zobrazení považuje za neskontrolovanú.

Zápisy karty vyžadujú potvrdenie a presný aktuálny hash. Nepovolené polia,
neplatné merania a budúce časy sú odmietnuté. Pred zápisom metadát vznikne
nemenný zámer v denníku. Výpadok medzi kartou a potvrdením denníka ponechá
`metadata_pending`; ďalšie zápisy sa zastavia. „Zistiť stav nedokončeného
zápisu“ iba číta karty, zhodné SHA-256 a neúplné záznamy. Nevykonáva obnovu,
neopakuje import, neprepisuje kartu ani nemaže históriu. Zhoda fotografie
so staršou mincou sama nedokazuje úspech práve rozpracovaného importu.

Report `local-coinprint-report/1` viaže hash karty, obrazové hashe, verziu
spracovania, referenčnú históriu a stabilný technický fingerprint SHA-256.
Nie je to dôkaz jedinečnosti, pravosti alebo identity mince. Pri označených
čitateľných pohľadoch pripraví v pamäti pracovný, normalizovaný sivý a
invertovaný sivý variant. Originály ani pracovné PNG sa nemenia, odvodené
varianty sa neukladajú. Z jedného obrázka nevznikajú nezávislé dôkazové línie.

Každý znak má samostatné pozorovania, väzbu na originálny a pracovný hash,
oblasť fotografie, viditeľný dôkaz a stav rozporu. Rozhranie pre budúce
overené providery porovnáva dve odlišné línie a tretí oponentský priechod,
zachováva interpunkciu značiek a odmieta neisté číslice či neplatnú oblasť.
Označenia nezávislosti sú zatiaľ iba vývojová testovacia hranica; žiadny
produkčný provider ani doklad jeho nezávislosti nie je implementovaný.
HTTP klient nesmie dodávať pozorovania, nezávislosť ani reference overrides.

Reálne rozpoznávanie v tejto etape nevykonávame: `NOT_CONFIGURED`, nula
priechodov, znaky `null`, presnosť `NOT_MEASURED`. Všetkých deväť kandidátov
zostáva viditeľných aj s chýbajúcimi dôkazmi a referenčnými rozpormi.
Syntetické testy preverujú riadenie a odmietanie, nie presnosť na minciach.

## Stav referencií a ďalšia implementácia

Prevzatý audit #29 má 0/9 kompletných variantov, 0/153 úplne doložených polí,
138 čiastočných buniek, 9 neoverených a 6 rozporných. Eviduje 15 prijatých
originálnych odpovedí z 18 zdrojov; táto etapa kontroluje verejnú hashovú
históriu, nepredstiera nové získanie či nové preskúmanie súkromných originálov.
Rozpor hmotností 2/5 centov sa neignoruje a tolerancie sa nerozširujú.
Informatívne audity musia prejsť integritou; prísne brány majú zostať červené.

Nasledujúca cesta k skutočnému pilotu:

1. Po samostatnom schválení bezpečne preniesť otestovaný vývojový kód do
   živej stanice, so zachovaním starej verzie a iba kontrolovanými zápismi.
2. Doplniť skutočné pohľady toho istého exemplára a vecne overiť čitateľnosť,
   pôvod, práva, celý obvod hrany a kalibráciu meraní.
3. Dokončiť referenčné dôkazy konkrétnych ročníkov a variantov, ich nezávislé
   línie a odborné vyriešenie rozporov; nepovyšovať opis nominálu na exemplár.
4. Pripojiť lokálny rozpoznávač/OCR s pevnou registráciou providerov,
   licenčne overenými modelmi a dokladovanou nezávislosťou oponenta. Žiadne
   sťahovanie modelu, cloudový upload ani platené API nie sú súčasťou etapy.
5. Zmerať presnosť na oddelenej zaslepenej sade skutočných mincí, chybných
   ročníkov a negatívnych prípadov podľa existujúceho protokolu. Až dôkazy a
   samostatné schválenie môžu otvoriť návrh potvrdenia identity. Ocenenie a
   vydanie pasu budú potrebovať vlastné overené brány.

## Testy

`test/local-coinprint.test.js` kontroluje pokrytie, null výstupy, všetkých
kandidátov, nezávislosť, oponenta, rozpory, hashe, oblasti a reprodukovateľné
spracovanie. `test/station-collection.test.js` kontroluje ďalšiu reláciu toho
istého ID, súbežné revízie, duplicity pixelov naprieč mincami, náhľady,
zápisové zámery, prerušenia, autentifikáciu HTTP a zálohu/obnovu po doplnení.
Oprava PNG aj desktopové regresie sú teraz explicitne zaradené aj vo Windows
CI na Node 22 a 24; Linux spúšťa celý súbor. Závislosti zostávajú pripnuté.
`.gitattributes` zachováva LF kvôli byte-identickým auditným hashom aj po
Windows checkout; bezpečnostná politika Windows sa nemení.
