// Saving a finished drill or video analysis to "My progress". The profile modules are loaded only when needed,
// and nothing here ever throws: the drill and the video analysis work the same without them.
let loading = null;
const load = () => (loading ??= import('../profile/store.js').catch((e) => { loading = null; throw e; }));

/** `make` turns the store module into a Session. Returns its id, or null when it could not be saved. */
export async function saveSession(make) {
  try {
    const m = await load();
    const session = make(m);
    return m.createStore().add(session) ? session.id : null;
  } catch (e) {
    console.warn('Could not save to My progress:', e);
    return null;
  }
}

export async function removeSession(id) {
  try { (await load()).createStore().remove(id); } catch (e) { console.warn('Could not update My progress:', e); }
}
