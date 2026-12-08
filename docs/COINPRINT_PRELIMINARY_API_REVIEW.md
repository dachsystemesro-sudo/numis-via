# Predbežné obrazové pozorovania – návrh na samostatné schválenie

Stav: **DRAFT, NEIMPLEMENTOVANÉ API A ČÍTANIE, OCR REŽIM NEAKTÍVNY**.
Základ je PR #41, commit `146e9acb3d8cfc1f9973ce635176cf38276ee101`.
Táto etapa pridáva iba dokumentáciu, uzavreté syntetické modely, schémy,
diagnostiku syntetických obrazov a návrh rozhrania. Neobsahuje nový endpoint,
adaptér rozpoznávača, feature flag alebo zápis do reálnej zbierky.

## Hranice dôvery

Oddelené priestory budúceho systému:

1. **Zdrojový objekt**: nemenný originál a jeho čítanie cez existujúce bezpečné
   lokálne úložisko; meno súboru, EXIF a tvrdenie klienta nie sú dôkaz identity.
2. **Technické fakty**: dekódovanie, skutočný SHA-256 bajtov, kanonického rastra,
   rozmery, EXIF transformácia, zdrojová oblasť a hashový graf odvodení.
3. **Predbežný návrh**: doslovný text alebo obrazový znak, neistota, rozsah
   spracovania a rozpory. Žiadny návrh nie je potvrdený letopočet či nominál.
4. **Konečná identifikácia**: oddelené rozhodovanie vyžadujúce úplné dôkazy,
   nezávislé zdroje, overovací postup, platné referencie a vyriešené rozpory.
   Táto vrstva sa v navrhovanom API vôbec nesmie odblokovať.

Všetky výstupy majú `identity=null`, `valuation_allowed=false`,
`passport_issuance_allowed=false`, `decision=BLOCKED`. Technicky zhodný hash
nedokazuje pravosť mince, obsah nápisu, totožnosť objektu ani nezávislosť zdroja.

## Navrhované lokálne rozhranie – zatiaľ neexistuje

| Operácia | Účel a bezpečnostné správanie |
| --- | --- |
| POST `/local/v1/cases/{case_id}/preliminary-observations` | Odkazy na 1–5 už bezpečne zaevidovaných lokálnych obrázkov, očakávaná revízia, jedinečné ID požiadavky. Žiadny upload do internetu. |
| GET `/local/v1/cases/{case_id}/preliminary-review` | Len oddelené predbežné návrhy, technické kontroly, medzery a rozpory; nevytvára identitu. |
| POST `/local/v1/cases/{case_id}/supplement` | Najviac jedna nová fotografia pre už uloženú konkrétnu rozhodujúcu medzeru. Samostatná sériová úloha, nie šiesty obrázok v jednom jobe. |
| GET `/local/v1/cases/{case_id}/resume` | Obnoví existujúci prípad a jeho žiadosť; nespúšťa rozpoznávanie znova. |

Transport má byť iba loopback, s lokálnou autentifikáciou relácie, kontrolou
Origin/CSRF, zákazom CORS pre cudzie originy, bez telemetrie a bez externých
URL. Žiadny endpoint ani transport sa v tejto etape nevytvoril. Platný tvar
požiadavky v syntetickom modeli vráti `NOT_IMPLEMENTED`, nie OCR.

Požiadavka obsahuje iba schému, `request_id`, `case_id`, `expected_revision`,
`photo_ids` a účel. Odkazy musí server vyhľadať vo vlastnom bezpečnom registri.
Zakázané sú cesty a URL, očakávaný text/rok/nominál, katalógová identita,
ľudský predzáznam, klientské povolenie OCR a klientské tvrdenie „overené“.
`approved=true` nesmie byť aktivačný mechanizmus.

Opakované `request_id` s rovnakým hashom payloadu má v budúcom adaptéri vrátiť
už uložený stav, nie nový výpočet. Rovnaké ID s iným payloadom alebo nesprávna
revízia znamenajú konflikt bez zápisu a bez opakovania. Atómová revízia,
idempotencia, lokálna autentifikácia a procesové sandboxy sa musia otestovať
pri následnej implementácii; syntetický model ich nepredstiera ako hotový server.

## Čo by sa smelo spracovať po osobitnom schválení implementácie

Technické pozorovania nemajú vyžadovať kruh, ak ide o hranu alebo detail.
Prípadné budúce doslovné čítanie čiastočnej oblasti musí mať explicitný účel,
skutočný hash zdroja a rastra, popísanú oblasť/EXIF transformáciu, verziu enginu
a pripnutý toolchain v job manifeste. Nesmie sa potichu spustiť ako fallback
po zlyhaní existujúcej plnej analýzy. Rozsah mimo oblasti musí zostať neznámy.
Pri určenej oblasti mince sa ochranný polomer **0,97 nemení**.

Nový job by smel vrátiť iba doslovné, neopravené návrhy a neistoty.
`complete_declared_region_only` znamená úplné spracovanie deklarovaného výrezu,
nie dôkaz celého písmena, nápisu, strany mince alebo identity. Znak pri hranici
sa nesmie automaticky vyhlásiť za šum alebo zahodiť. Výrezy a rozvinutia
nepredstavujú nové nezávislé fotografické dôkazy.

Tento budúci spôsob čítania je **iba návrh**. Existujúci `surface-job` sa
nemení a naďalej nečíta pri neistej hranici alebo radiálnom pásme.

## Schémy a výstupný kontrakt

Strojové návrhy sú v `design-lab/preliminary/*.schema.json`. Prísne povoľujú
iba uvedené polia. Skúšobný vyhodnocovač podporuje iba použité lokálne kľúčové
slová a jeden pripnutý lokálny `$ref`; nie je produkčným JSON Schema serverom.
Uzavreté `SYNTHETIC_STUB_*` a `synthetic_same_region` sú **označenia testov**,
nie názvy skutočného OCR alebo osvedčenie pôvodu. Pri budúcom adaptéri musia byť
nahradené serverom doloženými identifikátormi metód a registráciou oblastí,
viazanými na schválený job manifest; nie klientskymi tvrdeniami.

Každý návrh viaže ID fotografie, SHA-256 originálu a kanonických pixelov,
rozmery/kanály/orientáciu, súradnicový priestor, výrez, stav pokrytia,
metódu, doslovný návrh a hash väzby. Kanonický hash rastra obsahuje prefix
`oriented-srgb-u8-dimensions/1:width:height:channels` a bajty orientovaného sRGB
rastra. Samotné pôvodné EXIF označenie nesmie vytvoriť nový zdroj nezávislosti.

SHA-256 nie je elektronický podpis ani potvrdenie pravdivosti. Zmenený text
s novým konzistentným hashom sa stále môže stať len **neovereným návrhom**;
integritná kontrola nemá predstierať sémantické rozpoznanie.

## Rozpočty a úložisko

- 1–5 úvodných fotografií; najviac jedna neskoršia doplňujúca. Zachová sa teda
  najviac šesť originálov v prípade, ale doplnenie sa spracuje samostatne.
- Nezmenené obmedzenia jednotlivého obrazového jobu: 10 MiB originál,
  25 Mpx dekódovanie, 1600² pracovný raster, 384 MiB / 60 s / 3 MiB stdout,
  128 OCR a 128 geometrických skupín, existujúce oddelené geometrické procesy.
- Požiadavka najviac 64 KiB pred JSON parsovaním; predbežná odpoveď najviac
  1 MiB, najviac 128 návrhov na jeden zdroj a 640 v päťfotografickej odpovedi.
  Tieto nové stropy návrhu nezvyšujú rozpočet jednotlivého rozpoznávača.
- Sériové spracovanie, žiadne automatické opakovanie po chybe/limite. Hlásený
  čiastočný výstup nesmie odblokovať identitu. Originály sa neprepisujú.
- Budúce prípady majú byť v novom súkromnom NTFS priestore mimo repozitára,
  s existujúcimi kontrolami vlastníka, odkazov a integrity. Zápis do zbierky
  a na H: nie je súčasťou tohto návrhu ani jeho aktuálnych testov.

## Samostatné schválenie

Na posúdenie sa predkladá: izolovaný lokálny adaptér tohto API, práca iba
na kontrolných kópiách, doslovné neoverené pozorovania, prípadový workflow
a nižšie uvedené bezpečnostné regresie. Najprv by sa implementoval a otestoval
iba na syntetických dátach. Aktuálny PR taký adaptér **neimplementuje**.

Súhlas s návrhom ani jeho neskoršou implementáciou by nepovolil siedmy reálny
pokus, zapnutie živej stanice, import do zbierky, zápis na H:, cloudový upload,
ocenenie, pas, merge alebo produkčné nasadenie. Tieto veci zostávajú blokované
a prípadný reálny pokus potrebuje nové, samostatné schválenie.
