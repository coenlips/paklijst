// De belangrijkste dingen: reizigers, een reis maken, afvinken, filteren, toevoegen, vouwwagen-checklists.
const { test, expect } = require('@playwright/test');

async function openApp(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('paklijst-sync-config-override', JSON.stringify({ api: '' })));
  await page.goto('/');
  await expect(page.locator('#view')).toContainText('Nog geen reis');
  return errors;
}

async function addPerson(page, name) {
  await page.goto('/#/instellingen');
  await page.click('[data-act="new-person"]');
  await page.fill('.sheet input[name="name"]', name);
  await page.click('.sheet .link.strong');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
}

async function newTrip(page, { weather = 'warm' } = {}) {
  await page.goto('/#/');
  await page.click('[data-act="new-trip"]');
  await page.check(`.sheet input[name="weather"][value="${weather}"]`, { force: true });
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/reis\//);
}

test('standaardlijst staat klaar bij de eerste keer', async ({ page }) => {
  const errors = await openApp(page);
  await page.click('.tabbar [data-tab="lijsten"]');
  await expect(page.locator('.tpl-card')).toHaveCount(1);
  await page.click('.tpl-card');
  await expect(page.locator('.group')).toHaveCount(14);
  await expect(page.locator('#view')).toContainText('Quechua 3-poot keuken');
  await page.fill('#baseSearch', 'haring');
  await expect(page.locator('.row.plain')).toHaveCount(2);
  // zelf aanpassen
  await page.click('.row.plain .check >> nth=0');
  await page.fill('.sheet input[name="name"]', 'Haringen (40 stuks)');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row.plain', { hasText: 'Haringen (40 stuks)' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

async function newList(page, name, from = 'empty') {
  await page.goto('/#/lijsten');
  await page.click('[data-act="new-tpl"]');
  await page.fill('.sheet input[name="name"]', name);
  await page.selectOption('.sheet select[name="from"]', from);
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/lijst\//);
}

async function addToList(page, name) {
  await page.click('[data-act="new-item"]');
  await page.fill('.sheet input[name="name"]', name);
  await page.click('.sheet .link.strong');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
}

test('meerdere standaardlijsten: maken, combineren zonder dubbelingen', async ({ page }) => {
  const errors = await openApp(page);
  await newList(page, 'Strand');
  await expect(page.locator('.row.plain')).toHaveCount(0);
  await addToList(page, 'Boogieboard');
  await addToList(page, 'Zonnebrand en aftersun');   // staat ook op de vouwwagenlijst
  await page.click('.segmented a:has-text("Checklists")');
  await page.click('.group:has-text("Afbreken") [data-act="new-task"]');
  await page.fill('.sheet input[name="name"]', 'Zand uit de auto zuigen');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row.plain')).toHaveCount(1);

  // reis met beide lijsten
  await page.goto('/#/');
  await page.click('[data-act="new-trip"]');
  await page.click('.sheet label.check-chip:has(input[name="templates"]) >> nth=1');
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/reis\//);
  await expect(page.locator('.row', { hasText: 'Boogieboard' })).toHaveCount(1);
  await expect(page.locator('.row', { hasText: 'Zonnebrand en aftersun' })).toHaveCount(1);
  await expect(page.locator('.row', { hasText: 'Kuipzeil' })).toHaveCount(1);
  await page.click('.round-toggle');
  await expect(page.locator('.row', { hasText: 'Zand uit de auto zuigen' })).toHaveCount(1);

  // reis met alleen Strand
  await page.goto('/#/');
  await page.click('[data-act="new-trip"]');
  await page.fill('.sheet input[name="name"]', 'Dagje strand');
  await page.click('.sheet label.check-chip:has(input[name="templates"]) >> nth=0');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row[data-id]')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('lijst kopiëren, wijzigen en verwijderen', async ({ page }) => {
  const errors = await openApp(page);
  page.on('dialog', d => d.accept());
  await newList(page, 'Weekend', 'tpl-std');
  const n = await page.locator('.row.plain').count();
  expect(n).toBeGreaterThan(100);
  await page.click('[data-act="tpl-menu"]');
  await page.click('.sheet [data-m="delete"]');
  await expect(page).toHaveURL(/#\/lijsten/);
  await expect(page.locator('.tpl-card')).toHaveCount(1);
  expect(await page.evaluate(() => Store.list('item').length)).toBe(await page.evaluate(() => DEFAULTS.items.length));
  // de laatste lijst kan niet weg
  await page.click('.tpl-card');
  await page.click('[data-act="tpl-menu"]');
  await page.click('.sheet [data-m="delete"]');
  await expect(page.locator('#toast')).toContainText('minstens één lijst');
  expect(errors).toEqual([]);
});

test('gegevens van versie 1.0 (zonder lijsten) krijgen vanzelf een standaardlijst', async ({ page }) => {
  await openApp(page);
  await page.evaluate(async () => {
    const old = seedRecords().filter(r => r.type !== 'template').map(({ templateId, ...r }) => r);
    await DB.clear();
    await DB.putMany([...old, { id: 'oldtrip', type: 'trip', name: 'Oud', weather: 'warm', people: [], updatedAt: 5 }]);
  });
  await page.reload();
  await page.goto('/#/lijsten');
  await expect(page.locator('.tpl-card')).toHaveCount(1);
  await expect(page.locator('.tpl-card')).toContainText('Zomer met de vouwwagen');
  await page.goto('/#/reis/oldtrip');
  await page.click('[data-act="trip-menu"]');
  await page.click('.sheet [data-m="update"]');
  await expect(page.locator('.row')).not.toHaveCount(0);
});

test('nieuwe standaardlijst komt ook in een app die al in gebruik is; eigen wijzigingen blijven', async ({ page }) => {
  await openApp(page);
  await page.evaluate(async () => {
    await DB.clear();
    await DB.putMany([
      { id: 'cat-vouwwagen', type: 'category', name: 'Vouwwagen & kamperen', icon: '⛺', order: 0, updatedAt: 1 },
      { id: 'cat-papieren', type: 'category', name: 'Papieren & geld', icon: '🛂', order: 1, updatedAt: 1 },
      { id: 'tpl-std', type: 'template', name: 'Zomer met de vouwwagen', icon: '⛺', order: 0, updatedAt: 1 },
      { id: 'i003', type: 'item', templateId: 'tpl-std', name: 'Rubberen hamer', category: 'cat-vouwwagen', updatedAt: 1 },        // nooit aangeraakt
      { id: 'i004', type: 'item', templateId: 'tpl-std', name: 'Onze grote hamer', category: 'cat-vouwwagen', updatedAt: 9e12 },  // zelf gewijzigd
      { id: 'own1', type: 'item', templateId: 'tpl-std', name: 'Kubb', category: 'cat-vouwwagen', updatedAt: 9e12 },             // zelf toegevoegd
      { id: 'd-hamer', type: 'item', templateId: 'tpl-std', name: 'Hamer', category: 'cat-vouwwagen', deleted: true, updatedAt: 9e12 }, // zelf verwijderd
    ]);
    localStorage.removeItem('paklijst-defaults');
  });
  await page.reload();
  await page.evaluate(() => ready);
  const r = await page.evaluate(() => {
    const names = Store.list('item').map(i => i.name);
    return {
      rubber: names.includes('Rubberen hamer'), eigen: names.includes('Onze grote hamer'), hamer: names.includes('Hamer'),
      kubb: names.filter(n => n === 'Kubb').length, kuipzeil: names.includes('Kuipzeil'),
      documenten: Store.get('cat-papieren').name, koelbox: !!Store.get('cat-koelbox'),
      ochtend: Store.list('task', t => t.phase === 'ochtend').length,
    };
  });
  expect(r).toEqual({ rubber: false, eigen: true, hamer: false, kubb: 1, kuipzeil: true, documenten: 'Documenten', koelbox: true, ochtend: 4 });
});

test('reis maken met reizigers: per-persoonsspullen per reiziger, weer telt mee', async ({ page }) => {
  const errors = await openApp(page);
  await addPerson(page, 'Coen');
  await addPerson(page, 'Sanne');
  await newTrip(page, { weather: 'warm' });
  const n = await page.evaluate(() => {
    const trip = Store.list('trip')[0];
    const items = tripItems(trip.id);
    return {
      people: trip.people.length,
      tandenborstels: items.filter(i => i.name.startsWith('Tandenborstel')).length,
      warmeJas: items.filter(i => i.name === 'Warme jas').length,
      zwemkleding: items.filter(i => i.name === 'Zwemkleding').length,
      tasks: tripTasks(trip.id).length,
    };
  });
  expect(n).toEqual({ people: 2, tandenborstels: 2, warmeJas: 0, zwemkleding: 2, tasks: await page.evaluate(() => Store.list('task').length) });
  expect(errors).toEqual([]);
});

test('afvinken, wie het deed, verbergen en voortgang', async ({ page }) => {
  const errors = await openApp(page);
  await addPerson(page, 'Coen');
  await page.click('[data-act="set-me"]');
  await newTrip(page);
  const first = page.locator('.row .check').first();
  const name = await first.locator('.name').textContent();
  await first.click();
  await expect(page.locator('.row.checked').first()).toContainText('✓ Coen');
  await expect(page.locator('.filterbar .count-pill')).toContainText('1/');
  await page.click('[data-act="filter-menu"]');
  await page.click('[data-act="hide-done"]');
  await expect(page.locator('.row .name', { hasText: name })).toHaveCount(0);
  // weer uitvinken via een herstart (blijft bewaard)
  await page.reload();
  await expect(page.locator('.filterbar .count-pill')).toContainText('1/');
  expect(errors).toEqual([]);
});

test('filter per persoon en zelf iets toevoegen (ook op de basislijst)', async ({ page }) => {
  const errors = await openApp(page);
  await addPerson(page, 'Coen');
  await addPerson(page, 'Sanne');
  await newTrip(page);
  await page.click('.chip[data-act="filter"]:has-text("Sanne")');
  const names = await page.locator('.row .person').allTextContents();
  expect(names.length).toBeGreaterThan(5);
  expect(names.every(t => t.includes('Sanne'))).toBe(true);
  await page.click('[data-act="new-trip-item"]');
  await page.fill('.sheet input[name="name"]', 'Kite');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Kite' })).toContainText('Sanne');
  expect(await page.evaluate(() => Store.list('item').some(i => i.name === 'Kite'))).toBe(true);
  expect(errors).toEqual([]);
});

test('in de standaardlijst aangeven wie wat inpakt', async ({ page }) => {
  const errors = await openApp(page);
  await addPerson(page, 'Coen');
  await addPerson(page, 'Anne');
  await page.goto('/#/lijst/tpl-std');
  // snel toewijzen: Anne kiezen en op items tikken
  await page.click('.assign-bar .chip:has-text("Anne")');
  await page.click('.row.plain:has-text("Kuipzeil") .check');
  await page.click('.row.plain:has-text("Luifel") .check');
  await expect(page.locator('.row.assigned')).toHaveCount(2);
  await page.click('.row.plain:has-text("Luifel") .check');   // nog een keer: weer weg
  await expect(page.locator('.row.assigned')).toHaveCount(1);
  await page.click('.row.plain:has-text("Zwemkleding") .check');   // per persoon: niet toe te wijzen
  await expect(page.locator('#toast')).toContainText('per persoon');
  // via het item zelf
  await page.click('.assign-bar .chip:has-text("Wijzigen")');
  await page.click('.row.plain:has-text("Disselslot") .check');
  await page.click('.sheet .pill-field label.check-chip:has-text("Coen")');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row.plain:has-text("Disselslot") .person')).toContainText('Coen');

  // nieuwe reis: staat bij de juiste persoon
  await newTrip(page);
  await expect(page.locator('.row:has-text("Kuipzeil") .person')).toContainText('Anne');
  await expect(page.locator('.row:has-text("Disselslot") .person')).toContainText('Coen');
  await expect(page.locator('.row:has-text("Luifel") .person')).toHaveCount(0);

  // later wijzigen in de lijst schuift mee op de komende reis
  const trip = page.url();
  await page.goto('/#/lijst/tpl-std');
  await page.click('.assign-bar .chip:has-text("Coen")');
  await page.click('.row.plain:has-text("Kuipzeil") .check');
  await page.goto(trip);
  await expect(page.locator('.row:has-text("Kuipzeil") .person')).toContainText('Coen');

  // reis zonder Anne: haar spullen staan bij niemand
  await page.goto('/#/');
  await page.click('[data-act="new-trip"]');
  await page.fill('.sheet input[name="name"]', 'Zonder Anne');
  await page.click('.sheet label.check-chip:has-text("Anne")');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row:has-text("Disselslot") .person')).toContainText('Coen');
  expect(errors).toEqual([]);
});

test('van wie het is en wie het inpakt', async ({ page }) => {
  const errors = await openApp(page);
  await addPerson(page, 'Anne');
  await addPerson(page, 'Ella');
  // Anne pakt de spullen van Ella in
  await page.click('[data-act="edit-person"]:has-text("Ella")');
  const v = await page.locator('.sheet select[name="packedBy"] option', { hasText: 'Anne' }).getAttribute('value');
  await page.selectOption('.sheet select[name="packedBy"]', v);
  await page.click('.sheet .link.strong');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  // in de lijst: de luifel is van Ella (Anne pakt hem dan vanzelf in)
  await page.goto('/#/lijst/tpl-std');
  await page.click('.assign-bar [data-act="assign-mode"][data-v="owner"]');
  await page.click('.assign-bar .chip:has-text("Ella")');
  await page.click('.row.plain:has-text("Luifel") .check');
  await expect(page.locator('.row.plain:has-text("Luifel") .person')).toHaveCount(2);

  await newTrip(page);
  const d = await page.evaluate(() => {
    const trip = Store.list('trip')[0], name = id => Store.get(id)?.name || null;
    const items = tripItems(trip.id);
    const tb = items.filter(i => i.name.startsWith('Tandenborstel')).map(i => [name(ownerOf(i)), name(i.personId)]).sort();
    const luifel = items.find(i => i.name === 'Luifel');
    return { tb, luifel: [name(ownerOf(luifel)), name(luifel.personId)] };
  });
  expect(d).toEqual({ tb: [['Anne', 'Anne'], ['Ella', 'Anne']], luifel: ['Ella', 'Anne'] });
  await expect(page.locator('.row:has-text("Luifel") .person.packer')).toContainText('Anne');
  // filter: wie pakt in / van wie
  await page.click('.chip[data-act="filter"]:has-text("Ella")');
  await expect(page.locator('.row:has-text("Luifel")')).toHaveCount(0);
  await page.click('[data-act="filter-menu"]');
  await page.click('.fb-panel [data-act="person-mode"][data-v="owner"]');
  await expect(page.locator('.row:has-text("Luifel")')).toHaveCount(1);

  // reis zonder Ella: haar spullen gaan niet mee
  await page.goto('/#/');
  await page.click('[data-act="new-trip"]');
  await page.fill('.sheet input[name="name"]', 'Zonder Ella');
  await page.click('.sheet label.check-chip:has-text("Ella")');
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/reis\//);
  expect(await page.evaluate(() => {
    const trip = Store.list('trip').find(t => t.name === 'Zonder Ella');
    return tripItems(trip.id).filter(i => i.name === 'Luifel').length;
  })).toBe(0);
  expect(errors).toEqual([]);
});

test('blijft in de auto: aangeven in de lijst, zichtbaar en te verbergen op de reis', async ({ page }) => {
  const errors = await openApp(page);
  await page.goto('/#/lijst/tpl-std');
  await expect(page.locator('.row.plain:has-text("Gevarendriehoek")')).toContainText('in auto');
  await page.click('.row.plain:has-text("Wegenkaart") .check');
  await page.click('.sheet .seg-input label:has-text("Auto")');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row.plain:has-text("Wegenkaart")')).toContainText('🚗 in auto');
  await newTrip(page);
  await expect(page.locator('.row:has-text("Wegenkaart")')).toContainText('🚗 in auto');
  await expect(page.locator('.row:has-text("Waterpas")')).toContainText('⛺ in vouwwagen');
  await page.click('[data-act="filter-menu"]');
  await page.click('[data-act="hide-trailer"]');
  await expect(page.locator('.row:has-text("Wegenkaart")')).toHaveCount(0);
  await expect(page.locator('.row:has-text("Waterpas")')).toHaveCount(0);
  await expect(page.locator('.row:has-text("Kuipzeil")')).toHaveCount(1);
  // zelf iets toevoegen dat in de auto blijft
  await page.click('[data-act="hide-trailer"]');
  await page.click('[data-act="new-trip-item"]');
  await page.fill('.sheet input[name="name"]', 'IJskrabber');
  await page.click('.sheet .seg-input label:has-text("Auto")');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row:has-text("IJskrabber")')).toContainText('🚗 in auto');
  expect(errors).toEqual([]);
});

test('aantal bij items: in de lijst, op de reis, met plus en min, en meeschuiven', async ({ page }) => {
  const errors = await openApp(page);
  await page.goto('/#/lijst/tpl-std');
  await expect(page.locator('.row.plain:has-text("Stoelen") .qty').first()).toHaveText('4×');
  // aantal instellen met de plusknop
  await page.click('.row.plain:has-text("Theedoeken") .check');
  await page.click('.sheet .qty-btn[data-q="1"]');
  await page.click('.sheet .qty-btn[data-q="1"]');
  await page.click('.sheet .qty-btn[data-q="1"]');
  await page.click('.sheet .qty-btn[data-q="-1"]');
  await expect(page.locator('.sheet input[name="qty"]')).toHaveValue('3');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row.plain:has-text("Theedoeken") .qty')).toHaveText('3×');
  await newTrip(page);
  await expect(page.locator('.row:has-text("Theedoeken") .qty')).toHaveText('3×');
  // op de reis zelf aanpassen
  await page.click('.row:has-text("Theedoeken") .edit');
  await page.fill('.sheet input[name="qty"]', '5');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row:has-text("Theedoeken") .qty')).toHaveText('5×');
  // in de lijst wijzigen schuift alleen mee waar het nog het oude aantal was
  const trip = page.url();
  for (const [name, n] of [['Theedoeken', '6'], ['Vaatdoeken', '4']]) {
    await page.goto('/#/lijst/tpl-std');
    await page.click(`.row.plain:has-text("${name}") .check`);
    await page.fill('.sheet input[name="qty"]', n);
    await page.click('.sheet .link.strong');
  }
  await page.goto(trip);
  await expect(page.locator('.row:has-text("Theedoeken") .qty')).toHaveText('5×');
  await expect(page.locator('.row:has-text("Vaatdoeken") .qty')).toHaveText('4×');
  // zelf iets toevoegen met een aantal
  await page.click('[data-act="new-trip-item"]');
  await page.fill('.sheet input[name="name"]', 'Wasknijpers extra');
  await page.fill('.sheet input[name="qty"]', '20');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row:has-text("Wasknijpers extra") .qty')).toHaveText('20×');
  expect(errors).toEqual([]);
});

test('oude namen met een aantal ervoor geven geen dubbele items', async ({ page }) => {
  await openApp(page);
  await newTrip(page);
  const trip = page.url();
  // reis van vóór deze versie: '4x stoelen' als los item
  await page.evaluate(async id => {
    const r = tripItems(id).find(r => r.name === 'Stoelen');
    await Store.save([{ ...r, name: '4x stoelen', qty: null, sourceId: 'd-4x-stoelen' }]);
  }, trip.split('/').pop());
  await page.click('[data-act="trip-menu"]');
  await page.click('.sheet [data-m="update"]');
  await expect(page.locator('#toast')).toBeVisible();
  const names = await page.evaluate(id => tripItems(id).map(r => r.name).filter(n => /^(\d+x )?stoelen$/i.test(n)), trip.split('/').pop());
  expect(names).toEqual(['4x stoelen']);
});

test('vouwwagen-checklists: afvinken en opnieuw beginnen', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  await page.click('.round-toggle');
  const vertrek = page.locator('.group', { hasText: 'Vertrekcheck' });
  await vertrek.locator('.row .check').nth(0).click();
  await vertrek.locator('.row .check').nth(1).click();
  await expect(vertrek.locator('.row.checked')).toHaveCount(2);
  await vertrek.locator('[data-act="reset-phase"]').click();
  await expect(vertrek.locator('.row.checked')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('kopie van een eerdere reis neemt zelf toegevoegde dingen mee', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  await page.click('[data-act="new-trip-item"]');
  await page.fill('.sheet input[name="name"]', 'Opblaaskano');
  await page.selectOption('.sheet select[name="toTpl"]', '');
  await page.click('.sheet .link.strong');
  await page.goto('/#/');
  await page.click('[data-act="new-trip"]');
  await page.fill('.sheet input[name="name"]', 'Herfstweekend');
  const first = await page.evaluate(() => Store.list('trip')[0].id);
  await expect(page.locator('.sheet .from-trip')).toBeHidden();
  await expect(page.locator('.sheet .from-base')).toBeVisible();
  await page.click('.sheet .choice:has(input[value="trip"])');
  await expect(page.locator('.sheet .from-base')).toBeHidden();
  await expect(page.locator('.sheet .from-trip')).toBeVisible();
  await page.selectOption('.sheet select[name="from"]', first);
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Opblaaskano' })).toHaveCount(1);
  await expect(page.locator('.row.checked')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('opent op de eerstvolgende vakantie; via ... naar een andere', async ({ page }) => {
  const errors = await openApp(page);
  const ids = await page.evaluate(async () => {
    const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const t = (id, name, start, end) => ({ id, type: 'trip', name, start, end, weather: 'warm', people: [], templates: ['tpl-std'] });
    await Store.save([t('t-old', 'Vorig jaar', d(-400), d(-380)), t('t-later', 'Herfst', d(120), d(127)), t('t-next', 'Zomer', d(30), d(50))]);
    return true;
  });
  expect(ids).toBe(true);
  await page.goto('/');
  await expect(page).toHaveURL(/#\/reis\/t-next$/);
  await expect(page.locator('#title')).toHaveText('Zomer');
  await page.click('[data-act="trip-menu"]');
  await page.click('.sheet [data-m="switch"]');
  await expect(page.locator('.sheet .trip-switch')).toContainText('Vorig jaar');
  await page.click('.sheet [data-trip="t-later"]');
  await expect(page).toHaveURL(/#\/reis\/t-later$/);
  await expect(page.locator('#title')).toHaveText('Herfst');
  // terug naar het overzicht kan nog steeds
  await expect(page.locator('#backBtn')).toBeHidden();
  await page.click('#tabbar a[data-tab="reizen"]');
  await expect(page.locator('#view')).toContainText('Vorig jaar');
  expect(errors).toEqual([]);
});

test('zoeken op de reis', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  await page.fill('#tripSearch', 'luif');
  await expect(page.locator('.row[data-id]')).toHaveCount(1);
  await expect(page.locator('.row[data-id]')).toContainText('Luifel');
  await expect(page.locator('#tripSearch')).toBeFocused();
  await page.fill('#tripSearch', 'qqqzzz');
  await expect(page.locator('#view')).toContainText('Niets gevonden');
  await page.click('[data-act="clear-search"]');
  await expect(page.locator('.row').nth(5)).toBeVisible();
  expect(errors).toEqual([]);
});

test('nog kopen of doen: zelf iets bijzetten en boodschappen naar Ricetta', async ({ page }) => {
  const errors = await openApp(page);
  const sent = [];
  let status = { checked: [], open: [], pending: [], gone: [] };
  await page.route('https://api.ricetta-app.nl/**', async route => {
    const status_ = route.request().url().includes('shopping_status');
    if (!status_) { const f = new URLSearchParams(route.request().postData()); sent.push({ key: f.get('key'), data: JSON.parse(f.get('data')) }); }
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(status_ ? { ok: true, ...status } : { ok: true }) });
  });
  await newTrip(page);
  await page.click('.round-toggle');
  await expect(page).toHaveURL(/vouwwagen$/);
  await page.click('[data-act="new-trip-task"][data-v="kopen"]');
  await page.fill('.sheet input[name="name"]', 'Houtskool');
  await page.selectOption('.sheet select[name="phase"]', 'kopen');
  await page.fill('.sheet input[name="note"]', '2 zakken');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Houtskool' })).toContainText('2 zakken');
  // wijzigen
  await page.click('.row:has-text("Houtskool") [data-act="edit-trip-task"]');
  await page.fill('.sheet input[name="name"]', 'Briketten');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Briketten' })).toHaveCount(1);
  // snel verwijderen met het kruisje, en ongedaan maken
  await page.click('.row:has-text("Briketten") [data-act="del-trip-task"]');
  await expect(page.locator('.row', { hasText: 'Briketten' })).toHaveCount(0);
  await page.click('#toast button');
  await expect(page.locator('.row', { hasText: 'Briketten' })).toHaveCount(1);
  // zonder deelsleutel: eerst naar Instellingen
  await page.click('[data-act="to-ricetta"]');
  await expect(page).toHaveURL(/instellingen/);
  await page.fill('#ricettaForm input[name="key"]', 'abc123');
  await page.click('#ricettaForm button');
  await page.goBack();
  await expect(page).toHaveURL(/vouwwagen$/);
  await page.click('[data-act="to-ricetta"]');
  await expect(page.locator('.row', { hasText: 'Briketten' })).toContainText('in Ricetta');
  expect(sent.length).toBe(1);
  expect(sent[0].key).toBe('abc123');
  expect(sent[0].data.kind).toBe('shopping');
  const brik = sent[0].data.items.find(i => i.text === 'Briketten (2 zakken)');
  expect(brik && brik.ref).toBeTruthy();
  const open = await page.evaluate(() => tripTasks(Store.list('trip')[0].id).filter(t => t.phase === 'kopen' && !t.checked).length);
  expect(sent[0].data.items.length).toBe(open);
  // in Ricetta afgevinkt: komt terug in de Paklijst
  status = { checked: [brik.ref], open: sent[0].data.items.filter(i => i !== brik).map(i => i.ref), pending: [], gone: [] };
  await page.click('[data-act="from-ricetta"]');
  await expect(page.locator('.row', { hasText: 'Briketten' })).toHaveClass(/checked/);
  await expect(page.locator('.row', { hasText: 'Briketten' })).toContainText('gekocht via Ricetta');
  // zelf weer uitvinken: dan staat het niet meer als verstuurd, en wordt het niet opnieuw afgevinkt
  await page.click('.row:has-text("Briketten") .check');
  await expect(page.locator('.row', { hasText: 'Briketten' })).not.toHaveClass(/checked/);
  await expect(page.locator('.row', { hasText: 'Briketten' })).not.toContainText('in Ricetta');
  expect(errors).toEqual([]);
});

test('items kopiëren: op de reis en in de standaardlijst', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  // op de reis
  await page.click('.row:has-text("Luifel") [data-act="edit-trip-item"]');
  await page.click('.sheet [data-copy]');
  await expect(page.locator('.sheet-wrap')).toHaveCount(1);
  await expect(page.locator('.sheet header h2')).toHaveText('Kopie maken');
  await expect(page.locator('.sheet input[name="name"]')).toHaveValue('Luifel');
  await page.fill('.sheet input[name="name"]', 'Reserve luifel');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Reserve luifel' })).toHaveCount(1);
  await expect(page.locator('.row .name', { hasText: /^Luifel$/ })).toHaveCount(1);
  // in de standaardlijst
  await page.goto('/#/lijst/tpl-std');
  await page.click('.row.plain:has-text("Kuipzeil") .check');
  await page.click('.sheet [data-copy]');
  await expect(page.locator('.sheet-wrap')).toHaveCount(1);
  await expect(page.locator('.sheet header h2')).toHaveText('Kopie maken');
  await expect(page.locator('.sheet input[name="name"]')).toHaveValue('Kuipzeil');
  await page.fill('.sheet input[name="name"]', 'Kuipzeil klein');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row.plain', { hasText: 'Kuipzeil klein' })).toHaveCount(1);
  expect(await page.evaluate(() => Store.list('item').filter(i => i.name.startsWith('Kuipzeil')).length)).toBe(2);
  expect(errors).toEqual([]);
});

test('standaardlijst: meerdere reizigers aanvinken, per reiziger een regel op de reis', async ({ page }) => {
  const errors = await openApp(page);
  await addPerson(page, 'Anne');
  await addPerson(page, 'Coen');
  await addPerson(page, 'Ella');
  await page.goto('/#/lijst/tpl-std');
  await page.click('.row.plain:has-text("Luifel") .check');
  await page.click('.sheet .owners-field label.check-chip:has-text("Anne")');
  await page.click('.sheet .owners-field label.check-chip:has-text("Ella")');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row.plain:has-text("Luifel") .person')).toHaveCount(2);
  await newTrip(page);
  const who = () => page.evaluate(() => {
    const trip = Store.list('trip')[0];
    return tripItems(trip.id).filter(i => i.name === 'Luifel').map(i => Store.get(ownerOf(i))?.name || '-').sort();
  });
  expect(await who()).toEqual(['Anne', 'Ella']);
  // in de lijst Ella weer uitvinken: schuift mee op de komende reis
  const trip = page.url();
  await page.goto('/#/lijst/tpl-std');
  await page.click('.row.plain:has-text("Luifel") .check');
  await page.click('.sheet .owners-field label.check-chip:has-text("Ella")');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  expect(await who()).toEqual(['Anne']);
  // niemand: gedeeld, één regel
  await page.click('.row.plain:has-text("Luifel") .check');
  await page.click('.sheet .owners-field label.check-chip:has-text("Anne")');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  expect(await who()).toEqual(['-']);
  // bijwerken vanuit de standaardlijst geeft geen dubbele
  await page.goto(trip);
  expect(await page.evaluate(() => missingFromBase(Store.list('trip')[0]).filter(i => i.name === 'Luifel').length)).toBe(0);
  expect(errors).toEqual([]);
});

test('alle blokken in één keer in- en uitklappen', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const open = () => page.locator('.group-head[aria-expanded="true"]').count();
  expect(await open()).toBeGreaterThan(3);
  await page.click('[data-act="collapse-all"]');
  expect(await open()).toBe(0);
  await expect(page.locator('[data-act="collapse-all"]')).toHaveAttribute('aria-label', 'Alles uitklappen');
  await page.click('[data-act="collapse-all"]');
  expect(await open()).toBeGreaterThan(3);
  // ook op Nog kopen of doen en in de standaardlijst
  await page.click('.round-toggle');
  await page.click('[data-act="collapse-all"]');
  expect(await open()).toBe(0);
  await page.goto('/#/lijst/tpl-std');
  await page.click('[data-act="collapse-all"]');
  expect(await open()).toBe(0);
  expect(errors).toEqual([]);
});

test('reis opslaan als nieuwe standaardlijst of een bestaande overschrijven', async ({ page }) => {
  const errors = await openApp(page);
  await addPerson(page, 'Anne');
  await addPerson(page, 'Ella');
  await newTrip(page);
  // zelf iets toevoegen dat alleen van Ella is
  await page.evaluate(async () => {
    const trip = Store.list('trip')[0];
    const ella = Store.list('person').find(p => p.name === 'Ella');
    await Store.save(newTripItem(trip, { name: 'Blauwe knuffelbeer', category: tripItems(trip.id)[0].category, order: 1 }, { owner: ella.id, packer: ella.id, each: true }));
  });
  await page.click('[data-act="trip-menu"]');
  await page.click('.sheet [data-m="totpl"]');
  await expect(page.locator('.sheet header h2')).toHaveText('Opslaan als standaardlijst');
  await page.fill('.sheet input[name="name"]', 'Onze zomer');
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/lijst\/tpl-/);
  await expect(page.locator('#title')).toHaveText('Onze zomer');
  const r = await page.evaluate(() => {
    const tpl = Store.list('template').find(t => t.name === 'Onze zomer');
    const items = tplItems(tpl.id);
    const tb = items.filter(i => i.name.startsWith('Tandenborstel'));
    const knuf = items.find(i => i.name === 'Blauwe knuffelbeer');
    const trip = Store.list('trip')[0];
    return { n: items.length, tb: tb.length, tbPer: tb[0]?.perPerson, knuf: knuf && knuf.owners.map(o => Store.get(o).name), tasks: tplTasks(tpl.id).length, tripTasks: tripTasks(trip.id).length };
  });
  expect(r.tb).toBe(1);
  expect(r.tbPer).toBe(true);
  expect(r.knuf).toEqual(['Ella']);
  expect(r.tasks).toBe(r.tripTasks);
  // bestaande overschrijven: de vouwwagenlijst krijgt de knuffel erbij, ids blijven waar het kan
  const before = await page.evaluate(() => tplItems('tpl-std').find(i => i.name === 'Kuipzeil').id);
  await page.goBack();
  await page.click('[data-act="trip-menu"]');
  await page.click('.sheet [data-m="totpl"]');
  await page.click('.sheet .seg-input label:has-text("Bestaande overschrijven")');
  await page.selectOption('.sheet select[name="tpl"]', 'tpl-std');
  page.once('dialog', d => d.accept());
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/lijst\/tpl-std$/);
  const after = await page.evaluate(() => ({ kuip: tplItems('tpl-std').find(i => i.name === 'Kuipzeil')?.id, knuf: !!tplItems('tpl-std').find(i => i.name === 'Blauwe knuffelbeer') }));
  expect(after).toEqual({ kuip: before, knuf: true });
  expect(errors).toEqual([]);
});

// Vasthouden en slepen met een vinger, van de ene regel naar boven/onder een andere regel
async function dragRow(page, from, to, where = 'below') {
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);   // eerst een venster dat nog sluit laten verdwijnen
  const a = await page.locator(from).first().boundingBox();
  const b = await page.locator(to).first().boundingBox();
  const x = a.x + 60, y0 = a.y + a.height / 2, y1 = where === 'below' ? b.y + b.height * 0.8 : b.y + b.height * 0.2;
  await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    window.__dragEl = el;
    const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t], changedTouches: [t], bubbles: true, cancelable: true }));
  }, { x, y: y0 });
  await page.waitForTimeout(500);
  for (let k = 1; k <= 8; k++) {
    const y = y0 + (y1 - y0) * k / 8;
    await page.evaluate(({ x, y }) => {
      const t = new Touch({ identifier: 1, target: window.__dragEl, clientX: x, clientY: y });
      window.__dragEl.dispatchEvent(new TouchEvent('touchmove', { touches: [t], changedTouches: [t], bubbles: true, cancelable: true }));
    }, { x, y });
    await page.waitForTimeout(30);
  }
  await page.evaluate(({ x, y }) => {
    const t = new Touch({ identifier: 1, target: window.__dragEl, clientX: x, clientY: y });
    window.__dragEl.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t], bubbles: true, cancelable: true }));
  }, { x, y: y1 });
  await page.waitForTimeout(300);
}

test('volgorde veranderen door te slepen (reis en standaardlijst)', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const names = sel => page.locator(sel).allTextContents();
  const firstGroup = '.group:has(.gname:text-is("Vouwwagen")) .row .name';
  const before = await names(firstGroup);
  // Kuipzeil (5e) boven Disselslot (1e) slepen
  await dragRow(page, '.row:has-text("Kuipzeil")', '.row:has-text("Disselslot")', 'above');
  const after = await names(firstGroup);
  expect(after[0]).toBe('Kuipzeil');
  expect(after.length).toBe(before.length);
  // niet afgevinkt door het vasthouden
  await expect(page.locator('.row.checked')).toHaveCount(0);
  // blijft bewaard
  await page.reload();
  await expect(page.locator(firstGroup).first()).toHaveText('Kuipzeil');
  // naar een ander blok: wordt een andere categorie
  const other = await page.locator('.group .gname').nth(1).textContent();
  // laatste regel van het eerste blok naar de eerste regel van het tweede blok (allebei in beeld)
  const lastName = (await names(firstGroup)).pop();
  const target = `.group:has(.gname:text-is("${other.trim()}")) .row >> nth=0`;
  await page.locator(target).evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await dragRow(page, `.row:has-text("${lastName}")`, target, 'below');
  expect(await page.evaluate(n => { const t = Store.list('trip')[0]; const r = tripItems(t.id).find(i => i.name === n); return categories().find(c => c.id === r.category).name; }, lastName)).toBe(other.trim());
  // gewone tik werkt daarna nog
  await page.click('.row:has-text("Disselslot") .check');
  await expect(page.locator('.row.checked')).toHaveCount(1);

  // standaardlijst
  await page.goto('/#/lijst/tpl-std');
  await page.locator('.row.plain:has-text("Kuipzeil")').first().evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await dragRow(page, '.row.plain:has-text("Kuipzeil")', '.row.plain:has-text("Disselslot")', 'above');
  const tpl = await names('.group:has(.gname:text-is("Vouwwagen")) .row.plain .name');
  expect(tpl[0]).toBe('Kuipzeil');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);   // geen wijzig-venster geopend
  expect(errors).toEqual([]);
});

// Eén vinger over een regel vegen, met echte aanrakingen (dx, dy in pixels; from: waar op de regel, 0 tot 1)
async function swipeRow(page, sel, dx, { dy = 0, from = 0.8, end = 'touchEnd' } = {}) {
  const row = page.locator(sel).first();
  await row.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const b = await row.boundingBox();
  const x = b.x + b.width * from, y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await send('touchStart', [{ x, y }]);
  for (let i = 1; i <= 10; i++) await send('touchMove', [{ x: x + dx * i / 10, y: y + dy * i / 10 }]);
  await send(end, []);
  await page.waitForTimeout(400);
}

test('naar links vegen verwijdert, met herstel (reis, kopen of doen en standaardlijst)', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const row = '.row:has(.name:text-is("Kuipzeil"))';
  // kort vegen, naar rechts, scrollen of een onderbroken aanraking: er gebeurt niets
  await swipeRow(page, row, -70);
  await swipeRow(page, row, 70, { from: 0.2 });
  await swipeRow(page, row, -60, { dy: -200 });
  await swipeRow(page, row, -220, { end: 'touchCancel' });
  await expect(page.locator(row)).toHaveCount(1);
  await expect(page.locator('.row.checked, .sheet-wrap, .swiping')).toHaveCount(0);
  // ver vegen: weg, zonder afvinken; ook als je op het potloodje begint
  await swipeRow(page, row, -220, { from: 0.95 });
  await expect(page.locator(row)).toHaveCount(0);
  await expect(page.locator('.row.checked, .sheet-wrap')).toHaveCount(0);
  await expect(page.locator('#toast')).toContainText('Kuipzeil');
  // herstel zet hem terug op dezelfde plek
  await page.click('#toast button');
  await expect(page.locator('.row .name').nth(4)).toHaveText('Kuipzeil');
  // zonder herstel blijft hij weg
  await swipeRow(page, row, -220);
  await page.reload();
  await expect(page.locator('.row', { hasText: 'Disselslot' })).toHaveCount(1);
  await expect(page.locator(row)).toHaveCount(0);
  // gewone tik werkt nog, en ook tijdens zoeken kun je vegen
  await page.click('.row:has-text("Disselslot") .check');
  await expect(page.locator('.row.checked')).toHaveCount(1);
  await page.fill('#tripSearch', 'Hamer');
  await swipeRow(page, '.row:has(.name:text-is("Hamer"))', -220);
  await expect(page.locator('.row')).toHaveCount(0);

  // nog kopen of doen
  await page.goto(page.url() + '/vouwwagen');
  const task = '.row:has(.name:text-is("Auto wassen"))';
  await swipeRow(page, task, -220);
  await expect(page.locator(task)).toHaveCount(0);

  // standaardlijst: het verwijderen op de reis had daar geen invloed
  await page.goto('/#/lijst/tpl-std');
  await expect(page.locator(row)).toHaveCount(1);
  await swipeRow(page, row, -220);
  await expect(page.locator(row)).toHaveCount(0);
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('service worker: alle bestanden bestaan', async ({ page, request }) => {
  await page.goto('/');
  const files = await page.evaluate(async () => {
    const src = await (await fetch('sw.js')).text();
    return [...src.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  });
  for (const f of files) expect((await request.get('/' + f.replace(/^\.\//, ''))).status(), f).toBe(200);
});

test('data kiezen in de kalender: vertrek en dan terug', async ({ page }) => {
  const errors = await openApp(page);
  await page.click('[data-act="new-trip"]');
  const cal = page.locator('.sheet .range-field');
  await expect(cal).toHaveClass(/open/);
  const d = n => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  await expect(cal.locator(`[data-day="${d(-1)}"]`)).toBeDisabled();
  await cal.locator(`[data-day="${d(10)}"]`).click();
  await expect(cal.locator('.cal-info')).toContainText('terugkomen');
  await cal.locator(`[data-day="${d(13)}"]`).click();
  await expect(cal.locator('.cal-info')).toContainText('4 dagen · 3 nachten');
  await expect(cal.locator('.is-in')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/kalender.png' });
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/reis\//);
  const t = await page.evaluate(() => Store.list('trip')[0]);
  expect([t.start, t.end]).toEqual([d(10), d(13)]);
  // wijzigen: dicht, met de data zichtbaar
  await page.click('[data-act="trip-menu"]');
  await page.click('.sheet [data-m="edit"]');
  await expect(page.locator('.sheet .range-field')).not.toHaveClass(/open/);
  await expect(page.locator('.sheet .range-sum')).toContainText('Terug');
  await page.click('.sheet .range-sum');
  await expect(page.locator('.sheet .cal-day.is-end')).toBeVisible();
  await page.screenshot({ path: 'test-results/kalender-wijzig.png' });
  expect(errors).toEqual([]);
});

test('veiligheid: html in namen en pictogrammen wordt tekst, CSP laat de servers uit config.js toe', async ({ page }) => {
  const errors = await openApp(page);
  // Content-Security-Policy staat erin en noemt de sync-server en Ricetta
  const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  const hosts = await page.evaluate(() => [SYNC_CONFIG.api, SYNC_CONFIG.ricetta].filter(Boolean).map(u => new URL(u).origin));
  const connect = csp.split(';').find(d => d.trim().startsWith('connect-src'));
  for (const h of hosts) expect(connect).toContain(h);
  expect(csp).toMatch(/script-src 'self';/);
  // een categorie en een reiziger met html erin (zoals iemand die via de server zou kunnen sturen)
  await page.evaluate(async () => {
    const cat = Store.list('category')[0];
    await Store.save([{ ...cat, icon: '<img src=x id=boef1>', name: '<b id=boef2>Vet</b>' },
      { id: 'p-boef', type: 'person', name: '<img src=x id=boef3>', emoji: '🙂', color: 'red;background:url(x)', order: 0 }]);
  });
  await page.click('.tabbar [data-tab="lijsten"]');
  await page.click('.tpl-card');
  await expect(page.locator('#view')).toContainText('<img src=x id=boef1>');
  await page.goto('/#/instellingen');
  await expect(page.locator('#view')).toContainText('<img src=x id=boef3>');
  await expect(page.locator('#boef1, #boef2, #boef3')).toHaveCount(0);
  const styles = await page.evaluate(() => [...document.querySelectorAll('[style*="--pc"]')].map(e => e.getAttribute('style')).join(' '));
  expect(styles).not.toContain('url(');
  expect(errors).toEqual([]);
});

test('vegen: als de herstelbalk weg is, doet een tik op die plek niets meer met het verwijderde item', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const row = '.row:has(.name:text-is("Disselslot"))';
  await swipeRow(page, row, -220);
  await expect(page.locator(row)).toHaveCount(0);
  const knop = await page.locator('#toast button').boundingBox();
  await expect(page.locator('#toast')).not.toHaveClass(/show/, { timeout: 8000 });
  await page.waitForTimeout(400);   // uitfaden
  await page.touchscreen.tap(knop.x + knop.width / 2, knop.y + knop.height / 2);
  await page.waitForTimeout(400);
  await expect(page.locator(row)).toHaveCount(0);
  expect(errors).toEqual([]);
});

// Regel met precies deze naam (één woord), ook als er een mandje achter staat
const named = name => `.row:has(.name:text-is("${name}"), .name > .with-buy:text-is("${name}"))`;

test('naar rechts vegen zet een kopie bij Nog kopen (reis en standaardlijst)', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const buy = () => page.evaluate(() => tripTasks(Store.list('trip')[0].id).filter(t => t.phase === 'kopen').map(t => t.name + (t.checked ? ' (af)' : '')));
  const right = name => swipeRow(page, named(name), 200, { from: 0.2 });
  const before = (await buy()).length;
  await right('Kuipzeil');
  expect(await buy()).toContain('Kuipzeil');
  await expect(page.locator('#toast')).toContainText('Bij Nog kopen gezet');
  // het item zelf blijft staan, niet afgevinkt
  await expect(page.locator(named('Kuipzeil'))).toHaveCount(1);
  await expect(page.locator('.row.checked, .sheet-wrap, .swiping')).toHaveCount(0);
  // nog een keer: niet dubbel
  await right('Kuipzeil');
  await expect(page.locator('#toast')).toContainText('staat al bij Nog kopen');
  expect((await buy()).length).toBe(before + 1);
  // aantal gaat mee; herstel haalt alleen de kopie weg
  const chairs = '.row:has(.qty):has-text("4× Stoelen")';
  await swipeRow(page, chairs, 200, { from: 0.2 });
  expect(await buy()).toContain('4× Stoelen');
  await page.click('#toast button');
  await expect.poll(buy).not.toContain('4× Stoelen');
  await expect(page.locator(chairs)).toHaveCount(1);

  // al gekocht: staat weer open. Een taak zelf naar rechts vegen doet niets
  const trip = page.url();
  await page.goto(trip + '/vouwwagen');
  await page.click(named('Kuipzeil') + ' .check');
  expect(await buy()).toContain('Kuipzeil (af)');
  await right('Kuipzeil');
  expect(await buy()).toContain('Kuipzeil (af)');
  await page.goto(trip);
  await right('Kuipzeil');
  expect(await buy()).toContain('Kuipzeil');
  expect((await buy()).length).toBe(before + 1);

  // standaardlijst: komt bij de checklist van die lijst
  await page.goto('/#/lijst/tpl-std');
  await right('Luifel');
  expect(await page.evaluate(() => tplTasks('tpl-std').filter(t => t.phase === 'kopen').map(t => t.name))).toContain('Luifel');
  expect(errors).toEqual([]);
});

// Item met een eigen naam (en aantal) bovenaan de reis
const eigenItem = (page, velden) => page.evaluate(async v => {
  const trip = Store.list('trip')[0];
  await Store.save({ ...newTripItem(trip, { name: v.name, category: categories()[0].id, order: -1 }), sourceId: null, ...v });
}, velden);
const kopen = (page, woord) => page.evaluate(w => tripTasks(Store.list('trip')[0].id).filter(t => t.phase === 'kopen' && t.name.includes(w)).map(t => t.name), woord);

test('vegen naar Nog kopen: een naam die met een getal begint, komt er niet dubbel bij en lijkt niet op een andere', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const right = tekst => swipeRow(page, `.row:has(.name:has-text("${tekst}"))`, 200, { from: 0.2 });
  await eigenItem(page, { name: '5 liter jerrycan', qty: 2 });
  await right('jerrycan');
  await right('jerrycan');
  expect.soft(await kopen(page, 'jerrycan')).toEqual(['2× 5 liter jerrycan']);
  await eigenItem(page, { name: '1 persoons luchtbed' });
  await eigenItem(page, { name: '2 persoons luchtbed' });
  await right('1 persoons luchtbed');
  await right('2 persoons luchtbed');
  expect.soft((await kopen(page, 'luchtbed')).sort()).toEqual(['1 persoons luchtbed', '2 persoons luchtbed']);
  expect(errors).toEqual([]);
});

test('vegen naar Nog kopen: een afgevinkte taak komt terug met het aantal van nu', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const right = () => swipeRow(page, '.row:has(.name:has-text("Zaklamp"))', 200, { from: 0.2 });
  await eigenItem(page, { name: 'Zaklamp', qty: 3 });
  await right();
  await page.evaluate(async () => {
    await Store.save({ ...Store.list('tripTask').find(t => t.name.includes('Zaklamp')), checked: true });
    await Store.save({ ...Store.list('tripItem').find(i => i.name === 'Zaklamp'), qty: 6 });
  });
  await right();
  await expect(page.locator('#toast')).toContainText('6× Zaklamp');
  expect(await kopen(page, 'Zaklamp')).toEqual(['6× Zaklamp']);
  expect(errors).toEqual([]);
});

test('mandje achter een item dat bij Nog kopen staat (reis en standaardlijst)', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const row = name => page.locator(named(name));
  const right = name => swipeRow(page, named(name), 200, { from: 0.2 });
  // Koffie staat al op de vaste lijst Nog kopen, Kuipzeil niet
  await expect(row('Koffie').locator('.in-buy svg')).toBeVisible();
  await expect(row('Kuipzeil').locator('.in-buy')).toHaveCount(0);
  await right('Kuipzeil');
  await expect(row('Kuipzeil').locator('.in-buy svg')).toBeVisible();
  await expect(row('Kuipzeil').locator('.check')).toHaveAttribute('aria-label', 'Kuipzeil, staat bij Nog kopen');
  // herstel haalt het mandje weg
  await page.click('#toast button');
  await expect(row('Kuipzeil').locator('.in-buy')).toHaveCount(0);
  // van Nog kopen verwijderd: mandje ook weg
  const trip = page.url();
  await right('Kuipzeil');
  await page.goto(trip + '/vouwwagen');
  await expect(page.locator('.in-buy')).toHaveCount(0);
  await row('Kuipzeil').locator('.del').click();
  await page.goto(trip);
  await expect(row('Disselslot')).toHaveCount(1);
  await expect(row('Kuipzeil').locator('.in-buy')).toHaveCount(0);
  // standaardlijst: kijkt naar de checklist van die lijst
  await page.goto('/#/lijst/tpl-std');
  await expect(row('Luifel').locator('.in-buy')).toHaveCount(0);
  await right('Luifel');
  await expect(row('Luifel').locator('.in-buy svg')).toBeVisible();
  expect(errors).toEqual([]);
});

test('mandje blijft bij een afgevinkte of hernoemde taak, en gaat weg als de taak bij Nog kopen weg is', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const trip = page.url();
  const row = name => page.locator(named(name));
  const change = async (from, to, phase) => {
    await page.goto(trip + '/vouwwagen');
    await row(from).locator('.edit').click();
    await page.fill('.sheet input[name="name"]', to);
    await page.selectOption('.sheet select[name="phase"]', phase);
    await page.click('.sheet .link.strong');
    await expect(page.locator('.sheet-wrap')).toHaveCount(0);
    await page.goto(trip);
    await expect(row('Disselslot')).toHaveCount(1);
  };
  await page.goto(trip + '/vouwwagen');
  await row('Koffie').locator('.check').click();
  await expect(page.locator('.row.checked')).toHaveCount(1);
  await page.goto(trip);
  await expect(row('Koffie').locator('.in-buy')).toHaveCount(1);
  // naam aangepast, ook twee keer: het mandje blijft
  await change('Koffie', 'Koffiebonen', 'kopen');
  await expect(row('Koffie').locator('.in-buy')).toHaveCount(1);
  await change('Koffiebonen', 'Espressobonen', 'kopen');
  await expect(row('Koffie').locator('.in-buy')).toHaveCount(1);
  // zelf naar Nog kopen geveegd en daar aangepast
  await swipeRow(page, named('Kuipzeil'), 200, { from: 0.2 });
  await change('Kuipzeil', 'Zeil', 'kopen');
  await expect(row('Kuipzeil').locator('.in-buy')).toHaveCount(1);
  // nog een keer vegen: niet dubbel
  await swipeRow(page, named('Kuipzeil'), 200, { from: 0.2 });
  await expect(page.locator('#toast')).toContainText('staat al bij Nog kopen');
  // afgevinkt en weer geveegd: open, met de eigen naam
  await page.goto(trip + '/vouwwagen');
  await row('Zeil').locator('.check').click();
  await page.goto(trip);
  await swipeRow(page, named('Kuipzeil'), 200, { from: 0.2 });
  await expect(page.locator('#toast')).toContainText('Staat weer bij Nog kopen');
  expect(await page.evaluate(() => tripTasks(Store.list('trip')[0].id).filter(t => t.forItem === 'kuipzeil').map(t => [t.name, t.checked]))).toEqual([['Zeil', false]]);
  // een taak die eerst niet bij een item hoorde: naam goed gezet en daarna aangepast
  await page.evaluate(() => Store.save({ id: uid(), type: 'tripTask', tripId: Store.list('trip')[0].id, phase: 'kopen', name: 'Luifl', order: 1, checked: false }));
  await expect(row('Luifel').locator('.in-buy')).toHaveCount(0);
  await change('Luifl', 'Luifel', 'kopen');
  await expect(row('Luifel').locator('.in-buy')).toHaveCount(1);
  await change('Luifel', 'Zonneluifel', 'kopen');
  await expect(row('Luifel').locator('.in-buy')).toHaveCount(1);
  // naar een ander moment: niet meer bij Nog kopen
  await change('Zeil', 'Zeil', 'vertrek');
  await expect(row('Kuipzeil').locator('.in-buy')).toHaveCount(0);
  // ook in een standaardlijst, en op een nieuwe reis met die lijst
  await page.goto('/#/lijst/tpl-std/checklists');
  await row('Koffie').locator('.check').click();
  await page.fill('.sheet input[name="name"]', 'Filterkoffie');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  await page.goto('/#/lijst/tpl-std');
  await expect(row('Koffie').locator('.in-buy')).toHaveCount(1);
  expect(await page.evaluate(() => missingFromBase({ id: 'x', people: [], weather: 'warm', templates: ['tpl-std'] }).filter(t => t.name === 'Filterkoffie').map(t => t.forItem))).toEqual(['koffie']);
  expect(errors).toEqual([]);
});

test('mandje blijft na reis opslaan als standaardlijst en daar een nieuwe reis van maken', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const id = page.url().split('/').pop();
  await swipeRow(page, named('Kuipzeil'), 200, { from: 0.2 });
  await expect(page.locator('#toast')).toContainText('Bij Nog kopen gezet');
  await page.goto(`/#/reis/${id}/vouwwagen`);
  await page.locator(named('Kuipzeil')).locator('.edit').click();
  await page.fill('.sheet input[name="name"]', 'Zeil 3x4');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  await page.evaluate(id => saveTripAsTemplate(Store.get(id)), id);
  await page.fill('.sheet input[name="name"]', 'Kopie');
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/lijst\//);
  await expect(page.locator(named('Kuipzeil')).locator('.in-buy')).toHaveCount(1);
  const forItem = await page.evaluate(() => {
    const tpl = templates().find(t => t.name === 'Kopie').id;
    return missingFromBase({ id: 'x', people: [], weather: 'warm', templates: [tpl] }).filter(t => t.name === 'Zeil 3x4').map(t => t.forItem);
  });
  expect(forItem).toEqual(['kuipzeil']);
  expect(errors).toEqual([]);
});

test('geen algemene plusknop, maar een lege regel met plus onder elk hoofdstukje', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  await expect(page.locator('#addBtn')).toBeHidden();
  await expect(page.locator('.fab')).toHaveCount(0);

  // spullen: elke categorie heeft de regel, en die vult de categorie alvast in
  const cats = await page.evaluate(() => categories().map(c => c.id));
  expect(await page.locator('[data-act="new-trip-item"]').evaluateAll(els => els.map(e => e.dataset.v))).toEqual(cats);
  const cat = cats[3], group = page.locator(`.group:has([data-act="new-trip-item"][data-v="${cat}"])`);
  await expect(group.locator('.rows > li').last()).toHaveClass(/add/);
  await group.locator('[data-act="new-trip-item"]').click();
  await expect(page.locator('.sheet select[name="category"]')).toHaveValue(cat);
  await page.fill('.sheet input[name="name"]', 'Verrekijker');
  await page.click('.sheet .link.strong');
  await expect(group.locator('.row', { hasText: 'Verrekijker' })).toHaveCount(1);

  // ook een leeg hoofdstukje houdt zijn plus, zonder als 'klaar' te tellen
  await page.evaluate(c => Promise.all(tripItems(route().id).filter(r => r.category === c).map(r => Store.remove(r))), cat);
  await expect(group.locator('.row[data-id]')).toHaveCount(0);
  await expect(group.locator('[data-act="new-trip-item"]')).toBeVisible();
  await expect(group).not.toHaveClass(/complete/);

  // bij zoeken alleen hoofdstukjes waar iets in gevonden is
  await page.fill('#tripSearch', 'bestaat niet');
  await expect(page.locator('.group')).toHaveCount(0);
  // maar een helemaal lege reis laat altijd alle hoofdstukjes zien
  await page.evaluate(() => Promise.all(tripItems(route().id).map(r => Store.remove(r))));
  await expect(page.locator('[data-act="new-trip-item"]')).toHaveCount(cats.length);

  // nog kopen of doen: elk moment, ook als er nog niets staat
  await page.evaluate(() => { location.hash += '/vouwwagen'; });
  await expect(page.locator('[data-act="new-trip-task"]')).toHaveCount(8);
  await page.evaluate(() => Promise.all(tripTasks(route().id).map(r => Store.remove(r))));
  await expect(page.locator('.row[data-id]')).toHaveCount(0);
  await page.click('[data-act="new-trip-task"][data-v="afbreken"]');
  await expect(page.locator('.sheet select[name="phase"]')).toHaveValue('afbreken');
  await page.fill('.sheet input[name="name"]', 'Haringen tellen');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.group:has-text("Afbreken") .row', { hasText: 'Haringen tellen' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('standaardlijst: de plus onder een categorie of moment vult die alvast in', async ({ page }) => {
  const errors = await openApp(page);
  await newList(page, 'Leeg');
  const tpl = await page.evaluate(() => route().id);
  const cat = await page.evaluate(() => categories()[2].id);
  await page.click(`[data-act="new-item"][data-v="${cat}"]`);
  await expect(page.locator('.sheet select[name="category"]')).toHaveValue(cat);
  await page.fill('.sheet input[name="name"]', 'Snijplank');
  await page.click('.sheet .link.strong');
  await expect(page.locator(`.group:has([data-v="${cat}"]) .row[data-id]`)).toContainText('Snijplank');

  await page.goto(`/#/lijst/${tpl}/checklists`);
  await page.click('[data-act="new-task"][data-v="afbreken"]');
  await expect(page.locator('.sheet select[name="phase"]')).toHaveValue('afbreken');
  await page.fill('.sheet input[name="name"]', 'Luifel drogen');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.group:has([data-v="afbreken"]) .row[data-id]')).toContainText('Luifel drogen');
  expect(errors).toEqual([]);
});

test('slepen naar de plusregel van een leeg hoofdstukje erboven zet het daar neer', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const [cat, name] = await page.evaluate(async () => {
    const id = route().id, [, empty, from] = categories();
    for (const r of tripItems(id).filter(r => r.category === empty.id)) await Store.remove(r);
    return [empty.id, tripItems(id).filter(r => r.category === from.id).sort(byOrder)[0].name];
  });
  const add = `.row.add:has([data-v="${cat}"])`;
  await page.locator(add).evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await dragRow(page, `.row:has(.name:text-is("${name}"))`, add, 'above');
  await expect(page.locator(`.group:has(${add}) .row[data-id]`)).toHaveCount(1);
  expect(await page.evaluate(n => tripItems(route().id).find(r => r.name === n).category, name)).toBe(cat);
  await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('na een tik op een plus kun je meteen typen', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const trip = page.url();
  // De iPhone opent het toetsenbord alleen als het veld al tijdens de tik de cursor krijgt en in beeld staat
  const tap = sel => page.locator(sel).first().evaluate(el => {
    const y = scrollY;
    el.click();
    const i = document.activeElement, r = i.getBoundingClientRect();
    return { field: i.name, value: i.value, seen: r.top >= 0 && r.bottom <= innerHeight, still: scrollY === y };
  });
  const ok = { field: 'name', value: '', seen: true, still: true };
  for (const [url, act] of [[trip, 'new-trip-item'], [trip + '/vouwwagen', 'new-trip-task'], ['/#/lijst/tpl-std', 'new-item'], ['/#/lijst/tpl-std/checklists', 'new-task'], ['/#/lijsten', 'new-tpl']]) {
    await page.goto(url);
    expect(await tap(`[data-act="${act}"]`), act).toEqual(ok);
    await page.click('.sheet [data-close]');
    await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  }
  // dubbel tikken: de tweede tik zet niets aan in het venster en de cursor blijft staan
  await page.goto(trip);
  const plus = page.locator('[data-act="new-trip-item"]').nth(1);
  for (const at of [0.35, 0.55, 0.75, 0.9]) {
    await plus.evaluate((el, at) => scrollBy(0, el.getBoundingClientRect().top - innerHeight * at), at);
    await page.waitForTimeout(300);
    const b = await plus.boundingBox();
    const x = b.x + 30, y = Math.min(b.y + b.height / 2, 560);
    await page.touchscreen.tap(x, y);
    const form = () => page.evaluate(() => JSON.stringify([...new FormData(document.querySelector('.sheet'))]));
    if (!await page.locator('.sheet').count()) continue;   // de tabbalk lag eroverheen
    const before = await form();
    await page.touchscreen.tap(x, y);
    expect(await form()).toBe(before);
    await expect(page.locator('.sheet input[name="name"]')).toBeFocused();
    await page.click('.sheet header [data-close]');
    await expect(page.locator('.sheet-wrap')).toHaveCount(0);
  }
  // typen en Enter is genoeg
  await page.goto(trip);
  await page.locator('[data-act="new-trip-item"]').first().click();
  await page.keyboard.type('Zeepaardje');
  await page.keyboard.press('Enter');
  await expect(page.locator('.row', { hasText: 'Zeepaardje' })).toHaveCount(1);
  // iets wijzigen opent zonder toetsenbord
  await page.locator('[data-act="edit-trip-item"]').first().click();
  await expect(page.locator('.sheet input[name="name"]')).not.toBeFocused();
  expect(errors).toEqual([]);
});

test('afgevinkt hoofdstukje klapt na 5 seconden in en blijft standaard dicht', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await openApp(page);
  await newTrip(page);
  // eerste twee categorieën: op één ding na alles afgevinkt
  const [a, b] = await page.evaluate(async () => {
    const id = route().id, two = categories().slice(0, 2).map(c => c.id);
    for (const c of two) await Store.save(tripItems(id).filter(r => r.category === c).sort(byOrder).slice(1).map(r => ({ ...r, checked: true })));
    return two.map(c => id + c);
  });
  const head = k => page.locator(`.group-head[data-v="${k}"]`);
  const open = (k, yes) => expect(head(k)).toHaveAttribute('aria-expanded', String(yes));
  const tick = k => page.locator(`.group:has(.group-head[data-v="${k}"]) .row[data-id] .check`).first().click();

  await tick(a);
  await page.waitForTimeout(3500);
  await open(a, true);
  await expect(head(a)).toHaveAttribute('aria-expanded', 'false', { timeout: 3000 });
  await open(b, true);

  // zelf openklappen mag en blijft open; één ding uitvinken en weer aanvinken: de 5 seconden beginnen opnieuw
  await head(a).click();
  await page.waitForTimeout(5500);
  await open(a, true);
  await tick(a);
  await page.waitForTimeout(5500);
  await open(a, true);
  await tick(a);
  await expect(head(a)).toHaveAttribute('aria-expanded', 'false', { timeout: 7000 });

  // klapt er iets boven in, dan verspringt niet wat je bekijkt
  await tick(b);
  await expect(page.locator(`.group.complete:has(.group-head[data-v="${b}"])`)).toHaveCount(1);
  const third = page.locator('.group-head').nth(2);
  await third.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - 250));
  await page.waitForTimeout(200);
  const y = (await third.boundingBox()).y;
  await expect(head(b)).toHaveAttribute('aria-expanded', 'false', { timeout: 7000 });
  expect(Math.abs((await third.boundingBox()).y - y)).toBeLessThan(2);

  // na opnieuw openen van de reis of de app meteen dicht, ook als je het net zelf had geopend
  await head(a).click();
  await open(a, true);
  await page.click('.round-toggle');
  await page.click('.round-toggle');
  await open(a, false);
  await page.reload();
  await open(a, false);
  await open(b, false);
  // iets nieuws erbij: weer open
  await head(a).click();
  await page.locator('[data-act="new-trip-item"]').first().click();
  await page.keyboard.type('Zeepaardje');
  await page.keyboard.press('Enter');
  await expect(page.locator('.row', { hasText: 'Zeepaardje' })).toHaveCount(1);
  await page.reload();
  await open(a, true);

  // ook bij Nog kopen of doen
  await page.click('.round-toggle');
  await expect(page.locator('.group-head[data-v$="kopen"]')).toHaveAttribute('aria-expanded', 'true');
  const buy = await page.evaluate(async () => {
    const id = route().id;
    await Store.save(tripTasks(id).filter(t => t.phase === 'kopen').map(t => ({ ...t, checked: true })));
    return id + 'kopen';
  });
  await open(buy, true);
  await expect(head(buy)).toHaveAttribute('aria-expanded', 'false', { timeout: 7000 });
  expect(errors).toEqual([]);
});

// eerste twee categorieën op één ding na afgevinkt
async function almostDone(page) {
  return page.evaluate(async () => {
    const id = route().id, two = categories().slice(0, 2).map(c => c.id);
    for (const c of two) await Store.save(tripItems(id).filter(r => r.category === c).sort(byOrder).slice(1).map(r => ({ ...r, checked: true })));
    render();
    return two.map(c => id + c);
  });
}

test('na het vanzelf inklappen is de filterbalk bovenaan gewoon zichtbaar', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const [a] = await almostDone(page);
  await page.locator(`.group:has(.group-head[data-v="${a}"]) .row[data-id] .check`).first().click();
  // halverwege het blok gaan staan; na het inklappen kom je weer bovenaan uit
  await page.evaluate(k => { const g = document.querySelector(`.group-head[data-v="${k}"]`).parentElement; scrollTo(0, g.offsetTop + g.offsetHeight / 2); }, a);
  await expect(page.locator(`.group-head[data-v="${a}"]`)).toHaveAttribute('aria-expanded', 'false', { timeout: 7000 });
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => scrollY)).toBeLessThan(40);
  await expect(page.locator('#filterbar')).not.toHaveClass(/tucked/);
  expect(errors).toEqual([]);
});

test('een tik net na de 5 seconden tijdens scrollen laat de lijst niet verspringen', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  const [a, b] = await almostDone(page);
  await page.locator(`.group:has(.group-head[data-v="${a}"]) .row[data-id] .check`).first().click();
  const start = Date.now();
  await page.evaluate(k => scrollBy(0, document.querySelector(`.group-head[data-v="${k}"]`).getBoundingClientRect().top - 250), b);
  await page.waitForTimeout(4900 - (Date.now() - start));
  const moved = await page.evaluate(async k => {
    const top = () => document.querySelector(`.group-head[data-v="${k}"]`).getBoundingClientRect().top;
    scrollBy(0, 2);                                       // nog aan het scrollen: inklappen wordt uitgesteld
    await new Promise(r => setTimeout(r, 200));
    const before = top();
    document.querySelector(`.group-head[data-v="${k}"]`).parentElement.querySelector('.row[data-id] .check').click();
    await new Promise(r => setTimeout(r, 1000));
    return top() - before;
  }, b);
  expect(Math.abs(moved)).toBeLessThan(2);
  expect(errors).toEqual([]);
});
