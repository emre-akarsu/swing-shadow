// Opens a faults.js entry on the stage: the fault and the stroke done right, side by side.
import { pretty } from './dom.js';
import { loadStroke, loadMotion, strokeInfo } from '../data/strokes/index.js';

const loaded = new Map();

export async function openComparison(ctx, fault) {
  const [mod, motion] = await Promise.all([loadStroke(fault.base), loadMotion(fault.id)]);
  if (!ctx.alive() || !motion) return;
  if (!loaded.has(fault.id)) loaded.set(fault.id, { ...fault, motion }); // one object per fault, so reopening is a no-op
  const name = strokeInfo(fault.base)?.name ?? pretty(fault.base);
  ctx.stage.load(fault.base, mod, name, { compare: loaded.get(fault.id), phase: fault.phase, view: fault.view, speed: 0.25, play: false });
}
