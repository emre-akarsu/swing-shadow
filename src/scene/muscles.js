// Turns the content file's muscle list into structure loads for Body.setMuscleLoads.
//
// "right" means the figure's own right side, which is the hitting side of the authored right-hander.
// Left-handed mode mirrors the whole figure, so the same structures are then on the visible left:
// no side swap is needed.
import { groupStructures } from '../engine/body.js';

const smooth = (u) => u * u * (3 - 2 * u);

/** Value of one {phaseId: load} table at time t, eased from each phase start to the next. */
export function loadAt(load, phases, duration, loop, t) {
  if (!phases?.length || !load) return 0;
  let i = 0;
  while (i < phases.length - 1 && t >= phases[i + 1].t) i++;
  const a = load[phases[i].id] ?? 0;
  const last = i === phases.length - 1;
  const b = last ? (loop ? load[phases[0].id] ?? 0 : a) : load[phases[i + 1].id] ?? 0;
  const t0 = phases[i].t, t1 = last ? duration : phases[i + 1].t;
  const u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
  return a + (b - a) * smooth(u);
}

/** Resolve the group/side of every entry to structure ids once per body. */
export function prepareMuscles(meta, muscles) {
  return (Array.isArray(muscles) ? muscles : []).filter((m) => m && m.group).map((m) => ({
    ids: groupStructures(meta, m.group, m.side ?? 'both'),
    load: m.load,
  }));
}

export function loadsAt(prepared, phases, duration, loop, t, out = new Map()) {
  out.clear();
  for (const m of prepared) {
    const v = loadAt(m.load, phases, duration, loop, t);
    if (v > 0) for (const id of m.ids) if (v > (out.get(id) ?? 0)) out.set(id, v);
  }
  return out;
}
