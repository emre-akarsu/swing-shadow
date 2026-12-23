// Aggregate strokes into a per-type report and pick one thing to fix first.
import { median } from './analysis.js';
import { ADVICE, METRICS, RANGES, STROKE_TYPES, rangeKey, reliability } from './ranges.js';

const WEIGHT = { good: 1, rough: 0.55, unreliable: 0 };

export function deviation(value, range, scale) {
  if (!Number.isFinite(value)) return 0;
  return value < range.lo ? (value - range.lo) / scale : value > range.hi ? (value - range.hi) / scale : 0;
}

export function labLink(type, metric, high) {
  const info = STROKE_TYPES[type];
  const advice = ADVICE[metric];
  const t = metric === 'kneeLoad' || metric === 'trophyKnee' || metric === 'trophyElbow' || metric === 'separation' ? info.loadT : info.contactT;
  const view = metric === 'kneeLoad' || metric === 'trophyKnee' || metric === 'lean' ? 'side' : metric === 'separation' ? 'top' : 'contact';
  const stroke = info.lab ? `#/strokes/${info.lab}?t=${t}&view=${view}` : null;
  return { stroke, glossary: advice.glossary ? `#/glossary/${advice.glossary}` : null, high };
}

export function buildReport(result) {
  const groups = new Map();
  for (const s of result.strokes) {
    const key = rangeKey(s);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const types = [...groups].map(([type, strokes]) => {
    const metrics = Object.entries(RANGES[type] ?? {}).map(([id, range]) => {
      const values = strokes.map((s) => s.values[id]).filter(Number.isFinite);
      if (!values.length) return null;
      const value = median(values), meta = METRICS[id];
      let rel = reliability(id, result.view);
      // poorly seen arm: trust joint angles less
      if (rel === 'good' && /elbow/i.test(id) && median(strokes.map((s) => s.visibility)) < 0.5) rel = 'rough';
      return { id, label: meta.label, value, min: Math.min(...values), max: Math.max(...values), n: values.length, range, reliability: rel, deviation: deviation(value, range, meta.scale) };
    }).filter(Boolean);
    const timing = ['preparation', 'forwardSwing', 'finish'].reduce((o, k) => ({ ...o, [k]: median(strokes.map((s) => s.timing[k])) }), {});
    return { type, label: STROKE_TYPES[type].label, count: strokes.length, small: strokes.length < 3, metrics, timing };
  }).sort((a, b) => b.count - a.count);

  const candidates = [];
  for (const g of types) {
    for (const m of g.metrics) {
      const size = Math.min(Math.abs(m.deviation), 2.5);
      // rough measurements need a clearer miss before they are worth acting on
      if (size < (m.reliability === 'good' ? 0.2 : 0.6) || m.reliability === 'unreliable') continue;
      const score = size * METRICS[m.id].priority * WEIGHT[m.reliability] * (g.small ? 0.8 : 1);
      candidates.push({ score, group: g, metric: m });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  let fixFirst = null;
  if (candidates.length) {
    const { group, metric } = candidates[0];
    const high = metric.deviation > 0;
    const [why, todo] = ADVICE[metric.id][high ? 'high' : 'low'];
    fixFirst = { type: group.type, typeLabel: group.label, metric: metric.id, label: metric.label, value: metric.value, range: metric.range, direction: high ? 'above' : 'below', reliability: metric.reliability, sample: metric.n, small: group.small, why, todo, links: labLink(group.type, metric.id, high) };
  }
  return { types, fixFirst };
}
