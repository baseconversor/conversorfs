/* BACKUP ENGINE: cópia do ZIP original no IndexedDB deste navegador. */
(function (FS) {
  const open = () => new Promise((ok, no) => { const r = indexedDB.open('fsmm', 1); r.onupgradeneeded = () => r.result.createObjectStore('backups', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, fn) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('backups', mode), rq = fn(t.objectStore('backups')); t.oncomplete = () => ok(rq.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
  FS.backup = {
    save: (name, bytes) => run('readwrite', s => s.put({ id: name + '|' + bytes.length, name, size: bytes.length, date: Date.now(), blob: new Blob([bytes]) })),
    list: () => run('readonly', s => s.getAll()),
    remove: id => run('readwrite', s => s.delete(id))
  };
})(globalThis.FS = globalThis.FS || {});
