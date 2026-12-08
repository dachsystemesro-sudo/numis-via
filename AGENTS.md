# Pracovné pokyny NUMIS VIA

## Bezpečnosť

- Žiadne súkromné fotografie, osobné údaje, prihlasovacie údaje alebo skutočná zbierka do GitHubu, cloudu či verejných artefaktov.
- Nemeň živú fotografickú stanicu, zbierku, originály, zálohy ani ochranu Windows mimo výslovne schváleného rozsahu. Žiadny merge do main alebo produkčné nasadenie bez osobitného súhlasu.
- Reálne pokusy sú jednotlivé a vyžadujú samostatné schválenie. Neopakuj ich automaticky. Neistá identita ostáva null; ocenenie a pas sú BLOCKED.

## Automatický balík výsledkov pre kontrolu v ChatGPT

- Po každej dokončenej vizuálnej kontrole, testovaní obrazového rozpoznávania alebo príprave výsledkov určených na kontrolu v ChatGPT automaticky vytvor jeden kompletný ZIP.
- Zahrň výsledky, povolené obrázky, porovnania, technickú správu a SHA-256. HTML musí mať prenosné relatívne odkazy a fungovať po úplnom rozbalení bez internetu.
- ZIP ulož priamo na skutočnú pracovnú plochu Windows zistenú systémovým API. Názov `NUMIS-VIA-KONTROLA-PR<aktuálne číslo>.zip`. Existujúci súbor nikdy neprepisuj; pri kolízii pridaj jedinečný dátum/čas alebo UUID.
- Nepribaľuj súkromné fotografie, osobné údaje, prihlasovacie údaje ani skutočnú zbierku. Pri reálnych minciach zabaľ iba bezpečný technický report bez súkromných obrazových dát, pokiaľ používateľ výslovne neschváli ich zdieľanie.
- Over SHA-256 každej položky čítaním hotového ZIP. Potom otvor pracovnú plochu v Prieskumníkovi a označ pripravený ZIP. Over označenie, ak je to možné.
- V závere uveď odkaz na ZIP, výsledky a obmedzenia. Vizuálnu kontrolu nikdy neoznač za ľudsky schválenú bez potvrdenia používateľa.
