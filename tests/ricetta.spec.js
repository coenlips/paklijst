// Koppeling met Ricetta: wat je zelf op Nog kopen zet gaat vanzelf, en wat je verwijdert gaat daar ook weg.
const { test, expect } = require('@playwright/test');

const KEY = 'a'.repeat(32);

// Nagebootst postvak van Ricetta. answer kan een eigen antwoord geven: { status, body }
async function open(page, { key = KEY, answer = () => null } = {}) {
  const errors = [], sent = [];
  page.on('pageerror', e => errors.push(e.message));
  const status = { checked: [], open: [], pending: [], gone: [], dropped: [] };
  await page.route('https://api.ricetta-app.nl/**', async route => {
    const reply = (code, body) => route.fulfill({ status: code, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    if (route.request().url().includes('shopping_status')) return reply(200, { ok: true, ...status });
    const f = new URLSearchParams(route.request().postData()), data = JSON.parse(f.get('data'));
    const a = answer(data);
    if (a) return reply(a.status, a.body);
    sent.push({ key: f.get('key'), ...data });
    return reply(200, { ok: true });
  });
  await page.goto('/');
  await page.waitForSelector('[data-act="new-trip"]');
  await page.evaluate(k => ls.set('paklijst-ricetta-key', k), key);
  await page.click('[data-act="new-trip"]');
  await page.click('.sheet .link.strong');
  await expect(page).toHaveURL(/#\/reis\//);
  await page.click('.round-toggle');
  return { errors, sent, status };
}
const add = (page, name, phase = 'kopen') => page.evaluate(([name, phase]) => {
  const rec = { id: uid(), type: 'tripTask', tripId: route().id, sourceId: null, phase, name, note: '', order: 9000, checked: false, ...(phase === 'kopen' ? { ricettaAuto: true } : {}) };
  return Store.save(rec).then(() => rec.id);
}, [name, phase]);
const flush = page => page.evaluate(() => RicettaAuto.flush());
// het scherm kan zelf net aan het kijken zijn: dan even wachten
const fromR = async page => { await page.waitForFunction(() => !ricettaBusy); await page.evaluate(() => fromRicetta(Store.get(route().id))); };
const get = (page, id) => page.evaluate(id => { const r = Store.map.get(id); return { deleted: !!r.deleted, at: !!r.ricettaAt, auto: !!r.ricettaAuto, checked: !!r.checked }; }, id);
const names = sent => sent.flatMap(s => s.items || []).map(i => i.text);

test('via het formulier op Nog kopen: gaat vanzelf en gebundeld naar Ricetta, de vaste kooplijst niet', async ({ page }) => {
  const { errors, sent } = await open(page);
  for (const n of ['Houtskool', 'Aanmaakblokjes']) {
    await page.click('[data-act="new-trip-task"][data-v="kopen"]');
    await page.fill('.sheet input[name="name"]', n);
    await page.selectOption('.sheet select[name="phase"]', 'kopen');
    await page.click('.sheet .link.strong');
    await expect(page.locator('.row', { hasText: n })).toHaveCount(1);
  }
  expect(sent.length).toBe(0);
  await expect.poll(() => sent.length, { timeout: 12000 }).toBe(1);
  expect(names(sent).sort()).toEqual(['Aanmaakblokjes', 'Houtskool']);
  expect(sent[0].key).toBe(KEY);
  expect(sent[0].v).toBe(2);
  await expect(page.locator('.row', { hasText: 'Houtskool' })).toContainText('in Ricetta');
  expect(errors).toEqual([]);
});

test('verwijderen: gaat ook in Ricetta weg; herstellen zet het terug', async ({ page }) => {
  const { errors, sent } = await open(page);
  const id = await add(page, 'Klapkrukje');
  await flush(page);
  expect((await get(page, id)).at).toBe(true);
  await page.click('.row:has-text("Klapkrukje") [data-act="del-trip-task"]');
  await expect(page.locator('#toast')).toContainText('Verwijderd');
  await flush(page);
  expect(sent.at(-1).remove).toEqual([id]);
  expect(await get(page, id)).toMatchObject({ deleted: true, at: false });
  await page.click('#toast button');   // Herstel, nadat het weghalen al verstuurd is
  await expect(page.locator('.row', { hasText: 'Klapkrukje' })).toHaveCount(1);
  await flush(page);
  expect(sent.at(-1).items).toEqual([{ text: 'Klapkrukje', ref: id }]);
  // hele reis verwijderen: alles wat in Ricetta staat gaat weg
  await page.evaluate(() => { const t = Store.get(route().id); return Store.remove([t, ...tripItems(t.id), ...tripTasks(t.id)]); });
  await flush(page);
  expect(sent.at(-1).remove).toEqual([id]);
  expect(errors).toEqual([]);
});

test('niet verstuurd en weer verwijderd: Ricetta merkt er niets van', async ({ page }) => {
  const { sent } = await open(page);
  const id = await add(page, 'Lampje');
  await page.evaluate(id => Store.remove(Store.get(id)), id);
  await flush(page);
  expect(sent).toEqual([]);
});

test('naar een ander moment en terug: weg uit Ricetta en weer erop', async ({ page }) => {
  const { sent } = await open(page);
  const id = await add(page, 'Koelbox');
  await flush(page);
  const move = async phase => {
    await page.click('.row:has-text("Koelbox") [data-act="edit-trip-task"]');
    await page.selectOption('.sheet select[name="phase"]', phase);
    await page.click('.sheet .link.strong');
    await expect(page.locator('.sheet-wrap')).toHaveCount(0);
    await flush(page);
  };
  const other = await page.evaluate(() => DEFAULTS.PHASES.find(p => p.id !== 'kopen').id);
  await move(other);
  expect(sent.at(-1).remove).toEqual([id]);
  await move('kopen');
  expect(sent.at(-1).items).toEqual([{ text: 'Koelbox', ref: id }]);
});

test('oude server weigert weghalen: toevoegen gaat door en weghalen blijft bewaard', async ({ page }) => {
  let old = true;
  const { sent } = await open(page, { answer: d => old && d.remove ? { status: 400, body: { error: 'Geen boodschappen ontvangen.' } } : null });
  const a = await add(page, 'Tentharing');
  await flush(page);
  await page.evaluate(id => Store.remove(Store.get(id)), a);
  const b = await add(page, 'Hamer');
  await flush(page);
  expect(names(sent)).toEqual(['Tentharing', 'Hamer']);
  expect((await get(page, a)).at).toBe(true);
  expect((await get(page, b)).at).toBe(true);
  old = false;
  await flush(page);
  expect(sent.at(-1).remove).toEqual([a]);
});

test('verkeerde sleutel: één melding, daarna stil tot er een nieuwe sleutel is', async ({ page }) => {
  let tries = 0;
  await open(page, { answer: () => { tries++; return { status: 403, body: { error: 'Deelsleutel klopt niet.' } }; } });
  await add(page, 'Zout');
  await flush(page); await flush(page);
  expect(tries).toBe(1);
  await expect(page.locator('#toast')).toContainText('Deelsleutel klopt niet');
});

test('lijstje Vakantie in Ricetta verwijderd: blijft open staan en wordt niet als gekocht afgevinkt', async ({ page }) => {
  const { sent, status } = await open(page);
  const a = await add(page, 'Muggenspray'), b = await add(page, 'Zonnebrand');
  await flush(page);
  status.dropped = [a]; status.gone = [b];
  await fromR(page);
  expect(await get(page, a)).toMatchObject({ checked: false, at: false, auto: false });
  expect(await get(page, b)).toMatchObject({ checked: true });
  const n = sent.length;
  await flush(page);
  expect(sent.length).toBe(n);
});

test('bijhouden dat iets in Ricetta staat, draait een wijziging van een andere telefoon niet terug', async ({ page }) => {
  await open(page);
  const id = await add(page, 'Lucifers');
  const r = await page.evaluate(async id => {
    const before = Store.map.get(id).updatedAt;
    await RicettaAuto.flush();
    return Store.map.get(id).updatedAt - before;
  }, id);
  expect(r).toBe(1);
});

test('andere naam of notitie: gaat met hetzelfde id nog een keer naar Ricetta, het mandje blijft', async ({ page }) => {
  const { sent } = await open(page);
  const trip = await page.evaluate(() => route().id);
  await page.evaluate(() => copyToBuy(tripItems(route().id).find(i => i.name === 'Kuipzeil')));
  await flush(page);
  const { ref } = sent.at(-1).items[0];
  await page.click('.row:has(.name:text-is("Kuipzeil")) [data-act="edit-trip-task"]');
  await page.fill('.sheet input[name="name"]', 'Zeil van 3 meter');
  await page.click('.sheet .link.strong');
  await expect(page.locator('.row', { hasText: 'Zeil van 3 meter' })).toHaveCount(1);
  await flush(page);
  expect(sent.length).toBe(2);
  expect(sent.at(-1).items).toEqual([{ text: 'Zeil van 3 meter', ref }]);
  await flush(page);
  expect(sent.length).toBe(2);
  const forItem = await page.evaluate(id => Store.get(id).forItem, ref);
  expect(forItem).toBeTruthy();
  await page.goto('/#/reis/' + trip);
  await expect(page.locator('.row', { hasText: 'Kuipzeil' }).locator('[class~="in-buy"]').first()).toBeVisible();
});

test('bij Nog kopen weer uitgevinkt na gekocht via Ricetta: gaat opnieuw', async ({ page }) => {
  const { sent, status } = await open(page);
  const id = await add(page, 'Zout');
  await flush(page);
  status.checked = [id];
  await fromR(page);
  expect(await get(page, id)).toMatchObject({ checked: true });
  await page.click('.row:has-text("Zout") .check');
  await expect(page.locator('.row', { hasText: 'Zout' })).not.toHaveClass(/checked/);
  await flush(page);
  expect(sent.length).toBe(2);
});

test('verwijderen, meteen Herstel en weer verwijderen: blijft niet in Ricetta achter', async ({ page }) => {
  const { sent } = await open(page);
  const id = await add(page, 'Vliegenmepper');
  await flush(page);
  const del = () => page.click('.row:has-text("Vliegenmepper") [data-act="del-trip-task"]');
  await del();
  await page.click('#toast button');   // Herstel, nog voordat het weghalen verstuurd is
  await expect(page.locator('.row', { hasText: 'Vliegenmepper' })).toHaveCount(1);
  await del();
  await flush(page);
  expect(sent.at(-1).remove).toEqual([id]);
});

test('verwijderd terwijl het nog onderweg is: gaat daarna vanzelf uit Ricetta', async ({ page }) => {
  let release, started = 0;
  const held = new Promise(r => { release = r; });
  const { sent } = await open(page);
  // eerste verzoek blijft even hangen, zoals op een traag netwerk
  await page.route('https://api.ricetta-app.nl/**', async route => { if (route.request().url().includes('inbox_add') && !started++) await held; await route.fallback(); });
  const id = await add(page, 'Parasol');
  const sending = flush(page);
  await expect.poll(() => started).toBe(1);
  await page.evaluate(id => Store.remove(Store.get(id)), id);
  release();
  await sending;
  await expect.poll(() => sent.some(s => s.remove?.includes(id)), { timeout: 15000 }).toBe(true);
});

test('eerder aangekomen en in Ricetta al gekocht: hier afvinken, niet opnieuw sturen', async ({ page }) => {
  const { sent, status } = await open(page);
  const id = await add(page, 'Zout');
  status.checked = [id];
  await flush(page);
  expect(sent).toEqual([]);
  expect(await get(page, id)).toMatchObject({ checked: true, at: true });
});

test('hele blok opnieuw beginnen: wat al gekocht was gaat niet vanzelf opnieuw', async ({ page }) => {
  const { sent, status } = await open(page);
  const id = await add(page, 'Zout');
  await flush(page);
  status.checked = [id];
  await fromR(page);
  await page.evaluate(() => $('[data-act="reset-phase"][data-v="kopen"]').click());
  await expect.poll(async () => (await get(page, id)).checked).toBe(false);
  await flush(page);
  expect(sent.length).toBe(1);
});

test('naam gewijzigd terwijl het in Ricetta net gekocht is: hier afvinken, niet opnieuw op de lijst', async ({ page }) => {
  const { sent, status } = await open(page);
  const id = await add(page, 'Zout');
  await flush(page);
  status.checked = [id];
  await page.evaluate(id => Store.save({ ...Store.get(id), name: 'Zeezout' }), id);
  await flush(page);
  expect(sent.length).toBe(1);
  expect(await get(page, id)).toMatchObject({ checked: true });
});

test('hier afvinken: ook in Ricetta; weer uitvinken zet het daar weer open', async ({ page }) => {
  const { sent } = await open(page);
  const id = await add(page, 'Klapkrukje');
  await flush(page);
  const tick = async on => {
    await page.click('.row:has-text("Klapkrukje") .check');
    await expect.poll(async () => (await get(page, id)).checked).toBe(on);
  };
  await tick(true);
  await expect.poll(() => sent.length, { timeout: 12000 }).toBe(2);   // vanzelf
  expect(sent[1].remove).toContain('af_' + id);
  await flush(page);
  expect(sent.length).toBe(2);
  await tick(false);
  await flush(page);
  expect(sent.length).toBe(3);
  expect(sent[2].items).toEqual([{ text: 'Klapkrukje', ref: id }]);
  // per ongeluk en meteen terug: Ricetta merkt er niets van
  await tick(true); await tick(false);
  await flush(page);
  expect(sent.length).toBe(3);
  // nog eens afvinken werkt ook na het opnieuw sturen
  await tick(true);
  await flush(page);
  expect(sent[3].remove).toContain('af_' + id);
});

test('uit Ricetta afgevinkt gaat niet nog een keer terug; niet verstuurd en afgevinkt gaat nergens heen', async ({ page }) => {
  const { sent, status } = await open(page);
  const a = await add(page, 'Zout');
  await flush(page);
  status.checked = [a];
  await fromR(page);
  const b = await add(page, 'Peper');
  await page.evaluate(id => Store.save({ ...Store.get(id), checked: true }), b);
  await flush(page);
  expect(sent.length).toBe(1);
});

test('uitvinken en meteen verwijderen: in Ricetta ook weg', async ({ page }) => {
  const { sent } = await open(page);
  const id = await add(page, 'Waslijn');
  await flush(page);
  const tick = async on => {
    await page.click('.row:has-text("Waslijn") .check');
    await expect.poll(async () => (await get(page, id)).checked).toBe(on);
  };
  await tick(true);
  await flush(page);   // in Ricetta nu afgevinkt
  await tick(false);
  await page.evaluate(id => Store.remove(Store.get(id)), id);   // nog vóór het opnieuw sturen
  await flush(page);
  expect(sent.slice(2).flatMap(d => d.remove || [])).toContain(id);
});

test('uitgevinkt en nog niet doorgegeven: het oude vinkje in Ricetta zet het hier niet terug', async ({ page }) => {
  const { sent, status } = await open(page);
  const id = await add(page, 'Paracord');
  await flush(page);
  // de andere telefoon gaf het afvinken door, maar dat weten wij nog niet
  await page.evaluate(id => Store.save({ ...Store.get(id), checked: true, checkedAt: Date.now() - 9000 }), id);
  status.checked = [id];
  await page.click('.row:has-text("Paracord") .check');
  await expect.poll(async () => (await get(page, id)).checked).toBe(false);
  await fromR(page);
  expect((await get(page, id)).checked).toBe(false);
  await flush(page);
  expect(sent.at(-1).items).toEqual([{ text: 'Paracord', ref: id }]);
  await expect(page.locator('.row', { hasText: 'Paracord' })).toContainText('in Ricetta');
});

test('in Ricetta weer uitgevinkt: hier ook weer open, maar niet zolang Ricetta het vinkje nog moet verwerken', async ({ page }) => {
  const { errors, sent, status } = await open(page);
  const a = await add(page, 'Paracord'), b = await add(page, 'Klapkrukje');
  await flush(page);
  const checked = async id => (await get(page, id)).checked;
  // a: in Ricetta afgevinkt en daar weer uitgevinkt
  status.checked = [a]; status.open = [b];
  await fromR(page);
  expect(await checked(a)).toBe(true);
  status.checked = []; status.open = [a, b];
  await fromR(page);
  expect(await checked(a)).toBe(false);
  // b: hier afgevinkt; Ricetta heeft dat nog niet verwerkt en meldt 'open'
  await page.click('.row:has-text("Klapkrukje") .check');
  await expect.poll(() => checked(b)).toBe(true);
  await flush(page);
  const [tk, af] = sent.at(-1).remove;
  expect(af).toBe('af_' + b);
  expect(tk).toMatch(new RegExp(`^tk_[a-z0-9]+_${b}$`));
  await fromR(page);
  expect(await checked(b)).toBe(true);
  // een merkje van een ouder vinkje telt niet, dat van dit vinkje wel
  status.dropped = [`un_abc_${b}`];
  await fromR(page);
  expect(await checked(b)).toBe(true);
  status.dropped = [tk.replace('tk_', 'un_')];
  const n = sent.length;
  await fromR(page);
  expect(await checked(b)).toBe(false);
  await flush(page);
  expect(sent.length).toBe(n);   // staat daar al open: niets terugsturen
  // opnieuw afvinken: het oude merkje maakt dat niet ongedaan
  await page.click('.row:has-text("Klapkrukje") .check');
  await expect.poll(() => checked(b)).toBe(true);
  await flush(page);
  await fromR(page);
  expect(await checked(b)).toBe(true);
  expect(errors).toEqual([]);
});
