# Predbežné čítanie viditeľných častí – IBA NÁVRH, VYŽADUJE SCHVÁLENIE

Odporúčanie: koncepčne oddeliť technické pozorovanie viditeľnej oblasti od
konečného overenia identity. V tejto vývojovej fáze sa táto zmena **neimplementuje**.
Súčasný `surface-job` stále nesmie spustiť OCR pri neistej hranici alebo pásme.

Možná budúca vrstva pozorovaní by mohla v explicitne povolenom lokálnom výreze
vrátiť doslovné návrhy, neistoty, limity a súradnice. Musela by mať osobitný
stav `unverified_observation`, nulovú rozhodovaciu autoritu a informáciu
`coverage_unknown`. Nesmela by vracať „rok mince“ alebo „nominál mince“ len
preto, že OCR navrhlo štyri číslice či znak. Doslovný návrh sa nesmie opraviť
podľa katalógu, predzáznamu ani susednej fotografie.

Konečná vrstva by stále vyžadovala úplné rozhodujúce pohľady, nezávislé
fotografické zdroje, nezávislý overovací postup, platné referencie a vyriešené
rozpory. Nečitateľný znak alebo neúplné pokrytie znamenajú identity=null,
valuation_allowed=false a passport_issuance_allowed=false.

| Riziko | Nutná ochrana pred prípadnou implementáciou |
| --- | --- |
| Pozorovanie vyzerá v UI ako potvrdená identita | Oddelené dátové typy, výstupy a oprávnenia; výrazne označený neoverený doslovný návrh |
| Predbežný výsledok obíde súčasnú bránu | Žiadny implicitný fallback ani automatické povýšenie; samostatná výslovne povolená funkcia |
| Výrez stratí znamienko, číslicu alebo obvod | Presné zdrojové hranice, náhľad celého zdroja, SHA-256 a explicitne neznáme pokrytie |
| Viac transformácií predstiera nezávislosť | Počítanie pôvodných expozícií a skupín pôvodu, nie počtu pásov alebo OCR behov |
| Nejasný záber kontaminuje inú fotografiu | Izolácia po snímke a znaku, žiadne dopĺňanie textu medzi zdrojmi |
| Rozpor sa stratí v spoločnom skóre | Trvalý zoznam doslovných alternatív a blokovanie sporného znaku aj konečnej identity |
| Predbežný výsledok sa zapíše do zbierky alebo pasu | Iba samostatný testovací priestor; žiadny zápis, ocenenie alebo pas |

Pred implementáciou treba samostatný súhlas používateľa, kontrolu návrhu API
a testovacej matice. Pred akýmkoľvek siedmym reálnym pokusom navyše nové
samostatné schválenie presného commitu a jednorazového kontroléra. Tento návrh
ani ZIP nepredstavujú taký súhlas a nič neaktivujú.
