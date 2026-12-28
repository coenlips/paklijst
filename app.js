'use strict';

// Paklijst – inpakken voor de vakantie met de vouwwagen.
// Versie: major.minor.patch (hele punt = grote vernieuwing, tiende = nieuwe functie, honderdste = kleine aanpassing).
// Verhoog bij elke wijziging ook VERSION in sw.js.
const APP_VERSION = '1.26.0';

/* ---------- Hulpjes ---------- */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Een id komt in html-attributen terecht: alleen letters, cijfers en - _ . :
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const ls = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } },
};
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name), 'nl');
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const parseDate = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const DAY = 86400000;
// Blijft standaard in de vouwwagen of de auto: dan hoef je het alleen na te kijken
const stays = r => r?.inTrailer ? 'trailer' : r?.inCar ? 'car' : '';
const fromStays = v => ({ inTrailer: v === 'trailer', inCar: v === 'car' });
const stayTag = r => r.inTrailer ? '<span class="tag trailer" title="Blijft normaal in de vouwwagen">⛺ in vouwwagen</span>'
  : r.inCar ? '<span class="tag trailer" title="Blijft normaal in de auto">🚗 in auto</span>' : '';
const staysField = r => `<label>Blijft standaard in</label>${radios('stays', [['', 'Nergens'], ['trailer', '⛺ Vouwwagen'], ['car', '🚗 Auto']], stays(r))}
    <p class="muted small">Dan hoef je het alleen na te kijken, niet in te pakken.</p>`;
// Aantal: leeg of 1 betekent gewoon één (of: niet van belang), vanaf 2 staat het voor de naam
const readQty = v => { const n = parseInt(v, 10); return n > 1 ? Math.min(n, 999) : null; };
const qtyText = r => r.qty > 1 ? `<b class="qty">${r.qty}×</b> ` : '';
const qtyField = r => `<div class="field-label">Aantal</div><div class="qty-input">
    <button type="button" class="qty-btn" data-q="-1" aria-label="Minder">−</button>
    <input type="number" name="qty" inputmode="numeric" min="1" max="999" value="${r?.qty > 1 ? r.qty : ''}" placeholder="1" aria-label="Aantal">
    <button type="button" class="qty-btn" data-q="1" aria-label="Meer">+</button></div>`;
// Namen vergelijken: hoofdletters en een aantal vooraan ('4x stoelen' = 'Stoelen') tellen niet mee
const sameName = x => String(x).trim().toLowerCase().replace(/^\d+\s*[x×]?\s+/, '');
const plural = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const fmtDate = s => { const d = parseDate(s); return d ? d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) : ''; };
const WEATHER = { warm: { icon: '☀️', name: 'Warm' }, fris: { icon: '🍂', name: 'Fris' }, beide: { icon: '🌦️', name: 'Allebei' } };
const EMOJI = ['🧔', '👩', '👨', '👱‍♀️', '👦', '👧', '🧒', '👶', '👵', '👴', '🐶', '🐱'];
const COLORS = ['#2f6f5e', '#d9733b', '#3b6fb6', '#b8478a', '#8a6d1f', '#6a4fb3', '#2f8f9d', '#a33d3d'];

function toast(msg, action) {
  const el = $('#toast');
  const hide = () => { el.classList.remove('show'); document.body.classList.remove('snack'); };
  el.classList.toggle('has-action', !!action);
  if (action) {
    // Balk onderin: wat er gebeurde, waarover, en een knop om het terug te draaien
    el.innerHTML = `<span class="snack-ic">${action.icon || ''}</span><span class="snack-tx"><b>${esc(msg)}</b>${action.sub ? `<small>${esc(action.sub)}</small>` : ''}</span><button type="button">${esc(action.label)}</button>`;
    $('button', el).onclick = () => { hide(); action.fn(); };
    document.body.classList.add('snack');
  } else {
    el.textContent = msg;
    document.body.classList.remove('snack');
  }
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(hide, action ? 5000 : 2600);
}

/* ---------- Gegevens ---------- */

const Store = {
  map: new Map(),
  async load() {
    let all = await DB.all();
    if (!all.length && !ls.get('paklijst-seeded', false)) {
      all = seedRecords();
      await DB.putMany(all);
      ls.set('paklijst-defaults', DEFAULTS.VERSION);
    }
    ls.set('paklijst-seeded', true);
    this.map = new Map(all.map(r => [r.id, r]));
    // Van versie 1.0: de oude basislijst wordt de eerste standaardlijst
    if (!this.map.has(STD) && Store.list('item').length) {
      const t = { ...stdTemplate(), updatedAt: 1 };
      this.map.set(t.id, t);
      await DB.putMany([t]);
    }
    await upgradeDefaults();
  },
  get(id) { const r = this.map.get(id); return r && !r.deleted ? r : null; },
  list(type, filter) { return [...this.map.values()].filter(r => r.type === type && !r.deleted && (!filter || filter(r))); },
  async save(recs) {
    recs = [].concat(recs);
    const now = Date.now();
    for (const r of recs) {
      const prev = this.map.get(r.id);
      r.updatedAt = Math.max(now, ((prev && prev.updatedAt) || 0) + 1);
      this.map.set(r.id, r);
    }
    await DB.putMany(recs);
    Sync.markDirty(recs.map(r => r.id));
    render();
    RicettaAuto.schedule();
  },
  // ricettaAt blijft bewaard, zodat het in Ricetta ook weggehaald kan worden
  remove(recs) {
    return this.save([].concat(recs).map(r => {
      const at = (this.map.get(r.id) || r).ricettaAt;
      return { id: r.id, type: r.type, tripId: r.tripId, deleted: true, ...(at ? { ricettaAt: at } : {}) };
    }));
  },
  // Alleen bijhouden of iets in Ricetta staat. Krijgt net een iets nieuwere tijd dan het record zelf (niet die van nu):
  // wat iemand intussen op een andere telefoon afvinkte of verwijderde, wint dan altijd.
  async mark(ids, patch) {
    const recs = [];
    for (const id of ids) {
      const cur = this.map.get(id), p = cur && patch(cur);
      if (p) recs.push({ ...cur, ...p, updatedAt: (cur.updatedAt || 0) + 1 });
    }
    if (!recs.length) return;
    recs.forEach(r => this.map.set(r.id, r));
    await DB.putMany(recs);
    Sync.markDirty(recs.filter(r => !r.deleted).map(r => r.id));
    render();
  },
  applyRemote(recs) { recs.forEach(r => this.map.set(r.id, r)); RicettaAuto.schedule(); },
};

// Startinhoud met vaste codes en updatedAt 1: twee telefoons die allebei starten, krijgen dezelfde
// records, en alles wat iemand daarna wijzigt, wint altijd.
const STD = 'tpl-std';   // de standaardlijst waarmee de app begint
const stdTemplate = () => ({ id: STD, type: 'template', name: 'Zomer met de vouwwagen', icon: '⛺', order: 0 });

function seedCategories() {
  return DEFAULTS.CATEGORIES.map((c, i) => ({ ...c, id: 'cat-' + c.id, key: c.id, type: 'category', order: i }));
}

// De standaard inhoud (spullen en vouwwagen-checklists) voor een lijst. Voor de eerste lijst met vaste codes.
function defaultContent(tplId) {
  const fixed = tplId === STD;
  return [
    ...DEFAULTS.items.map(i => ({ ...i, id: fixed ? i.id : uid() + i.id, templateId: tplId, category: 'cat-' + i.category })),
    ...DEFAULTS.tasks.map(t => ({ ...t, id: fixed ? t.id : uid() + t.id, templateId: tplId })),
  ];
}

function seedRecords() {
  return [...seedCategories(), stdTemplate(), ...defaultContent(STD)].map(r => ({ ...r, updatedAt: DEFAULTS.VERSION }));
}

// Nieuwe inhoud van de standaardlijst (DEFAULTS.VERSION omhoog): alles wat nog precies zo is als het ooit
// werd klaargezet (updatedAt lager dan de versie), wordt bijgewerkt of opgeruimd. Wat je zelf hebt gemaakt,
// gewijzigd of verwijderd, heeft een echte tijd als updatedAt en blijft dus zoals het is. Op elke telefoon
// komt hier hetzelfde uit (vaste codes en updatedAt = versie), dus samen afvinken gaat goed.
async function upgradeDefaults() {
  const V = DEFAULTS.VERSION;
  if (ls.get('paklijst-defaults', 1) >= V) return;
  const map = Store.map;
  const std = map.get(STD);
  const want = [...seedCategories(), ...(std && !std.deleted ? defaultContent(STD) : [])];
  const wantIds = new Set(want.map(r => r.id));
  const recs = [];
  for (const r of map.values()) {
    if ((r.type === 'item' || r.type === 'task') && !r.deleted && (r.updatedAt || 0) < V && tplOf(r) === STD && !wantIds.has(r.id)) {
      recs.push({ id: r.id, type: r.type, deleted: true, updatedAt: V });
    }
  }
  const gone = new Set(recs.map(r => r.id));
  const norm = sameName;
  const nameKey = r => r.type === 'item' ? 'i' + norm(r.name) : 't' + r.phase + norm(r.name);
  const have = new Set([...map.values()].filter(r => (r.type === 'item' || r.type === 'task') && !r.deleted && !gone.has(r.id) && tplOf(r) === STD).map(nameKey));
  for (const r of want) {
    const cur = map.get(r.id);
    if (cur && (cur.updatedAt || 0) >= V) continue;                 // al bijgewerkt, of door jou gewijzigd of verwijderd
    if (!cur && r.type !== 'category' && have.has(nameKey(r))) continue;   // staat er al (zelf toegevoegd)
    recs.push({ ...r, updatedAt: V });
  }
  if (recs.length) {
    recs.forEach(r => map.set(r.id, r));
    await DB.putMany(recs);
    Sync.markDirty(recs.map(r => r.id));
  }
  ls.set('paklijst-defaults', V);
}

const categories = () => Store.list('category').sort(byOrder);
const templates = () => Store.list('template').sort(byOrder);
const tplOf = r => r.templateId || STD;
const tplItems = id => Store.list('item', i => tplOf(i) === id);
const tplTasks = id => Store.list('task', t => tplOf(t) === id);
const tripTemplates = t => (t.templates || [STD]).filter(id => Store.get(id));
const people = () => Store.list('person').sort(byOrder);
const personColor = p => /^#[0-9a-f]{3,8}$/i.test(p.color || '') ? p.color : COLORS[(p.order || 0) % COLORS.length];
const me = () => Store.get(ls.get('paklijst-me', null));
const tripItems = id => Store.list('tripItem', r => r.tripId === id);
const tripTasks = id => Store.list('tripTask', r => r.tripId === id);
const weatherFits = (item, trip) => trip.weather === 'beide' || !item.weather || item.weather === trip.weather;

function tripStatus(t) {
  const s = parseDate(t.start), e = parseDate(t.end) || s, n = today();
  if (!s) return { label: '', past: false };
  const d = Math.round((s - n) / DAY);
  if (e && n > e) return { label: 'Geweest', past: true };
  if (d > 1) return { label: `Nog ${d} dagen`, soon: d <= 14 };
  if (d === 1) return { label: 'Morgen vertrek!', soon: true };
  if (d === 0) return { label: 'Vandaag vertrek!', soon: true };
  return { label: 'Onderweg', now: true };
}

function progress(list) {
  const done = list.filter(r => r.checked).length;
  return { done, total: list.length, pct: list.length ? Math.round(done / list.length * 100) : 0 };
}

/* ---------- Reizen samenstellen ---------- */

// Van wie is het, en wie pakt het in? Op een reis: ownerId = van wie, personId = wie pakt in,
// each = komt van een per-persoonsitem. Oudere reisitems hebben geen ownerId: daar is het per-persoonsspul
// van degene die het inpakt.
const isEach = r => r.each ?? !!Store.map.get(r.sourceId)?.perPerson;
const ownerOf = r => r.ownerId !== undefined ? r.ownerId : (isEach(r) ? r.personId || null : null);
const onTrip = (pid, trip) => !!pid && !!Store.get(pid) && (trip.people || []).includes(pid);
// Wie pakt de spullen van deze reiziger in (als die meegaat), anders de reiziger zelf
function packerFor(pid, trip) {
  const p = Store.get(pid);
  return p && onTrip(p.packedBy, trip) ? p.packedBy : pid;
}
// Van wie een item van een standaardlijst is: de aangevinkte reizigers (oude lijsten: één eigenaar)
const ownersOf = i => (i.owners || (i.owner ? [i.owner] : [])).filter(id => Store.get(id));
// Welke regels een item van een standaardlijst op een reis oplevert: één per aangevinkte reiziger die meegaat
// (per persoon: iedere reiziger), anders één gedeelde. Gaat geen van de eigenaren mee, dan geen enkele.
function whoFor(item, trip) {
  const ppl = (trip.people || []).filter(id => Store.get(id));
  let os = [null];
  if (item.perPerson) { if (ppl.length) os = ppl; }
  else {
    const own = ownersOf(item);
    if (own.length && ppl.length) os = own.filter(o => ppl.includes(o));
  }
  return os.map(o => ({ owner: o, packer: !item.perPerson && onTrip(item.packer, trip) ? item.packer : o ? packerFor(o, trip) : null }));
}

function newTripItem(trip, src, who = {}) {
  return {
    id: uid(), type: 'tripItem', tripId: trip.id, sourceId: src.sourceId || src.id,
    ownerId: who.owner || null, personId: who.packer || null, each: !!who.each,
    name: src.name, category: src.category, inTrailer: !!src.inTrailer, inCar: !!src.inCar, qty: src.qty > 1 ? src.qty : null, note: src.note || '', order: src.order ?? 999, checked: false,
  };
}

// Alles van de gekozen standaardlijsten (spullen en vouwwagen-checklists) wat nog niet op de reis staat.
// Staat iets op meer lijsten (bijv. 'Zonnebrand'), dan komt het er één keer op.
function missingFromBase(trip) {
  const tpls = new Set(tripTemplates(trip));
  const key = (a, b) => `${a}|${b || ''}`;
  const norm = sameName;
  const items = tripItems(trip.id);
  // gedeeld item: staat er al als het er in welke vorm dan ook is; item van iemand: per eigenaar
  const any = new Set([...items.map(r => r.sourceId), ...items.map(r => norm(r.name))]);
  const own = new Set([...items.map(r => key(r.sourceId, ownerOf(r))), ...items.map(r => key(norm(r.name), ownerOf(r)))]);
  const out = [];
  for (const item of Store.list('item', i => tpls.has(tplOf(i))).sort(byOrder)) {
    if (!weatherFits(item, trip)) continue;
    for (const a of whoFor(item, trip)) {
      const o = a.owner;
      if (o ? own.has(key(item.id, o)) || own.has(key(norm(item.name), o)) : any.has(item.id) || any.has(norm(item.name))) continue;
      any.add(item.id); any.add(norm(item.name)); own.add(key(item.id, o)); own.add(key(norm(item.name), o));
      out.push(newTripItem(trip, item, { ...a, each: !!o }));
    }
  }
  const tasks = tripTasks(trip.id);
  const haveTask = new Set([...tasks.map(r => r.sourceId), ...tasks.map(r => key(r.phase, norm(r.name)))]);
  for (const t of Store.list('task', t => tpls.has(tplOf(t))).sort(byOrder)) {
    if (haveTask.has(t.id) || haveTask.has(key(t.phase, norm(t.name)))) continue;
    haveTask.add(t.id); haveTask.add(key(t.phase, norm(t.name)));
    out.push({ id: uid(), type: 'tripTask', tripId: trip.id, sourceId: t.id, phase: t.phase, name: t.name, order: t.order, checked: false, ...(t.forItem ? { forItem: t.forItem } : {}) });
  }
  return out;
}

function copyFromTrip(trip, srcId) {
  const out = tripItems(srcId)
    .filter(r => !ownerOf(r) || trip.people.includes(ownerOf(r)))
    .map(r => {
      const owner = ownerOf(r);
      const packer = onTrip(r.personId, trip) ? r.personId : owner ? packerFor(owner, trip) : null;
      return newTripItem(trip, { ...r, sourceId: r.sourceId || r.id }, { owner, packer, each: isEach(r) });
    });
  // per-persoonsspullen voor reizigers die de vorige keer niet meegingen
  const src = Store.get(srcId);
  const newcomers = trip.people.filter(p => !(src.people || []).includes(p));
  const tpls = new Set(tripTemplates(trip));
  for (const item of Store.list('item', i => weatherFits(i, trip) && tpls.has(tplOf(i)))) {
    for (const a of whoFor(item, trip)) if (a.owner && newcomers.includes(a.owner)) out.push(newTripItem(trip, item, { ...a, each: true }));
  }
  return out;
}

/* ---------- Routes en scherm ---------- */

const ui = { assign: null, assignMode: 'packer', personMode: ls.get('paklijst-person-mode', 'packer'), collapsed: new Set(), personFilter: 'all', hideDone: ls.get('paklijst-hide-done', false), hideTrailer: ls.get('paklijst-hide-trailer', false), search: '' };

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { name: parts[0] || 'reizen', id: parts[1], sub: parts[2] };
}

function render() {
  if (ui.dragging) { ui.renderLater = true; return; }   // tijdens het slepen niet opnieuw tekenen
  const r = route();
  const view = $('#view');
  const top = { title: 'Paklijst', back: false, actions: '', progress: null };
  let html = '';
  if (r.name === 'reis' && Store.get(r.id)) {
    const trip = Store.get(r.id);
    top.title = trip.name;
    const tasks = r.sub === 'vouwwagen';
    top.actions = `<a class="round-toggle" href="#/reis/${trip.id}${tasks ? '' : '/vouwwagen'}" aria-label="${tasks ? 'Naar Inpakken' : 'Naar Nog kopen of doen'}" title="${tasks ? 'Inpakken' : 'Nog kopen of doen'}">${emojiIcon(tasks ? '🎒' : '✅')}</a>
      <button class="icon-btn" data-act="trip-menu" aria-label="Meer">${ICON.more}</button>`;
    html = r.sub === 'vouwwagen' ? viewTripTasks(trip) : viewTripItems(trip);
    top.progress = progress(r.sub === 'vouwwagen' ? tripTasks(trip.id) : tripItems(trip.id));
  } else if (r.name === 'lijst' && Store.get(r.id)) {
    const tpl = Store.get(r.id);
    top.title = tpl.name; top.back = '#/lijsten';
    top.actions = `<button class="icon-btn" data-act="tpl-menu" aria-label="Meer">${ICON.more}</button>`;
    html = r.sub === 'checklists' ? viewTasks(tpl) : viewBase(tpl);
  } else if (r.name === 'lijsten' || r.name === 'basislijst' || r.name === 'vouwwagen' || r.name === 'lijst') {
    top.title = 'Standaardlijsten';
    html = viewTemplates();
  } else if (r.name === 'instellingen') {
    top.title = 'Instellingen';
    html = viewSettings();
  } else {
    html = viewTrips();
  }
  $('#title').textContent = top.title;
  $('#backBtn').hidden = !top.back;
  $('#backBtn').dataset.to = typeof top.back === 'string' ? top.back : '#/';
  $('#topActions').innerHTML = top.actions;
  // voortgang als scheiding tussen de titel en de lijst
  const tp = $('#topProgress');
  tp.hidden = !top.progress;
  document.body.classList.toggle('with-progress', !!top.progress);
  if (top.progress) {
    $('i', tp).style.width = top.progress.pct + '%';
    $('b', tp).textContent = top.progress.pct + '%';
    tp.classList.toggle('full', top.progress.total > 0 && top.progress.done === top.progress.total);
  }
  const tab = { reis: 'reizen', lijst: 'lijsten', basislijst: 'lijsten', vouwwagen: 'lijsten' }[r.name] || r.name;
  $$('#tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  const focused = document.activeElement && document.activeElement.id;
  const caret = focused && document.activeElement.selectionStart;
  view.innerHTML = html;
  view.dataset.view = r.name + (r.sub ? '-' + r.sub : '');
  $$('.fb-chips', view).forEach(chipFade);
  // knop 'alles in- of uitklappen': laat zien wat een tik doet
  const heads = $$('.group-head[data-act="collapse"]', view);
  const allClosed = heads.length > 0 && heads.every(h => h.getAttribute('aria-expanded') === 'false');
  $$('[data-act="collapse-all"]', view).forEach(b => {
    b.hidden = heads.length < 2;
    b.innerHTML = `${allClosed ? ICON.unfold : ICON.fold}<span>${allClosed ? 'Alles open' : 'Alles dicht'}</span>`;
    b.setAttribute('aria-label', allClosed ? 'Alles uitklappen' : 'Alles inklappen');
  });
  if (focused && $('#' + focused, view)) { const el = $('#' + focused, view); el.focus(); try { el.setSelectionRange(caret, caret); } catch { /* */ } }
}

// Emoji als plaatje, met het getekende deel precies in het midden (lettertypes zetten emoji vaak iets scheef)
const emojiCache = new Map();
function emojiIcon(e, size = 20) {
  if (!emojiCache.has(e)) {
    let src = '';
    try {
      const S = 128, c = document.createElement('canvas');
      c.width = c.height = S;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.font = '80px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(e, S / 2, S / 2);
      const d = x.getImageData(0, 0, S, S).data;
      let l = S, r = -1, t = S, b = -1;
      for (let y = 0; y < S; y++) for (let i = 0; i < S; i++) {
        if (d[(y * S + i) * 4 + 3] > 8) { if (i < l) l = i; if (i > r) r = i; if (y < t) t = y; if (y > b) b = y; }
      }
      if (r >= 0) {
        const w = r - l + 1, h = b - t + 1, side = Math.max(w, h), o = document.createElement('canvas');
        o.width = o.height = side;
        o.getContext('2d').drawImage(c, l, t, w, h, (side - w) / 2, (side - h) / 2, w, h);
        src = o.toDataURL();
      }
    } catch { /* geen canvas */ }
    emojiCache.set(e, src);
  }
  const src = emojiCache.get(e);
  return src ? `<img class="emoji-img" src="${src}" width="${size}" height="${size}" alt="">` : `<span>${e}</span>`;
}

const ICON = {
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  basket: '<svg viewBox="0 0 24 24"><path d="M3 10h18l-2 10H5L3 10zM8 10l3-6M16 10l-3-6M9 15l2.2 2.2L15.2 13"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  fold: '<svg viewBox="0 0 24 24"><path d="M7 4l5 5 5-5M7 20l5-5 5 5"/></svg>',
  unfold: '<svg viewBox="0 0 24 24"><path d="M7 9l5-5 5 5M7 15l5 5 5-5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>',
};

// Lege regel met een plus, onderaan elk hoofdstukje: toevoegen in dat hoofdstukje
const addRow = (act, v, name) => `<li class="row add"><button class="check" data-act="${act}" data-v="${esc(v)}" aria-label="Toevoegen aan ${esc(name)}">${ICON.plus}</button></li>`;
// Zelfde regel onder de reizen en de lijsten; die hebben geen hoofdstukjes, dus met tekst erbij
const addCard = (act, label) => `<section class="group"><ul class="rows"><li class="row add"><button class="check" data-act="${act}">${ICON.plus}<span class="label">${label}</span></button></li></ul></section>`;

/* ----- Reizen ----- */

function tripCard(t) {
  const st = tripStatus(t);
  const p = progress(tripItems(t.id)), q = progress(tripTasks(t.id));
  const who = (t.people || []).map(id => Store.get(id)).filter(Boolean).map(p => p.emoji || '🙂').join('');
  return `<a class="trip-card${st.past ? ' past' : ''}" href="#/reis/${t.id}">
    <div class="trip-head">
      <div><h2>${esc(t.name)}</h2>
      <p class="muted">${t.start ? `${fmtDate(t.start)}${t.end ? ' – ' + fmtDate(t.end) : ''} · ` : ''}${WEATHER[t.weather]?.icon || ''} ${who} · ${tripTemplates(t).map(id => esc(Store.get(id).icon || '📋')).join('')}</p></div>
      ${st.label ? `<span class="badge${st.soon || st.now ? ' hot' : ''}">${st.label}</span>` : ''}
    </div>
    <div class="bar" title="Ingepakt"><i style="width:${p.pct}%"></i></div>
    <p class="trip-stats"><span>🎒 ${p.done}/${p.total} ingepakt</span><span>✅ ${q.done}/${q.total} kopen of doen</span></p>
  </a>`;
}

const tripsByDate = () => Store.list('trip').sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
// De eerstvolgende vakantie (of die van nu): daar opent de app mee
const nextTrip = () => tripsByDate().find(t => !tripStatus(t).past) || null;

function viewTrips() {
  const trips = tripsByDate();
  const now = trips.filter(t => !tripStatus(t).past), past = trips.filter(t => tripStatus(t).past).reverse();
  let html = '';
  if (!people().length) {
    html += `<div class="card hint"><h3>Wie gaan er mee?</h3><p>Voeg de reizigers toe; dan komen kleding, slaapspullen en tandenborstels per persoon op de lijst en zie je wie wat heeft ingepakt.</p>
      <a class="btn" href="#/instellingen">Reizigers toevoegen</a></div>`;
  }
  if (!trips.length) {
    html += `<div class="empty"><div class="empty-art">🚗<span>⛺</span></div><h2>Nog geen reis</h2>
      <p>Maak een reis aan en de app zet de basislijst voor je klaar, met vouwwagen-checklists voor vertrek, opbouwen en afbreken.</p>
      <button class="btn big" data-act="new-trip">Nieuwe reis</button></div>`;
  }
  html += now.map(tripCard).join('');
  if (trips.length) html += addCard('new-trip', 'Nieuwe reis');
  if (past.length) html += `<h3 class="section-title">Eerdere reizen</h3>` + past.map(tripCard).join('');
  return html;
}

/* ----- Afgevinkte hoofdstukjes inklappen ----- */
// Is op een reis alles in een hoofdstukje afgevinkt, dan klapt het na 5 seconden in. Daarna staat het bij het openen
// van de reis meteen dicht. Zelf openklappen kan; dat geldt tot je naar een ander scherm gaat.

const Fold = (() => {
  const WAIT = 5000;
  const todo = new Set(), opened = new Set(), foldAt = new Map();   // nog niet klaar; zelf geopend; blijft nog even open tot
  let timer = null, touching = false, scrolled = 0;

  function closed(key, done) {
    if (!done) { todo.add(key); opened.delete(key); foldAt.delete(key); return ui.collapsed.has(key); }
    if (todo.delete(key)) { foldAt.set(key, Date.now() + WAIT); opened.delete(key); plan(); }   // net klaar
    if (ui.collapsed.has(key)) return true;
    // open tot fold() hem sluit: alleen die houdt op zijn plek wat je bekijkt
    return !opened.has(key) && !foldAt.has(key);
  }
  function set(key, close) {
    ui.collapsed[close ? 'add' : 'delete'](key);
    opened[close ? 'delete' : 'add'](key);
  }
  function plan() {
    clearTimeout(timer);
    if (foldAt.size) timer = setTimeout(fold, Math.max(0, Math.min(...foldAt.values()) - Date.now()));
  }
  function fold() {
    // niet onder je vinger, tijdens het scrollen of terwijl je iets zoekt (dan zou het toetsenbord dichtgaan)
    if (touching || ui.dragging || Date.now() - scrolled < 400 || document.activeElement?.id === 'tripSearch') { timer = setTimeout(fold, 400); return; }
    for (const [key, at] of foldAt) if (at <= Date.now()) foldAt.delete(key);
    keepPlace(render);
    plan();
  }
  // Opnieuw tekenen zonder dat wat je bekijkt verspringt als er iets boven inklapt
  function keepPlace(draw) {
    const places = () => $$('.group-head, li[data-id]', $('#view')).map(el => ({ key: el.dataset.v || el.dataset.id, head: !!el.dataset.v, top: el.getBoundingClientRect().top }));
    const edge = $('.topbar').getBoundingClientRect().bottom;
    const before = places();
    draw();
    const after = new Map(places().map(p => [p.key, p.top]));
    const seen = before.find(p => p.top >= edge && p.top < innerHeight && after.has(p.key));
    const above = before.filter(p => p.head && p.top < edge).pop();
    const by = seen ? after.get(seen.key) - seen.top : above && after.has(above.key) ? after.get(above.key) - edge - 8 : 0;
    if (Math.abs(by) <= 1) return;
    scrollBy(0, by);
    lastY = Math.max(0, scrollY);
    // bijna bovenaan uitgekomen: daar hoort de filterbalk er te staan
    if (lastY <= 160 && ui.barHidden) { ui.barHidden = false; $('#filterbar')?.classList.remove('tucked'); }
  }
  // ander scherm: wat klaar is, staat bij terugkomst meteen dicht
  function reset() { clearTimeout(timer); todo.clear(); opened.clear(); foldAt.clear(); }

  // het einde luisteren we af op de regel zelf: is die intussen opnieuw getekend, dan komt het niet meer bij het venster aan
  const touched = e => { touching = e.touches.length > 0; };
  addEventListener('touchstart', e => {
    touched(e);
    for (const n of ['touchend', 'touchcancel']) e.target.addEventListener(n, touched, { passive: true });
  }, { capture: true, passive: true });
  addEventListener('scroll', () => { scrolled = Date.now(); }, { passive: true });
  return { closed, set, reset };
})();

/* ----- Eén reis: inpakken ----- */

function personChip(id, small) {
  const p = Store.get(id);
  if (!p) return '';
  return `<span class="person${small ? ' small' : ''}" style="--pc:${personColor(p)}">${esc(p.emoji || '🙂')} ${esc(p.name)}</span>`;
}

function viewTripItems(trip) {
  const st = tripStatus(trip);
  const all = tripItems(trip.id);
  const p = progress(all);
  const travellers = (trip.people || []).map(id => Store.get(id)).filter(Boolean);
  if (ui.personFilter !== 'all' && ui.personFilter !== 'shared' && !travellers.some(t => t.id === ui.personFilter)) ui.personFilter = 'all';
  const field = ui.personMode === 'owner' ? ownerOf : r => r.personId || null;
  let list = all;
  if (ui.personFilter === 'shared') list = list.filter(r => !field(r));
  else if (ui.personFilter !== 'all') list = list.filter(r => field(r) === ui.personFilter);
  const q = (ui.tripSearch || '').trim().toLowerCase();
  if (q) list = list.filter(r => `${r.name} ${r.note || ''}`.toLowerCase().includes(q));
  const shown = list.filter(r => !(ui.hideDone && r.checked) && !(ui.hideTrailer && (r.inTrailer || r.inCar)));

  let html = '';
  if (p.total && p.done === p.total) html += `<div class="card done-card">🎉 Alles ingepakt! Nog even de <a href="#/reis/${trip.id}/vouwwagen">vertrekcheck</a> doen.</div>`;

  html += filterBar(all, travellers, field, progress(list));
  if (!all.length) html += `<div class="empty"><p>Deze lijst is nog leeg. Tik bij een categorie op de plus om iets toe te voegen.</p></div>`;
  // Lege categorieën staan er ook, om iets toe te voegen; niet bij zoeken of een filter op persoon, behalve als er dan niets overblijft
  const cats = categories();
  const known = new Set(cats.map(c => c.id));
  const showEmpty = !all.length || !q && (ui.personFilter === 'all' || !list.some(r => known.has(r.category)));

  const onBuy = buyNames(tripTasks(trip.id));
  const groups = [...cats, { id: '_overig', name: 'Overig', icon: '📦' }];
  for (const c of groups) {
    const inCat = list.filter(r => c.id === '_overig' ? !known.has(r.category) : r.category === c.id);
    if (!inCat.length && (!showEmpty || c.id === '_overig')) continue;
    const rows = shown.filter(r => inCat.includes(r)).sort((a, b) => byOrder(a, b) || personOrder(a) - personOrder(b));
    const cp = progress(inCat);
    const key = trip.id + c.id;
    // alles van iedereen, ook als er op een persoon is gefilterd
    const whole = all.filter(r => c.id === '_overig' ? !known.has(r.category) : r.category === c.id);
    const closed = Fold.closed(key, whole.length > 0 && whole.every(r => r.checked)) && !q;
    const full = cp.total > 0 && cp.done === cp.total;
    const add = c.id === '_overig' ? '' : addRow('new-trip-item', c.id, c.name);
    html += `<section class="group${full ? ' complete' : ''}">
      <button class="group-head" data-act="collapse" data-v="${esc(key)}" aria-expanded="${!closed}">
        <span class="gicon">${esc(c.icon || '📦')}</span><span class="gname">${esc(c.name)}</span>
        <span class="gcount">${full ? ICON.check : cp.total ? `${cp.done}/${cp.total}` : ''}</span><span class="chev${closed ? '' : ' open'}">${ICON.chevron}</span>
      </button>
      ${closed ? '' : `${rows.length || !inCat.length ? '' : '<p class="muted small pad">Alles ingepakt.</p>'}${rows.length || add ? `<ul class="rows"${q ? '' : ` data-drop="tripItem" data-owner="${trip.id}" data-group="${esc(c.id)}"`}>${rows.map(r => itemRow(r, onBuy)).join('')}${add}</ul>` : ''}`}
    </section>`;
  }
  if (all.length && q && !list.length) html += `<div class="empty"><p>Niets gevonden voor “${esc(ui.tripSearch.trim())}”.</p></div>`;
  return html;
}

// Eén smalle filterbalk die bij omlaag scrollen wegschuift en bij omhoog scrollen terugkomt
function filterBar(all, travellers, field, count) {
  const owner = ui.personMode === 'owner';
  const active = (ui.hideDone ? 1 : 0) + (ui.hideTrailer ? 1 : 0);
  const chip = (v, label, extra = '') => `<button class="chip${ui.personFilter === v ? ' on' : ''}" data-act="filter" data-v="${v}"${extra}>${label}</button>`;
  return `<div class="filterbar${ui.barHidden && !ui.filterOpen ? ' tucked' : ''}${ui.filterOpen ? ' open' : ''}" id="filterbar">
    <div class="fb-row">
      <button class="fb-more${active ? ' active' : ''}" data-act="filter-menu" aria-expanded="${!!ui.filterOpen}" aria-label="Meer filters">
        <svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>${active ? `<b>${active}</b>` : ''}</button>
      <span class="count-pill" title="Ingepakt van totaal">${count.done}/${count.total}</span>
      <button class="fold-all" data-act="collapse-all" aria-label="Alles inklappen"></button>
      <div class="chips fb-chips" role="group" aria-label="Wie">
        ${chip('all', 'Iedereen')}
        ${travellers.map(t => {
          const tp = progress(all.filter(r => field(r) === t.id));
          return chip(t.id, `${esc(t.emoji || '🙂')} ${esc(t.name)} <small>${tp.done}/${tp.total}</small>`, ` style="--pc:${personColor(t)}"`);
        }).join('')}
        ${chip('shared', owner ? 'Gedeeld' : 'Niemand')}
      </div>
    </div>
    <div class="fb-search"><input type="search" id="tripSearch" placeholder="Zoeken op deze lijst" value="${esc(ui.tripSearch || '')}" autocomplete="off" enterkeyhint="search">
      ${ui.tripSearch ? '<button class="fb-clear" data-act="clear-search" aria-label="Zoekopdracht wissen">✕</button>' : ''}</div>
    ${ui.filterOpen ? `<div class="fb-panel">
      ${travellers.length ? `<div class="mode-switch" role="group" aria-label="Personen filteren op">
        <button class="${owner ? '' : 'on'}" data-act="person-mode" data-v="packer">🎒 Wie pakt in</button>
        <button class="${owner ? 'on' : ''}" data-act="person-mode" data-v="owner">👤 Van wie</button></div>` : ''}
      <button class="fb-toggle${ui.hideDone ? ' on' : ''}" data-act="hide-done" aria-pressed="${!!ui.hideDone}"><span>✓ Ingepakt verbergen</span><i></i></button>
      <button class="fb-toggle${ui.hideTrailer ? ' on' : ''}" data-act="hide-trailer" aria-pressed="${!!ui.hideTrailer}"><span>⛺🚗 Ligt al in vouwwagen of auto verbergen</span><i></i></button>
    </div>` : ''}
  </div>`;
}

// Namenrij in de filterbalk: alleen vervagen aan de kant waar nog meer staat
function chipFade(el) {
  el.classList.toggle('more-left', el.scrollLeft > 2);
  el.classList.toggle('more-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
}
document.addEventListener('scroll', e => { if (e.target.classList?.contains('fb-chips')) chipFade(e.target); }, { capture: true, passive: true });
addEventListener('resize', () => $$('.fb-chips').forEach(chipFade));

let lastY = scrollY;
addEventListener('scroll', () => {
  const y = Math.max(0, scrollY), d = y - lastY;
  if (y <= 40) document.body.classList.remove('tabs-hidden');
  if (Math.abs(d) < 6) return;
  lastY = y;
  // tabbalk onderin: weg bij omlaag scrollen, terug bij omhoog (terugveren onderaan telt niet)
  const atEnd = y + innerHeight >= document.documentElement.scrollHeight - 4;
  if (d > 0 && y > 40) document.body.classList.add('tabs-hidden');
  else if (d < 0 && !atEnd) document.body.classList.remove('tabs-hidden');
  const hide = d > 0 && y > 160;
  if (hide === !!ui.barHidden) return;
  ui.barHidden = hide;
  const bar = document.getElementById('filterbar');
  if (hide && document.activeElement?.id === 'tripSearch') { ui.barHidden = false; return; }
  if (bar && !ui.filterOpen) bar.classList.toggle('tucked', hide);
}, { passive: true });

// Labeltjes bij een item van een standaardlijst
function tplWho(i) {
  const own = ownersOf(i);
  if (own.length === 1) { const o = Store.get(own[0]); return whoTags(o.id, i.packer || (Store.get(o.packedBy) ? o.packedBy : o.id)); }
  return own.map(id => personChip(id, true)).join('') + (Store.get(i.packer) ? packerChip(i.packer) : '');
}

const personOrder = r => (Store.get(ownerOf(r) || r.personId) || { order: -1 }).order;

// Labeltjes: van wie (gekleurd), en wie het inpakt (🎒) als dat iemand anders is
function packerChip(id) {
  const p = Store.get(id);
  return p ? `<span class="person small packer" style="--pc:${personColor(p)}" title="Pakt het in">🎒 ${esc(p.name)}</span>` : '';
}
function whoTags(owner, packer) {
  owner = Store.get(owner) ? owner : null; packer = Store.get(packer) ? packer : null;
  return (owner ? personChip(owner, true) : '') + (packer ? packerChip(packer) : owner ? '<span class="tag">🎒 niemand</span>' : '');
}

// Vergelijkt een item met wat bij 'Nog kopen' staat. Alleen een aantal vooraan ('4× ') telt niet mee;
// '2 persoons luchtbed' is iets anders dan '1 persoons luchtbed'
const buyKey = n => String(n).trim().toLowerCase().replace(/^\d+\s*[x×]\s+/, '');
// Een taak bij Nog kopen onthoudt in forItem (een buyKey) voor welk item hij is. Zo hoort hij er nog bij
// als je de naam van de taak aanpast. Oudere taken hebben geen forItem: daar telt alleen de naam.
const buyKeys = t => t.forItem ? [t.forItem, buyKey(t.name)] : [buyKey(t.name)];
const buyNames = tasks => new Set(tasks.filter(t => t.phase === 'kopen').flatMap(buyKeys));
// Nieuwe naam voor een taak bij Nog kopen. Hoort de oude naam bij een item op dezelfde reis of standaardlijst,
// dan onthoudt de taak dat item; anders blijft staan wat hij al onthield.
function renameTask(t, name) {
  const from = buyKey(t.name || '');
  if (t.phase !== 'kopen' || buyKey(name) === from) return { name };
  const items = t.type === 'tripTask' ? tripItems(t.tripId) : tplItems(tplOf(t));
  return items.some(i => buyKey(i.name) === from) ? { name, forItem: from } : { name };
}
// De naam, met een mandje met vinkje erachter als het bij Nog kopen staat (van deze reis of standaardlijst).
// Het mandje blijft op dezelfde regel als het laatste woord, behalve bij een heel lang woord: dat past anders niet.
function nameWithBuy(r, names) {
  if (!names.has(buyKey(r.name))) return esc(r.name);
  const mark = `<span class="in-buy" role="img" aria-label="Staat bij Nog kopen" title="Staat bij Nog kopen">${ICON.basket}</span>`;
  const name = String(r.name).trim(), at = name.lastIndexOf(' ') + 1;
  if (name.length - at > 16) return esc(name) + mark;
  return `${esc(name.slice(0, at))}<span class="with-buy">${esc(name.slice(at))}${mark}</span>`;
}

function itemRow(r, names) {
  const by = r.checked && r.checkedBy && Store.get(r.checkedBy);
  return `<li class="row${r.checked ? ' checked' : ''}" data-id="${r.id}">
    <button class="check" data-act="toggle" data-id="${r.id}" aria-pressed="${!!r.checked}" aria-label="${esc(r.name)}${names.has(buyKey(r.name)) ? ', staat bij Nog kopen' : ''}"><span class="box">${ICON.check}</span>
      <span class="label"><span class="name">${qtyText(r)}${nameWithBuy(r, names)}</span>
      <span class="meta">${whoTags(ownerOf(r), r.personId)}${stayTag(r)}${r.note ? `<span class="note">${esc(r.note)}</span>` : ''}${by ? `<span class="by">✓ ${esc(by.name)}</span>` : ''}</span></span>
    </button>
    <button class="icon-btn edit" data-act="edit-trip-item" data-id="${r.id}" aria-label="Wijzig ${esc(r.name)}">${ICON.edit}</button>
  </li>`;
}

/* ----- Eén reis: vouwwagen-checklists ----- */

function viewTripTasks(trip) {
  const all = tripTasks(trip.id);
  setTimeout(() => fromRicetta(trip, { quiet: true }), 0);
  const tp = progress(all);
  let html = `<div class="count-row"><h2>✅ Nog kopen of doen</h2><span class="count-tools"><button class="fold-all" data-act="collapse-all" aria-label="Alles inklappen"></button><span class="count-pill">${tp.done}/${tp.total}</span></span></div>`;
  if (!all.length) html += `<div class="empty"><p>Nog geen checklists. Tik op een plus, of kies ⋯ → Bijwerken vanuit de standaardlijsten.</p></div>`;
  for (const ph of DEFAULTS.PHASES) {
    const list = all.filter(t => t.phase === ph.id).sort(byOrder);
    const p = progress(list);
    const key = trip.id + ph.id;
    const full = p.total > 0 && p.done === p.total;
    const closed = Fold.closed(key, full);
    html += `<section class="group phase${full ? ' complete' : ''}">
      <button class="group-head" data-act="collapse" data-v="${key}" aria-expanded="${!closed}">
        <span class="gicon">${ph.icon}</span><span class="gname">${ph.name}<small>${ph.hint}</small></span>
        <span class="gcount">${full ? ICON.check : p.total ? `${p.done}/${p.total}` : ''}</span><span class="chev${closed ? '' : ' open'}">${ICON.chevron}</span>
      </button>
      ${closed ? '' : `<ul class="rows" data-drop="tripTask" data-owner="${trip.id}" data-group="${ph.id}">${list.map(t => {
        const by = t.checked && t.checkedBy && Store.get(t.checkedBy);
        const meta = (by ? `<span class="by">✓ ${esc(by.name)}</span>` : '') + (t.note ? `<span class="note">${esc(t.note)}</span>` : '') + (t.ricettaAt && !t.checked && !t.ricettaAgain ? '<span class="tag">🛒 in Ricetta</span>' : '') + (t.ricettaDone && t.checked ? '<span class="tag">🛒 gekocht via Ricetta</span>' : '');
        return `<li class="row${t.checked ? ' checked' : ''}" data-id="${t.id}"><button class="check" data-act="toggle" data-id="${t.id}" aria-pressed="${!!t.checked}"><span class="box">${ICON.check}</span>
          <span class="label"><span class="name">${esc(t.name)}</span>${meta ? `<span class="meta">${meta}</span>` : ''}</span></button>
          <button class="icon-btn edit" data-act="edit-trip-task" data-id="${t.id}" aria-label="Wijzig ${esc(t.name)}">${ICON.edit}</button>
          <button class="icon-btn del" data-act="del-trip-task" data-id="${t.id}" aria-label="Verwijder ${esc(t.name)}">${ICON.x}</button></li>`;
      }).join('')}${addRow('new-trip-task', ph.id, ph.name)}</ul>
      ${(ph.id === 'kopen' && p.total) || p.done ? `<div class="pad btn-row">${ph.id === 'kopen' && p.done < p.total ? `<button class="btn small" data-act="to-ricetta">🛒 Naar Ricetta</button>` : ''}${ph.id === 'kopen' && list.some(t => t.ricettaAt) ? `<button class="btn small ghost" data-act="from-ricetta">🔄 Bijwerken uit Ricetta</button>` : ''}${p.done ? `<button class="btn small ghost" data-act="reset-phase" data-v="${ph.id}">Opnieuw beginnen</button>` : ''}</div>` : ''}`}
    </section>`;
  }
  return html;
}

/* ----- Standaardlijsten ----- */

function viewTemplates() {
  const list = templates();
  let html = `<p class="intro muted">Je eigen standaardlijsten. Bij een nieuwe reis kies je welke je gebruikt; je kunt ze ook combineren, bijvoorbeeld <i>Zomer met de vouwwagen</i> + <i>Strand</i>. Pas ze aan zo vaak je wilt: reizen die al bestaan veranderen niet mee, tot je daar ⋯ → Bijwerken kiest.</p>`;
  html += list.map(t => `<a class="trip-card tpl-card" href="#/lijst/${t.id}">
    <span class="tpl-icon">${esc(t.icon || '📋')}</span>
    <span><h2>${esc(t.name)}</h2><p class="muted">🎒 ${plural(tplItems(t.id).length, 'ding', 'dingen')} · ✅ ${plural(tplTasks(t.id).length, 'checklist-taak', 'checklist-taken')}</p></span>
  </a>`).join('');
  if (list.length) html += addCard('new-tpl', 'Nieuwe lijst');
  else html += `<div class="empty"><p>Nog geen standaardlijst.</p><button class="btn big" data-act="new-tpl">Nieuwe lijst</button></div>`;
  html += `<div class="pad center"><button class="btn ghost" data-act="categories">Categorieën beheren</button></div>`;
  return html;
}

function tplTabs(tpl, which) {
  return `<div class="segmented">
    <a href="#/lijst/${tpl.id}" class="${which === 'items' ? 'on' : ''}">🎒 Spullen <small>${tplItems(tpl.id).length}</small></a>
    <a href="#/lijst/${tpl.id}/checklists" class="${which === 'tasks' ? 'on' : ''}">✅ Checklists <small>${tplTasks(tpl.id).length}</small></a>
  </div>`;
}

function viewBase(tpl) {
  const q = ui.search.trim().toLowerCase();
  const items = tplItems(tpl.id).filter(i => !q || i.name.toLowerCase().includes(q)).sort(byOrder);
  const ps = people();
  if (ui.assign && !Store.get(ui.assign)) ui.assign = null;
  const all = tplItems(tpl.id);
  const af = ui.assignMode === 'owner' ? 'owner' : 'packer';
  let html = tplTabs(tpl, 'items') + `<p class="intro muted">Bij een nieuwe reis met deze lijst komt dit op de paklijst; per persoon (👤) voor elke reiziger, en alleen wat bij het weer past. Tik op iets om het te wijzigen; houd het vast en sleep om de volgorde te veranderen.</p><div class="fold-row"><button class="fold-all" data-act="collapse-all" aria-label="Alles inklappen"></button></div>`;
  if (ps.length) {
    html += `<div class="assign-bar"><div class="mode-switch" role="group" aria-label="Snel toewijzen">
        <button class="${af === 'packer' ? 'on' : ''}" data-act="assign-mode" data-v="packer">🎒 Wie pakt in</button>
        <button class="${af === 'owner' ? 'on' : ''}" data-act="assign-mode" data-v="owner">👤 Van wie</button></div>
      <div class="chips"><button class="chip${ui.assign ? '' : ' on'}" data-act="assign" data-v="">✏️ Wijzigen</button>
      ${ps.map(p => `<button class="chip${ui.assign === p.id ? ' on' : ''}" data-act="assign" data-v="${p.id}" style="--pc:${personColor(p)}">${esc(p.emoji || '🙂')} ${esc(p.name)} <small>${all.filter(i => !i.perPerson && (af === 'owner' ? ownersOf(i).includes(p.id) : i.packer === p.id)).length}</small></button>`).join('')}</div>
      ${ui.assign ? `<p class="assign-hint">${af === 'owner' ? `Tik op wat <b>van ${esc(Store.get(ui.assign).name)}</b> is.` : `Tik op wat <b>${esc(Store.get(ui.assign).name)}</b> standaard inpakt.`} Nog een keer tikken haalt het weer weg.</p>` : ''}</div>`;
  }
  html += `<input type="search" id="baseSearch" class="search" placeholder="Zoeken in ${esc(tpl.name)}" value="${esc(ui.search)}" autocomplete="off">`;
  const onBuy = buyNames(tplTasks(tpl.id));
  const cats = categories();
  const known = new Set(cats.map(c => c.id));
  for (const c of [...cats, { id: '_overig', name: 'Overig', icon: '📦' }]) {
    const list = items.filter(i => c.id === '_overig' ? !known.has(i.category) : i.category === c.id);
    if (!list.length && (q || c.id === '_overig')) continue;
    const key = tpl.id + 'base' + c.id, closed = !q && ui.collapsed.has(key);
    html += `<section class="group">
      <button class="group-head" data-act="collapse" data-v="${key}" aria-expanded="${!closed}"><span class="gicon">${esc(c.icon || '📦')}</span><span class="gname">${esc(c.name)}</span><span class="gcount">${list.length}</span><span class="chev${closed ? '' : ' open'}">${ICON.chevron}</span></button>
      ${closed ? '' : `<ul class="rows"${q ? '' : ` data-drop="item" data-owner="${tpl.id}" data-group="${esc(c.id)}"`}>${list.map(i => `<li data-id="${i.id}" class="row plain${ui.assign && !i.perPerson && (af === 'owner' ? ownersOf(i).includes(ui.assign) : i.packer === ui.assign) ? ' assigned' : ''}"><button class="check" data-act="${ui.assign ? 'assign-item' : 'edit-item'}" data-id="${i.id}"><span class="label"><span class="name">${qtyText(i)}${nameWithBuy(i, onBuy)}</span>
        <span class="meta">${i.perPerson ? '<span class="tag">👤 per persoon</span>' : tplWho(i)}${stayTag(i)}${i.weather ? `<span class="tag">${WEATHER[i.weather].icon} ${i.weather}</span>` : ''}</span></span></button></li>`).join('')}
        ${c.id === '_overig' ? '' : addRow('new-item', c.id, c.name)}</ul>`}
    </section>`;
  }
  return html;
}

function viewTasks(tpl) {
  let html = tplTabs(tpl, 'tasks') + `<p class="intro muted">Vaste checklists, bijvoorbeeld voor de vouwwagen. Elke reis met deze lijst krijgt er een eigen kopie van om af te vinken. Laat een moment leeg als je het niet nodig hebt. Houd iets vast en sleep om de volgorde te veranderen.</p><div class="fold-row"><button class="fold-all" data-act="collapse-all" aria-label="Alles inklappen"></button></div>`;
  for (const ph of DEFAULTS.PHASES) {
    const list = tplTasks(tpl.id).filter(t => t.phase === ph.id).sort(byOrder);
    const key = tpl.id + 'tpl' + ph.id, closed = ui.collapsed.has(key);
    html += `<section class="group phase">
      <button class="group-head" data-act="collapse" data-v="${key}" aria-expanded="${!closed}"><span class="gicon">${ph.icon}</span><span class="gname">${ph.name}<small>${ph.hint}</small></span><span class="gcount">${list.length}</span><span class="chev${closed ? '' : ' open'}">${ICON.chevron}</span></button>
      ${closed ? '' : `<ul class="rows" data-drop="task" data-owner="${tpl.id}" data-group="${ph.id}">${list.map(t => `<li class="row plain" data-id="${t.id}"><button class="check" data-act="edit-task" data-id="${t.id}"><span class="label"><span class="name">${esc(t.name)}</span></span></button></li>`).join('')}
        ${addRow('new-task', ph.id, ph.name)}</ul>`}
    </section>`;
  }
  return html;
}

const TPL_ICONS = ['⛺', '🚐', '🏖️', '⛷️', '🏔️', '🏨', '🚲', '🎒', '✈️', '🚗', '🎪', '⛵'];

function templateForm(t) {
  const others = templates().filter(x => !t || x.id !== t.id);
  return `<label>Naam<input name="name" required value="${esc(t?.name || '')}" placeholder="Bijv. Weekendje weg, Wintersport" autocomplete="off"></label>
    <label>Plaatje</label>${radios('icon', TPL_ICONS.map(e => [e, e]), t?.icon || TPL_ICONS[templates().length % TPL_ICONS.length])}
    ${t ? '' : `<label>Begin met<select name="from">${options([['empty', 'Een lege lijst'], ['default', 'De standaard vouwwagenlijst'], ...others.map(o => [o.id, `Kopie van ${o.name}`])], 'empty')}</select></label>`}`;
}

function newTemplate() {
  sheet('Nieuwe lijst', templateForm(null), {
    type: true,
    submit: 'Maak aan',
    onSubmit: async fd => {
      const tpl = { id: 'tpl-' + uid(), type: 'template', name: fd.get('name').trim(), icon: fd.get('icon'), order: templates().length };
      const from = fd.get('from');
      let recs = [];
      if (from === 'default') recs = defaultContent(tpl.id);
      else if (from !== 'empty') recs = [...tplItems(from), ...tplTasks(from)].map(r => ({ ...r, id: uid(), templateId: tpl.id }));
      await Store.save([tpl, ...recs]);
      location.hash = `#/lijst/${tpl.id}`;
    },
  });
}

function templateMenu(tpl) {
  const s = sheet(tpl.name, `<div class="menu">
    <button type="button" data-m="edit">✏️ Naam en plaatje wijzigen</button>
    <button type="button" data-m="copy">📄 Kopie maken</button>
    <button type="button" data-m="defaults">➕ Aanvullen met de standaard vouwwagenlijst</button>
    <button type="button" data-m="delete" class="danger-text">🗑️ Lijst verwijderen</button>
  </div>`);
  s.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const m = b.dataset.m;
    closeSheet();
    if (m === 'edit') setTimeout(() => sheet('Lijst wijzigen', templateForm(tpl), {
      onSubmit: fd => Store.save({ ...tpl, name: fd.get('name').trim(), icon: fd.get('icon') }),
    }), 230);
    if (m === 'copy') {
      const copy = { ...tpl, id: 'tpl-' + uid(), name: `${tpl.name} (kopie)`, order: templates().length };
      await Store.save([copy, ...[...tplItems(tpl.id), ...tplTasks(tpl.id)].map(r => ({ ...r, id: uid(), templateId: copy.id }))]);
      location.hash = `#/lijst/${copy.id}`;
      toast('Kopie gemaakt.');
    }
    if (m === 'defaults') {
      const norm = sameName;
      const names = new Set([...tplItems(tpl.id).map(i => 'i' + norm(i.name)), ...tplTasks(tpl.id).map(t => 't' + t.phase + norm(t.name))]);
      const add = defaultContent(tpl.id).filter(r => !names.has(r.type === 'item' ? 'i' + norm(r.name) : 't' + r.phase + norm(r.name)));
      const cats = seedCategories().filter(c => !Store.get(c.id));
      if (!add.length) return toast('Alles van de standaardlijst staat er al op.');
      if (!confirm(`${add.length} dingen van de standaard vouwwagenlijst toevoegen aan ${tpl.name}?`)) return;
      await Store.save([...cats, ...add]);
      toast(`${add.length} toegevoegd.`);
    }
    if (m === 'delete') {
      if (templates().length < 2) return toast('Je hebt minstens één lijst nodig.');
      if (!confirm(`De lijst "${tpl.name}" verwijderen? Reizen die je ermee hebt gemaakt, houden hun paklijst.`)) return;
      await Store.remove([tpl, ...tplItems(tpl.id), ...tplTasks(tpl.id)]);
      location.hash = '#/lijsten';
    }
  });
}

/* ----- Instellingen ----- */

function viewSettings() {
  const ps = people();
  const mine = me();
  const s = Sync.status();
  let sync;
  if (!Sync.configured()) {
    sync = `<p class="muted">Nog niet ingesteld. Zet de server uit de map <code>server/</code> op je website en vul het adres in bij <code>config.js</code>; dan kunnen alle telefoons samen afvinken.</p>`;
  } else if (!Sync.signedIn()) {
    sync = `<p class="muted">Log in met het gezinswachtwoord; dan zien alle telefoons dezelfde lijst en wat er al is ingepakt.</p>
      <form id="loginForm" class="stack"><input type="password" name="password" placeholder="Gezinswachtwoord" autocomplete="current-password" required>
      <button class="btn">Inloggen</button></form>`;
  } else {
    const last = s.last ? new Date(s.last).toLocaleString('nl-NL', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet';
    sync = `<p>${s.error ? `⚠️ ${esc(s.error)}` : `✅ Gekoppeld. Laatst bijgewerkt: ${last}`}${s.pending ? ` · ${s.pending} wijziging(en) wachten` : ''}</p>
      <div class="btn-row"><button class="btn ghost" data-act="sync-now">Nu bijwerken</button><button class="btn ghost" data-act="sign-out">Uitloggen</button></div>`;
  }
  return `
  <section class="card"><h3>Reizigers</h3>
    <ul class="people">${ps.map(p => `<li><button data-act="edit-person" data-id="${p.id}">${personChip(p.id)}</button></li>`).join('')}</ul>
    <button class="btn ghost" data-act="new-person">+ Reiziger toevoegen</button>
  </section>
  <section class="card"><h3>Deze telefoon is van</h3>
    <p class="muted small">Zo zie je op de lijst wie iets heeft afgevinkt.</p>
    <div class="chips wrap">${ps.map(p => `<button class="chip${mine && mine.id === p.id ? ' on' : ''}" data-act="set-me" data-v="${p.id}" style="--pc:${personColor(p)}">${esc(p.emoji || '🙂')} ${esc(p.name)}</button>`).join('') || '<span class="muted small">Voeg eerst reizigers toe.</span>'}</div>
  </section>
  <section class="card"><h3>Samen afvinken</h3>${sync}</section>
  <section class="card"><h3>🛒 Ricetta</h3>
    <p class="muted small">Wat je bij een reis op Nog kopen zet, komt vanzelf op het lijstje Vakantie in Ricetta. Verwijder je het hier, dan gaat het daar ook weg. Kopieer de deelsleutel in Ricetta (Instellingen → Boodschappen &amp; koken → Paklijst koppelen) en plak hem hier. Gebruik op elke telefoon dezelfde sleutel; hij blijft alleen op deze telefoon.</p>
    <form id="ricettaForm" class="stack"><input type="password" name="key" placeholder="Ricetta-deelsleutel" value="${esc(ls.get(RICETTA_KEY, ''))}" autocomplete="off" spellcheck="false">
    <button class="btn ghost">${ls.get(RICETTA_KEY, '') ? 'Bewaren' : 'Koppelen'}</button></form>
  </section>
  <section class="card"><h3>Gegevens</h3>
    <div class="btn-row wrap"><button class="btn ghost" data-act="export">Back-up maken</button><button class="btn ghost" data-act="import">Back-up terugzetten</button></div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
  </section>
  <p class="muted small center">Paklijst ${APP_VERSION} · © 2026 Coen Lips</p>`;
}

/* ---------- Venster dat van onderen omhoog komt ---------- */

let lastTap = { x: 0, y: 0, at: 0 };
addEventListener('click', e => { lastTap = { x: e.clientX, y: e.clientY, at: Date.now() }; }, true);

// type: meteen kunnen typen in het veld 'name'. De iPhone opent het toetsenbord alleen als dat tijdens de tik zelf
// gebeurt, dus niet na een await of timer. Het venster staat dan ook meteen op zijn plek, zonder omhoog te schuiven:
// anders schuift de iPhone de pagina naar een veld dat nog buiten beeld staat. Geen preventScroll: dan schuift de
// iPhone een laag venster niet boven het toetsenbord.
function sheet(title, body, { onSubmit, danger, submit = 'Bewaren', type = false } = {}) {
  closeSheet();
  const el = document.createElement('div');
  el.className = type ? 'sheet-wrap open' : 'sheet-wrap';
  el.innerHTML = `<div class="sheet-bg" data-close></div>
    <form class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><button type="button" class="link" data-close>Annuleer</button><h2>${esc(title)}</h2>${onSubmit ? `<button class="link strong">${submit}</button>` : '<span></span>'}</header>
      <div class="sheet-body">${body}${danger ? `<button type="button" class="btn danger" data-danger>${danger}</button>` : ''}</div>
    </form>`;
  document.body.appendChild(el);
  const form = $('form', el);
  if (type) {
    form.elements.name.focus();
    // het venster staat er meteen: een tweede tik op dezelfde plek (dubbel getikt op de plus) mag er niets in aanzetten
    const { x, y, at } = lastTap;
    const twice = e => { if (Date.now() - at < 400 && Math.hypot(e.clientX - x, e.clientY - y) < 30) { e.preventDefault(); e.stopPropagation(); } };
    el.addEventListener('mousedown', twice, true);
    el.addEventListener('click', twice, true);
  }
  else requestAnimationFrame(() => el.classList.add('open'));
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!onSubmit) return;
    const ok = await onSubmit(new FormData(form), form);
    if (ok !== false) closeSheet();
  });
  return { el, form, onDanger: fn => $('[data-danger]', el).addEventListener('click', async () => { if (await fn() !== false) closeSheet(); }) };
}

function closeSheet() {
  const el = $('.sheet-wrap');
  if (!el) return;
  el.classList.remove('open');
  el.classList.add('closing');
  setTimeout(() => el.remove(), 220);
}

// Keuze uit reizigers als pillen (één te kiezen), met eerst een pil voor 'niemand in het bijzonder'
const personPills = (name, ps, sel, none, attrs = '') => `<div class="chips wrap pill-pick">
  <label class="chip check-chip"><input type="radio" name="${name}" value=""${sel ? '' : ' checked'}${attrs}><span>${esc(none)}</span></label>
  ${ps.map(p => `<label class="chip check-chip" style="--pc:${personColor(p)}"><input type="radio" name="${name}" value="${p.id}"${sel === p.id ? ' checked' : ''}${attrs}><span>${esc(p.emoji || '🙂')} ${esc(p.name)}</span></label>`).join('')}</div>`;
const options = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
const catOptions = sel => options(categories().map(c => [c.id, `${c.icon || ''} ${c.name}`]), sel);
const radios = (name, list, sel) => `<div class="seg-input">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${v === sel ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;

/* ----- Reis aanmaken en wijzigen ----- */

function tripForm(trip) {
  const ps = people();
  const pastTrips = Store.list('trip').filter(t => !trip || t.id !== trip.id).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  const sel = trip ? trip.people : ps.map(p => p.id);
  const tpls = templates();
  const lastT = ls.get('paklijst-last-tpls', []).filter(id => Store.get(id));
  const selT = trip ? tripTemplates(trip) : lastT.length ? lastT : tpls.slice(0, 1).map(t => t.id);
  return `
    <label>Naam<input name="name" required value="${esc(trip ? trip.name : `Zomervakantie ${today().getMonth() > 8 ? today().getFullYear() + 1 : today().getFullYear()}`)}"></label>
    ${rangeField(trip)}
    <label>Weer</label>${radios('weather', Object.entries(WEATHER).map(([k, w]) => [k, `${w.icon} ${w.name}`]), trip?.weather || 'warm')}
    <label>Wie gaan er mee?</label>
    ${ps.length ? `<div class="chips wrap">${ps.map(p => `<label class="chip check-chip" style="--pc:${personColor(p)}"><input type="checkbox" name="people" value="${p.id}"${sel.includes(p.id) ? ' checked' : ''}><span>${esc(p.emoji || '🙂')} ${esc(p.name)}</span></label>`).join('')}</div>`
      : '<p class="muted small">Nog geen reizigers; die voeg je toe bij Instellingen. Per-persoonsspullen komen dan één keer op de lijst.</p>'}
    ${trip || !pastTrips.length ? '' : `<label>Hoe wil je de paklijst vullen?</label>
      <div class="choice-cards">
        <label class="choice"><input type="radio" name="fromMode" value="base" checked><span><b>📋 Uit standaardlijsten</b>
          <small>Je kiest hieronder een of meer standaardlijsten.</small></span></label>
        <label class="choice"><input type="radio" name="fromMode" value="trip"><span><b>🔁 Hetzelfde als een eerdere reis</b>
          <small>Precies wat er toen op de paklijst stond, ook wat je toen zelf hebt toegevoegd of weggehaald. Alles begint weer niet afgevinkt.</small></span></label>
      </div>`}
    <div class="from-base"><label>Standaardlijsten</label>
    <div class="chips wrap">${tpls.map(t => `<label class="chip check-chip"><input type="checkbox" name="templates" value="${t.id}"${selT.includes(t.id) ? ' checked' : ''}><span>${esc(t.icon || '📋')} ${esc(t.name)}</span></label>`).join('')}</div>
    <p class="muted small">${trip ? 'Wat op een lijst staat die je erbij aanzet, komt erbij; wat je al had, blijft staan.' : 'Kies er één of meer; wat op meerdere lijsten staat, komt er één keer op.'}</p></div>
    ${trip || !pastTrips.length ? '' : `<div class="from-trip"><label>Welke reis<select name="from">${options(pastTrips.map(t => [t.id, t.name]), pastTrips[0].id)}</select></label>
      <p class="muted small">Nog kopen of doen komt vers uit de standaardlijsten van die reis.</p></div>`}`;
}

/* ----- Data kiezen: één kalender, tik op vertrek en dan op terug ----- */

const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtLong = s => { const d = parseDate(s); return d ? d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }) : ''; };

function rangeField(trip) {
  const s = trip?.start || '', e = trip?.end || '';
  return `<div class="range-field${trip && s ? '' : ' open'}" data-min="${trip ? '' : isoDate(today())}">
    <input type="hidden" name="start" value="${esc(s)}"><input type="hidden" name="end" value="${esc(e)}">
    <button type="button" class="range-sum" data-range="toggle">
      <span data-part="start"><small>Vertrek</small><b></b></span><i>→</i><span data-part="end"><small>Terug</small><b></b></span>
    </button>
    <div class="range-cal">
      <div class="cal-week">${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cal-scroll"></div>
      <div class="cal-foot"><span class="cal-info"></span><button type="button" class="cal-clear" data-range="clear">Datum wissen</button></div>
    </div>
  </div>`;
}

function rangeInit(form) {
  const el = $('.range-field', form);
  if (!el) return;
  const inS = $('input[name="start"]', el), inE = $('input[name="end"]', el), box = $('.cal-scroll', el);
  const min = el.dataset.min;
  const first = parseDate(inS.value) || today();
  const from = new Date(Math.min(first, today()));
  from.setDate(1);

  function draw() {
    const s = inS.value, e = inE.value;
    let html = '';
    for (let m = 0; m < 18; m++) {
      const d0 = new Date(from.getFullYear(), from.getMonth() + m, 1);
      const days = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
      html += `<section class="cal-month" data-month="${isoDate(d0).slice(0, 7)}"><h4>${d0.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })}</h4><div class="cal-grid">`;
      html += '<span></span>'.repeat((d0.getDay() + 6) % 7);
      for (let n = 1; n <= days; n++) {
        const iso = isoDate(new Date(d0.getFullYear(), d0.getMonth(), n));
        const cls = [iso === s && 'is-start', iso === e && 'is-end', s && e && iso > s && iso < e && 'is-in', s && e && s !== e && 'ranged',
          iso === isoDate(today()) && 'is-today', min && iso < min && 'is-past'].filter(Boolean).join(' ');
        html += `<button type="button" class="cal-day ${cls}" data-day="${iso}"${min && iso < min ? ' disabled' : ''}><span>${n}</span></button>`;
      }
      html += '</div></section>';
    }
    box.innerHTML = html;
    $('[data-part="start"] b', el).textContent = s ? fmtLong(s) : 'Kies een dag';
    $('[data-part="end"] b', el).textContent = e ? fmtLong(e) : s ? 'Kies een dag' : '—';
    $('[data-part="start"]', el).classList.toggle('active', !s || !!e);
    $('[data-part="end"]', el).classList.toggle('active', !!s && !e);
    const n = s && e ? Math.round((parseDate(e) - parseDate(s)) / DAY) : 0;
    $('.cal-info', el).textContent = !s ? 'Tik op de dag van vertrek' : !e ? 'Tik nu op de dag dat jullie terugkomen'
      : `${plural(n + 1, 'dag', 'dagen')}${n ? ' · ' + plural(n, 'nacht', 'nachten') : ''}`;
    $('.cal-clear', el).hidden = !s;
  }
  function scrollToMonth() {
    const key = (inS.value || isoDate(today())).slice(0, 7);
    const sec = $(`[data-month="${key}"]`, box);
    if (sec) box.scrollTop = sec.offsetTop - box.offsetTop;
  }

  el.addEventListener('click', ev => {
    const day = ev.target.closest('[data-day]');
    const act = ev.target.closest('[data-range]')?.dataset.range;
    if (day) {
      const d = day.dataset.day, s = inS.value, e = inE.value;
      if (!s || e || d < s) { inS.value = d; inE.value = ''; }
      else { inE.value = d; setTimeout(() => el.classList.remove('open'), 450); }
      const top = box.scrollTop;
      draw();
      box.scrollTop = top;
    } else if (act === 'clear') {
      inS.value = ''; inE.value = ''; draw();
    } else if (act === 'toggle') {
      el.classList.toggle('open');
      if (el.classList.contains('open')) scrollToMonth();
    }
  });
  draw();
  requestAnimationFrame(scrollToMonth);
}

function newTrip() {
  const s = sheet('Nieuwe reis', tripForm(null), {
    submit: 'Maak aan',
    onSubmit: async fd => {
      const from = fd.get('fromMode') === 'trip' ? fd.get('from') : 'base';
      const src = from !== 'base' && Store.get(from);
      // bij een kopie: dezelfde standaardlijsten als die reis (voor Nog kopen of doen en later bijwerken)
      const tplIds = src ? tripTemplates(src) : fd.getAll('templates');
      const trip = { id: uid(), type: 'trip', name: fd.get('name').trim(), start: fd.get('start'), end: fd.get('end'), weather: fd.get('weather'), people: fd.getAll('people'), templates: tplIds, createdAt: Date.now() };
      if (!src) ls.set('paklijst-last-tpls', trip.templates);
      Store.map.set(trip.id, trip);   // even, zodat de hulpjes hieronder de reis vinden
      const copy = from && from !== 'base';
      const recs = [...(copy ? copyFromTrip(trip, from) : []), ...missingFromBase(trip).filter(r => !copy || r.type === 'tripTask')];
      await Store.save([trip, ...recs]);
      location.hash = `#/reis/${trip.id}`;
    },
  });
  rangeInit(s.form);
}

function editTrip(trip) {
  const s = sheet('Reis wijzigen', tripForm(trip), {
    danger: 'Reis verwijderen',
    onSubmit: async fd => {
      const next = { ...trip, name: fd.get('name').trim(), start: fd.get('start'), end: fd.get('end'), weather: fd.get('weather'), people: fd.getAll('people'), templates: fd.getAll('templates') };
      const before = tripTemplates(trip);
      const newT = new Set(next.templates.filter(t => !before.includes(t)));
      const newP = next.people.filter(p => !trip.people.includes(p));
      const gone = trip.people.filter(p => !next.people.includes(p));
      const drop = gone.length ? tripItems(trip.id).filter(r => gone.includes(ownerOf(r))) : [];
      if (drop.length && !confirm(`De spullen van wie niet meer meegaat (${drop.length}) gaan van de lijst. Doorgaan?`)) return false;
      if (drop.length) await Store.remove(drop);
      Store.map.set(next.id, next);
      // wat iemand inpakte die niet meer meegaat: naar wie de spullen van de eigenaar inpakt, of niemand
      const repack = gone.length ? tripItems(trip.id).filter(r => gone.includes(r.personId) && !gone.includes(ownerOf(r)))
        .map(r => ({ ...r, ownerId: ownerOf(r), personId: ownerOf(r) ? packerFor(ownerOf(r), next) : null })) : [];
      const added = missingFromBase(next).filter(r => {
        const src = Store.get(r.sourceId);
        return (src && newT.has(tplOf(src))) || (r.type === 'tripItem' && r.ownerId && newP.includes(r.ownerId));
      });
      await Store.save([next, ...repack, ...added]);
    },
  });
  rangeInit(s.form);
  s.onDanger(async () => {
    if (!confirm(`"${trip.name}" en de hele lijst verwijderen?`)) return false;
    await Store.remove([trip, ...tripItems(trip.id), ...tripTasks(trip.id)]);
    location.hash = '#/';
  });
}

function tripMenu(trip) {
  const s = sheet(trip.name, `<div class="menu">
    ${Store.list('trip').length > 1 ? '<button type="button" data-m="switch">🧳 Andere vakantie openen</button>' : ''}
    <button type="button" data-m="edit">✏️ Reis wijzigen</button>
    <button type="button" data-m="update">🔄 Bijwerken vanuit de standaardlijsten</button>
    <button type="button" data-m="totpl">📋 Opslaan als standaardlijst</button>
    <button type="button" data-m="share">📤 Lijst delen als tekst</button>
    <button type="button" data-m="missing">📝 Wat nog mist delen</button>
    <button type="button" data-m="uncheck">↩️ Alles weer uitvinken</button>
  </div>`);
  s.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const m = b.dataset.m;
    closeSheet();
    if (m === 'switch') setTimeout(() => switchTrip(trip), 230);
    if (m === 'totpl') setTimeout(() => saveTripAsTemplate(trip), 230);
    if (m === 'edit') setTimeout(() => editTrip(trip), 230);
    if (m === 'update') {
      const add = missingFromBase(trip);
      if (!add.length) return toast('Alles van de standaardlijsten staat er al op.');
      await Store.save(add);
      toast(`${add.length} toegevoegd vanuit de standaardlijsten.`);
    }
    if (m === 'share' || m === 'missing') shareTrip(trip, m === 'missing');
    if (m === 'uncheck') {
      if (!confirm('Alles op de paklijst en bij Nog kopen of doen weer uitvinken?')) return;
      await Store.save([...tripItems(trip.id), ...tripTasks(trip.id)].filter(r => r.checked).map(r => ({ ...r, checked: false, checkedBy: null, ...(tickedThere(r) ? { ricettaDone: false, ricettaChecked: false, ricettaAt: null, ricettaAuto: false } : {}) })));
    }
  });
}

/* ----- Reis opslaan als standaardlijst ----- */

// Maakt van de spullen en checklists van een reis de inhoud van een standaardlijst.
// Regels van hetzelfde item voor verschillende reizigers worden weer één item: 'per persoon' als iedereen
// het had (en het origineel ook per persoon was), anders met die reizigers aangevinkt bij Van wie.
function tripToTemplate(trip, tplId) {
  const old = new Map([...tplItems(tplId), ...tplTasks(tplId)].map(r => [r.id, r]));
  const used = new Set();
  const people = (trip.people || []).filter(id => Store.get(id));
  const groups = new Map();
  for (const r of tripItems(trip.id).sort(byOrder)) {
    const k = sameName(r.name);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const items = [];
  let n = 0;
  for (const rows of groups.values()) {
    const r = rows[0];
    const src = Store.get(r.sourceId);
    const owners = [...new Set(rows.map(ownerOf).filter(o => o && Store.get(o)))];
    const shared = rows.some(x => !ownerOf(x));
    const perPerson = !shared && !!src?.perPerson && people.length > 0 && people.every(p => owners.includes(p));
    // wie pakt in: alleen bewaren als het niet vanzelf zo gaat
    const packers = [...new Set(rows.map(x => x.personId || null))];
    let packer = null;
    if (shared && !owners.length) packer = Store.get(r.personId) ? r.personId : null;
    else if (!perPerson && packers.length === 1 && packers[0] && rows.some(x => ownerOf(x) && packerFor(ownerOf(x), trip) !== packers[0])) packer = packers[0];
    // een item dat al in deze lijst stond, houdt zijn id: dan blijven reizen eraan gekoppeld
    const keepId = rows.map(x => x.sourceId).find(id => old.has(id) && old.get(id).type === 'item' && !used.has(id));
    if (keepId) used.add(keepId);
    const base = keepId ? old.get(keepId) : { id: uid(), type: 'item' };
    items.push({
      ...base, templateId: tplId, name: r.name, category: r.category, qty: r.qty > 1 ? r.qty : null,
      perPerson, owners: perPerson || shared ? [] : owners, owner: null, packer,
      inTrailer: !!r.inTrailer, inCar: !!r.inCar, weather: src?.weather || '', order: n++,
    });
  }
  const tasks = tripTasks(trip.id).sort(byOrder).map((t, i) => {
    const keep = t.sourceId && old.has(t.sourceId) && old.get(t.sourceId).type === 'task' && !used.has(t.sourceId) ? t.sourceId : null;
    if (keep) used.add(keep);
    return { ...(keep ? old.get(keep) : { id: uid(), type: 'task' }), templateId: tplId, name: t.name, phase: t.phase, order: i, ...(t.forItem ? { forItem: t.forItem } : {}) };
  });
  const gone = [...old.values()].filter(r => !used.has(r.id)).map(r => ({ id: r.id, type: r.type, deleted: true }));
  return [...items, ...tasks, ...gone];
}

function saveTripAsTemplate(trip) {
  const tpls = templates();
  const s = sheet('Opslaan als standaardlijst', `
    <p class="muted small">Alles wat nu op deze reis staat (spullen en Nog kopen of doen) wordt een standaardlijst. Wat is afgevinkt, telt niet: de lijst begint weer leeg.</p>
    <label>Wat wil je doen</label>${radios('mode', [['new', '➕ Nieuwe lijst'], ...(tpls.length ? [['over', '♻️ Bestaande overschrijven']] : [])], 'new')}
    <div class="totpl-new"><label>Naam<input name="name" value="${esc(trip.name)}" autocomplete="off"></label>
      <label>Plaatje</label>${radios('icon', TPL_ICONS.map(e => [e, e]), TPL_ICONS[tpls.length % TPL_ICONS.length])}</div>
    ${tpls.length ? `<div class="totpl-over"><label>Welke lijst<select name="tpl">${options(tpls.map(t => [t.id, `${t.icon || ''} ${t.name}`]), tripTemplates(trip)[0] || tpls[0].id)}</select></label>
      <p class="muted small">⚠️ De inhoud van die lijst wordt vervangen door wat op deze reis staat. Reizen die al gemaakt zijn, blijven zoals ze zijn.</p></div>` : ''}`, {
    submit: 'Opslaan',
    onSubmit: async fd => {
      let tpl;
      if (fd.get('mode') === 'over') {
        tpl = Store.get(fd.get('tpl'));
        if (!tpl || !confirm(`De lijst "${tpl.name}" vervangen door de inhoud van ${trip.name}?`)) return false;
      } else {
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('Geef de lijst een naam.'); return false; }
        tpl = { id: 'tpl-' + uid(), type: 'template', name, icon: fd.get('icon'), order: tpls.length };
      }
      await Store.save([tpl, ...tripToTemplate(trip, tpl.id)]);
      toast(fd.get('mode') === 'over' ? `${tpl.name} is bijgewerkt.` : `Standaardlijst ${tpl.name} gemaakt.`);
      location.hash = `#/lijst/${tpl.id}`;
    },
  });
  return s;
}

function switchTrip(current) {
  const trips = tripsByDate();
  const now = trips.filter(t => !tripStatus(t).past), past = trips.filter(t => tripStatus(t).past).reverse();
  const row = t => {
    const st = tripStatus(t), p = progress(tripItems(t.id));
    return `<button type="button" data-trip="${t.id}"${t.id === current.id ? ' class="current"' : ''}>
      <span>${esc(t.name)}<small class="muted">${t.start ? fmtDate(t.start) : 'Geen datum'}${st.label ? ' · ' + st.label : ''} · ${p.pct}%</small></span>${t.id === current.id ? ICON.check : ''}</button>`;
  };
  const s = sheet('Andere vakantie', `<div class="menu trip-switch">
    ${now.length ? `<h3>Komend</h3>${now.map(row).join('')}` : ''}
    ${past.length ? `<h3>Geweest</h3>${past.map(row).join('')}` : ''}
    <button type="button" data-trip="">📋 Alle vakanties</button>
  </div>`);
  s.el.addEventListener('click', e => {
    const b = e.target.closest('[data-trip]');
    if (!b) return;
    closeSheet();
    location.hash = b.dataset.trip ? '#/reis/' + b.dataset.trip : '#/';
  });
}

/* ----- Nog kopen of doen: zelf iets bijzetten ----- */

function tripTaskForm(trip, t, phase) {
  const tpls = tripTemplates(trip).filter(id => Store.get(id));
  return `<label>Wat<input name="name" required value="${esc(t?.name || '')}" autocomplete="off"></label>
    <label>Moment<select name="phase">${options(DEFAULTS.PHASES.map(p => [p.id, `${p.icon} ${p.name}`]), t?.phase || phase)}</select></label>
    <label>Notitie<input name="note" value="${esc(t?.note || '')}" placeholder="Bijv. bij de bouwmarkt" autocomplete="off"></label>
    ${t || !tpls.length ? '' : `<label>Ook op een standaardlijst zetten (voor volgende reizen)<select name="toTpl">${options([['', 'Nee, alleen deze reis'], ...tpls.map(id => [id, `${Store.get(id).icon || ''} ${Store.get(id).name}`])], '')}</select></label>`}`;
}

function addTripTask(trip, inPhase) {
  sheet('Iets bijzetten', tripTaskForm(trip, null, inPhase), {
    type: true,
    submit: 'Voeg toe',
    onSubmit: async fd => {
      const name = fd.get('name').trim(), phase = fd.get('phase');
      const recs = [];
      let sourceId = null;
      if (fd.get('toTpl')) {
        const base = { id: uid(), type: 'task', templateId: fd.get('toTpl'), name, phase, order: 9000 + Store.list('task').length };
        recs.push(base); sourceId = base.id;
      }
      recs.push({ id: uid(), type: 'tripTask', tripId: trip.id, sourceId, phase, name, note: fd.get('note').trim(), order: 9000, checked: false, ...(phase === 'kopen' ? { ricettaAuto: true } : {}) });
      await Store.save(recs);
      ui.collapsed.delete(trip.id + phase);
      toast(`${name} toegevoegd.`);
    },
  });
}

function editTripTask(t) {
  const s = sheet('Wijzigen', tripTaskForm(Store.get(t.tripId), t), {
    danger: 'Van deze reis halen',
    onSubmit: fd => {
      const cur = Store.get(t.id) || t, phase = fd.get('phase');
      return Store.save({ ...cur, ...renameTask(cur, fd.get('name').trim()), phase, note: fd.get('note').trim(), ...movedTask(cur, phase) });
    },
  });
  s.onDanger(() => Store.remove(t));
}

/* ----- Boodschappen naar Ricetta ----- */
// Alles gaat naar het lijstje Vakantie in Ricetta. Op een reis:
//   ricettaAuto = zelf op Nog kopen gezet, dus vanzelf sturen (niet wat bij een nieuwe reis van de standaardlijst komt)
//   ricettaText = met deze naam en notitie verstuurd; wijzig je die, dan verandert het in Ricetta ook
//   ricettaChecked = hier afgevinkt en welk vinkje (tickId) aan Ricetta is doorgegeven (ricettaDone = andersom: daar afgevinkt)
//   ricettaAgain = bewust weer nodig (uitgevinkt), dus ook sturen als het in Ricetta al is afgevinkt
//   ricettaAt   = staat in Ricetta. Is het hier verwijderd of naar een ander moment verplaatst, dan halen we het daar weg.
// Elke telefoon met een deelsleutel stuurt. Sturen er twee hetzelfde, dan houdt Ricetta er één over (zelfde ref).

const RICETTA_KEY = 'paklijst-ricetta-key';
// Was in Ricetta afgevinkt, maar is toch weer nodig: opnieuw sturen, dan staat dezelfde regel daar weer open
// (ricettaAt blijft staan: verwijder je het meteen daarna, dan gaat het daar nog steeds weg)
const reopened = { ricettaText: '-', ricettaAuto: true, ricettaAgain: true, ricettaChecked: false };
// Kenmerk van een vinkje: op elke telefoon hetzelfde, en bij opnieuw afvinken anders
const tickId = r => (r.checkedAt || 0).toString(36);
const tickedHere = new Set();   // op deze telefoon afgevinkt sinds de app open is
// Kan het daar afgevinkt staan? Ook als een andere telefoon het doorgaf en wij dat nog niet weten. Meteen teruggetikt: nee.
const tickedThere = r => r.ricettaDone || r.ricettaChecked || (r.ricettaAt && r.checked && Date.now() - (r.checkedAt || 0) > 4000);
// Gewijzigd of versleept naar een ander moment: nieuw bij Nog kopen gaat vanzelf mee, weg bij Nog kopen niet meer
const movedTask = (rec, phase) => phase === rec.phase ? {} : phase === 'kopen' ? { ricettaAuto: true } : { ricettaAuto: false };

// Als formulier (geen JSON): dan hoeft de browser niet eerst toestemming te vragen en komt het ook aan als de app net dichtgaat
async function ricettaPost(key, data, keepalive = false) {
  const res = await fetch(`${SYNC_CONFIG.ricetta}?action=inbox_add`, {
    method: 'POST', body: new URLSearchParams({ key, data: JSON.stringify({ kind: 'shopping', v: 2, ...data }) }), cache: 'no-store', keepalive,
  });
  const d = await res.json().catch(() => null);
  if (!res.ok || !d?.ok) throw Object.assign(new Error(d?.error || `Ricetta gaf fout ${res.status}`), { status: res.status });
}
// Staan deze dingen in Ricetta nog open, zijn ze afgevinkt of weg?
async function ricettaStatus(key, refs) {
  const res = await fetch(`${SYNC_CONFIG.ricetta}?action=shopping_status`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ key, refs }),
  });
  const d = await res.json().catch(() => null);
  if (!res.ok || !d?.ok) throw Object.assign(new Error(d?.error || `Ricetta gaf fout ${res.status}`), { status: res.status });
  return d;
}
const ricettaText = t => t.name + (t.note ? ` (${t.note})` : '');
const ricettaItems = list => list.map(t => ({ text: ricettaText(t), ref: t.id }));
// Verstuurd: onthoud ook de tekst, zodat een andere naam of notitie later nog een keer meegaat
const markSent = items => { const text = new Map(items.map(i => [i.ref, i.text])); return Store.mark([...text.keys()], r => ({ ricettaAt: Date.now(), ricettaText: text.get(r.id), ricettaAgain: false, ricettaChecked: false })); };
const inParts = (list, n = 100) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

const RicettaAuto = (() => {
  const WAIT = 6000;   // langer dan de Herstel-knop in beeld staat, en snel achter elkaar toevoegen gaat in één keer
  let timer = null, busy = false, again = false, badKey = '';
  const inRicetta = r => r.type === 'tripTask' && r.ricettaAt;
  const toRemove = () => [...Store.map.values()].filter(r => inRicetta(r) && (r.deleted || r.phase !== 'kopen'));
  const toAdd = () => Store.list('tripTask', r => r.phase === 'kopen' && !r.checked && Store.get(r.tripId)
    && (r.ricettaAt ? r.ricettaText && r.ricettaText !== ricettaText(r) : r.ricettaAuto));
  const toCheck = () => Store.list('tripTask', r => r.phase === 'kopen' && r.ricettaAt && r.checked && !r.ricettaDone && r.ricettaChecked !== tickId(r));
  const key = () => { const k = ls.get(RICETTA_KEY, ''); return k && k !== badKey ? k : ''; };

  function schedule(ms = WAIT) {
    if (!key() || !(toRemove().length || toAdd().length || toCheck().length)) return;
    clearTimeout(timer);
    timer = setTimeout(flush, ms);
  }

  async function removals(k, keepalive) {
    for (const part of inParts(toRemove())) {
      const was = new Map(part.map(r => [r.id, r.ricettaAt]));
      await ricettaPost(k, { remove: [...was.keys()] }, keepalive);
      // Intussen hersteld of teruggezet? Dan is het in Ricetta weg en moet het opnieuw
      await Store.mark([...was.keys()], r => r.ricettaAt !== was.get(r.id) ? null
        : { ricettaAt: null, ...(!r.deleted && r.phase === 'kopen' ? { ricettaAuto: true } : {}) });
    }
  }
  // Kwam een eerdere verzending wel aan maar is dat hier niet bewaard (app net afgesloten, of een andere telefoon stuurde het)
  // en is het intussen gekocht? Dan hier afvinken en niet opnieuw op de lijst zetten.
  async function alreadyBought(k) {
    for (const part of inParts(toAdd().filter(t => !t.ricettaAgain))) {
      const bought = new Set((await ricettaStatus(k, part.map(t => t.id))).checked || []);
      await Store.mark([...bought], r => r.deleted || r.checked ? null : { ricettaAt: Date.now(), checked: true, checkedBy: null, checkedAt: Date.now(), ricettaDone: true });
    }
  }
  async function additions(k, keepalive) {
    if (!keepalive) await alreadyBought(k);   // bij het sluiten van de app is er maar tijd voor één verzoek
    const trips = new Map();
    toAdd().sort(byOrder).forEach(t => trips.set(t.tripId, [...(trips.get(t.tripId) || []), t]));
    for (const [id, list] of trips) for (const part of inParts(list)) {
      const items = ricettaItems(part);
      await ricettaPost(k, { title: `Paklijst · ${Store.get(id)?.name || ''}`, items }, keepalive);
      await markSent(items);
    }
  }
  // Hier afgevinkt: daar ook. Gaat mee als 'remove' met af_ voor het id; Ricetta vinkt dan af in plaats van weg te halen
  // (zo hoeft het bestand op de server er niets van te weten).
  async function checks(k, keepalive) {
    if (!toCheck().length) return;
    // Eerst bijwerken: misschien is het op de andere telefoon al weer uitgevinkt. Kan dat niet (de app gaat net dicht),
    // dan alleen doorgeven wat op deze telefoon is afgevinkt.
    const fresh = !keepalive && await Sync.syncNow().then(() => true, () => false);
    const list = toCheck().filter(t => fresh || tickedHere.has(t.id));
    for (const part of inParts(list)) {
      const ticks = new Map(part.map(t => [t.id, tickId(t)]));
      // tk_ = welk vinkje het is. Vink je het in Ricetta weer uit, dan meldt Ricetta dat vinkje terug (zie fromRicetta)
      await ricettaPost(k, { remove: part.flatMap(t => [`tk_${ticks.get(t.id)}_${t.id}`, 'af_' + t.id]) }, keepalive);
      // Intussen weer uitgevinkt? Dan staat het in Ricetta nu afgevinkt en moet het weer open
      await Store.mark(part.map(t => t.id), r => r.deleted || !r.ricettaAt ? null : r.checked ? { ricettaChecked: ticks.get(r.id) } : reopened);
    }
    if (!keepalive && !fresh && toCheck().length) throw new Error('Nog niet bijgewerkt');   // straks nog een keer
  }
  async function flush({ keepalive = false } = {}) {
    clearTimeout(timer);
    const k = key();
    if (!k || navigator.onLine === false) return;
    if (busy) { again = true; return; }
    busy = true;
    let failed = false;
    // Los van elkaar: lukt weghalen niet (server nog niet bijgewerkt), dan gaat toevoegen wel door
    for (const step of [removals, additions, checks]) {
      try { await step(k, keepalive); } catch (e) {
        failed = true;
        if (e.status === 403) { badKey = k; toast(e.message); break; }
      }
    }
    busy = false;
    schedule(failed ? 60000 : again ? WAIT : 1000);   // alleen als er (intussen) weer iets te doen is
    again = false;
  }
  return { schedule, flush, retryKey: () => { badKey = ''; schedule(); } };
})();

async function toRicetta(trip) {
  const key = ls.get(RICETTA_KEY, '');
  if (!key) {
    toast('Vul eerst je Ricetta-deelsleutel in bij Instellingen.');
    location.hash = '#/instellingen';
    return;
  }
  const open = tripTasks(trip.id).filter(t => t.phase === 'kopen' && !t.checked).sort(byOrder);
  let send = open.filter(t => !t.ricettaAt || t.ricettaAgain);
  if (!send.length) {
    if (!open.length || !confirm('Alles staat al in Ricetta. Nog een keer sturen?')) return;
    send = open;
  }
  try {
    for (const part of inParts(send)) {
      const items = ricettaItems(part);
      await ricettaPost(key, { title: `Paklijst · ${trip.name}`, items });
      await markSent(items);
    }
    toast(`${send.length} ${send.length === 1 ? 'ding' : 'dingen'} naar het lijstje Vakantie in Ricetta gestuurd.`);
  } catch (e) {
    toast(e instanceof TypeError ? 'Ricetta is niet bereikbaar.' : e.message);
  }
}

// Wat in Ricetta is afgevinkt (of van de boodschappenlijst gehaald), hier ook afvinken. En wat daar weer is uitgevinkt, hier ook.
let ricettaBusy = false, ricettaLast = 0;
async function fromRicetta(trip, { quiet = false } = {}) {
  const key = ls.get(RICETTA_KEY, '');
  const open = () => tripTasks(trip.id).filter(t => t.ricettaAt && !t.checked && !t.ricettaAgain);   // Again: moet daar nog open worden gezet
  // Is het hier afgevinkt, dan kan Ricetta het nog niet hebben verwerkt en staat het daar nog open. Pas uitvinken als Ricetta
  // meldt dat juist dit vinkje daar is weggehaald (undo). Was het in Ricetta zelf afgevinkt, dan zegt 'open' genoeg.
  const ticked = () => tripTasks(trip.id).filter(t => t.ricettaAt && t.checked && (t.ricettaDone || t.ricettaChecked === tickId(t)));
  const undo = t => `un_${tickId(t)}_${t.id}`;
  if (!key || !(open().length || ticked().length) || ricettaBusy) return;
  if (quiet && Date.now() - ricettaLast < 20000) return;
  ricettaBusy = true; ricettaLast = Date.now();
  try {
    // Eerst bijwerken: wat op de andere telefoon al is afgevinkt of verwijderd, moet hier niet opnieuw worden afgevinkt
    await Sync.syncNow();
    const sent = open(), was = ticked();
    if (!sent.length && !was.length) return;
    const d = { checked: [], open: [], gone: [], dropped: [] };
    for (const part of inParts([...sent, ...was].flatMap(t => t.checked && !t.ricettaDone ? [t.id, undo(t)] : [t.id]), 500)) {
      const s = await ricettaStatus(key, part);
      for (const k in d) d[k].push(...(s[k] || []));
    }
    // Het hele lijstje is in Ricetta verwijderd: niet gekocht, dus open laten en niet vanzelf opnieuw sturen
    if (d.dropped.length) await Store.mark(d.dropped, r => r.ricettaAt && !r.checked ? { ricettaAt: null, ricettaAuto: false } : null);
    const done = new Set([...d.checked, ...d.gone]), isOpen = new Set(d.open), undone = new Set(d.dropped);
    const now = Date.now();
    const upd = sent.map(t => Store.get(t.id)).filter(t => t && t.ricettaAt && !t.checked && !t.ricettaAgain && done.has(t.id)).map(t => ({ ...t, checked: true, checkedBy: me()?.id || null, checkedAt: now, ricettaDone: true }));
    // Intussen hier opnieuw afgevinkt? Dan is het een ander vinkje en blijft het staan.
    const back = was.filter(t => isOpen.has(t.id) && (t.ricettaDone || undone.has(undo(t)))).map(t => [t, Store.get(t.id)])
      .filter(([t, cur]) => cur?.checked && cur.ricettaAt && tickId(cur) === tickId(t))
      .map(([, cur]) => ({ ...cur, checked: false, checkedBy: null, checkedAt: null, ricettaDone: false, ricettaChecked: false, ricettaAgain: false }));
    back.forEach(t => tickedHere.delete(t.id));
    if (upd.length || back.length) await Store.save([...upd, ...back]);
    const said = [upd.length && `${upd.length} afgevinkt`, back.length && `${back.length} weer uitgevinkt`].filter(Boolean).join(' en ');
    if (said || !quiet) toast(said ? `${said} vanuit Ricetta.` : 'Niets veranderd in Ricetta.');
  } catch (e) {
    if (!quiet) toast(e instanceof TypeError ? 'Ricetta is niet bereikbaar.' : e.message);
  } finally { ricettaBusy = false; }
}

function shareWho(r) {
  const o = Store.get(ownerOf(r)), k = Store.get(r.personId);
  if (o && k && o.id !== k.id) return ` (van ${o.name}, ${k.name} pakt in)`;
  if (o) return ` (${o.name})`;
  return k ? ` (${k.name} pakt in)` : '';
}

async function shareTrip(trip, onlyMissing) {
  const items = tripItems(trip.id).filter(r => !onlyMissing || !r.checked);
  let text = `${onlyMissing ? 'Nog inpakken' : 'Paklijst'}: ${trip.name}\n`;
  for (const c of [...categories(), { id: null, name: 'Overig' }]) {
    const list = items.filter(r => c.id ? r.category === c.id : !Store.get(r.category)).sort(byOrder);
    if (!list.length) continue;
    text += `\n${c.name.toUpperCase()}\n` + list.map(r => `${r.checked ? '✓' : '☐'} ${r.qty > 1 ? r.qty + '× ' : ''}${r.name}${shareWho(r)}`).join('\n') + '\n';
  }
  try {
    if (navigator.share) await navigator.share({ title: trip.name, text });
    else { await navigator.clipboard.writeText(text); toast('Gekopieerd naar het klembord.'); }
  } catch { /* geannuleerd */ }
}

/* ----- Items op een reis ----- */

function tripItemForm(trip, r, pre, cat) {
  const v = r || pre;   // bij kopiëren: de waarden van het origineel
  const ps = (trip.people || []).map(id => Store.get(id)).filter(Boolean);
  return `<label>Wat<input name="name" required value="${esc(v?.name || '')}" autocomplete="off"></label>
    ${qtyField(v)}
    <label>Categorie<select name="category">${catOptions(v?.category || cat)}</select></label>
    ${ps.length ? (() => {
      const pick = ui.personFilter !== 'all' && ui.personFilter !== 'shared' ? ui.personFilter : '';
      const owner = v ? ownerOf(v) || '' : ui.personMode === 'owner' ? pick : '';
      const packer = v ? v.personId || '' : ui.personMode === 'owner' ? (pick ? packerFor(pick, trip) : '') : pick;
      return `<div class="pill-field"><span class="field-label">Van wie</span>${personPills('ownerId', ps, owner, 'Gedeeld', ` data-packer-for="${trip.id}"`)}</div>
    <div class="pill-field"><span class="field-label">Wie pakt het in</span>${personPills('personId', ps, packer, 'Niemand')}</div>`;
    })() : ''}
    <label>Opmerking<input name="note" value="${esc(v?.note || '')}" placeholder="Bijv. ligt op zolder"></label>
    ${staysField(v)}
    ${pre ? (() => {
      const trips = Store.list('trip', t => t.id === trip.id || !tripStatus(t).past).sort((x, y) => (x.start || '9').localeCompare(y.start || '9'));
      return trips.length > 1 ? `<label>Naar reis<select name="toTrip">${options(trips.map(t => [t.id, t.id === trip.id ? `${t.name} (deze reis)` : t.name]), trip.id)}</select></label>` : '';
    })() : ''}
    ${r ? '' : `<label>Ook op een standaardlijst zetten (voor volgende reizen)<select name="toTpl">${options([['', 'Nee, alleen deze reis'], ...tripTemplates(trip).map(id => [id, `${Store.get(id).icon || ''} ${Store.get(id).name}`])], pre ? '' : tripTemplates(trip)[0] || '')}</select></label>`}`;
}

function addTripItem(trip, pre, cat) {
  sheet(pre ? 'Kopie maken' : 'Iets toevoegen', tripItemForm(trip, null, pre, cat), {
    type: !pre,
    submit: pre ? 'Kopieer' : 'Voeg toe',
    onSubmit: async fd => {
      const home = trip;
      trip = Store.get(fd.get('toTrip')) || trip;
      const name = fd.get('name').trim();
      const category = fd.get('category');
      const recs = [];
      let sourceId = null;
      if (fd.get('toTpl')) {
        const base = { id: uid(), type: 'item', templateId: fd.get('toTpl'), name, category, perPerson: false, owners: fd.get('ownerId') ? [fd.get('ownerId')] : [], packer: fd.get('ownerId') && fd.get('personId') === packerFor(fd.get('ownerId'), trip) ? null : fd.get('personId') || null, qty: readQty(fd.get('qty')), ...fromStays(fd.get('stays')), weather: '', order: 9000 + Store.list('item').length };
        recs.push(base);
        sourceId = base.id;
      }
      const it = newTripItem(trip, { name, category, qty: readQty(fd.get('qty')), ...fromStays(fd.get('stays')), note: fd.get('note').trim(), order: 9000 }, { owner: fd.get('ownerId'), packer: fd.get('personId') });
      if (sourceId) it.sourceId = sourceId;
      recs.push(it);
      await Store.save(recs);
      toast(trip !== home ? `${name} gekopieerd naar ${trip.name}.` : `${name} toegevoegd.`);
    },
  });
}

// Knop 'Kopiëren' onderin een wijzig-venster
const copyBtn = '<button type="button" class="btn ghost copy-btn" data-copy>📄 Kopiëren</button>';
function onCopy(s, fn) {
  $('[data-copy]', s.el).addEventListener('click', () => { closeSheet(); setTimeout(fn, 230); });
}

function editTripItem(r) {
  const trip = Store.get(r.tripId);
  const s = sheet('Wijzigen', tripItemForm(trip, r) + copyBtn, {
    danger: 'Van deze reis halen',
    onSubmit: fd => Store.save({ ...r, name: fd.get('name').trim(), category: fd.get('category'), ownerId: fd.get('ownerId') || null, personId: fd.get('personId') || null, each: isEach(r), qty: readQty(fd.get('qty')), note: fd.get('note').trim(), ...fromStays(fd.get('stays')) }),
  });
  s.onDanger(() => Store.remove(r));
  onCopy(s, () => addTripItem(trip, r));
}

/* ----- Basislijst ----- */

function itemForm(i, cat, toTpl) {
  const tpls = templates();
  return `${toTpl && tpls.length > 1 ? `<label>Naar lijst<select name="toTpl">${options(tpls.map(t => [t.id, `${t.icon || ''} ${t.name}`]), toTpl)}</select></label>` : ''}
    <label>Wat<input name="name" required value="${esc(i?.name || '')}" autocomplete="off"></label>
    ${qtyField(i)}
    <label>Categorie<select name="category">${catOptions(i?.category || cat)}</select></label>
    <label class="switch"><input type="checkbox" name="perPerson"${i?.perPerson ? ' checked' : ''}><span>👤 Per persoon (voor iedere reiziger apart; het aantal geldt dan per persoon)</span></label>
    ${people().length ? `<div class="who-fields">
      <div class="packer owners-field"><span class="field-label">Van wie</span>
      <div class="chips wrap">${people().map(p => `<label class="chip check-chip" style="--pc:${personColor(p)}"><input type="checkbox" name="owners" value="${p.id}"${i && ownersOf(i).includes(p.id) ? ' checked' : ''}><span>${esc(p.emoji || '🙂')} ${esc(p.name)}</span></label>`).join('')}</div>
      <small class="muted">Niemand aangevinkt: gedeeld, één keer op de lijst. Wel aangevinkt: op de reis krijgt iedere aangevinkte reiziger die meegaat een eigen regel.</small></div>
      <div class="packer pill-field"><span class="field-label">Wie pakt het in</span>${personPills('packer', people(), Store.get(i?.packer) ? i.packer : '', 'Vanzelf')}
      <small class="muted">Vanzelf: de eigenaar zelf, of wie de spullen van die reiziger inpakt.</small></div>
      <small class="muted per-person-note">Bij spullen per persoon is ieder item van die persoon; wie het inpakt stel je in bij de reiziger (Instellingen).</small></div>` : ''}
    ${staysField(i)}
    <label>Mee bij</label>${radios('weather', [['', 'Altijd'], ['warm', '☀️ Warm'], ['fris', '🍂 Fris']], i?.weather || '')}`;
}

function editItem(i, cat, pre) {
  // pre: kopie van dit item maken (in deze of een andere lijst)
  const v = i || pre;
  const s = sheet(i ? 'Item wijzigen' : pre ? 'Kopie maken' : 'Nieuw item', itemForm(v, cat, pre && (tplOf(pre) || route().id)) + (i ? copyBtn : ''), {
    type: !v,
    danger: i ? 'Van deze lijst halen' : null,
    submit: pre ? 'Kopieer' : 'Bewaren',
    onSubmit: fd => saveItem({
      ...(i || { id: uid(), type: 'item', templateId: fd.get('toTpl') || route().id, order: (pre ? (pre.order ?? 0) + 0.5 : 9000 + Store.list('item').length) }),
      name: fd.get('name').trim(), category: fd.get('category'), perPerson: !!fd.get('perPerson'), ...fromStays(fd.get('stays')), weather: fd.get('weather'),
      owners: fd.getAll('owners'), owner: null, packer: fd.get('packer') || null, qty: readQty(fd.get('qty')),
    }, i).then(() => { if (pre) toast(`${fd.get('name').trim()} gekopieerd.`); }),
  });
  if (i) s.onDanger(() => Store.remove(i));
  if (i) onCopy(s, () => editItem(null, i.category, i));
}

// Item van een standaardlijst bewaren. Is 'wie pakt in' veranderd, dan schuift het mee op reizen die nog
// moeten komen, zolang het daar nog niet is afgevinkt en nog bij de vorige inpakker (of niemand) stond.
// Ook het aantal schuift zo mee, als het op de reis nog gelijk was aan het oude aantal.
async function saveItem(next, prev) {
  const recs = [next];
  if (prev) {
    // Komende reizen waar dit item op staat: van wie, wie pakt in en het aantal schuiven mee
    // (alleen wat nog niet is afgevinkt)
    const qBefore = prev.qty > 1 ? prev.qty : null, qAfter = next.qty > 1 ? next.qty : null;
    const tripIds = new Set(Store.list('tripItem', r => r.sourceId === next.id).map(r => r.tripId));
    for (const tid of tripIds) {
      const trip = Store.get(tid);
      if (!trip || tripStatus(trip).past) continue;
      const a = whoFor(prev, trip), b = whoFor(next, trip);
      const want = new Map(b.map(x => [x.owner || '', x]));
      const was = new Map(a.map(x => [x.owner || '', x]));
      const sameWho = a.map(x => x.owner).join() === b.map(x => x.owner).join();
      const kept = new Set();
      for (const r of tripItems(tid).filter(r => r.sourceId === next.id)) {
        const o = ownerOf(r) || '';
        let upd = { ...r }, k = o;
        if (!sameWho && !r.checked && (!want.has(o) || kept.has(o))) {
          // gedeeld geworden: één regel houden; anders: hoort niet meer bij iemand die is aangevinkt → weg
          if (want.has('') && !kept.has('')) { upd = { ...upd, ownerId: null, personId: want.get('').packer, each: false }; k = ''; }
          else { recs.push({ id: r.id, type: r.type, tripId: r.tripId, deleted: true }); continue; }
        }
        kept.add(k);
        if (!r.checked) {
          const x = want.get(k), w = was.get(k);
          if (x && w && w.packer !== x.packer && (r.personId || null) === w.packer) upd.personId = x.packer;
          if (qBefore !== qAfter && (r.qty > 1 ? r.qty : null) === qBefore) upd.qty = qAfter;
        }
        if (upd.personId !== r.personId || upd.ownerId !== r.ownerId || upd.qty !== r.qty || upd.each !== r.each) recs.push(upd);
      }
      if (!sameWho) for (const x of b) if (!kept.has(x.owner || '')) recs.push(newTripItem(trip, next, { ...x, each: !!x.owner }));
    }
  }
  await Store.save(recs);
}

function manageCategories() {
  const cats = categories();
  const s = sheet('Categorieën', `<p class="muted small">Pas de naam of het plaatje aan. Een categorie kan alleen weg als hij leeg is.</p>
    ${cats.map(c => `<div class="cat-row" data-id="${c.id}"><input class="emoji-in" name="icon-${c.id}" value="${esc(c.icon || '')}" maxlength="4" aria-label="Plaatje"><input name="name-${c.id}" value="${esc(c.name)}" aria-label="Naam" required>
      <button type="button" class="icon-btn" data-up="${c.id}" aria-label="Omhoog">↑</button><button type="button" class="icon-btn" data-del="${c.id}" aria-label="Verwijderen">✕</button></div>`).join('')}
    <div class="cat-row"><input class="emoji-in" name="icon-new" placeholder="🧺" maxlength="4"><input name="name-new" placeholder="Nieuwe categorie"></div>`, {
    onSubmit: async fd => {
      const recs = cats.map(c => ({ ...c, name: fd.get('name-' + c.id).trim() || c.name, icon: fd.get('icon-' + c.id).trim() })).filter((c, i) => c.name !== cats[i].name || c.icon !== cats[i].icon);
      const nn = (fd.get('name-new') || '').trim();
      if (nn) recs.push({ id: 'cat-' + uid(), type: 'category', name: nn, icon: (fd.get('icon-new') || '').trim() || '📦', order: cats.length });
      if (recs.length) await Store.save(recs);
    },
  });
  s.el.addEventListener('click', async e => {
    const up = e.target.closest('[data-up]'), del = e.target.closest('[data-del]');
    if (up) {
      const i = cats.findIndex(c => c.id === up.dataset.up);
      if (i < 1) return;
      [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]];
      await Store.save(cats.map((c, k) => ({ ...c, order: k })));
      manageCategories();
    }
    if (del) {
      const c = Store.get(del.dataset.del);
      const n = Store.list('item', i => i.category === c.id).length + Store.list('tripItem', i => i.category === c.id && !tripStatus(Store.get(i.tripId) || {}).past).length;
      if (n) return toast(`Er staan nog ${n} items in ${c.name}.`);
      await Store.remove(c);
      manageCategories();
    }
  });
}

/* ----- Vouwwagen-taken ----- */

function editTask(t, phase) {
  const s = sheet(t ? 'Taak wijzigen' : 'Nieuwe taak', `<label>Taak<input name="name" required value="${esc(t?.name || '')}" autocomplete="off"></label>
    <label>Moment<select name="phase">${options(DEFAULTS.PHASES.map(p => [p.id, `${p.icon} ${p.name}`]), t?.phase || phase || 'vertrek')}</select></label>`, {
    type: !t,
    danger: t ? 'Verwijderen' : null,
    onSubmit: fd => Store.save({ ...(t || { id: uid(), type: 'task', templateId: route().id, order: 9000 + Store.list('task').length }), ...renameTask(t || {}, fd.get('name').trim()), phase: fd.get('phase') }),
  });
  if (t) s.onDanger(() => Store.remove(t));
}

/* ----- Reizigers ----- */

function editPerson(p) {
  const s = sheet(p ? 'Reiziger' : 'Nieuwe reiziger', `<label>Naam<input name="name" required value="${esc(p?.name || '')}" autocomplete="off"></label>
    <label>Plaatje</label>${radios('emoji', EMOJI.map(e => [e, e]), p?.emoji || EMOJI[people().length % EMOJI.length])}
    <label>Kleur</label>${radios('color', COLORS.map(c => [c, `<i class="swatch" style="background:${c}"></i>`]), p ? personColor(p) : COLORS[people().length % COLORS.length])}
    ${people().filter(x => !p || x.id !== p.id).length ? `<label>Wie pakt de spullen van deze reiziger in?<select name="packedBy">${options([['', 'Doet het zelf'], ...people().filter(x => !p || x.id !== p.id).map(x => [x.id, `${x.emoji || ''} ${x.name}`])], Store.get(p?.packedBy) ? p.packedBy : '')}</select></label>
    <p class="muted small">Bijvoorbeeld bij kinderen. Geldt voor hun spullen per persoon en voor wat van hen is, tenzij je bij een item zelf iemand kiest.</p>` : ''}
    ${p ? '' : '<p class="muted small">Gaat automatisch mee op reizen die nog moeten komen; per-persoonsspullen komen dan op de lijst.</p>'}`, {
    danger: p ? 'Verwijderen' : null,
    onSubmit: async fd => {
      const rec = { ...(p || { id: uid(), type: 'person', order: people().length }), name: fd.get('name').trim(), emoji: fd.get('emoji'), color: fd.get('color'), packedBy: fd.get('packedBy') || null };
      const recs = [rec];
      if (p && (p.packedBy || null) !== rec.packedBy) {
        // komende reizen: wat nog bij de vorige inpakker stond, schuift mee
        for (const t of Store.list('trip', t => !tripStatus(t).past && (t.people || []).includes(p.id))) {
          const was = packerFor(p.id, t);
          Store.map.set(rec.id, rec);
          const now = packerFor(p.id, t);
          Store.map.set(p.id, p);
          if (was === now) continue;
          for (const r of tripItems(t.id)) if (!r.checked && ownerOf(r) === p.id && r.personId === was) recs.push({ ...r, ownerId: p.id, personId: now });
        }
      }
      if (!p) {
        // meenemen op komende reizen
        Store.map.set(rec.id, rec);
        for (const t of Store.list('trip', t => !tripStatus(t).past)) {
          const next = { ...t, people: [...(t.people || []), rec.id] };
          Store.map.set(t.id, next);
          recs.push(next, ...missingFromBase(next).filter(r => r.type === 'tripItem' && r.ownerId === rec.id));
        }
      }
      await Store.save(recs);
    },
  });
  if (p) s.onDanger(async () => {
    if (!confirm(`${p.name} verwijderen? Op reizen blijven de spullen staan als gedeeld.`)) return false;
    const recs = [
      ...Store.list('tripItem', r => r.personId === p.id || ownerOf(r) === p.id).map(r => ({ ...r, ownerId: ownerOf(r) === p.id ? null : ownerOf(r), personId: r.personId === p.id ? null : r.personId, each: false })),
      ...Store.list('item', i => ownersOf(i).includes(p.id) || i.packer === p.id).map(i => ({ ...i, owners: ownersOf(i).filter(o => o !== p.id), owner: null, packer: i.packer === p.id ? null : i.packer })),
      ...Store.list('person', x => x.packedBy === p.id).map(x => ({ ...x, packedBy: null })),
    ];
    const trips = Store.list('trip', t => (t.people || []).includes(p.id)).map(t => ({ ...t, people: t.people.filter(x => x !== p.id) }));
    await Store.save([...recs, ...trips]);
    await Store.remove(p);
  });
}

/* ---------- Back-up ---------- */

async function exportData() {
  const data = { app: 'paklijst', version: APP_VERSION, exported: new Date().toISOString(), records: [...Store.map.values()].filter(r => !r.deleted) };
  const file = new File([JSON.stringify(data, null, 1)], `paklijst-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file] });
  } catch { return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importData(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'paklijst' || !Array.isArray(data.records)) throw new Error();
    if (!confirm(`Back-up van ${new Date(data.exported).toLocaleDateString('nl-NL')} terugzetten? Wat in de back-up staat, vervangt wat hier staat.`)) return;
    await Store.save(data.records.filter(r => r && typeof r === 'object' && validId(r.id) && typeof r.type === 'string'));
    toast('Back-up teruggezet.');
  } catch {
    toast('Dit is geen back-up van de paklijst.');
  }
}

/* ---------- Tikken ---------- */

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.closest('.sheet')) return;
  const act = b.dataset.act, v = b.dataset.v, rec = b.dataset.id && Store.get(b.dataset.id);
  const trip = route().name === 'reis' && Store.get(route().id);
  switch (act) {
    case 'toggle': {
      if (!rec) return;
      const checked = !rec.checked;
      if (navigator.vibrate) navigator.vibrate(8);
      tickedHere[checked ? 'add' : 'delete'](rec.id);
      await Store.save({ ...rec, checked, checkedBy: checked ? (me()?.id || null) : null, checkedAt: checked ? Date.now() : null, ricettaDone: false, ...(!checked && tickedThere(rec) ? reopened : {}) });
      break;
    }
    case 'filter': ui.personFilter = v; render(); break;
    case 'person-mode': ui.personMode = v; ls.set('paklijst-person-mode', v); render(); break;
    case 'assign-mode': ui.assignMode = v; render(); break;
    case 'clear-search': ui.tripSearch = ''; render(); break;
    case 'to-ricetta': if (trip) toRicetta(trip); break;
    case 'from-ricetta': if (trip) fromRicetta(trip); break;
    case 'edit-trip-task': if (rec) editTripTask(rec); break;
    case 'del-trip-task': if (rec) await removeWithUndo(rec); break;
    case 'filter-menu': ui.filterOpen = !ui.filterOpen; render(); break;
    case 'hide-done': ui.hideDone = !ui.hideDone; ls.set('paklijst-hide-done', ui.hideDone); render(); break;
    case 'hide-trailer': ui.hideTrailer = !ui.hideTrailer; ls.set('paklijst-hide-trailer', ui.hideTrailer); render(); break;
    case 'collapse': Fold.set(v, b.getAttribute('aria-expanded') === 'true'); render(); break;
    case 'collapse-all': {
      const heads = $$('.group-head[data-act="collapse"]', $('#view'));
      const close = heads.some(h => h.getAttribute('aria-expanded') !== 'false');
      heads.forEach(h => Fold.set(h.dataset.v, close));
      render();
      break;
    }
    case 'new-trip': newTrip(); break;
    case 'trip-menu': if (trip) tripMenu(trip); break;
    case 'edit-trip-item': if (rec) editTripItem(rec); break;
    case 'reset-phase':
      if (trip) await Store.save(tripTasks(trip.id).filter(t => t.phase === v && t.checked).map(t => ({ ...t, checked: false, checkedBy: null, ...(tickedThere(t) ? { ricettaDone: false, ricettaChecked: false, ricettaAt: null, ricettaAuto: false } : {}) })));
      break;
    case 'edit-item': if (rec) editItem(rec); break;
    case 'assign': ui.assign = v || null; render(); break;
    case 'assign-item': {
      if (!rec || !ui.assign) return;
      if (rec.perPerson) return toast('Dit is per persoon: ieder heeft er een eigen. Wie het inpakt, stel je in bij de reiziger.');
      if (ui.assignMode === 'owner') {
        const own = ownersOf(rec);
        const owners = own.includes(ui.assign) ? own.filter(o => o !== ui.assign) : [...own, ui.assign];
        await saveItem({ ...rec, owners, owner: null }, rec);
      } else await saveItem({ ...rec, packer: rec.packer === ui.assign ? null : ui.assign }, rec);
      break;
    }
    case 'new-trip-item': if (trip) addTripItem(trip, null, v); break;
    case 'new-trip-task': if (trip) addTripTask(trip, v); break;
    case 'new-item': editItem(null, v); break;
    case 'categories': manageCategories(); break;
    case 'edit-task': if (rec) editTask(rec); break;
    case 'new-task': editTask(null, v); break;
    case 'new-person': editPerson(null); break;
    case 'edit-person': if (rec) editPerson(rec); break;
    case 'set-me': ls.set('paklijst-me', v); render(); break;
    case 'sync-now': Sync.syncNow().then(() => toast('Bijgewerkt.'), err => toast(err.message)); break;
    case 'sign-out': if (confirm('Uitloggen? De lijst blijft op deze telefoon staan, maar wordt niet meer gedeeld.')) { await Sync.signOut(); render(); } break;
    case 'export': exportData(); break;
    case 'import': $('#importFile').click(); break;
    case 'new-tpl': newTemplate(); break;
    case 'tpl-menu': if (route().name === 'lijst' && Store.get(route().id)) templateMenu(Store.get(route().id)); break;
  }
});

document.addEventListener('click', e => {
  const b = e.target.closest('.qty-input [data-q]');
  if (!b) return;
  const input = b.parentElement.querySelector('input');
  input.value = Math.max(1, Math.min(999, (parseInt(input.value, 10) || 1) + Number(b.dataset.q)));
});

document.addEventListener('change', e => {
  // Van wie gekozen op een reis: stel wie het inpakt alvast voor
  const t = e.target.matches('input[name="ownerId"]') && Store.get(e.target.dataset.packerFor);
  if (t) {
    const v = e.target.value ? packerFor(e.target.value, t) : '';
    const k = e.target.form.querySelector(`input[name="personId"][value="${v}"]`);
    if (k) k.checked = true;
  }

  if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]);
});
document.addEventListener('input', e => {
  if (e.target.id === 'baseSearch') { ui.search = e.target.value; render(); }
  if (e.target.id === 'tripSearch') { ui.tripSearch = e.target.value; render(); }
});
document.addEventListener('submit', async e => {
  if (e.target.id === 'ricettaForm') {
    e.preventDefault();
    const key = String(new FormData(e.target).get('key') || '').trim();
    ls.set(RICETTA_KEY, key);
    RicettaAuto.retryKey();
    toast(key ? 'Ricetta gekoppeld op deze telefoon.' : 'Ricetta ontkoppeld.');
    render();
    return;
  }
  if (e.target.id !== 'loginForm') return;
  e.preventDefault();
  const btn = $('button', e.target);
  btn.disabled = true;
  try {
    await Sync.signIn(new FormData(e.target).get('password'), me()?.name || navigator.platform || '');
    toast('Gekoppeld! Alle telefoons zien nu dezelfde lijst.');
  } catch (err) {
    toast(err.message);
  }
  render();
});

$('#backBtn').addEventListener('click', e => { location.hash = e.currentTarget.dataset.to || '#/'; });
addEventListener('hashchange', () => { Fold.reset(); render(); scrollTo(0, 0); document.body.classList.remove('tabs-hidden'); });
addEventListener('online', () => RicettaAuto.schedule(1000));
document.addEventListener('visibilitychange', () => {
  const r = route();
  if (document.visibilityState === 'hidden') RicettaAuto.flush({ keepalive: true }); else RicettaAuto.schedule();
  if (document.visibilityState === 'visible' && r.name === 'reis' && r.sub === 'vouwwagen' && Store.get(r.id)) { ricettaLast = 0; fromRicetta(Store.get(r.id), { quiet: true }); }
});
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* ---------- Slepen om de volgorde te veranderen ---------- */
// Houd een regel even vast en sleep hem naar een andere plek, ook naar een ander blok
// (andere categorie of ander moment). Werkt op de reis en in de standaardlijsten.

const Drag = (() => {
  const HOLD = 380, MOVE_CANCEL = 9;
  let timer = null, start = null, d = null, suppressClick = false, raf = 0;

  const point = e => e.touches ? e.touches[0] || e.changedTouches[0] : e;

  function begin(li) {
    const ul = li.parentElement;
    const r = li.getBoundingClientRect();
    d = { li, kind: ul.dataset.drop, owner: ul.dataset.owner, fromGroup: ul.dataset.group, grabY: start.y - r.top, y: start.y };
    ui.dragging = true;
    li.classList.add('dragging');
    document.body.classList.add('is-dragging');
    if (navigator.vibrate) navigator.vibrate(12);
    suppressClick = true;
    loop();
  }

  function place() {
    const { li } = d;
    li.style.transform = '';
    const el = document.elementFromPoint(start.x, d.y);
    let target = el && el.closest('li[data-id]');
    let ul = target && target.parentElement;
    if (target && target !== li && ul?.dataset.drop === d.kind && ul.dataset.owner === d.owner) {
      const r = target.getBoundingClientRect();
      ul.insertBefore(li, d.y < r.top + r.height / 2 ? target : target.nextSibling);
    } else if (!target) {
      // boven de regel met de plus: onderaan dat blok (ook als het leeg is)
      const add = el && el.closest('li.add'), into = add && add.parentElement;
      if (into && into.dataset.drop === d.kind && into.dataset.owner === d.owner) into.insertBefore(li, add);
      // boven een (open) blokkop: bovenaan dat blok
      const head = el && el.closest('.group-head');
      const list = head && head.parentElement.querySelector(`ul[data-drop="${d.kind}"][data-owner="${d.owner}"]`);
      if (list && li.parentElement !== list) list.insertBefore(li, list.firstChild);
    }
    const r = li.getBoundingClientRect();
    li.style.transform = `translateY(${d.y - d.grabY - r.top}px)`;
  }

  // Automatisch scrollen bij de rand van het scherm
  function loop() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function step() {
      if (!d) return;
      const edge = 110, h = innerHeight;
      const v = d.y < edge ? -Math.ceil((edge - d.y) / 8) : d.y > h - edge ? Math.ceil((d.y - (h - edge)) / 8) : 0;
      if (v) { scrollBy(0, v); place(); }
      raf = requestAnimationFrame(step);
    });
  }

  async function finish() {
    cancelAnimationFrame(raf);
    const { li, kind, owner } = d;
    const ul = li.parentElement;
    li.style.transform = '';
    li.classList.remove('dragging');
    document.body.classList.remove('is-dragging');
    d = null; ui.dragging = false;
    setTimeout(() => { suppressClick = false; }, 450);   // komt er geen tik na het loslaten, dan de volgende niet tegenhouden
    await saveOrder(li.dataset.id, ul, kind, owner);
    if (ui.renderLater) ui.renderLater = false;
    render();
  }

  function cancel() { clearTimeout(timer); timer = null; start = null; }

  function down(e) {
    if (d) return;
    suppressClick = false;   // nieuwe aanraking: een tik mag weer
    if (e.button !== undefined && e.button !== 0 && !e.touches) return;
    const li = e.target.closest('ul[data-drop] > li[data-id]');
    if (!li || e.target.closest('.icon-btn')) return;
    const p = point(e);
    start = { x: p.clientX, y: p.clientY };
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; if (start) begin(li); }, HOLD);
  }
  function move(e) {
    if (!start) return;
    const p = point(e);
    if (!d) {
      if (Math.abs(p.clientX - start.x) > MOVE_CANCEL || Math.abs(p.clientY - start.y) > MOVE_CANCEL) cancel();
      return;
    }
    e.preventDefault();   // tijdens het slepen niet scrollen
    d.y = p.clientY;
    place();
  }
  function up() {
    if (d) finish();
    cancel();
  }

  addEventListener('touchstart', down, { passive: true });
  addEventListener('touchmove', move, { passive: false });
  addEventListener('touchend', up);
  addEventListener('touchcancel', up);
  addEventListener('mousedown', e => { if (!e.sourceCapabilities?.firesTouchEvents) down(e); });
  addEventListener('mousemove', e => { if (start && !('ontouchstart' in window && e.sourceCapabilities?.firesTouchEvents)) move(e); });
  addEventListener('mouseup', up);
  // geen menu of tekstselectie bij vasthouden, en geen tik na het slepen
  addEventListener('contextmenu', e => { if (e.target.closest('ul[data-drop]')) e.preventDefault(); });
  addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

  return { active: () => !!d };
})();

/* ---------- Vegen: naar links verwijderen, naar rechts naar 'Nog kopen' ---------- */
// Naar links werkt op elke regel van een lijst, naar rechts op spullen (niet op taken): op de reis en in
// de standaardlijsten. Kort vegen veert terug; ver genoeg vegen doet het, met een knop om het te herstellen.

async function removeWithUndo(rec) {
  const keep = { ...rec };
  await Store.remove(rec);
  toast('Verwijderd', { icon: ICON.trash, sub: keep.name, label: 'Herstel', fn: () => {
    // al uit Ricetta gehaald: opnieuw sturen; anders staat het daar waarschijnlijk nog. Ook dan voor de zekerheid nog een
    // keer sturen (ricettaText '-'), want het weghalen kan zijn aangekomen zonder dat wij het weten. Dubbel wordt het nooit.
    const gone = keep.ricettaAt && !Store.map.get(keep.id)?.ricettaAt;
    return Store.save({ ...keep, deleted: false, ...(gone ? { ricettaAt: null, ricettaAuto: true } : keep.ricettaAt ? { ricettaText: '-' } : {}) });
  } });
}

// Zet een kopie bij 'Nog kopen' van dezelfde reis of standaardlijst; het item zelf blijft staan.
// Staat het er al, dan komt het er niet dubbel bij; was het daar afgevinkt, dan staat het weer open.
async function copyToBuy(item) {
  const onTrip = item.type === 'tripItem';
  const name = (item.qty > 1 ? `${item.qty}× ` : '') + item.name;
  const key = buyKey(item.name);
  const same = (onTrip ? tripTasks(item.tripId) : tplTasks(tplOf(item))).filter(t => t.phase === 'kopen' && buyKeys(t).includes(key));
  if (same.some(t => !t.checked)) return toast(`${item.name} staat al bij Nog kopen.`);
  const old = same[0] && { ...same[0] };
  const own = old && buyKey(old.name) !== key;   // zelf een andere naam gegeven: die blijft
  const rec = old ? { ...old, name: own ? old.name : name, note: (own && old.note) || item.note || old.note || '', checked: false, checkedBy: null, checkedAt: null, ricettaDone: false, ...reopened }
    : onTrip ? { id: uid(), type: 'tripTask', tripId: item.tripId, sourceId: null, phase: 'kopen', name, forItem: key, note: item.note || '', order: 9000, checked: false, ricettaAuto: true }
    : { id: uid(), type: 'task', templateId: tplOf(item), phase: 'kopen', name, forItem: key, order: 9000 + Store.list('task').length };
  await Store.save(rec);
  toast(old ? 'Staat weer bij Nog kopen' : 'Bij Nog kopen gezet', { icon: '🛒', sub: rec.name, label: 'Herstel', fn: () => old ? Store.save(old) : Store.remove(rec) });
}

const Swipe = (() => {
  const LOCK = 10, FAR = 0.35, ANIM = 180;   // FAR: deel van de breedte vanaf waar loslaten telt
  let start = null, s = null, busy = false, suppressClick = false;

  const point = e => e.touches ? e.touches[0] || e.changedTouches[0] : e;

  function down(e) {
    suppressClick = false;
    if (e.touches && e.touches.length > 1) { start = null; if (s) release(false); return; }   // knijpen
    if (busy || s || (!e.touches && e.button !== 0)) return;
    const li = e.target.closest('ul.rows > li[data-id]');
    if (!li) return;
    const p = point(e);
    start = { li, x: p.clientX, y: p.clientY };
  }

  function move(e) {
    if (!start || Drag.active()) return;
    const p = point(e);
    const dx = p.clientX - start.x, dy = p.clientY - start.y;
    if (!s) {
      if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return;
      const dir = Math.sign(dx), type = Store.get(start.li.dataset.id)?.type;
      const can = dir < 0 || type === 'tripItem' || type === 'item';
      // scrollen, een taak naar rechts, of de lijst is intussen opnieuw getekend
      if (!can || !start.li.isConnected || Math.abs(dx) < Math.abs(dy) * 1.3) { start = null; return; }
      s = { li: start.li, dir, width: start.li.offsetWidth, far: false };
      ui.dragging = true;
      suppressClick = true;
      s.li.classList.add('swiping', dir < 0 ? 'to-del' : 'to-buy');
    }
    if (e.cancelable) e.preventDefault();   // tijdens het vegen niet scrollen
    const x = s.dir < 0 ? Math.min(0, dx) : Math.max(0, dx);
    const far = Math.abs(x) > s.width * FAR;
    if (far !== s.far) {
      s.far = far;
      s.li.classList.toggle('far', far);
      if (far && navigator.vibrate) navigator.vibrate(8);
    }
    s.li.style.transform = `translateX(${x}px)`;
  }

  function release(ok) {
    const { li, far, dir } = s, rec = Store.get(li.dataset.id);
    const act = ok && far && rec, gone = act && dir < 0;
    s = null; start = null; busy = true;
    li.classList.add('settle');
    li.style.transform = gone ? 'translateX(-100%)' : 'translateX(0)';
    setTimeout(async () => {
      li.classList.remove('swiping', 'to-del', 'to-buy', 'settle', 'far');
      if (!gone) li.style.transform = '';
      busy = false; ui.dragging = false; suppressClick = false;
      const later = ui.renderLater;
      ui.renderLater = false;
      if (gone) await removeWithUndo(rec);
      else {
        if (later) render();
        if (act) await copyToBuy(rec);
      }
    }, ANIM);
  }

  const up = () => { if (s) release(true); start = null; };
  const cancel = () => { if (s) release(false); start = null; };

  addEventListener('touchstart', down, { passive: true });
  addEventListener('touchmove', move, { passive: false });
  addEventListener('touchend', up);
  addEventListener('touchcancel', cancel);
  addEventListener('mousedown', e => { if (!e.sourceCapabilities?.firesTouchEvents) down(e); });
  addEventListener('mousemove', e => { if (!e.sourceCapabilities?.firesTouchEvents) move(e); });
  addEventListener('mouseup', up);
  // geen tik (afvinken of wijzigen) na het vegen
  addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
})();

// Nieuwe volgorde (en eventueel nieuwe categorie of nieuw moment) bewaren. Regels die nu verborgen zijn
// (afgevinkt, ander filter) houden hun plek ten opzichte van de rest.
async function saveOrder(id, ul, kind, owner) {
  const rec = Store.get(id);
  if (!rec) return;
  const field = kind === 'tripItem' || kind === 'item' ? 'category' : 'phase';
  const group = ul.dataset.group;
  const known = new Set(categories().map(c => c.id));
  const inGroup = r => field === 'category' && group === '_overig' ? !known.has(r.category) : r[field] === group;
  const all = kind === 'tripItem' ? tripItems(owner) : kind === 'tripTask' ? tripTasks(owner) : kind === 'item' ? tplItems(owner) : tplTasks(owner);
  const sortKey = kind === 'tripItem' ? (a, b) => byOrder(a, b) || personOrder(a) - personOrder(b) : byOrder;
  const list = all.filter(r => r.id !== id && inGroup(r)).sort(sortKey);
  const shown = [...ul.querySelectorAll(':scope > li[data-id]')].map(li => li.dataset.id);
  const at = shown.indexOf(id);
  const prev = shown[at - 1], next = shown[at + 1];
  let pos = list.length;
  if (prev && list.some(r => r.id === prev)) pos = list.findIndex(r => r.id === prev) + 1;
  else if (next && list.some(r => r.id === next)) pos = list.findIndex(r => r.id === next);
  const moved = { ...rec };
  if (!(field === 'category' && group === '_overig')) moved[field] = group;
  if (kind === 'tripTask') Object.assign(moved, movedTask(rec, group));
  list.splice(pos, 0, moved);
  const recs = list.map((r, i) => ({ ...r, order: i })).filter((r, i) => r.id === id ? (rec.order !== i || rec[field] !== r[field]) : Store.get(r.id).order !== i);
  if (recs.length) await Store.save(recs);
}

/* ---------- Starten ---------- */

const ready = (async () => {
  await Store.load();
  // bij het openen van de app meteen naar de eerstvolgende vakantie
  const first = (!location.hash || location.hash === '#/' || location.hash === '#') && nextTrip();
  if (first) history.replaceState(null, '', '#/reis/' + first.id);
  render();
  Sync.onChange(() => { if (route().name === 'instellingen') render(); });
  RicettaAuto.schedule();
  Sync.init(recs => { Store.applyRemote(recs); render(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
