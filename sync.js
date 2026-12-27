'use strict';

// Samen afvinken: alle telefoons van het gezin delen één lijst via server/api.php (eigen MySQL).
// Alles blijft ook op het toestel staan, zodat de app zonder internet werkt (op de camping!).
// Per record wint de laatst gewijzigde versie. Wijzigingen gaan direct mee; zolang de app open is,
// kijkt hij elke paar seconden of er op een andere telefoon iets is afgevinkt.
const Sync = (() => {
  const LS = {
    session: 'paklijst-sync-session',   // { token }
    dirty: 'paklijst-sync-dirty',       // ids die nog naar de server moeten
    seq: 'paklijst-sync-seq',           // tot waar we wijzigingen van de server hebben
    last: 'paklijst-sync-last',
    error: 'paklijst-sync-error',
  };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* geen opslag */ } };

  // Testomgevingen kunnen de configuratie overschrijven.
  const cfg = read('paklijst-sync-config-override', null) || (typeof SYNC_CONFIG !== 'undefined' ? SYNC_CONFIG : {});
  const configured = () => !!cfg.api;

  let session = read(LS.session, null);
  let running = null, again = false, timer = null, poller = null;
  let onRemote = () => {};
  const listeners = new Set();
  const notify = () => [...listeners].forEach(fn => { try { fn(); } catch { /* */ } });

  async function api(action, body, { auth = true, query = '' } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth) headers['X-Token'] = session.token;
    let res;
    try {
      res = await fetch(`${cfg.api}?action=${action}${query}`, {
        method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), cache: 'no-store',
      });
    } catch {
      throw new Error(navigator.onLine === false ? 'Geen internet; wijzigingen gaan later mee.' : 'Geen verbinding met de server.');
    }
    const data = await res.json().catch(() => null);
    if (res.status === 401 && auth) { expire(); throw new Error('Je bent uitgelogd. Log opnieuw in.'); }
    if (!res.ok || !data) throw new Error((data && data.error) || `Serverfout ${res.status}`);
    return data;
  }

  function markDirty(ids) {
    const set = new Set(read(LS.dirty, []));
    ids.forEach(id => set.add(id));
    write(LS.dirty, [...set]);
    schedule();
  }

  function schedule(delay = 400) {
    if (!configured() || !session) return;
    clearTimeout(timer);
    timer = setTimeout(() => syncNow().catch(() => {}), delay);
  }

  async function run() {
    // 1. Eigen wijzigingen versturen
    let dirty = read(LS.dirty, []);
    while (dirty.length) {
      const part = dirty.slice(0, 100);
      const rows = (await Promise.all(part.map(id => DB.get(id)))).filter(Boolean)
        .map(r => ({ id: r.id, data: r.deleted ? null : r, deleted: !!r.deleted, updated_at: r.updatedAt || 0 }));
      if (rows.length) await api('put', { rows });
      // Verstuurd; wat intussen opnieuw is gewijzigd, blijft op de lijst
      const sent = new Map(rows.map(r => [r.id, r.updated_at]));
      const left = new Set(read(LS.dirty, []));
      for (const id of part) {
        const now = await DB.get(id);
        if (!now || !sent.has(id) || (now.updatedAt || 0) === sent.get(id)) left.delete(id);
      }
      dirty = [...left];
      write(LS.dirty, dirty);
      if (dirty.length && dirty.every(id => part.includes(id))) break;   // de rest gaat de volgende ronde mee
    }

    // 2. Wijzigingen van anderen ophalen
    let seq = read(LS.seq, 0), changed = [];
    for (let round = 0; round < 50; round++) {
      const d = await api('changes', null, { query: `&since=${seq}` });
      const pending = new Set(read(LS.dirty, []));
      for (const row of d.rows) {
        if (typeof row.id !== 'string' || !/^[A-Za-z0-9_.:-]{1,64}$/.test(row.id)) continue;   // vreemd id: overslaan
        if (!row.deleted && (!row.data || typeof row.data !== 'object' || Array.isArray(row.data))) continue;
        const local = await DB.get(row.id);
        if (local && pending.has(row.id) && (local.updatedAt || 0) >= row.updated_at) continue;   // eigen nieuwere wijziging gaat zo mee
        if (local && (local.updatedAt || 0) > row.updated_at) continue;
        const rec = row.deleted ? { ...(local || {}), id: row.id, deleted: true, updatedAt: row.updated_at } : { ...row.data, id: row.id, updatedAt: row.updated_at };
        changed.push(rec);
      }
      seq = d.seq;
      if (!d.more) break;
    }
    if (changed.length) { await DB.putMany(changed); onRemote(changed); }
    write(LS.seq, seq);
    write(LS.last, Date.now());
    write(LS.error, null);
  }

  async function syncNow() {
    if (!configured() || !session) return;
    if (running) { again = true; return running; }
    running = (async () => {
      try {
        do { again = false; await run(); } while (again);
      } catch (e) {
        write(LS.error, e.message);
        throw e;
      } finally {
        running = null;
        notify();
      }
    })();
    return running;
  }

  async function signIn(password, device) {
    const d = await api('login', { password, device }, { auth: false });
    session = { token: d.token };
    write(LS.session, session);
    write(LS.seq, 0);   // alles ophalen
    // alles wat al op dit toestel staat gaat mee naar de gedeelde lijst
    const all = await DB.all();
    write(LS.dirty, all.map(r => r.id));
    notify();
    await syncNow();
    startPolling();
  }

  function expire() {
    session = null;
    [LS.session, LS.error].forEach(k => write(k, null));
    notify();
  }

  async function signOut() {
    if (session) api('logout', {}).catch(() => {});
    session = null;
    [LS.session, LS.seq, LS.dirty, LS.last, LS.error].forEach(k => write(k, null));
    notify();
  }

  function startPolling() {
    clearInterval(poller);
    if (!configured() || !session) return;
    poller = setInterval(() => { if (document.visibilityState === 'visible') syncNow().catch(() => {}); }, 8000);
  }

  function init(handler) {
    onRemote = handler;
    if (!configured()) return;
    startPolling();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(50); });
    addEventListener('online', () => schedule(50));
    schedule(50);
  }

  return {
    configured, init, markDirty, syncNow, signIn, signOut,
    signedIn: () => !!session,
    status: () => ({ last: read(LS.last, null), error: read(LS.error, null), pending: read(LS.dirty, []).length }),
    onChange: fn => listeners.add(fn),
  };
})();
