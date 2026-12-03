'use strict';

// Startinhoud: een basislijst voor kamperen met de vouwwagen en de vaste vouwwagen-checklists.
// Alles is daarna in de app aan te passen. Wordt alleen gebruikt als er nog niets is.
//
// Code per regel:  'Naam|categorie|vlaggen'
//   vlaggen: p = per persoon (komt bij elke reiziger op de lijst)
//            v = blijft in de vouwwagen (alleen nakijken of het er nog is)
//            w = alleen bij warm weer (zomer)
//            f = alleen bij fris weer (voor- en najaar)
const DEFAULTS = (() => {
  const CATEGORIES = [
    { id: 'vouwwagen', name: 'Vouwwagen & kamperen', icon: '⛺' },
    { id: 'keuken', name: 'Keuken & afwas', icon: '🍳' },
    { id: 'eten', name: 'Eten & drinken', icon: '🥫' },
    { id: 'slapen', name: 'Slapen', icon: '🛏️' },
    { id: 'kleding', name: 'Kleding', icon: '👕' },
    { id: 'verzorging', name: 'Toilettas & verzorging', icon: '🧴' },
    { id: 'ehbo', name: 'EHBO & medicijnen', icon: '🩹' },
    { id: 'papieren', name: 'Papieren & geld', icon: '🛂' },
    { id: 'elektronica', name: 'Elektronica', icon: '🔌' },
    { id: 'vrijetijd', name: 'Spelletjes & vrije tijd', icon: '🎲' },
    { id: 'strand', name: 'Strand & zwemmen', icon: '🏖️' },
    { id: 'auto', name: 'Auto & onderweg', icon: '🚗' },
  ];

  const ITEMS = `
Tentdoek, stokken en haringen|vouwwagen|v
Reserve haringen en haringtrekker|vouwwagen|v
Rubberen hamer|vouwwagen|v
Grondzeil / tapijt voor de voortent|vouwwagen|v
Stormlijnen en spanners|vouwwagen|v
Waterpas|vouwwagen|v
Oprijblokken|vouwwagen|v
Gasfles (vol) en drukregelaar|vouwwagen|v
Reserve gasfles|vouwwagen|
CEE-kabel (25 m) en verloopstekkers|vouwwagen|v
Haspel / verdeeldoos|vouwwagen|v
Campinglampen en lichtslinger|vouwwagen|
Zaklampen / hoofdlampjes|vouwwagen|
Campingtafel|vouwwagen|
Campingstoelen|vouwwagen|
Bijzettafeltje|vouwwagen|
Luifel / zonnescherm|vouwwagen|w
Windscherm|vouwwagen|
Waterjerrycan|vouwwagen|v
Afvalwateropvang|vouwwagen|v
Waslijn en knijpers|vouwwagen|
Bezem, stoffer en blik|vouwwagen|v
Emmer|vouwwagen|v
Gereedschapskist|vouwwagen|v
Ducttape en reparatieset tentdoek|vouwwagen|v
Kabelbinders en touw|vouwwagen|v
Muggengaas / klamboe|vouwwagen|w
Deurmat|vouwwagen|
Kooktoestel (tweepitter)|keuken|v
Pannen en koekenpan|keuken|v
Waterketel / fluitketel|keuken|v
Borden, bekers en bestek|keuken|v
Snijplank en messen|keuken|v
Opscheplepels, spatel en garde|keuken|v
Blik- en flesopener, kurkentrekker|keuken|v
Kaasschaaf en dunschiller|keuken|v
Vergiet|keuken|v
Koelbox en koelelementen|keuken|
Koelkastje vouwwagen aan|keuken|
Afwasteil, afwasborstel en afwasmiddel|keuken|v
Theedoeken en vaatdoekjes|keuken|
Keukenrol|keuken|
Vuilniszakken|keuken|
Aluminiumfolie en vershoudfolie|keuken|
Bewaarbakjes en knijpers voor zakken|keuken|
Aansteker / gasaansteker|keuken|v
Koffie, thee en suiker|eten|
Olie, zout, peper en kruiden|eten|
Ontbijtspullen en broodbeleg|eten|
Pasta, rijst en blikken voor de eerste dagen|eten|
Snoep en snacks voor onderweg|eten|
Drinkflessen|eten|p
Water en drinken voor onderweg|eten|
Slaapzak of dekbed|slapen|p
Kussen|slapen|p
Hoeslaken en kussensloop|slapen|p
Matras / luchtbed met pomp|slapen|
Extra deken|slapen|f
Pyjama|slapen|p
Knuffel|slapen|
Oordopjes|slapen|
Ondergoed|kleding|p
Sokken|kleding|p
T-shirts|kleding|p
Korte broeken|kleding|pw
Lange broeken|kleding|p
Trui of vest|kleding|p
Regenjas|kleding|p
Warme jas|kleding|pf
Muts en handschoenen|kleding|pf
Pet of zonnehoed|kleding|pw
Slippers|kleding|pw
Wandelschoenen|kleding|p
Sandalen / waterschoenen|kleding|pw
Nette kleding voor een avondje uit|kleding|
Wasmiddel (handwas)|kleding|
Tandenborstel en tandpasta|verzorging|p
Douchegel en shampoo|verzorging|
Deodorant|verzorging|
Kam / borstel en elastiekjes|verzorging|
Handdoeken|verzorging|p
Washandjes|verzorging|
Toiletpapier (rol voor de nacht)|verzorging|
Zonnebrand en aftersun|verzorging|w
Scheerspullen|verzorging|
Make-up en verzorging|verzorging|
Toilettas|verzorging|p
EHBO-doos|ehbo|v
Pleisters en blarenpleisters|ehbo|
Paracetamol / ibuprofen|ehbo|
Eigen medicijnen|ehbo|p
Muggenspray|ehbo|w
Middel tegen insectenbeten|ehbo|w
Tekenpincet|ehbo|v
Thermometer|ehbo|
Middel tegen wagenziekte|ehbo|
Paspoorten / ID-kaarten|papieren|p
Rijbewijs|papieren|
Kentekenbewijs auto en vouwwagen|papieren|
Groene kaart / verzekeringspapieren|papieren|
Pechhulp-pas en telefoonnummer|papieren|
Europese ziekteverzekeringspas (EHIC)|papieren|p
ACSI-kaart / campingpas|papieren|
Reserveringsbevestiging camping|papieren|
Pinpas, creditcard en wat contant geld|papieren|
Vignet / tolbadge|papieren|
Telefoons en opladers|elektronica|
Powerbank|elektronica|
Autolader / USB-stekker voor in de auto|elektronica|
Tablet / e-reader|elektronica|
Koptelefoons|elektronica|p
Bluetooth-speaker|elektronica|
Reisstekker (wereldstekker)|elektronica|
Batterijen|elektronica|
Spelletjes en kaarten|vrijetijd|
Boeken|vrijetijd|p
Kleurboeken en stiften|vrijetijd|
Bal, frisbee en badminton|vrijetijd|
Fietsen en fietsslot|vrijetijd|
Fietsdrager|vrijetijd|
Verrekijker|vrijetijd|
Zwemkleding|strand|pw
Strandlakens|strand|pw
Strandtas|strand|w
Parasol / strandtent|strand|w
Zwembandjes, luchtbed, opblaasbeest|strand|w
Duikbril / snorkel|strand|w
Schepjes en emmertjes|strand|w
Gevarendriehoek|auto|v
Veiligheidshesjes|auto|v
Brandblusser|auto|v
Extra spiegels voor de auto|auto|
Reservewiel vouwwagen|auto|v
Krik en wielmoersleutel|auto|
Reservelampjes|auto|
Kaart / navigatie en route offline|auto|
Zonneschermpjes ramen|auto|w
Afvalzakje en doekjes voor in de auto|auto|
`;

  // Vaste vouwwagen-checklists, per moment
  const PHASES = [
    { id: 'voorbereiden', name: 'Voorbereiden', hint: 'De weken voor vertrek', icon: '📋' },
    { id: 'inladen', name: 'Inladen', hint: 'De dag(en) voor vertrek', icon: '📦' },
    { id: 'vertrek', name: 'Vertrekcheck', hint: 'Vlak voor het wegrijden', icon: '🚦' },
    { id: 'opbouwen', name: 'Opbouwen', hint: 'Op de camping', icon: '⛺' },
    { id: 'afbreken', name: 'Afbreken', hint: 'Bij vertrek van de camping', icon: '🧹' },
    { id: 'thuis', name: 'Thuiskomst', hint: 'Na de vakantie', icon: '🏠' },
  ];

  const TASKS = `
voorbereiden|Vouwwagen opzetten en tentdoek controleren op scheurtjes en schimmel
voorbereiden|Ritsen, klittenband en koorden nakijken
voorbereiden|Bandenspanning en profiel vouwwagen (ook reservewiel)
voorbereiden|Verlichting vouwwagen testen
voorbereiden|Gasfles laten vullen of omruilen
voorbereiden|Kogelkoppeling smeren, oplooprem nakijken
voorbereiden|Camping reserveren / bevestiging opslaan
voorbereiden|Pechhulp en verzekering (ook voor de aanhanger) controleren
voorbereiden|Extra spiegels passen
voorbereiden|Maximaal trekgewicht en kogeldruk nakijken
voorbereiden|Paspoorten nog geldig?
voorbereiden|Route plannen (met aanhanger: tol, vignet, milieuzones)
inladen|Koelkast / koelbox 's avonds alvast aanzetten
inladen|Zwaar onderin en boven de as, licht bovenop
inladen|Losse spullen vastzetten
inladen|Kogeldruk nameten (50–75 kg)
inladen|Bandenspanning auto aanpassen voor volle belading
vertrek|Vouwwagen aankoppelen; hoorbaar vast op de kogel
vertrek|Breakkabel / losbreekkabel om de kogel
vertrek|Stekker in en verlichting gecontroleerd (knipperlichten, remlicht, achterlicht)
vertrek|Neuswiel helemaal omhoog en vastgezet
vertrek|Steunpoten omhoog
vertrek|Handrem vouwwagen eraf
vertrek|Gaskraan dicht
vertrek|Deksel / kleppen dicht en op slot
vertrek|Disselslot / koppelingsslot eraf (sleutel mee)
vertrek|Spiegels afgesteld
vertrek|Rondje om auto en vouwwagen gelopen
opbouwen|Plek kiezen: vlak, niet onder een dode boom, ingang uit de wind
opbouwen|Vouwwagen waterpas zetten (oprijblokken, neuswiel)
opbouwen|Steunpoten uitdraaien
opbouwen|Handrem erop, wielklem / slot erop
opbouwen|Uitklappen en tentdoek spannen
opbouwen|Haringen en stormlijnen vastzetten
opbouwen|Grondzeil en voortent
opbouwen|Stroom aansluiten (CEE-kabel helemaal afrollen)
opbouwen|Gas aansluiten en op lekkage controleren
opbouwen|Koelkast aan
afbreken|Tentdoek droog? Anders thuis meteen opzetten om te drogen
afbreken|Koelkast leeg en uit
afbreken|Gas dicht en drukregelaar los
afbreken|Stroom los en kabel opgerold
afbreken|Haringen tellen
afbreken|Binnenkant leeg en geveegd
afbreken|Tentdoek netjes naar binnen vouwen (geen klemmen in de rits)
afbreken|Steunpoten omhoog, handrem eraf
afbreken|Plek leeg en schoon achtergelaten
thuis|Tentdoek opzetten en goed laten drogen
thuis|Koelkast schoonmaken en op een kier laten staan
thuis|Watervoorraad leeg en open laten drogen
thuis|Gasfles dicht, kijken of hij nog vol genoeg is
thuis|Accu's en powerbanks opladen
thuis|Wat stuk ging of op raakte noteren op de basislijst
thuis|Wat we niet gebruikten noteren (volgende keer thuislaten?)
`;

  const items = ITEMS.trim().split('\n').map((line, i) => {
    const [name, category, flags = ''] = line.split('|');
    return {
      id: 'i' + String(i + 1).padStart(3, '0'), type: 'item', name, category,
      perPerson: flags.includes('p'), inTrailer: flags.includes('v'),
      weather: flags.includes('w') ? 'warm' : flags.includes('f') ? 'fris' : '',
      order: i,
    };
  });
  const tasks = TASKS.trim().split('\n').map((line, i) => {
    const [phase, name] = line.split('|');
    return { id: 't' + String(i + 1).padStart(3, '0'), type: 'task', phase, name, order: i };
  });

  return { CATEGORIES, PHASES, items, tasks };
})();
