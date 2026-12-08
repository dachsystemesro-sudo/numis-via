# Skúšobný postup predbežných pozorovaní

Toto je syntetická skúška návrhu, nie meranie OCR alebo slepý test reálnych mincí.
Texty AB, AC, A? a 37 sú pripravené testovacie vstupy; obrazový rozpoznávač ich
nevytvoril. Nepoužíva sa očakávaný nápis, známy rok ani používateľský predzáznam.

## Uzavretá skúšobná sada

Desať záznamov obrázkov má deväť rôznych bajtových obsahov: šesť dopredne
vykreslených expozícií objektu A (piata úvodná + jedna voliteľná doplňujúca),
jeden odlišný objekt B, jedna skutočná odvodenina A1, jedno bezstratové iné
uloženie tých istých pixelov a jeden opätovný odkaz na presne tie isté bajty.
Pôvod a závislosti sú pravdou **syntetického generátora**; nedokazujú nezávislosť
skutočných fotografií. Osobné fotografie sa nenačítavajú.

Každá fotografia má vlastné ID odkazujúce na obsah, zdrojovú udalosť, skupinu
pôvodu, rodičovskú odvodeninu, SHA-256 originálu a kanonických pixelov,
rozmery/orientáciu a deklarovaný typ záberu. Rôzny hash ani EXIF čas sám osebe
nestačia. Bajtové/pixelové duplicity a známe odvodenia sa počítajú do tej istej
zdrojovej skupiny. Dve metódy na jednej fotografii sú stále jeden zdroj.

**70 prípadových scenárov:** 14 situácií × 1–5 úvodných fotografií. Tie isté
syntetické obrázky sa zámerne opakovane používajú v rôznych stavových testoch;
70 nie je počet nezávislých fotografických dôkazov.

| Situácia | Očakávanie |
| --- | --- |
| Dostupné neoverené návrhy | Žiadna zbytočná žiadosť o fotografiu; žiadna identita |
| Rozhodujúca obrazová medzera | Uložiť jedinú neutrálnu žiadosť o jeden konkrétny detail |
| Iba nepovinná medzera | Zostať pri dostupných pozorovaniach, nežiadať záber |
| Neúspešné doplnenie | Uchovať všetko, uložený nevyriešený prípad, žiadna druhá žiadosť |
| Užitočné doplnenie | Uzavrieť iba obrazovú medzeru; číslice nie sú automaticky rok |
| Rozpor AB / AC | Zachovať oba návrhy aj po ďalšom AB; väčšina nerozhoduje |
| Odvodenina / rovnaké bajty / rovnaké pixely | Žiadne falošné zvýšenie nezávislosti |
| Iný objekt | Oddeliť nesprávny záber; nepoškodiť predchádzajúce návrhy |
| Nezhoda SHA-256 | Oddeliť záber na technickú kontrolu; nenahrádzať ho automaticky |
| Neistá korešpondencia oblastí | Nespájať texty len podľa názvu poľa |
| Neistý doslovný návrh A? | Nepremeniť ho na AB podľa iného záberu |
| Opätovné otvorenie | Rovnaké ID, fotografie, návrhy, konflikty, použitá žiadosť a história |

História je append-only reťaz udalostí s predchádzajúcim hashom a samostatne
uchovanou účtenkou koreňového hashu. Test zahŕňa reálny zápis a čítanie
**syntetického** denníka v novom dočasnom priečinku. Reťaz nie je digitálny
podpis a nezabráni falšovaniu, ak útočník ovláda denník aj dôveryhodnú účtenku.
Budúci atómový súkromný backend nie je týmto súborovým testom implementovaný.

## Bezpečnostné a používateľské regresie

Testy odmietajú očakávané texty, cesty/URL, klientskú aktiváciu, neplatné revízie,
opakované ID, viac než päť fotografií v požiadavke, viac než 128 návrhov na
fotografiu, zmenené hashové väzby, zamenený raster/oblasť a pokusy o odblokovanie
identity, oceňovania, pasu alebo globálneho pokrytia. Konzistentný hash nikdy
nepovyšuje neoverený doslovný návrh na pravdu.

Prototyp rozhrania sa testuje aj spustením skutočného vloženého JavaScriptu
v minimálnom DOM testovacom modeli: zachovanie ID a fotografií po doplnení,
obnova, všetkých 70 stavov, rozdiel medzi technickými kontrolami a textom,
HTML a smerové riadiace znaky, veľké ovládacie prvky a meraný kontrast palety.
To nenahrádza test v prehliadači, čítačke obrazovky ani skúšku so seniormi.
Žiadny zo skúšobných ovládacích prvkov nenahráva súbory alebo volá OCR.

## Obrazová diagnostika

36 kontrol: tri odstupy reliéfnych ťahov od okraja (4/8/16 px) × tri typy
uloženia/osvetlenia × štyri kombinácie: bez oboch javov, iba ťahy, iba lem,
ťahy s lemom. Rámec a polomer dodáva generátor; nejde o novú skúšku lokalizácie.
Posudzujú sa pôvodné pixely, rezíduá okna 11×11 a 8-susedné komponenty.
Pozitívny nález spojenia vyžaduje prekrytie rovnakého komponentu s nezávisle
označenými ťahmi aj referenčným obvodom. Nepreskúmané oblasti sú neznáme.

Pri 8 px sa bezstratový kontrolný obraz nespojí, kým obidve telefónne emulácie
spojenie vytvoria pri stále bezpečne položených pôvodných ťahoch. Pri 4 px je
časť podpory skutočne mimo 0,97 a nesmie sa povoliť. Aj samotný lem bez písmen
môže vyvolať presah; malé hraničné komponenty navyše môžu zastaviť kontrolu
skôr. Nepripisuje sa každé odmietnutie jedinému mechanizmu.

Párové rozdiely po dekódovaní s lemom/bez lemu sú obrazové kontrafaktuálne
diagnostiky, nie lineárny rozklad JPEG ani dôkaz čitateľnosti písmena. Nevytvára
sa náhrada originálu, neodstraňujú sa ťahy a nemení sa hranica 0,97 ani guard.

## Pred budúcim čítaním – ešte potrebné skúšky

Po osobitnom schválení implementácie by nasledovali testy transportnej
autentifikácie/CSRF, atómových revízií, idempotencie, zmien súborov počas čítania,
NTFS odkazov a ACL, EXIF 1–8, animovaných/malformovaných vstupov, reálnych
časových/pamäťových limitov, sieťového zákazu, surového TSV a geometrického
oponenta. Až potom by sa predkladal samostatný návrh reálneho pokusu.

Žiadny siedmy pokus, reálna zbierka, živá stanica, H:, produkcia alebo nový
OCR režim nie sú súčasťou aktuálneho spustenia. Súpis 110 existujúcich runtime
súborov je hashovo pripnutý k PR #41 a overuje sa ako nezmenený.
