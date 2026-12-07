# Zástupca fotografickej stanice

Zástupca **NUMIS VIA – Fotografická stanica** spúšťa lokálny natívny GUI
spúšťač. Ten používa absolútnu cestu k existujúcemu Node.js a projektu.
Nezávisí od aktuálneho priečinka, otvoreného terminálu ani prostredia Codexu.
Vlastná ikona NV sa zostavuje z `assets/numis-via-station.svg` do ICO.

Pri prvom spustení sa vytvorí jediná lokálna služba na 127.0.0.1:47831 a
samostatné okno Chrome/Edge v režime aplikácie. Ďalšie spustenie overí
inštanciu cez náhodný token v súkromnom prevádzkovom priečinku
`%LOCALAPPDATA%\NUMIS-VIA-StationRuntime` a aktivuje rovnaké okno. Súbežné
spustenia serializuje používateľský mutex a otváranie okna sa zlučuje.
Neznáma služba na obsadenom porte sa neukončuje ani nenahrádza.

Prevádzkové záznamy zostávajú zachované. Po skončení služby alebo reštarte
Windows sa starý token nepoužije ako dôkaz novej inštancie; nová služba dostane
nový token a identifikátor. Zástupca neobsahuje token, PID ani dočasnú URL.
Otvorenie aplikácie nečaká na USB zariadenie. Samsung sa pripája existujúcim
tlačidlom v stanici.

Spúšťač nevykonáva import, zálohu, úpravu karty, mazanie, registráciu služby,
automatický štart pri prihlásení ani zmenu bezpečnostných nastavení.
Archív, fotografia, denník a disk H: nie sú jeho výstupným cieľom.
Prístupové kontroly servera ostávajú platné aj pre otvorenie okna.

Testy pokrývajú opakované a súbežné otvorenie, zatvorené okno, nejednoznačné
okná, väzbu prevádzkových záznamov a autentifikáciu endpointu.
Lokálna skúška navyše overuje ShellExecute zástupcu, jediný proces/okno a
studený štart s novým procesom bez PATH a premenných Codexu.
Skutočný reštart počítača je samostatná skúška vyžadujúca ukončenie otvorených
programov; úspešná simulácia studeného štartu sa za skutočný reštart nevydáva.
