# Lokálna fotografická stanica (draft)

Nadväzuje na Private Collection Archive v PR #30. Nevykonáva identifikáciu,
ocenenie, upload ani verejný import. `identity=null`, `valuation_allowed=false`.

## Spustenie dvojklikom

1. V tomto rozbalenom projekte otvorte **NUMIS-VIA-FOTO.cmd**. Vyžaduje sa
   existujúci Node.js 22/24 a už nainštalované zamknuté závislosti projektu.
   Spúšťač nič neinštaluje. Nespúšťajte ho ako správca.
2. Otvorí sa lokálna stránka. Konzolu nechajte otvorenú; ukončenie je Ctrl+C.
   Pri obsadenom porte sa druhá stanica nespustí. Nepripájajte port k internetu.
3. Použite **Pripojiť Samsung**. Telefón musí byť odomknutý a v režime MTP/PTP
   podporovanom Windows Portable Devices. Zariadenie Samsung musí byť práve jedno
   a musí poskytovať jednoznačný priečinok DCIM/Camera. Nepoužíva sa písmeno disku.
4. Položte jednu mincu. Stlačte **Nová minca**, až potom fotografujte. Zábery,
   ktoré existovali pred začiatkom relácie, sa automaticky neprevezmú.
5. Počkajte na náhľady, stlačte **Ukončiť fotografovanie mince** a skontrolujte
   každý označený náhľad. Odznačte nesúvisiace alebo nejasné zábery. Potvrďte,
   že označené zábery patria tej istej fyzickej minci, a uložte mincu.
6. Až po vyriešení relácie vymeňte mincu a otvorte ďalšiu reláciu.

**MTP časovanie nie je dôkaz príslušnosti k minci.** Aj kandidáti prijatí počas
relácie vyžadujú potvrdenie človeka. Odpojenie, zmena alebo zmiznutie objektu
zastaví zber a presunie reláciu do kontroly. Po reštarte otvorená relácia tiež
prejde do kontroly. Neskoré zábery mimo otvorenej relácie sa nepriradia novej
minci automaticky. V prípade potreby ich zvoľte explicitne v ručnom režime.
Neoznačené zábery aj celá nepriradená relácia zostávajú lokálne zachované.

## Jedna minca, potom päť

Prvý potvrdený skúšobný import stanice povoľuje jednu mincu. Pred ďalšími
importmi pripojte druhý fyzický disk s NTFS a použite **Záloha a skúška obnovy**.
Zvoľte existujúci krátky rodičovský priečinok, ideálne koreň cieľového disku.
Stanica vytvorí nový súkromný `NVB-UUID` s presnou kópiou archívu a manifestom
SHA-256. Existujúce dáta ani ACL nemení. Na primárnom disku vytvorí nový
`NVR-UUID`, obnoví kópiu a overí všetky súbory aj API archívu.

Kontroluje fyzické extenty diskov: iné písmeno alebo iný oddiel na rovnakom
disku nestačí. Nepodporovaný disk, chýbajúci disk, exFAT, narušená záloha,
neúplná minca či zmena archívu mimo stanice zablokujú pokračovanie.
Záloha nesmie byť v repozitári. Dlhá cesta sa odmietne pred kopírovaním.
Čiastočné výsledky pri chybe zostanú zachované a nie sú úspešnou zálohou.

Jedna overená záloha umožní najviac päť ďalších samostatne potvrdených mincí.
Pred každým z nich sa znova overí disk, manifest, obnovená kópia a stav zbierky.
Úplná kontrola NTFS a celej histórie môže trvať niekoľko minút; počas operácie
neodpájajte disky a nespúšťajte súbežne iný importér zbierky.
Po každej sérii vytvorte novú zálohu, aby obsahovala aj práve prijaté mince.
Záloha prázdnej zbierky dokazuje iba obnovu prázdnej zbierky.

## Ručný režim z priečinka

Ak MTP nefunguje, zvoľte **Ručný režim – vybrať priečinok**. Použite lokálny
priečinok, do ktorého ste skopírovali fotografie cez Prieskumník, pričom originály
v telefóne zostali zachované. Stanica neobchádza blokovanie Windows.
Nové súbory sa preberajú počas relácie. Historické súbory prevezmite cez
**Vybrať existujúce fotografie z priečinka** po otvorení relácie a označte
iba zábery jednej mince. Nasledujú rovnaké kontroly a potvrdenie náhľadov.
Zdrojový priečinok sa nemení; nie sú podporované odkazy ani nehydratované
cloudové súbory. Systém môže pri čítaní aktualizovať čas posledného prístupu;
program nemení obsah, čas vytvorenia ani čas poslednej úpravy originálov.

## Uloženie a integrita

- Pracovné relácie a technický denník: `%LOCALAPPDATA%\NUMIS-VIA-Station`.
- Zbierka cez existujúce API: `%LOCALAPPDATA%\NUMIS-VIA-PrivateCollection`.
- Nové objekty sú súkromné NTFS objekty aktuálneho používateľa a SYSTEM;
  dedené verejné oprávnenia, odkazy a hardlinky sa odmietajú. Šifrovanie týmto
  nie je implementované; správca počítača nie je súčasťou modelu izolácie.
- Dve nezávislé otvorenia zdrojového WPD streamu v `STGM_READ` musia mať rovnaký
  SHA-256, veľkosť a stabilné metadáta. Telefón neposkytuje vlastný nezávislý
  kryptografický checksum; zhoda dvoch čítaní sa za taký dôkaz nevydáva.
- Nasleduje úplné dekódovanie, kontrola duplicitných bajtov aj pixelov, bezpečné
  nové lokálne uloženie a opätovný SHA-256. Náhľad je odvodená lokálna JPEG
  kópia, originálne bajty sa nemenia. Limity a formáty vychádzajú z PR #30
  (1–30 záberov, 10 MiB na originál, minimálne 512×512).
- Denník je append-only s reťazcom hashov; zápis zámeru predchádza volaniu
  `addPhotos`. Pri výpadku počas importu zostane `import_pending` a ďalšie
  mince sú blokované do diagnostiky. Automatické opakovanie, vymazanie alebo
  priradenie čiastočných výsledkov inej minci sa nevykoná.
- API zbierky vytvára kartu a technický report. Deník relácie zaznamenáva aj
  overenie prenosu a potvrdený výber. Záloha má manifest a lokálny report obnovy.
- Webserver počúva iba na 127.0.0.1:47831. API a náhľady vyžadujú náhodný token;
  kontroluje Host, Origin a Fetch Metadata, nemá CORS ani uploadové rozhranie.
  Token je lokálne v relácii prehliadača; verejne ho nezdieľajte.
- Natívny pomocník sa zostavuje lokálnym systémovým .NET kompilátorom. Nie je
  podpísaný; kontrola hashov zdroja a binárky nenahrádza podpis vydavateľa.
  Nevykonáva PowerShell skript, Bypass, Unblock-File ani zmenu bezpečnostných
  nastavení. Ak Windows program zablokuje, zastavte sa a blok neobchádzajte.

## Overenie a hranice skúšky

`node --test test/photo-station.test.js` testuje jednu a následne päť
**syntetických** mincí so skutočným dekódovaním, NTFS ACL, lokálnym kopírovaním,
SHA-256 a API zbierky. V scenári druhej jednotky je iba topológia fyzických
diskov nahradená testovacím adaptérom. Produkčné UI taký vstup neprijíma.
Súčasťou sú chyby prenosu, odpojenie, oneskorenie, opätovné spustenie, ručný
import, chybná záloha, duplicity, prehliadačové obmedzenia a neistý import.
Windows CI beží s Node 22 aj 24; Linux overuje prenosnú logiku.

Lokálne pozorovania 2026-12-03: Samsung SM-C101 bol rozpoznaný cez WPD a
inventár DCIM/Camera sa podarilo prečítať. Pred skúškou prenosu sa telefón
odpojil; úspešný fyzický prenos ani skúška jednej/pätice reálnych mincí zatiaľ
nie sú doložené. Druhý fyzický NTFS disk bol rozpoznaný a obnovu aktuálneho
prázdneho archívu sa podarilo overiť. Súkromné fotografie, cesty a identifikátory
zariadení nie sú súčasťou PR.

Natívne rozhrania vychádzajú z dokumentácie Microsoft:
[read-only WPD Open](https://learn.microsoft.com/en-us/windows/win32/api/portabledeviceapi/nf-portabledeviceapi-iportabledevice-open),
[GetStream](https://learn.microsoft.com/en-us/windows/win32/api/portabledeviceapi/nf-portabledeviceapi-iportabledeviceresources-getstream),
[physical disk extents](https://learn.microsoft.com/en-us/windows/win32/api/winioctl/ni-winioctl-ioctl_volume_get_volume_disk_extents).
Poradie COM metód a PROPERTYKEY bolo porovnané s verejnými hlavičkami
[Microsoft win32metadata](https://github.com/microsoft/win32metadata/tree/main/generation/WinSDK/RecompiledIdlHeaders/um):

| Hlavička kontrolovaná 2026-12-03 | SHA-256 získaného obsahu |
| --- | --- |
| PortableDeviceApi.h | 693e124f9062d29c136a3212c670797bdc307d47eed9f05c9b41d900d208cbf8 |
| PortableDeviceTypes.h | c9b13d2afd5b1a83fa1cc352003ed0eca61003d10fe7b33a120411c6273f2061 |
| PortableDevice.h | 98b34d7389faafb3fd61d4488f74c7be49b31222a0b2e70541f095b2adadab8d |

Originálne SDK hlavičky, skompilované binárky, testovacie fotografie, lokálne
denníky a zálohy sa do repozitára neposielajú.
