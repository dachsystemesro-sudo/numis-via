# Návrh používateľského postupu a rozhrania

## Budúci postup

1. Používateľ zvolí „Pridať fotografie“ a vyberie 1–5 záberov. V tomto lokálnom
   pilotnom návrhu to znamená bezpečné lokálne prebratie, nie cloudový upload.
   Prípad dostane stabilné ID; originály a zdrojové súčty sa zachovajú.
2. Systém samostatne skontroluje každý zdroj. Nepoužiteľný záber neprepíše
   ani nevynuluje dostupné pozorovania ostatných. Možné zmiešanie mincí alebo
   integritná chyba sa riešia ako kontrola priradenia/techniky, nie novým fotením.
3. Zobrazia sa tri jednoduché skupiny: „Čo vidíme“ (neoverené návrhy),
   „Čo nevieme“ (medzery a rozpory) a „Čo je overené“ (výlučne výslovne
   pomenované technické fakty). Technický hash nie je potvrdenie obsahu mince.
4. Len pri konkrétnej rozhodujúcej obrazovej medzere sa uloží jedna žiadosť
   o jeden cielený záber. Príklad: „Pridajte jednu ostrú fotografiu časti
   s číslicami aj s ich okolím. Použite rozptýlené svetlo bez blesku.“
   Nepodsúva sa očakávaná číslica, letopočet, krajina alebo nápis.
5. Doplnenie patrí do toho istého prípadu. Päť pôvodných plus jedno doplnenie
   môže znamenať šesť uchovaných zdrojov, ale doplnkový job obsahuje iba jeden.
   Ani užitočné doplnenie nepotvrdzuje identitu. Rozpor nemožno prehlasovať.
6. Ak doplnenie nepomôže, prípad zostane uložený a nevyriešený. Nežiada sa
   automaticky ďalšia fotografia. Používateľ môže aplikáciu zavrieť a neskôr
   pokračovať s rovnakým ID, zdrojmi a históriou bez nového importu alebo OCR.

Chýbajúca nezávislá referencia alebo odborné posúdenie sa nesmú predstierať
ako fotografická medzera. V takom prípade sa ďalší záber vôbec nežiada.

## Čitateľné rozhranie

Návrh používa základné písmo 22 px, ovládacie prvky aspoň 52 px, zreteľný
klávesnicový fokus a meraný kontrast palety aspoň 4,5 : 1. Na užšom displeji
sa tri karty ukladajú pod seba. Nejde o osvedčenie úplnej prístupnosti.
Jazyk je jednoduchý; hashe, algoritmické kódy a podrobnosti sú v zbalenej časti.
Výsledky sa nerozlišujú iba farbou a neobsahujú odpočítavanie ani časový tlak.

Stav po neúspešnom doplnení má jasne povedať: „Prípad zostal uložený a
nevyriešený. Netreba začínať odznova.“ Dostupné staršie fotografie sa ďalej
zobrazujú. Jediná konkrétna žiadosť má prednosť pred dlhým zoznamom inštrukcií.

## Rozsah aktuálneho prototypu

`senior-prototype.html` je **iba syntetická ukážka**. Textové návrhy sú
pripravené testovacie vstupy, nie výsledky OCR. Tlačidlá prepínajú pripravené
stavy; neotvárajú výber súkromných súborov, neodosielajú fotografie a nič
nezapisujú do zbierky. Pokračovanie zachová rovnaké skúšobné ID a zdroje.

Tri karty výslovne oddeľujú simulované návrhy od technicky overených súčtov.
Žiadny stav neobsahuje potvrdenú identitu, cenu alebo pripravený pas.
Odborné slová ako karanténa majú v hlavnom používateľskom toku opisné vysvetlenie.

Po technickom posúdení treba vykonať skúšku s reálnymi používateľmi vrátane
seniorov: porozumenie rozdielu neoverené/overené, cielené doplnenie, návrat
k prípadu, obsluha myšou/klávesnicou a pomalší telefón. Taká používateľská
skúška sa zatiaľ neuskutočnila a vizuálny súhlas čaká na človeka.
