# Kontrola hranice mince – syntetický prototyp nad PR #39

Historický návrh PR #40. Následnú zmenu merania a jeho obmedzenia opisuje
[COINPRINT_USABILITY.md](COINPRINT_USABILITY.md); historické výsledky sa nesmú
považovať za merania novej verzie.

Pôvodný lokalizátor navrhuje kruh hlasovaním gradientov na zmenšenom,
rozmazanom obraze. Radiálna ochrana PR #39 kontroluje lokálny kontrast
nemaskovaných pixelov, nie význam komponentov. Ani jeden krok nedokazuje,
že hranica lemu a pozadia je jednoznačná. Neistý pixel sa nesmie vyhlásiť za šum.

## Nová brána pred čítaním obvodového nápisu

`analyzeSurface` pre líc/rub a `inscription` teraz používa aj
`boundary-verification.mjs`. Kontroluje skutočné nemaskované sivé pixely.
Na 96 vopred určených lúčoch skúma 97 radiálnych bodov 0,88–1,04;
trojice vzoriek na oboch stranách tvoria mediánový kontrast. Rozsah nad 0,97
je **iba diagnostika hranice**, nie povolenie čítať text mimo bezpečného pásma.
Pre každý lúč ostáva počet prechodov a najviac tri priestorové záznamy;
skrátenie diagnostiky výslovne blokuje výsledok.

Obrazová kontrola vyžaduje jeden kontrastný prechod s rovnakou polaritou na
každom lúči. Samostatný algebraický fit kruhu overuje geometriu získaných
bodov oproti pôvodnému návrhu. Pôvodný kruh sa **nemení**. Alternatívny lem,
chýbajúca podpora, slabý kontrast, odrezaná kontrolná oblasť alebo nesúlad
znamenajú `coin_boundary_unverified`, bez spustenia OCR a čítania geometrie.
Diagnostika radiálnej ochrany sa pritom uchová. Konzistentná hranica nikdy
nepotlačí jej neistý fragment ani neodblokuje identitu.

Výrez pre túto bránu obsahuje kontrolný okraj `ceil(radius * 0.04) + 6`
detekčných pixelov, obmedzený skutočnými hranicami fotografie. Biela maska
ostáva tá istá; na kontrolu sa používa jej nemaskovaný podklad. Žiadne
vymyslené pozadie, odstraňovanie šumu alebo zahadzovanie jednotlivých znakov.
Pôvodná neistota obvodu ostáva 3 detekčné pixely a maximálny textový polomer 0,97.

## Integrita a obmedzenia

Diagnostika obsahuje SHA-256 sivého rastra, rozmery, masku, súradnice,
kontrast, alternatívy, fit a dôvody blokovania. `boundary_binding` viaže
originál, odvodený PNG, nemaskovaný raster, zdrojový výrez a EXIF orientáciu.
Každý následný polárny pás obsahuje aj hashe hranice a jej väzby. Rodičovský
proces overuje redundantné súradnice, fit, rozhodnutie a väzby.

Kontroly používajú jednu fotografiu. Geometrický fit a obrazové profily
zdieľajú prechody; nie sú nezávislými zdrojovými dôkazmi. Lokalizačné hlasovanie
je odlišný algoritmus. 96 lúčov nepotvrdzuje každý pixel obvodu: nepreskúmané
pokrytie ostáva neznáme aj pri `consistent`. Význam písmeno/lem/šum/odlesk
sa netriedi. Skutočná presnosť nie je meraná. Zvýšená konzervatívnosť môže
odmietnuť reliéfny lem aj čitateľné znaky pri obvode; nesmie sa maskovať úspechom.

Existujúci 60 s / 384 MiB proces, 1600² raster, 128 OCR/128 geometrických
skupín a oddelené podprocesy ostávajú nezmenené. Nová diagnostika má najviac
96 × 3 prechodov, 96 × 97 × 6 odberov. Detail/hrana nepotrebujú kruh.
Staršia cesta `analyzePhoto` sa nemení; táto brána je určená pre povrchový modul.

## Reprodukcia bez súkromných údajov

Spustiť testy podľa `.github/workflows/offline-coinprint.yml` sériovo.
`node scripts/boundary-verification-review.mjs <číslo-PR>` na čistom commite
vytvorí 104 syntetických scén: 12 kontextov × 4 rotácie × 2 polarity a osem
nezávisle dopredne vytvorených znakových scén. Generátor nemá vstup pre súbor,
fotografiu, predzáznam alebo očakávaný text. Pravda generátora sa ukladá pred
analýzou a nejde do automatického kontrolóra. Jednotkový kandidát z pravdy je
výslovne oddelený od automatickej lokalizácie.

HTML porovná zdroj, navrhnutý obvod, hranicu 0,97, konkurenčné prechody,
profil a dve rovnaké zväčšenia pôvodných/označených pixelov. ZIP pre nezávislú
kontrolu obsahuje kompletné syntetické výsledky, správu a SHA-256. Vizuálne
schválenie čaká na človeka. Siedmy reálny pokus sa nespúšťa ani nepripravuje
ako automatické pokračovanie. Identita, oceňovanie a pas ostávajú BLOCKED.
