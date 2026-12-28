// Samen afvinken: twee telefoons, één (nagebootste) server met dezelfde regels als server/api.php.
const { test, expect } = require('@playwright/test');

function fakeServer() {
  const rows = new Map();   // id -> { seq, id, data, deleted, updated_at }
  let seq = 0;
  return async route => {
    const url = new URL(route.request().url());
    const action = url.searchParams.get('action');
    const body = route.request().postDataJSON?.() || {};
    const json = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
    if (action === 'login') return body.password === 'kampeer' ? json({ token: 'a'.repeat(64) }) : route.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"Verkeerd wachtwoord."}' });
    if (action === 'put') {
      for (const r of body.rows) {
        const cur = rows.get(r.id);
        if (cur && cur.updated_at > r.updated_at) continue;
        rows.set(r.id, { seq: ++seq, id: r.id, data: r.deleted ? null : r.data, deleted: !!r.deleted, updated_at: r.updated_at });
      }
      return json({ ok: true });
    }
    if (action === 'changes') {
      const since = +url.searchParams.get('since');
      const list = [...rows.values()].filter(r => r.seq > since).sort((a, b) => a.seq - b.seq).slice(0, 500);
      return json({ rows: list.map(({ seq, ...r }) => r), seq: list.length ? list.at(-1).seq : since, more: list.length === 500 });
    }
    return json({ ok: true });
  };
}

async function phone(browser, server) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.route('https://coenlips.nl/api_paklijst/**', server);
  await ctx.addInitScript(() => localStorage.setItem('paklijst-sync-config-override', JSON.stringify({ api: 'https://coenlips.nl/api_paklijst/api.php' })));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/#/instellingen');
  await page.fill('#loginForm input', 'kampeer');
  await page.click('#loginForm button');
  await expect(page.locator('#view')).toContainText('Gekoppeld');
  await page.evaluate(() => Sync.syncNow());
  return { page, errors, ctx };
}

test('wat de ene telefoon afvinkt, ziet de andere', async ({ browser }) => {
  const server = fakeServer();
  const a = await phone(browser, server);
  const b = await phone(browser, server);

  // A maakt een reis
  await a.page.goto('/#/');
  await a.page.click('[data-act="new-trip"]');
  await a.page.click('.sheet .link.strong');
  await expect(a.page).toHaveURL(/#\/reis\//);
  const url = a.page.url();
  await a.page.evaluate(() => Sync.syncNow());

  // B haalt op en ziet dezelfde reis
  await b.page.evaluate(() => Sync.syncNow());
  await b.page.goto(url);
  await expect(b.page.locator('.row')).not.toHaveCount(0);
  const countA = await a.page.locator('.row').count();
  await expect(b.page.locator('.row')).toHaveCount(countA);

  // A vinkt iets af, B vinkt iets anders af: allebei blijven staan
  await a.page.locator('.row .check').nth(0).click();
  await b.page.locator('.row .check').nth(1).click();
  for (const p of [a, b]) await expect(p.page.locator('.row.checked')).toHaveCount(1);
  for (const p of [a, b, a, b]) await p.page.evaluate(() => Sync.syncNow());
  for (const p of [a, b]) await expect(p.page.locator('.row.checked')).toHaveCount(2);

  // De basislijst is niet verdubbeld (beide telefoons begonnen met dezelfde standaardlijst)
  const counts = await Promise.all([a, b].map(p => p.page.evaluate(() => Store.list('item').length)));
  expect(counts[0]).toBe(counts[1]);
  expect(counts[0]).toBe(await a.page.evaluate(() => DEFAULTS.items.length));

  // Verwijderen gaat ook mee
  await a.page.locator('.row .edit').nth(2).click();
  await a.page.click('.sheet [data-danger]');
  await expect(a.page.locator('.row')).toHaveCount(countA - 1);
  for (const p of [a, b]) await p.page.evaluate(() => Sync.syncNow());
  await expect(b.page.locator('.row')).toHaveCount(countA - 1);

  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.ctx.close(); await b.ctx.close();
});

test('verkeerd wachtwoord geeft een melding', async ({ browser }) => {
  const ctx = await browser.newContext();
  await ctx.route('https://coenlips.nl/api_paklijst/**', fakeServer());
  await ctx.addInitScript(() => localStorage.setItem('paklijst-sync-config-override', JSON.stringify({ api: 'https://coenlips.nl/api_paklijst/api.php' })));
  const page = await ctx.newPage();
  await page.goto('/#/instellingen');
  await page.fill('#loginForm input', 'fout');
  await page.click('#loginForm button');
  await expect(page.locator('#toast')).toContainText('Verkeerd wachtwoord');
  await ctx.close();
});

test('naar rechts vegen op de ene telefoon: de andere ziet het bij Nog kopen, en herstel ook', async ({ browser }) => {
  const server = fakeServer();
  const a = await phone(browser, server);
  const b = await phone(browser, server);
  await expect(a.page.locator('#toast')).toContainText('Gekoppeld!');   // anders vervangt die melding straks de herstelbalk
  await a.page.goto('/#/');
  await a.page.click('[data-act="new-trip"]');
  await a.page.click('.sheet .link.strong');
  await expect(a.page).toHaveURL(/#\/reis\//);

  const row = a.page.locator('.row:has(.name:text-is("Kuipzeil"))');
  await row.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await a.page.waitForTimeout(300);
  const box = await row.boundingBox();
  const x = box.x + box.width * 0.2, y = box.y + box.height / 2;
  const cdp = await a.ctx.newCDPSession(a.page);
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x, y }]);
  for (let i = 1; i <= 10; i++) await send('touchMove', [{ x: x + 20 * i, y }]);
  await send('touchEnd', []);
  await expect(a.page.locator('#toast')).toContainText('Bij Nog kopen gezet');

  const opB = () => b.page.evaluate(() => Store.list('tripTask', t => t.phase === 'kopen' && t.name === 'Kuipzeil').length);
  const sync = async () => { for (const p of [a, b]) await p.page.evaluate(() => Sync.syncNow()); };
  await expect.poll(async () => { await sync(); return opB(); }).toBe(1);
  await a.page.click('#toast button');
  await expect.poll(async () => { await sync(); return opB(); }).toBe(0);   // het herstel wordt net na de tik opgeslagen
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.ctx.close(); await b.ctx.close();
});

test('verwijderd op de ene telefoon terwijl de andere het naar Ricetta stuurt: blijft verwijderd en gaat daar ook weg', async ({ browser }) => {
  const server = fakeServer();
  const a = await phone(browser, server), b = await phone(browser, server);
  const sent = [];
  let hold = null;
  await a.ctx.route('https://api.ricetta-app.nl/**', async route => {
    if (route.request().url().includes('shopping_status')) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":true}' });
    const d = JSON.parse(new URLSearchParams(route.request().postData()).get('data'));
    sent.push(d);
    if (hold && d.items) await hold;
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":true}' });
  });
  const id = await a.page.evaluate(async () => {
    ls.set('paklijst-ricetta-key', 'a'.repeat(32));
    await Store.save([{ id: 'r1', type: 'trip', name: 'Zomer', people: [], templates: [] }, { id: 't1', type: 'tripTask', tripId: 'r1', phase: 'kopen', name: 'Zout', order: 1, checked: false, ricettaAuto: true }]);
    await Sync.syncNow();
    return 't1';
  });
  await b.page.evaluate(() => Sync.syncNow());
  let go; hold = new Promise(r => { go = r; });
  const sending = a.page.evaluate(() => RicettaAuto.flush());
  await expect.poll(() => sent.length).toBe(1);
  await b.page.evaluate(async id => { await Store.remove(Store.get(id)); await Sync.syncNow(); }, id);
  go(); await sending;
  await a.page.evaluate(() => Sync.syncNow());
  expect(await a.page.evaluate(id => Store.get(id), id)).toBe(null);
  await a.page.evaluate(() => RicettaAuto.flush());
  expect(sent.at(-1).remove).toEqual([id]);
  await b.page.evaluate(() => Sync.syncNow());
  expect(await b.page.evaluate(id => Store.get(id), id)).toBe(null);
  await a.ctx.close(); await b.ctx.close();
});

test('afgevinkt en meteen teruggedraaid: de andere telefoon laat het in Ricetta niet afgevinkt achter', async ({ browser }) => {
  const server = fakeServer();
  const a = await phone(browser, server), b = await phone(browser, server);
  const sent = [];
  for (const p of [a, b]) {
    await p.ctx.route('https://api.ricetta-app.nl/**', async route => {
      const cors = { status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":true}' };
      if (!route.request().url().includes('shopping_status')) sent.push(JSON.parse(new URLSearchParams(route.request().postData()).get('data')));
      await route.fulfill(cors);
    });
    await p.page.evaluate(() => ls.set('paklijst-ricetta-key', 'a'.repeat(32)));
  }
  await a.page.evaluate(async () => {
    await Store.save([{ id: 'r1', type: 'trip', name: 'Zomer', people: [], templates: [] }, { id: 't1', type: 'tripTask', tripId: 'r1', phase: 'kopen', name: 'Zout', order: 1, checked: false, ricettaAuto: true }]);
    await RicettaAuto.flush();
    await Sync.syncNow();
  });
  await b.page.evaluate(() => Sync.syncNow());
  const set = checked => a.page.evaluate(async checked => { await Store.save({ ...Store.get('t1'), checked }); await Sync.syncNow(); }, checked);
  await set(true);
  await b.page.evaluate(() => Sync.syncNow());
  await set(false);                                  // per ongeluk: meteen terug
  await b.page.evaluate(() => RicettaAuto.flush());  // zijn wachttijd is om voordat hij weer bij de server keek
  for (const p of [a, b, a]) await p.page.evaluate(() => Sync.syncNow());
  for (const p of [a, b]) await p.page.evaluate(() => RicettaAuto.flush());
  const last = sent.filter(d => (d.items || []).some(i => i.ref === 't1') || (d.remove || []).includes('af_t1')).at(-1);
  expect(last.items?.[0].ref).toBe('t1');            // het laatste wat Ricetta hoort: staat open
  await a.ctx.close(); await b.ctx.close();
});

// Twee telefoons met deelsleutel; 't1' staat open in Ricetta. status = wat Ricetta over de regels meldt
async function linked(browser) {
  const server = fakeServer(), sent = [], status = {};
  const a = await phone(browser, server), b = await phone(browser, server);
  for (const p of [a, b]) {
    await p.ctx.route('https://api.ricetta-app.nl/**', async route => {
      const asks = route.request().url().includes('shopping_status');
      if (!asks) sent.push(JSON.parse(new URLSearchParams(route.request().postData()).get('data')));
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, ...(asks ? status : {}) }) });
    });
    await p.page.evaluate(() => ls.set('paklijst-ricetta-key', 'a'.repeat(32)));
  }
  await a.page.evaluate(async () => {
    await Store.save([{ id: 'r1', type: 'trip', name: 'Zomer', people: [], templates: [] }, { id: 't1', type: 'tripTask', tripId: 'r1', phase: 'kopen', name: 'Zout', order: 1, checked: false, ricettaAuto: true }]);
    await RicettaAuto.flush();
    await Sync.syncNow();
  });
  await b.page.evaluate(() => Sync.syncNow());
  return { a, b, sent, status, close: async () => { await a.ctx.close(); await b.ctx.close(); } };
}

test('op de ene telefoon verwijderd of afgevinkt: kijkt de andere in Ricetta, dan komt het niet terug', async ({ browser }) => {
  const { a, b, status, close } = await linked(browser);
  await a.page.evaluate(async () => { await Store.save({ ...Store.get('t1'), checked: true, checkedBy: 'anna' }); await Sync.syncNow(); });
  status.checked = ['t1'];
  await b.page.evaluate(() => fromRicetta(Store.get('r1')));
  expect(await b.page.evaluate(() => { const t = Store.get('t1'); return [t.checkedBy, !!t.ricettaDone]; })).toEqual(['anna', false]);
  await a.page.evaluate(async () => { await Store.save({ ...Store.get('t1'), checked: false }); await Sync.syncNow(); });
  await b.page.evaluate(() => Sync.syncNow());
  await a.page.evaluate(async () => { await Store.remove(Store.get('t1')); await Sync.syncNow(); });
  status.checked = []; status.gone = ['t1'];
  await b.page.evaluate(() => fromRicetta(Store.get('r1')));
  for (const p of [b, a]) {
    await p.page.evaluate(() => Sync.syncNow());
    expect(await p.page.evaluate(() => Store.get('t1'))).toBe(null);
  }
  await close();
});

test('app gaat dicht: alleen een vinkje van deze telefoon gaat nog mee, niet dat van de andere', async ({ browser }) => {
  const { a, b, sent, close } = await linked(browser);
  await a.page.evaluate(async () => { await Store.save({ ...Store.get('t1'), checked: true }); await Sync.syncNow(); });
  await b.page.evaluate(() => Sync.syncNow());
  await b.page.evaluate(() => RicettaAuto.flush({ keepalive: true }));
  expect(sent.length).toBe(1);
  await a.page.evaluate(() => { tickedHere.add('t1'); return RicettaAuto.flush({ keepalive: true }); });
  expect(sent.at(-1).remove).toContain('af_t1');
  await close();
});
