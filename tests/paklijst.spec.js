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
  await page.click('#addBtn');
  await page.check(`.sheet input[name="weather"][value="${weather}"]`, { force: true });
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/reis\//);
}

test('basislijst staat klaar bij de eerste keer', async ({ page }) => {
  const errors = await openApp(page);
  await page.click('.tabbar [data-tab="basislijst"]');
  await expect(page.locator('.group')).toHaveCount(12);
  await expect(page.locator('#view')).toContainText('Gasfles (vol) en drukregelaar');
  await page.fill('#baseSearch', 'haring');
  await expect(page.locator('.row.plain')).toHaveCount(2);
  expect(errors).toEqual([]);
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
  await expect(page.locator('.segmented a.on small')).toContainText('1/');
  await page.click('[data-act="hide-done"]');
  await expect(page.locator('.row .name', { hasText: name })).toHaveCount(0);
  // weer uitvinken via een herstart (blijft bewaard)
  await page.reload();
  await expect(page.locator('.segmented a.on small')).toContainText('1/');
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
  await page.click('#addBtn');
  await page.fill('.sheet input[name="name"]', 'Kite');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Kite' })).toContainText('Sanne');
  expect(await page.evaluate(() => Store.list('item').some(i => i.name === 'Kite'))).toBe(true);
  expect(errors).toEqual([]);
});

test('vouwwagen-checklists: afvinken en opnieuw beginnen', async ({ page }) => {
  const errors = await openApp(page);
  await newTrip(page);
  await page.click('.segmented a:has-text("Vouwwagen")');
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
  await page.click('#addBtn');
  await page.fill('.sheet input[name="name"]', 'Opblaaskano');
  await page.uncheck('.sheet input[name="toBase"]');
  await page.click('.sheet .link.strong');
  await page.goto('/#/');
  await page.click('#addBtn');
  await page.fill('.sheet input[name="name"]', 'Herfstweekend');
  const first = await page.evaluate(() => Store.list('trip')[0].id);
  await page.selectOption('.sheet select[name="from"]', first);
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Opblaaskano' })).toHaveCount(1);
  await expect(page.locator('.row.checked')).toHaveCount(0);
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
