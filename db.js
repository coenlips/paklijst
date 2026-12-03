'use strict';

// Opslag op het toestel (IndexedDB). Alles staat in één tabel 'records'; elk record heeft
// een id, een type (item, task, category, person, trip, tripItem, tripTask), updatedAt
// en eventueel deleted (verwijderd, maar bewaard zodat andere telefoons het ook weghalen).
const DB = (() => {
  const NAME = 'paklijst';
  const STORE = 'records';
  let dbPromise;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function tx(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req && 'result' in req ? req.result : undefined);
      t.onerror = () => reject(t.error);
    });
  }

  return {
    all: () => tx('readonly', s => s.getAll()),
    get: id => tx('readonly', s => s.get(id)),
    clear: () => tx('readwrite', s => s.clear()),
    async putMany(list) {
      if (!list.length) return;
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readwrite');
        const s = t.objectStore(STORE);
        list.forEach(r => s.put(r));
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      });
    },
  };
})();
