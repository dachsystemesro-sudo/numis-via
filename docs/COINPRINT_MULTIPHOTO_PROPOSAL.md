# Návrh spracovania jednej až piatich fotografií – NEIMPLEMENTOVANÉ

Tento dokument neaktivuje import, agregáciu dôkazov ani nový reálny pokus.
Identita=null, valuation_allowed=false, vydanie pasu=false vo všetkých fázach.

Každá fotografia by mala samostatné ID, SHA-256 originálu a pixelov, deklarovaný
typ záberu, odvodené súradnice a hashový graf, verziu enginu, limity, stavy
lokalizácie/hranice/pásma a doslovné pozorovania. Každý výpočet by sa vykonal
samostatne s doterajšími limitmi; 1–5 snímok nemá násobiť súbežnú spotrebu
pamäte ani spúšťať automatické opakovania.

| Počet | Navrhované využitie | Čo počet NEDOKAZUJE |
| --- | --- | --- |
| 1 | Zachovať jednotlivé pozorovania a presne pomenovať chýbajúce pohľady | Nezávislé potvrdenie, identitu ani pravdivosť deklarovaného typu |
| 2 | Druhá pôvodná expozícia relevantného detailu alebo opačná strana | Dve úpravy tej istej fotografie nie sú dva zdroje |
| 3 | Doplniť detail rozhodujúceho znaku a porovnať jeho čitateľnosť | Väčšina nesmie prehlasovať rozpor alebo chýbajúce znamienko |
| 4 | Doplniť ďalší uhol osvetlenia či hranu podľa konkrétnej medzery | Hrana nemusí obsahovať kruh a nedáva dôkaz letopočtu |
| 5 | Cielená doplnková fotografia na poslednú dôkazovú medzeru | Samotné naplnenie piatich slotov neznamená pripravenosť |

Spájanie by bolo podľa konkrétneho znaku a jeho zdrojových závislostí, nikdy
podľa jediného spoločného skóre mince. Príklady: nejasný rub nedá dôkaz roku
ani ho nepokazí na čitateľnom detaile; rozporné roky z dvoch záberov však
zablokujú potvrdenie roku a identity, kým sa spor nezávisle nevyrieši.
Fotografia s poškodenou integritou sa izoluje celá. Fotografia s lokálnou
nečitateľnosťou nepridáva dôkaz príslušného znaku. Chýbajúce pohľady sa
nevypĺňajú podľa väčšiny, katalógu alebo informácie vlastníka.

Presné bajtové/pixelové duplicity sú iba jeden zdroj. Odlišný hash, EXIF čas
alebo odlišná expozícia nezaručujú nezávislosť: treba zachovať skupinu pôvodu
a odvodení a overiť, že snímky naozaj zobrazujú tú istú mincu. To zostáva
samostatným, človekom overiteľným tvrdením. Neistá príslušnosť do relácie sa
karantenizuje bez kopírovania pozorovaní medzi mincami.

Pred implementáciou by boli nutné regresie pre 1–5 skutočne rôznych zdrojov,
recyklované úpravy, dve rôzne mince v jednej relácii, škodlivý EXIF, opakovaný
hash, rozpor jedného znaku, nečitateľný záber, chybnú integritu a chýbajúci
rozhodujúci pohľad. Žiadny z týchto návrhov nesmie povýšiť neoverenú referenciu.
