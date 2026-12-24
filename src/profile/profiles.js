// Several people (or goals) on one device. Contract: docs/PROFILE.md "Profiles".
// The first profile, id 'me', keeps the original storage keys, so nothing saved before profiles existed moves.
// Other profiles add '.<id>' to the three history keys. Settings and the camera preferences are shared.
const LIST = 'swingatlas.profiles';
const ACTIVE = 'swingatlas.activeProfile';
export const DEFAULT_ID = 'me';
const SCOPED = new Set(['swingatlas.sessions', 'swingatlas.reports', 'swingatlas.sessionsMigrated']);
const MAX = 12;

const raw = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const clean = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);

export function list(ls = raw()) {
  let rows = [];
  try { rows = JSON.parse(ls?.getItem(LIST) ?? '[]'); } catch { /* start again from the default */ }
  rows = (Array.isArray(rows) ? rows : []).filter((p) => p && typeof p.id === 'string' && /^[a-z0-9]{1,12}$/.test(p.id) && clean(p.name))
    .map((p) => ({ id: p.id, name: clean(p.name) }));
  if (!rows.some((p) => p.id === DEFAULT_ID)) rows.unshift({ id: DEFAULT_ID, name: 'Me' });
  return rows;
}
const save = (ls, rows) => { try { ls.setItem(LIST, JSON.stringify(rows)); return true; } catch { return false; } };

export function activeId(ls = raw()) {
  let id = DEFAULT_ID;
  try { id = ls?.getItem(ACTIVE) || DEFAULT_ID; } catch { /* default */ }
  return list(ls).some((p) => p.id === id) ? id : DEFAULT_ID;
}
export const active = (ls = raw()) => list(ls).find((p) => p.id === activeId(ls));

export function setActive(id, ls = raw()) {
  if (!ls || !list(ls).some((p) => p.id === id)) return false;
  try { ls.setItem(ACTIVE, id); return true; } catch { return false; }
}
export function create(name, ls = raw()) {
  const n = clean(name), rows = list(ls);
  if (!ls || !n || rows.length >= MAX || rows.some((p) => p.name.toLowerCase() === n.toLowerCase())) return null;
  let id; do { id = Math.random().toString(36).slice(2, 8); } while (rows.some((p) => p.id === id) || !id);
  rows.push({ id, name: n });
  return save(ls, rows) ? id : null;
}
export function rename(id, name, ls = raw()) {
  const n = clean(name), rows = list(ls);
  if (!ls || !n || rows.some((p) => p.id !== id && p.name.toLowerCase() === n.toLowerCase())) return false;
  const p = rows.find((x) => x.id === id);
  if (!p) return false;
  p.name = n;
  return save(ls, rows);
}
/** Removes a profile and its history. The default profile cannot be removed (use Delete all). */
export function remove(id, ls = raw()) {
  if (!ls || id === DEFAULT_ID) return false;
  const rows = list(ls);
  if (!rows.some((p) => p.id === id)) return false;
  try { for (const k of SCOPED) ls.removeItem(`${k}.${id}`); } catch { /* the profile is dropped from the list anyway */ }
  if (activeId(ls) === id) setActive(DEFAULT_ID, ls);
  return save(ls, rows.filter((p) => p.id !== id));
}

/** A storage that reads and writes the active profile's history keys; every other key passes through. */
export function storage(ls = raw()) {
  if (!ls) return null;
  const id = () => activeId(ls);
  const key = (k) => (SCOPED.has(k) && id() !== DEFAULT_ID ? `${k}.${id()}` : k);
  return {
    getItem: (k) => ls.getItem(key(k)),
    setItem: (k, v) => ls.setItem(key(k), v),
    removeItem: (k) => ls.removeItem(key(k)),
  };
}
