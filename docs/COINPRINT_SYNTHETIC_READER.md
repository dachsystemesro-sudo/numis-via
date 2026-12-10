# Izolovaná predbežná čítacia vrstva – iba syntetické dáta

Implementácia nad schváleným PR #42, commit
`28fb06d9fcaedcc156ccfe088548cb964fd1de61`. Nezapája sa do živej stanice,
archívu, zálohovania, katalógu ani rozhodovania o identite. Žiadny reálny pokus.

## Rozsah a hranice dôvery

- API prijíma iba 15 uzavretých ID vlastného generátora. Nemá upload ani vstup
  pre obrazové bajty, cestu, URL, text, letopočet, krajinu či očakávanú odpoveď.
- Aj izolovaný worker prijíma iba ID a obrázok si nanovo vygeneruje. Vstupné
  obrázky sú 800×800, orientácia je pevná; používateľské EXIF ani fotografie
  sa nedajú poslať do tohto režimu.
- Tesseract **skutočne číta pixely**, dvakrát s SPARSE_TEXT a AUTO, bez DAWG
  slovníkov a bez dodanej očakávanej odpovede. Druhý režim toho istého enginu
  nie je nezávislý algoritmus ani nezávislá fotografia.
- Samostatný geometrický proces začína pred OCR a dostáva iba sivé pixely
  a rozmery. Nedostáva text ani boxy Tesseractu. Jeho neúplnosť nezahodí
  dostupné predbežné OCR návrhy; integritné alebo sieťové zlyhanie však zastaví
  dávku. Pôvodný plný `surface-job` a jeho brány zostávajú nezmenené.
- Oba algoritmy pri kontrole používajú rovnakú fotografiu. Geometria používa
  Noto Sans; zhodný font generátora je priaznivá syntetická podmienka, nie
  nezávislý tréningový pôvod alebo presnosť na reliéfnych minciach.

Generátor vykreslí fiktívny motív a centrálnu textovú plochu. Je to úmyselne
jednoduchý prvý adaptér, **nie riešenie čítania reálnych obvodových reliéfov**.
Používa deklarovaný centrálny výrez x210 y270 w380 h260. Jeho rohy sú v pravom
disku generátora pod hranicou 0,97. Nejde o automatickú lokalizáciu. Zvyšok
mince zostáva s neznámym pokrytím. Hrana má samostatný deklarovaný typ a
nevyžaduje kruh. Táto výnimka neodblokuje identitu.

Odpoveď má vždy `identity=null`, `valuation_allowed=false`,
`passport_issuance_allowed=false`, `decision=BLOCKED`, presnosť `UNMEASURED`.
Doslovné návrhy majú `unverified_literal`. `COMPLETE_DECLARED_PATCH` znamená
iba technicky dokončené spracovanie výrezu, nikdy potvrdenie textu či identity.
Surové návrhy sa neopravujú podľa oracle generátora ani katalógu.

## Skutočne implementované lokálne API

Nový proces sa viaže iba na 127.0.0.1 a nový náhodný port. Nepoužíva port,
reláciu, token, súbory ani konfiguráciu fotografickej stanice.

| Metóda a cesta | Telo / správanie |
| --- | --- |
| GET `/local/v1/health` | Iba syntetický stav, limity a blokovanie. |
| GET `/local/v1/fixtures` | Povolené ID, bez oracle textov. |
| GET `/local/v1/cases` | ID a revízie prípadov iba v tomto sandboxe. |
| POST `/local/v1/cases` | Presne `request_id`, `photo_ids` (1–5 rôznych ID), `purpose="preliminary_visual_observation"`. Najprv uloží zdroje, ešte nečíta. |
| POST `/local/v1/cases/{id}/preliminary-observations` | Presne `request_id`, `expected_revision`, pôvodné `photo_ids`. Jedna sériová dávka; nie ľubovoľné opakovanie. |
| GET `/local/v1/cases/{id}/preliminary-review` | Pozorovania, neistoty, rozpory, hashe, technický stav. |
| GET `/local/v1/cases/{id}/resume` | Iba načítanie, žiadny nový výpočet. |
| POST `/local/v1/cases/{id}/supplement` | Presne `request_id`, `expected_revision`, jedno nové `photo_id`; iba ak už existuje uložená žiadosť a ešte nebola použitá. |
| GET `/local/v1/cases/{id}/raw/{photo_id}` | Pôvodný strojový výstup vrátane TSV prefixov, výrezu, boxov, neistôt a hashov. |
| GET `/local/v1/cases/{id}/image/{photo_id}` | Iba syntetický originál uložený v tomto prípade; pred odpoveďou overí SHA-256. |

`request_id` má tvar REQ + pomlčka + 32 malých hex znakov. Opakovaná požiadavka
s rovnakým ID a telom vráti uložený stav bez výpočtu. Iné telo s rovnakým ID
alebo nesprávna revízia znamená 409. Po výpadku sa pôvodný výpočet automaticky
neopakuje ani s novým ID.

Všetky dátové trasy vyžadujú 256-bitový token v hlavičke `X-Numis-Token`.
Host musí presne zodpovedať loopback portu; cudzí Origin je zakázaný. POST musí
mať presný vlastný Origin a JSON Content-Type. GET z vlastného prehliadača
nemusí niesť Origin, stále však musí mať tajnú hlavičku; cudzí Sec-Fetch-Site
sa zamieta. Žiadne CORS, telemetria, URL importy, verejné trasy identity,
ocenenia či pasu. UI používa textContent, token si nechá len v pamäti a
odstráni ho z fragmentu adresy; originály načítava autentifikovaným fetch
do dočasných blob URL. Obnovenie stránky vyžaduje pôvodnú súkromnú adresu.

## Uchovanie, izolácia a výpadky

Nový sandbox sa vytvorí iba na internom C: pod LOCALAPPDATA s názvom
NUMIS-VIA-SyntheticReader-UUID. Používa existujúce natívne kontroly NTFS,
vlastníka, odkazov a súkromných ACL. Nastavujú sa oprávnenia **nových** objektov;
existujúce ACL ani bezpečnostné nastavenia sa nemenia. Linux CI používa nové
0700/0600 dočasné adresáre, nie je vydávaný za test NTFS.

Každá revízia obsahuje celý prípad, originálne syntetické bajty, výsledky,
chyby, operačné ID a predošlý hash. Zápisy sú výhradne CREATE_NEW. Samostatný
receipt viaže hash revízie; oba súbory sa overujú pri čítaní. Zámer výpočtu
sa uloží pred spustením. Pád uprostred nechá stav `saved_interrupted_no_automatic_retry`.
Pád medzi dátovým súborom a receiptom nechá zachovaný nekompletný záznam a
zablokuje zápisy/obnovu na technické posúdenie; nič sa samo nemaže ani neopravuje.
Toto nie je atómová databáza s automatickou opravou po každom druhu výpadku.
Hash ani receipt nie sú podpis alebo obrana proti útočníkovi s úplným právom
prepísať všetky dáta aj doklady. Chránia konzistenciu pri deklarovanom lokálnom
modeli hrozieb; runtime a export majú navyše hashovú väzbu na kontrolovaný kód.

Prípady zachovávajú pôvod a byte/pixel SHA-256 každého záberu. Zhodné bajty,
pixely alebo odvodenie nezvyšujú počet nezávislých zdrojových skupín. Objekt B
je oddelený podľa forward generátora, nie podľa nového rozpoznávača mincí.
CONFLICT je zámerne pozmenená syntetická plocha s tvrdením „ten istý objekt“;
slúži na zachytenie rozporu. Nejde o tvrdenie, že fyzicky rovnaká minca má dva
rozdielne nápisy. Rozpory zostávajú viditeľné aj proti väčšine.

Iba rozhodujúca obrazová medzera alebo rozpor môže vytvoriť jednu neutrálnu
žiadosť o doplnok. Technická chyba, zlyhanie integrity či cudzí objekt žiadosť
o náhradnú fotografiu nevyvolá. Neúspešný doplnok zostane pri tom istom ID
prípadu; druhá žiadosť sa nevytvorí. Maximálne 5 úvodných + 1 samostatný záber.

## Limity a obmedzenia

Nezmenené: 10 MiB originál, 25 Mpx dekódovanie, 1600² pracovná plocha,
384 MiB V8 heap / 60 s / 3 MiB stdout pre izolovaný worker, 64 KiB stderr,
128 slov na OCR režim a 128 geometrických skupín. Existujúca geometria má
vlastný 64 MiB heap a 5 s; nejde o navýšenie spoločného geometrického rozpočtu.
V8 heap limit nie je OS limit celého RSS vrátane WASM/native alokácií.
Dekódované aj pracovné rozmery sú v uzavretom generátore ešte menšie.

API: 64 KiB telo, 1 MiB odpoveď, 16 spojení, 8 KiB hlavičky, najviac 32
syntetických prípadov / 64 revízií / 3 MiB snapshot. Výpočty sú sériové.
Persistencia na Windows opakovane overuje NTFS; je pomalšia než čisto pamäťový
model a jej čas sa nesmie zamieňať s časovým rozpočtom jedného OCR jobu.

Nie sú povolené skutočné fotografie, uvoľnenie 0,97, adaptácia prahov podľa
známej odpovede, prístup k zbierke, H:, živá aktivácia, merge alebo nasadenie.
Pred reálnou skúškou je potrebné nové samostatné schválenie používateľa.

## Spustenie a testy pre vývojára

`node synthetic-reader/server.mjs` vytvorí nový oddelený sandbox a vypíše
súkromnú lokálnu adresu. Nespúšťa OCR samo. `--resume NUMIS-VIA-SyntheticReader-UUID`
otvorí iba príslušný vlastný syntetický sandbox. Neukazujte token ani session
súbor na GitHube alebo v kontrolnom ZIP. Existujúce malé overené offline
závislosti a model musia byť pripravené; inferencia nič nesťahuje.

`node --test --test-concurrency=1 test/synthetic-reader.test.js` spustí lacné
kontrakty. Pri explicitnom `NUMIS_SYNTHETIC_INTEGRATION=1` prebehnú aj skutočné
čítania všetkých 15 uzavretých obrazov, NTFS/POSIX perzistencia, 1–5 záberov,
API, duplicity, rozpory, doplnok, výpadok a poškodenie syntetického žurnálu.
Žiadny test nečíta pôvodnú zbierku. Lifecycle regresie znovu používajú už
skutočne vypočítané a validované immutable výsledky; nie sú to ďalšie OCR
experimenty ani nová nezávislá fotografia. Vložené hodnoty PR #42 zostávajú
samostatnými staršími modelovými testami.
