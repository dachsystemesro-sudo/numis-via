# Použiteľnosť lokalizácie nad PR #40

## Rozsah a príčiny

PR #40 používal gradientové hlasovanie. Na členitom podklade sa kontrolovali
kandidáti v poradí skenovania a rozpočet sa mohol minúť na hrany pozadia.
Nový doplnkový návrh prechádza 15 jasových prahov v oboch polaritách a hľadá
kruhové súvislé oblasti. Neprijíma ich sám: všetky pôvodné podmienky gradientu,
kontrastu, 96 lúčov, polarity, viditeľnosti a jednoznačnosti zostávajú.
Pôvodná úspešná cesta zachováva svoj kruh. Z 2048 hrubých kontrol je 64
rezervovaných pre doplnkovú cestu; spoločný rozpočet zostáva 2048 hrubých
a 1000 spresňujúcich kontrol. Pretečenie zoznamu 64 oblastí blokuje výsledok.
Negatívny nález viacerých diskov alebo odrezanej mince sa doplnkovou cestou
neobchádza. Proces zostáva 3 s, 64 MiB + 8 MiB, raster najviac 640².

Oponentský test odhalil slabý druhý disk s kontrastom 26, ktorý vytvoril návrh
iba na jedinom jasovom prahu. Predvýber podľa aspoň dvoch prahov by ho zahodil
a nesprávne deklaroval jediný disk. Tento predvýber je odstránený: **aj návrh
z jediného prahu musí byť geometricky preverený**. Dodatočný negatívny prípad
je súčasťou regresií, celého benchmarku aj vizuálneho balíka. Zmena nezvyšuje
rozpočet; ak sa všetky relevantné návrhy doň nezmestia, výsledok je BLOCKED.

Pôvodná kontrola hranice zamieňala ľubovoľný lokálny kontrast pozadia za
alternatívny obvod. Nová schéma `coin-boundary-verification/2` zisťuje prechod
medzi nezávisle zmeranými vnútornými/vonkajšími úrovňami jasu a overuje jeho
kruhovú geometriu. Päťbodový tangenciálny medián slúži **iba detekcii hranice**.
Nevytvára filtrovaný zdroj pre OCR ani radiálnu kontrolu. Ich vstupné pixely
ostávajú pôvodné. Meranie sa nepoužíva na rozhodnutie, ktorý znak je šum.

Zachované sú tolerancie: kontrast 24, chyba fitu 0,012, chyba návrhu 0,02,
96 lúčov, 97 radiálnych bodov, tri priestorové záznamy na lúč. Chýbajúci či
viacnásobný prechod v povolenom geometrickom koridore, druhý uzavretý obvod,
neúplná diagnostika, chýbajúce zdrojové pixely alebo geometrický rozpor blokujú
spracovanie. Hranica čítania 0,97 sa nemení. Kruhový fit sa nepretavuje do
nového maskovacieho kruhu: `proposal_adjusted=false`, neznáme pokrytie zostáva.

## Prečo čistý disk skončí na radiálnej kontrole

Prázdny disk obsahuje nulový očakávaný text. `radial_text_band_not_found` je
správne zdržanie sa textového výsledku, nie chyba lokalizácie. Metrika
pokrytia znakov je preň `null`, nie 0 ani 100 percent.

Pri drobnom obvodovom nápise je iná príčina: rezíduum voči priemeru 11×11
vytvorí kontrastnú odozvu aj v okolí ťahov a lemu. Ich odozvy sa môžu spojiť
do jedného komponentu, ktorý presiahne 0,97. Tým vznikne konzervatívne
`radial_support_outside_safe_domain`, hoci časť skutočného nápisu je vo vnútri.
Ani úplná geometrická kontrola fyzickej hranice nedokazuje, že sa smie časť
takého komponentu zahodiť. Táto zmena ho preto **neodstraňuje ani neignoruje**.
Výber minimálnej šírky pásma pri okraji rastie smerom do dostupnej domény;
nezmenený nemaskovaný kontrolór musí naďalej prijať celý získaný rozsah.
Spojenie ťahov s lemom zostáva evidovaným blokátorom pre ďalší vývoj.

## Samostatné merania

`scripts/usability-benchmark.mjs --check` vytvorí **241 syntetických scén**:
240 vyvážených základných prípadov a osobitnú kontrolu slabého druhého disku.
Základná matica obsahuje
šesť podkladov (jednofarebný, koberec, drevo, textúrovaný stôl, zvislé línie,
zmiešaná textúra) × štyri podmienky (rovnomerné/nerovnomerné svetlo, emulovaný
JPEG telefón, slabé svetlo s rozmazaním a JPEG). Každá z 24 podmienok obsahuje
dva prázdne, dva stredové a dva obvodové zábery a štyri negatívne kontroly
(bez mince, viac diskov, odrezaný disk, znak pri nebezpečnom obvode).
Podmienka drevo / rovnomerné svetlo má navyše slabý druhý disk: jej menovateľ
je 11 namiesto 10. Celkovo je 97 negatívnych kontrol; všetky počty sú výslovné.

Označenia a podporné pixely znakov vzniknú dopredne pred inferenciou. Engine
dostáva iba obraz. Presná PR #40 verzia lokalizátora, hranice a výberu pásma
je uložená a hashovo pripnutá pre opakovateľné porovnanie na rovnakých scénach.
Pôvodných 104 scén nie je denominatorom nového merania: ide o novú testovaciu
sadu. Nemožno miešať historické počty ani manuálne zadané radiálne intervaly
s výsledkom automatického reťazca.

Merajú sa oddelene:

| Stupeň | Čo sa skutočne hodnotí |
| --- | --- |
| Lokalizácia | Správny jediný kruh; chyba stredu a polomeru voči pravde generátora najviac 3 px |
| Hranica | Stav algoritmu a nesprávna konzistencia; chyba obvodu `center_error + radius_error <= 3 px` |
| Znaky | Každý podporovaný pixel a počet úplných znakov v maske a pásme; pri chýbajúcom pásme pokrytie nie je známe |
| Odmietnutie | Koľko z deklarovaných negatívnych scén sa nedostalo cez obe brány |
| Riziko | Nesprávna lokalizácia negatívnej scény, nesprávna konzistencia, orezané znaky pri prijatom pásme a nebezpečné dokončenie brán |

Každý pomer obsahuje čitateľa a menovateľa; podmienky fotografovania sú
vykázané samostatne. Diagnostické meranie pásma prebieha aj pri neistom
obvode **iba v hodnotiacom nástroji**. Produkčný prototyp pri neistom obvode
OCR nespustí. Dokončenie dvoch geometrických brán nie je úspešné OCR ani
prijatie identity. Každý výsledok zostáva BLOCKED.

JPEG a svetlo sú emulácie, nie dáta z konkrétneho lacného telefónu. Pri JPEG
sa meria geometrické pokrytie dopredných šablón pred degradáciou v rovnakých
súradniciach; nedokazuje sa čitateľnosť rozmazaných ťahov ani správnosť písmen.
Nula pozorovaných chybných prijatí v malej syntetickej sade nie je dôkazom
nulového rizika v reálnom svete. Reálna presnosť zostáva NOT_MEASURED.

## Vizuálna kontrola a ochrana

`node scripts/usability-review.mjs <číslo-PR>` na čistom commite vytvorí celý
offline prehľad s pravdou generátora, pôvodnými vstupmi, porovnaním PR #40
a novej verzie, zväčšeniami, každým výsledkom, CSV, plánmi a SHA-256. Nástroj
neprijíma cestu k fotografii. Nie je to kontrolér siedmeho reálneho pokusu.

Do ZIP idú iba syntetické dáta, porovnania, správy, návrhy a súčty. Zbierka,
živá stanica, reálne fotografie a H: sa neotvárajú. Vizuálny súhlas čaká.
Návrh práce s 1–5 fotografiami a návrh predbežného čítania sú v samostatných
dokumentoch; zmena ich prevádzkového správania sa neimplementuje bez schválenia.
