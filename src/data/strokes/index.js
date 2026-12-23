// The stroke catalogue: ids, names, families, phase order, and lazy loaders for the two files per stroke.
const full = 'ready split turn load drop swing contact extend finish recover'.split(' ');
const volley = 'ready split turn step contact hold recover'.split(' ');
const serve = 'stance toss trophy drop drive contact pronate land recover'.split(' ');
const entry = (id, name, family, phases) => ({ id, name, family, phases });

export const FAMILIES = [
  { id: 'groundstrokes', name: 'Groundstrokes' },
  { id: 'net', name: 'Net play' },
  { id: 'serve_return', name: 'Serve and return' },
  { id: 'transition', name: 'Transition and touch' },
];

export const STROKES = [
  entry('forehand_topspin', 'Topspin forehand', 'groundstrokes', full),
  entry('backhand_two_handed', 'Two-handed backhand', 'groundstrokes', full),
  entry('backhand_one_handed', 'One-handed backhand', 'groundstrokes', full),
  entry('backhand_slice', 'Backhand slice', 'groundstrokes', 'ready split turn load swing contact extend finish recover'.split(' ')),
  entry('forehand_volley', 'Forehand volley', 'net', volley),
  entry('backhand_volley', 'Backhand volley', 'net', volley),
  entry('half_volley', 'Half volley', 'net', 'ready split turn lower contact lift recover'.split(' ')),
  entry('overhead_smash', 'Overhead smash', 'net', 'ready turn set drop swing contact snap finish recover'.split(' ')),
  entry('serve_flat', 'Flat serve', 'serve_return', serve),
  entry('serve_slice', 'Slice serve', 'serve_return', serve),
  entry('serve_kick', 'Kick serve', 'serve_return', serve),
  entry('return_of_serve', 'Return of serve', 'serve_return', 'ready split turn swing contact extend finish recover'.split(' ')),
  entry('approach_shot', 'Approach shot', 'transition', 'ready move turn drop swing contact extend carry split'.split(' ')),
  entry('drop_shot', 'Drop shot', 'transition', 'ready split turn load swing contact cradle finish recover'.split(' ')),
  entry('topspin_lob', 'Topspin lob', 'transition', full),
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
