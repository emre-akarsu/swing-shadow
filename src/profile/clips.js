// Drill recordings on this device, in IndexedDB (database `swingatlas-clips`). A clip is its meta record plus
// the pieces the recorder delivered, stored as they arrive, so that a crash loses only the last seconds.
// meta = { id, at, title, routineId, motions, seconds, bytes, mime, width, height, mirrored, reportId,
//          recording, sidecar }
const NAME = 'swingatlas-clips';
const active = new Set(); // being recorded by this page: never treated as left over from a crash
const STALE_MS = 15000;

let opening = null;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('meta', { keyPath: 'id' });
      req.result.createObjectStore('chunks');
      req.result.createObjectStore('probe');
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); opening = null; };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  }).catch((e) => { opening = null; throw e; });
  return opening;
}

/** Run `work(stores)` in one transaction; resolves with its result once the transaction is committed. */
async function tx(names, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(names, mode);
    let result;
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = t.onabort = () => reject(t.error ?? new Error('The browser would not save the data.'));
    try { result = work(...names.map((n) => t.objectStore(n))); } catch (e) { reject(e); t.abort(); }
  });
}

const range = (id) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);

let checked = null;
/** False where IndexedDB, or files inside it, do not work (some private windows). */
export function available() {
  checked ??= (async () => {
    try {
      await tx(['probe'], 'readwrite', (s) => s.put(new Blob(['ok']), 'blob'));
      const back = await tx(['probe'], 'readonly', (s) => s.get('blob'));
      return back?.size === 2;
    } catch (e) {
      console.info('Recordings cannot be stored here:', e?.message ?? e);
      return false;
    }
  })();
  return checked;
}

const put = (meta) => tx(['meta'], 'readwrite', (m) => m.put({ ...meta, savedAt: Date.now() }));

export function begin(meta) {
  active.add(meta.id);
  return put({ ...meta, recording: true });
}
/** Keep one piece, and the meta as it stands, so that a crash leaves a usable clip. */
export const addChunk = (meta, n, blob) => tx(['meta', 'chunks'], 'readwrite', (m, c) => {
  c.put(blob, [meta.id, n]);
  m.put({ ...meta, recording: true, savedAt: Date.now() });
});
export async function finish(meta) {
  try { await put({ ...meta, recording: false }); } finally { active.delete(meta.id); }
}

const allMeta = () => tx(['meta'], 'readonly', (m) => m.getAll());
const pieces = (id) => tx(['chunks'], 'readonly', (c) => c.getAll(range(id)));

/** Saved clips, newest first. A clip cut off by a crash is closed here with what had been stored. */
export async function list() {
  if (!(await available())) return [];
  const out = [];
  for (const meta of await allMeta()) {
    if (active.has(meta.id)) continue;
    if (meta.recording) {
      if (Date.now() - meta.savedAt < STALE_MS) continue; // another tab may still be at it
      const bytes = (await pieces(meta.id)).reduce((n, b) => n + b.size, 0);
      if (!bytes) { await remove(meta.id); continue; }
      Object.assign(meta, { recording: false, recovered: true, bytes });
      await put(meta);
    }
    out.push(meta);
  }
  return out.sort((a, b) => b.at - a.at);
}

/** { meta, blob }, or null. */
export async function get(id) {
  if (!(await available())) return null;
  const meta = await tx(['meta'], 'readonly', (m) => m.get(id));
  if (!meta) return null;
  return { meta, blob: new Blob(await pieces(id), { type: meta.mime.split(';')[0] }) };
}

export async function update(id, patch) {
  const meta = await tx(['meta'], 'readonly', (m) => m.get(id));
  if (meta) await put({ ...meta, ...patch });
}

export function remove(id) {
  active.delete(id);
  return tx(['meta', 'chunks'], 'readwrite', (m, c) => { m.delete(id); c.delete(range(id)); });
}
export const clear = () => tx(['meta', 'chunks'], 'readwrite', (m, c) => { m.clear(); c.clear(); });

export const totalSize = async () => (await list()).reduce((n, m) => n + (m.bytes || 0), 0);

/** Free space the browser says this site has left, in bytes, or null when it does not say. */
export async function freeSpace() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return Number.isFinite(quota - usage) ? Math.max(0, quota - usage) : null;
  } catch { return null; }
}
/** Ask the browser not to clear this site's data on its own. It may say no. */
export async function persist() {
  try { return (await navigator.storage.persist?.()) ?? false; } catch { return false; }
}
