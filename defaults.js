'use strict';

// Inhoud van de standaardlijst 'Zomer met de vouwwagen': spullen en checklists.
// Gebaseerd op onze eigen vakantielijst, aangevuld met kleding, toilettas, EHBO en papieren.
// Alles is daarna in de app aan te passen.
//
// VERSION gaat omhoog als deze inhoud verandert. De app werkt dan bij wat je nog niet zelf
// hebt gewijzigd; wat je zelf hebt aangepast of verwijderd, blijft zoals het is.
//
// Code per regel:  'Naam|categorie|vlaggen|aantal'   (aantal mag weg; dan is het één)
//   vlaggen: p = per persoon (komt bij elke reiziger op de lijst)
//            v = blijft in de vouwwagen (alleen nakijken of het er nog is)
//            a = blijft in de auto (alleen nakijken)
//            w = alleen bij warm weer (zomer)
//            f = alleen bij fris weer (voor- en najaar)
const DEFAULTS = (() => {
  const VERSION = 4;

  const CATEGORIES = [
    { id: 'vouwwagen', name: 'Vouwwagen', icon: '⛺' },
    { id: 'interieur', name: 'Interieur & voortent', icon: '🪑' },
    { id: 'keuken', name: 'Keuken & afwas', icon: '🍳' },
    { id: 'eten', name: 'Eten & drinken', icon: '🥫' },
    { id: 'koelbox', name: 'Koelbox onderweg', icon: '🧊' },
    { id: 'slapen', name: 'Slapen', icon: '🛏️' },
    { id: 'kleding', name: 'Kleding', icon: '👕' },
    { id: 'verzorging', name: 'Toilettas & verzorging', icon: '🧴' },
    { id: 'ehbo', name: 'EHBO & medicijnen', icon: '🩹' },
    { id: 'papieren', name: 'Documenten', icon: '🛂' },
    { id: 'elektronica', name: 'Elektronica', icon: '🔌' },
    { id: 'vrijetijd', name: 'Entertainment', icon: '🎲' },
    { id: 'strand', name: 'Strand & zwemmen', icon: '🏖️' },
    { id: 'auto', name: 'Auto & onderweg', icon: '🚗' },
  ];

  const ITEMS = `
Disselslot|vouwwagen|
Wielklem|vouwwagen|
Luifel|vouwwagen|
Schort|vouwwagen|
Kuipzeil|vouwwagen|
Haringen|vouwwagen|
Reserve haringen en haringtrekker|vouwwagen|v
Scheerlijnen|vouwwagen|
Hamer|vouwwagen|
Waterpas|vouwwagen|v
Oprijblokken|vouwwagen|v
Grondzeil / tapijt voor de voortent|vouwwagen|
Windscherm|vouwwagen|
Reparatieset tentdoek|vouwwagen|v
Muggengaas / klamboe|vouwwagen|w
Stoelen|interieur||4
Relaxstoelen|interieur||2
Tafel bamboe|interieur|
Krukje + tafelblaadje|interieur|
Extra tafel|interieur|
Tafelkleedje rozen|interieur|
Plasemmer|interieur|
Tarp|interieur|
Telescoopstokken|interieur|
Oranje tentstokhaken|interieur|
Lampsnoer cottonballs|interieur|
Lamp Flextail|interieur|
Pompje Flextail|interieur|
Lamp Quechua (rood) + micro-usb-kabel|interieur|
Zaklampen / hoofdlampjes|interieur|
Gereedschap|interieur|
Touw|interieur|
Kabelbinders|interieur|v
Ducttape|interieur|
Blauwe waslijn|interieur|
Wasknijpers|interieur|
CEE-kabels|interieur|
CEE-koppeldoos (pil)|interieur|
Bezem|interieur|
Bezemstok|interieur|
Stoffer en blik|interieur|
Spiegel|interieur|
Waterbak|interieur|
Muggenkaars|interieur|
Deurmat|interieur|
Quechua 3-poot keuken|keuken|
Kooktoestel|keuken|
Gasfles|keuken|
Lucifers / aansteker|keuken|
Pannenset|keuken|
Koekenpan|keuken|
Fluitketel|keuken|
Koffiezetapparaat|keuken|
Thermoskan|keuken|
Servies|keuken|
Bestek|keuken|
Glazen / bekers|keuken|
Koksmes|keuken|
Snijplank groot|keuken|
Snijplank klein|keuken|
Kaasrasp|keuken|
Kaasschaaf en dunschiller|keuken|
Hakmolen|keuken|
Vergiet|keuken|
Slabestek|keuken|
Pollepel|keuken|
Gummispatel|keuken|
Groene spatel|keuken|
Schaar|keuken|
Kurkentrekker|keuken|
Blikopener|keuken|
Flesopener|keuken|
Pannenlappen|keuken|
Bakjes|keuken|
Aluminiumfolie|keuken|
Vershoudfolie|keuken|
Afwasbak|keuken|
Afwasborstel|keuken|
Afwasspons|keuken|
Afwasmiddel|keuken|
Vaatdoeken|keuken|
Theedoeken|keuken|
Handdoeken (keuken)|keuken|
Keukenrol|keuken|
Vuilniszakken|keuken|
Emmer|keuken|
Koelbox|keuken|
Koelelementen|keuken|
Waterzak|keuken|
Vouwkratjes|keuken|
Koffie|eten|
Thee|eten|
Suiker|eten|
Broodbeleg|eten|
Jam|eten|
Stroop|eten|
Maiswafels|eten|
Mini crackers|eten|
Spaghetti|eten|
Blik tomaten|eten|
Uien|eten|
Knoflook|eten|
Kappertjes|eten|
Olijven|eten|
Blikjes vis|eten|
Bouillonblokjes|eten|
Cup-a-Soup|eten|
Knakworsten|eten|
Olijfolie|eten|
Balsamico|eten|
Kruiden|eten|
Zout- en pepermolen|eten|
Snoep|eten|
Koekjes|eten|
Dextro|eten|
Drinkflessen|eten|p
Broodjes|koelbox|
Worstenbrood|koelbox|
Bier|koelbox|
Cola + Taksi|koelbox|
Water voor onderweg|koelbox|
Slaapzak A+C|slapen|
Slaapzak E|slapen|
Slaapzak M|slapen|
Onderlakens|slapen||3
Kussenslopen|slapen|
Fleecedeken|slapen|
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
Sandalen|kleding|pw
Wandelschoenen|kleding|p
Laarzen|kleding|
Paraplu|kleding|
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
Paspoorten|papieren|
Portemonnee C (creditcard + pinpas)|papieren|
Zorgverzekeringspasjes|papieren|
Tolbadge|papieren|
Rijbewijs|papieren|
Kentekenbewijs auto en vouwwagen|papieren|
Groene kaart / verzekeringspapieren|papieren|
Pechhulp-pas en telefoonnummer|papieren|
ACSI-kaart / campingpas|papieren|
Reserveringsbevestiging camping|papieren|
Wat contant geld|papieren|
Powerbank|elektronica|
Stekkerdoos|elektronica|
Lange oplaadkabel|elektronica|
Korte oplaadkabel|elektronica|
MagSafe-oplader C|elektronica|
AirPods C|elektronica|
AirPods A|elektronica|
Autolader / USB-stekker voor in de auto|elektronica|
Bluetooth-speaker|elektronica|
Reisstekker (wereldstekker)|elektronica|
Batterijen|elektronica|
Boeken|vrijetijd|
Spelletjes|vrijetijd|
Stokken kaarten|vrijetijd||2
Walkietalkies|vrijetijd|
Verrekijkers|vrijetijd|
Gooispelletjes|vrijetijd|
Kubb|vrijetijd|
Bal|vrijetijd|
Hangmat|vrijetijd|
Karabijnhaken|vrijetijd|
Zitzak|vrijetijd|
Blauw rugzakje|vrijetijd|
Kleurboeken en stiften|vrijetijd|
Fietsen en fietsslot|vrijetijd|
Fietsdrager|vrijetijd|
Opblaasdingen zwembad|strand|
Zwemband Ella + Midas|strand|
Waterschoenen C+A|strand|
Surfplankje|strand|
Zwemkleding|strand|pw
Strandlakens|strand|pw
Strandtas|strand|w
Parasol / strandtent|strand|w
Duikbril / snorkel|strand|w
Schepjes en emmertjes|strand|w
Autosleutels + reserve|auto|
Sleutels vouwwagen + reserve|auto|
Wegenkaart|auto|
iPad|auto|
Oplaadkabel iPad|auto|
Jack-splitter|auto|
Koptelefoons E+M|auto|
Cadeautjes E+M|auto|
Ventilatortjes|auto|
Zonneschermpjes ramen|auto|w
Afvalzakje en doekjes voor in de auto|auto|
Gevarendriehoek|auto|a
Veiligheidshesjes|auto|a
Brandblusser|auto|a
Extra spiegels voor de auto|auto|
Reservewiel vouwwagen|auto|v
Krik en wielmoersleutel|auto|a
Reservelampjes|auto|a
`;

  // Vaste checklists, per moment
  const PHASES = [
    { id: 'voorbereiden', name: 'Voorbereiden', hint: 'De weken voor vertrek', icon: '📋' },
    { id: 'kopen', name: 'Nog kopen', hint: 'Boodschappen voor de vakantie', icon: '🛒' },
    { id: 'inladen', name: 'Doen voor vertrek', hint: 'De dag(en) voor vertrek', icon: '📦' },
    { id: 'ochtend', name: 'Vertrekochtend', hint: 'Op het laatst inpakken', icon: '🌅' },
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
kopen|Olijfolie
kopen|Cola
kopen|Afwasmiddel
kopen|Euroshopper
kopen|Vaatdoeken
kopen|Maiswafels
kopen|Mini crackers
kopen|Uien
kopen|Stroop
kopen|Spaghetti
kopen|Blik tomaten
kopen|Knakworsten
kopen|Koffie
kopen|Cup-a-Soup
kopen|Snoep
kopen|Koekjes
kopen|Worstenbrood
inladen|Koffiemachine schoonmaken
inladen|Speelhoek opruimen
inladen|Auto wassen
inladen|Koelelementen invriezen
inladen|Koelkast / koelbox 's avonds alvast aanzetten
inladen|Zwaar onderin en boven de as, licht bovenop
inladen|Losse spullen vastzetten
inladen|Kogeldruk nameten (50–75 kg)
inladen|Bandenspanning auto aanpassen voor volle belading
ochtend|Hoofdkussens
ochtend|Koelelementen
ochtend|Worstenbrood
ochtend|Eten & drinken in koelbox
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
opbouwen|Haringen en scheerlijnen vastzetten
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
thuis|Wat stuk ging of op raakte noteren op de standaardlijst
thuis|Wat we niet gebruikten noteren (volgende keer thuislaten?)
`;

  // Vaste codes op basis van de naam, zodat een aanpassing van deze lijst niets door elkaar haalt
  const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const items = ITEMS.trim().split('\n').map((line, i) => {
    const [name, category, flags = '', qty = ''] = line.split('|');
    return {
      id: 'd-' + slug(name), type: 'item', name, category, qty: Number(qty) > 1 ? Number(qty) : null,
      perPerson: flags.includes('p'), inTrailer: flags.includes('v'), inCar: flags.includes('a'),
      weather: flags.includes('w') ? 'warm' : flags.includes('f') ? 'fris' : '',
      order: i,
    };
  });
  const tasks = TASKS.trim().split('\n').map((line, i) => {
    const [phase, name] = line.split('|');
    return { id: `dt-${phase}-${slug(name)}`, type: 'task', phase, name, order: i };
  });

  return { VERSION, CATEGORIES, PHASES, items, tasks };
})();
