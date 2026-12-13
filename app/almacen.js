/* Detrás del Mostrador · almacén de datos del comercio en el navegador (IndexedDB).
   localStorage tiene lugar para unos 5 millones de caracteres: un comercio con mucho movimiento
   lo llena en meses. IndexedDB usa el espacio del teléfono (cientos de MB o más).
   Guarda el estado como texto (JSON) en una sola clave, y las escrituras van en fila, en orden. */
(() => {
  'use strict';
  const DB = 'ddm-mostrador', ST = 'kv';
  let dbP = null;
  function abrir() {
    if (dbP) return dbP;
    dbP = new Promise((ok, mal) => {
      if (!('indexedDB' in window)) return mal(new Error('Este navegador no tiene IndexedDB'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { db.close(); dbP = null; };
        ok(db);
      };
      r.onerror = () => mal(r.error || new Error('No se pudo abrir IndexedDB'));
      r.onblocked = () => mal(new Error('IndexedDB bloqueado por otra pestaña'));
    });
    dbP.catch(() => { dbP = null; });
    return dbP;
  }
  function tx(modo, fn) {
    return abrir().then((db) => new Promise((ok, mal) => {
      const t = db.transaction(ST, modo), st = t.objectStore(ST);
      let res;
      const req = fn(st);
      if (req) req.onsuccess = () => { res = req.result; };
      t.oncomplete = () => ok(res);
      t.onerror = () => mal(t.error || new Error('Error de IndexedDB'));
      t.onabort = () => mal(t.error || new Error('IndexedDB canceló la escritura (¿sin espacio?)'));
    }));
  }
  let fila = Promise.resolve();
  window.DDMAlmacen = {
    get: (k) => tx('readonly', (st) => st.get(k)),
    // Las escrituras se encadenan: nunca una vieja pisa a una nueva
    set(k, v) { const p = fila.then(() => tx('readwrite', (st) => st.put(v, k))); fila = p.catch(() => {}); return p; },
    del(k) { const p = fila.then(() => tx('readwrite', (st) => st.delete(k))); fila = p.catch(() => {}); return p; },
    async uso() {
      try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); return { usado: e.usage || 0, total: e.quota || 0 }; } } catch {}
      return null;
    },
  };
})();
