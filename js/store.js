/* Storage that stays on the phone: IndexedDB for the training data and the
   videos, with a localStorage copy of the data as a second safety net. */
(function (root) {
  'use strict';
  const MT = root.MT || (root.MT = {});
  const NAME = 'momentum2', KEY = 'momentum2';
  let handle = null;
  const open = () => handle || (handle = new Promise((res, rej) => {
    if (!root.indexedDB) return rej(new Error('no storage'));
    const req = root.indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('kv'); req.result.createObjectStore('videos', { keyPath: 'id' }); req.result.createObjectStore('art'); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => { handle = null; rej(req.error); };
  }));
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error || new Error('storage full'));
    });
  };
  const mirror = (json) => { try { root.localStorage.setItem(KEY, json); } catch (e) { /* too big or blocked */ } };
  MT.store = {
    async load() {
      let fromIdb = null, fromLs = null;
      try { fromIdb = await run('kv', 'readonly', (s) => s.get('db')); } catch (e) { /* fall through */ }
      try { fromLs = JSON.parse(root.localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
      if (fromIdb && fromLs) return (fromLs.savedAt || 0) > (fromIdb.savedAt || 0) ? fromLs : fromIdb;
      return fromIdb || fromLs || null;
    },
    async save(db) {
      db.savedAt = Date.now();
      const json = JSON.stringify(db);
      mirror(json);
      await run('kv', 'readwrite', (s) => s.put(JSON.parse(json), 'db'));
    },
    // Video bytes are stored as-is; the record also carries its thumbnail.
    putVideo: (v) => run('videos', 'readwrite', (s) => s.put(v)),
    videos: () => run('videos', 'readonly', (s) => s.getAll()).then((v) => (v || []).sort((a, b) => b.created - a.created)),
    deleteVideo: (id) => run('videos', 'readwrite', (s) => s.delete(id)),
    // Downloaded exercise pictures and their catalogue.
    getArt: (key) => run('art', 'readonly', (s) => s.get(key)),
    putArt: (key, value) => run('art', 'readwrite', (s) => s.put(value, key)),
    async wipe() {
      try { root.localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      await run('kv', 'readwrite', (s) => s.clear());
      await run('videos', 'readwrite', (s) => s.clear());
      await run('art', 'readwrite', (s) => s.clear());
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
