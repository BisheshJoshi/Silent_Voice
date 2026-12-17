// One record in IndexedDB, because voice recordings don't fit in localStorage.
const db = () => new Promise((ok, no) => { const r = indexedDB.open('silent-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); };
export const load = () => run('readonly', s => s.get('state'));
export const save = state => run('readwrite', s => s.put(state, 'state'));
export const wipe = () => run('readwrite', s => s.delete('state'));
