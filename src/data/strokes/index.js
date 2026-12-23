// The stroke catalogue: ids, names, families, phase order, and lazy loaders for the two files per stroke.
const full = 'ready split turn load drop swing contact extend finish recover'.split(' ');
const volley = 'ready split turn step contact hold recover'.split(' ');
const serve = 'stance toss trophy drop drive contact pronate land recover'.split(' ');
const entry = (id, name, family, phases) => ({ id, name, family, phases });

// grouped by the moment of the point in which the stroke is used
export const FAMILIES = [
  { id: 'start', name: 'Start the point' },
  { id: 'rally', name: 'Rally' },
  { id: 'net', name: 'Finish at the net' },
  { id: 'pace', name: 'Change the pace' },
];

export const STROKES = [
  entry('serve_flat', 'Flat serve', 'start', serve),
  entry('serve_slice', 'Slice serve', 'start', serve),
  entry('serve_kick', 'Kick serve', 'start', serve),
  entry('return_of_serve', 'Return of serve', 'start', 'ready split turn swing contact extend finish recover'.split(' ')),
  entry('forehand_topspin', 'Topspin forehand', 'rally', full),
  entry('backhand_two_handed', 'Two-handed backhand', 'rally', full),
  entry('backhand_one_handed', 'One-handed backhand', 'rally', full),
  entry('backhand_slice', 'Backhand slice', 'rally', 'ready split turn load swing contact extend finish recover'.split(' ')),
  entry('approach_shot', 'Approach shot', 'net', 'ready move turn drop swing contact extend carry split'.split(' ')),
  entry('forehand_volley', 'Forehand volley', 'net', volley),
  entry('backhand_volley', 'Backhand volley', 'net', volley),
  entry('half_volley', 'Half volley', 'net', 'ready split turn lower contact lift recover'.split(' ')),
  entry('overhead_smash', 'Overhead smash', 'net', 'ready turn set drop swing contact snap finish recover'.split(' ')),
  entry('drop_shot', 'Drop shot', 'pace', 'ready split turn load swing contact cradle finish recover'.split(' ')),
  entry('topspin_lob', 'Topspin lob', 'pace', full),
];

export const STROKE_IDS = STROKES.map((x) => x.id);
export const strokeInfo = (id) => STROKES.find((x) => x.id === id) ?? null;

const cache = new Map();
const load = (file) => {
  if (!cache.has(file)) cache.set(file, import(`./${file}.js`).then((m) => m.default ?? null).catch(() => null));
  return cache.get(file);
};
/** Motion files are also used by the footwork patterns (ids fw_*). */
export const loadMotion = (id) => load(`${id}.motion`);
export const loadContent = (id) => load(`${id}.content`);
export async function loadStroke(id) {
  const [motion, content] = await Promise.all([loadMotion(id), loadContent(id)]);
  return { motion, content };
}
