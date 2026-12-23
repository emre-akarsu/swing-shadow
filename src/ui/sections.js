// Fix a shot, Feet, Match play, On court, Fitness, Terms and About. Route ids keep their original names.
import { h, clear, put, pretty, soon, loadData, store } from './dom.js';
import { courtDiagram } from './court.js';
import { loadStroke, loadMotion, strokeInfo } from '../data/strokes/index.js';
import { openComparison } from './compare.js';

const revealStage = () => { if (matchMedia('(max-width: 760px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' }); };
const head = (eyebrow, title, lead) => h('header', { class: 'panel-head' }, h('p', { class: 'eyebrow' }, eyebrow), h('h1', {}, title), lead ? h('p', { class: 'lead' }, lead) : null);
const ul = (items, cls) => h('ul', { class: cls ?? 'ticks' }, (items ?? []).map((x) => h('li', {}, x)));
const itemList = (label, items, base, current, textOf, group) => {
  const nav = h('nav', { class: 'item-list', 'aria-label': label });
  const groups = new Map();
  for (const it of items) { const g = group ? group(it) : label; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(it); }
  for (const [g, list] of groups) nav.append(h('div', { class: 'group' }, h('h2', {}, g),
    list.map((it) => h('a', { class: 'item', href: `#/${base}/${it.id}`, 'aria-current': it.id === current ? 'page' : null }, textOf(it)))));
  return nav;
};
const scrollCurrent = (list) => list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });

/** Open a `demo` = {stroke, phase, view} on the stage. */
async function showDemo(ctx, demo, opts = {}) {
  if (!demo?.stroke) return;
  const mod = await loadStroke(demo.stroke);
  if (!ctx.alive()) return;
  ctx.stage.load(demo.stroke, mod, strokeInfo(demo.stroke)?.name ?? pretty(demo.stroke), { phase: demo.phase, view: demo.view, speed: 0.25, play: false, ...opts });
}
const demoText = (d) => `${strokeInfo(d.stroke)?.name ?? pretty(d.stroke)} · ${pretty(d.phase)} · ${pretty(d.view)} view`;

// ---------- Diagnose ----------
const STOP = new Set('the a an my i is are to too of and or it in on at when with me do does not get gets keep keeps go goes ball balls shot shots very'.split(' '));
const words = (s) => String(s).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1 && !STOP.has(w));
export function scoreProblems(problems, query) {
  const q = words(query);
  const hit = (list, w) => list.some((x) => x === w || (w.length > 3 && (x.startsWith(w) || (x.length > 3 && w.startsWith(x)))));
  return problems.map((p) => {
    const a = words(p.problem), b = words((p.keywords ?? []).join(' ')), c = words((p.causes ?? []).map((x) => `${x.title} ${x.sign}`).join(' '));
    return { p, score: q.reduce((n, w) => n + (hit(a, w) ? 3 : 0) + (hit(b, w) ? 3 : 0) + (hit(c, w) ? 1 : 0), 0) };
  }).filter((x) => x.score > 0).sort((x, y) => y.score - x.score);
}

export const PROBLEM_GROUPS = { flight: 'Where the ball goes', timing: 'Timing and contact', serve: 'Serve', net: 'At the net', movement: 'Movement and body' };
const problemCard = (x) => h('a', { class: 'card link', href: `#/diagnose/${x.id}` }, h('h3', {}, x.problem), h('p', {}, x.intro));

export async function diagnose(ctx, id, query) {
  const [data, faults] = await Promise.all([loadData('diagnose'), loadData('faults')]);
  if (!ctx.alive()) return;
  const { list, panel } = ctx;
  const p = data?.find((x) => x.id === id);
  if (!p) {
    ctx.layout('one');
    if (!data) { put(panel, head('Coaching', 'Fix a shot'), soon('The troubleshooting guide')); return; }
    const results = h('div');
    // grouped by what you see; a search shows one list, best match first
    const paint = (q) => {
      if (!q.trim()) {
        put(results, ...Object.entries(PROBLEM_GROUPS).map(([key, label]) => h('section', {}, h('h2', {}, label),
          h('div', { class: 'cards' }, data.filter((x) => x.group === key).map(problemCard)))));
        return;
      }
      const found = scoreProblems(data, q).map((x) => x.p);
      put(results, found.length ? h('div', { class: 'cards' }, found.map(problemCard))
        : h('p', { class: 'muted' }, 'No match yet. Short words work best, such as “wide”, “toss”, “late” or “elbow”.'));
    };
    const box = h('textarea', { class: 'field', rows: 2, id: 'diag-text', placeholder: 'For example: my forehand keeps flying long when I am rushed', oninput: (e) => paint(e.target.value) });
    put(panel, head('Coaching', 'Fix a shot', 'Find what you keep seeing on court, or type a few words to narrow the list.'),
      h('label', { class: 'sr-only', for: 'diag-text' }, 'Search problems'), box, results);
    paint('');
    return;
  }
  ctx.layout('three');
  put(list, itemList('Problems', data, 'diagnose', id, (x) => x.problem, (x) => PROBLEM_GROUPS[x.group]));
  scrollCurrent(list);
  const mine = (faults ?? []).filter((f) => f.problem === p.id);
  const compare = (f) => { openComparison(ctx, f); revealStage(); };
  // keep the address a working link to what is on the stage
  const address = (e) => history.replaceState(null, '', `#/diagnose/${p.id}${e.detail.id ? `?compare=${e.detail.id}` : ''}`);
  ctx.stage.events.addEventListener('compare', address);
  ctx.onLeave(() => ctx.stage.events.removeEventListener('compare', address));
  const wanted = mine.find((f) => f.id === query?.get('compare'));
  put(panel, head(`Fix a shot · ${PROBLEM_GROUPS[p.group]}`, p.problem, p.intro),
    h('div', { class: 'callout' }, h('strong', {}, 'Try this first'), h('span', {}, p.firstFix)),
    p.id.includes('pain') || p.area === 'body' ? h('p', { class: 'note warn' }, 'General information, not medical advice. Pain that persists or worsens deserves a qualified professional.') : null,
    h('h2', {}, 'Why it happens, commonest first'),
    h('ol', { class: 'causes' }, p.causes.map((c, i) => h('li', { class: 'card' }, h('h3', {}, c.title),
      h('p', {}, h('span', { class: 'label' }, 'You will notice'), c.sign), h('p', {}, h('span', { class: 'label good' }, 'Fix'), c.fix),
      h('p', { class: 'cue' }, `“${c.cue}”`), h('p', {}, h('span', { class: 'label' }, 'Drill'), c.drill),
      c.demo ? h('button', { type: 'button', class: 'btn primary small', onclick: () => { showDemo(ctx, c.demo); revealStage(); } }, 'Show me') : null,
      c.demo ? h('small', { class: 'muted demo-note' }, demoText(c.demo)) : null,
      mine.filter((f) => f.cause === i).map((f) => h('button', { type: 'button', class: 'btn compare-btn', 'data-compare': f.id, onclick: () => compare(f) },
        'Ghost compare: fault vs model'))))));
  if (wanted) openComparison(ctx, wanted);
  else if (p.causes[0]?.demo) showDemo(ctx, p.causes[0].demo);
}

// ---------- Footwork ----------
const FOOTWORK = ['ready_position', 'split_step', 'unit_turn', 'recovery_steps', 'approach_and_volley', 'chasing_a_lob'];
const LEVEL = { drive: 0.9, assist: 0.55, stabilise: 0.35 };

export async function footwork(ctx, id) {
  const data = await loadData('footwork');
  if (!ctx.alive()) return;
  const { list, panel, stage } = ctx;
  if (!data) { ctx.layout('one'); put(panel, head('Feet', 'Move through the rally'), soon('The footwork guide')); return; }
  const p = data.find((x) => x.id === id) ?? data[0] ?? { id: FOOTWORK[0] };
  ctx.layout('three');
  put(list, itemList('Patterns', data, 'footwork', p.id, (x) => x.name, (x) => x.group));
  scrollCurrent(list);
  put(panel, head(`Feet · ${p.group ?? ''}`, p.name, p.summary),
    h('h2', {}, 'Step by step'), h('ol', { class: 'numbered' }, (p.steps ?? []).map((s) => h('li', {}, h('strong', {}, s.title), h('span', {}, s.text)))),
    h('h2', {}, 'Say to yourself'), h('div', { class: 'chiprow' }, (p.cues ?? []).map((c) => h('span', { class: 'cue-pill' }, c))),
    h('h2', {}, 'Watch out for'), (p.mistakes ?? []).map((m) => h('article', { class: 'card' }, h('h3', {}, m.fault), h('p', {}, h('span', { class: 'label good' }, 'Change'), m.fix))),
    h('h2', {}, 'Muscles at work'), h('ul', { class: 'plain' }, (p.muscles ?? []).map((m) => h('li', {}, h('strong', {}, pretty(m.group)), ` · ${m.side === 'both' ? 'both sides' : m.side} · ${m.role}`))));
  const motion = await loadMotion(p.motion ?? `fw_${p.id}`);
  if (!ctx.alive()) return;
  const muscles = (p.muscles ?? []).map((m) => ({ ...m, load: Object.fromEntries((motion?.phases ?? []).map((ph) => [ph.id, LEVEL[m.role] ?? 0.5])) }));
  stage.load(p.motion ?? `fw_${p.id}`, { motion, content: { id: p.id, name: p.name, muscles } }, p.name,
    { play: !matchMedia('(prefers-reduced-motion: reduce)').matches, view: 'court' });
}

// ---------- Tactics ----------
const CATS = { serve_return: 'Starting the point', singles: 'Rallies', scenario: 'Pattern plays', doubles: 'Doubles' };

export async function tactics(ctx, id) {
  const data = await loadData('tactics');
  if (!ctx.alive()) return;
  const { list, panel } = ctx;
  if (!data) { ctx.layout('one'); put(panel, head('Match play', 'Win the point with a plan'), soon('The match play guide')); return; }
  const p = data.find((x) => x.id === id) ?? data[0];
  ctx.layout('two');
  put(list, itemList('Match play', data, 'tactics', p.id, (x) => x.name, (x) => CATS[x.category] ?? pretty(x.category)));
  scrollCurrent(list);

  const total = p.diagram?.shots?.length ?? 0;
  const stepped = p.category === 'scenario' && total > 1;
  let k = stepped ? 1 : total;
  const holder = h('div', { class: 'court-holder' });
  const lines = (p.steps ?? []).map((t) => h('li', {}, t));
  const count = h('output', {});
  const paint = () => {
    put(holder, courtDiagram(p.diagram, k, `${p.name}: court diagram`));
    if (stepped) {
      count.textContent = `Shot ${k} of ${total}`;
      lines.forEach((li, i) => { li.classList.toggle('now', i === k - 1); li.classList.toggle('later', i >= k); });
    }
  };
  const go = (n) => { k = Math.min(total, Math.max(1, n)); paint(); };
  const stepper = stepped ? h('div', { class: 'stepper' },
    h('button', { type: 'button', class: 'btn', 'data-step': 'prev', onclick: () => go(k - 1) }, '‹ Back'), count,
    h('button', { type: 'button', class: 'btn primary', 'data-step': 'next', onclick: () => go(k + 1) }, 'Next shot ›'),
    h('button', { type: 'button', class: 'btn', onclick: () => go(total) }, 'Show all')) : null;
  put(panel, head(`Match play · ${CATS[p.category] ?? pretty(p.category)}`, p.name, p.summary),
    h('div', { class: 'tactic' },
      h('figure', {}, holder, stepper, h('figcaption', { class: 'legend' },
        h('span', { class: 'k us' }, 'Your side'), h('span', { class: 'k them' }, 'Opponent'), h('span', {}, 'Solid: drive or serve · Long dash: lob · Dots: drop · Dash-dot: slice · Grey: movement'))),
      h('div', {},
        stepped || p.steps?.length ? [h('h2', {}, stepped ? 'Shot by shot' : 'Steps'), h('ol', { class: 'shotlines' }, lines)] : null,
        h('h2', {}, 'Keep in mind'), ul(p.principles),
        p.when ? h('div', { class: 'callout' }, h('strong', {}, 'Use it when'), h('span', {}, p.when)) : null)));
  paint();
}

// ---------- Practice ----------
const TYPES = [['all', 'All'], ['shadow', 'No ball'], ['wall', 'Wall'], ['partner', 'Partner'], ['check', 'Video check'], ['plan', 'Plans']];
const typeName = (k) => TYPES.find(([t]) => t === k)?.[1] ?? 'Other';
let typeFilter = 'all';

export async function practice(ctx, id) {
  const data = await loadData('practice');
  if (!ctx.alive()) return;
  const { list, panel } = ctx;
  if (!data) { ctx.layout('one'); put(panel, head('Drills', 'On court'), soon('The drill library')); return; }
  const p = data.find((x) => x.id === id);
  if (!p) {
    ctx.layout('one');
    const grid = h('div', { class: 'cards' });
    const bar = h('div', { class: 'chiprow filters', role: 'group', 'aria-label': 'Filter by type' });
    const paint = () => {
      put(bar, ...TYPES.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === typeFilter), onclick: () => { typeFilter = k; paint(); } }, label)));
      put(grid, ...data.filter((x) => typeFilter === 'all' || x.type === typeFilter).map((x) => h('a', { class: 'card link', href: `#/practice/${x.id}` },
        h('span', { class: 'eyebrow' }, `${typeName(x.type)} · ${x.minutes} min · ${x.level}`), h('h3', {}, x.name), h('p', {}, x.summary))));
    };
    put(panel, head('Drills', 'On court', 'Each session has a target to hit, so you can tell when you are ready for the next one.'), bar, grid);
    paint();
    return;
  }
  ctx.layout('two');
  put(list, itemList('Sessions', data, 'practice', p.id, (x) => x.name, (x) => typeName(x.type)));
  scrollCurrent(list);
  let plan = null;
  if (p.plan?.length) {
    const key = `plan.${p.id}`;
    const done = store.get(key, {});
    const total = p.plan.reduce((n, b) => n + (b.items?.length ?? 0), 0);
    const prog = h('output', {});
    const count = () => { prog.textContent = `${Object.values(done).filter(Boolean).length} of ${total} done`; };
    plan = [h('div', { class: 'plan-head' }, h('h2', {}, 'Schedule'), prog,
      h('button', { type: 'button', class: 'btn small', onclick: () => { for (const k of Object.keys(done)) delete done[k]; store.set(key, done); panel.querySelectorAll('.timeline-plan input').forEach((i) => { i.checked = false; }); count(); } }, 'Clear ticks')),
    h('ol', { class: 'timeline-plan' }, p.plan.map((block, i) => h('li', {}, h('h3', {}, block.title), (block.items ?? []).map((item, j) => {
      const box = h('input', { type: 'checkbox', onchange: (e) => { done[`${i}.${j}`] = e.target.checked; store.set(key, done); count(); } });
      box.checked = !!done[`${i}.${j}`];
      return h('label', { class: 'tick' }, box, h('span', {}, item));
    }))))];
    count();
  }
  put(panel, head(`On court · ${typeName(p.type)} · ${p.minutes} min · ${p.level}`, p.name, p.summary), h('a', { href: '#/practice', class: 'backlink' }, '← All sessions'),
    h('div', { class: 'reading' },
      p.setup ? [h('h2', {}, 'You need'), h('p', {}, p.setup)] : null,
      p.links?.length ? h('p', { class: 'chiprow' }, p.links.map((x) => h('a', { class: 'btn primary', href: x.href }, x.label))) : null,
      p.steps?.length ? [h('h2', {}, 'Steps'), h('ol', { class: 'numbered' }, p.steps.map((x) => h('li', {}, h('span', {}, x))))] : null,
      plan,
      p.standard ? h('div', { class: 'callout' }, h('strong', {}, 'Target'), h('span', {}, p.standard)) : null,
      p.strokes?.length ? [h('h2', {}, 'Strokes you will use'), h('div', { class: 'chiprow' }, p.strokes.map((x) => h('a', { class: 'chip', href: `#/strokes/${x}` }, strokeInfo(x)?.name ?? pretty(x))))] : null));
}

// ---------- Body ----------
export async function body(ctx, id) {
  const data = await loadData('body');
  if (!ctx.alive()) return;
  const { list, panel, stage } = ctx;
  if (!data) { ctx.layout('one'); put(panel, head('Fitness', 'Stay ready to play'), soon('The fitness section')); return; }
  const p = data.find((x) => x.id === id) ?? data[0];
  ctx.layout('three');
  put(list, itemList('Topics', data, 'body', p.id, (x) => x.name, (x) => x.when));
  scrollCurrent(list);
  put(panel, head(`Fitness · ${p.when ?? ''}`, p.name, p.summary), h('p', {}, p.why),
    h('h2', {}, 'Muscles this works'), h('div', { class: 'chiprow' }, (p.muscles ?? []).map((m) => h('span', { class: 'cue-pill' }, `${pretty(m.group)}${m.side && m.side !== 'both' ? ` (${m.side})` : ''}`))),
    h('h2', {}, 'What to do'), h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Move and amount'), h('th', {}, 'How'))),
      h('tbody', {}, (p.exercises ?? []).map((e) => h('tr', {}, h('th', { scope: 'row' }, e.name, h('small', { class: 'muted demo-note' }, e.dose)), h('td', {}, e.how)))))),
    h('div', { class: 'callout warn' }, h('strong', {}, 'Take care'), h('span', {}, p.caution ?? 'General information, not medical advice.')));
  const mod = await loadStroke('forehand_topspin');
  if (!ctx.alive()) return;
  stage.showAnatomy(p.muscles ?? []);
  stage.load('forehand_topspin', mod, 'Muscle map', { t: 0, play: false, view: 'front' });
}

// ---------- Glossary ----------
let glossCat = 'all', glossQuery = '';

export async function glossary(ctx, id) {
  const data = await loadData('glossary');
  if (!ctx.alive()) return;
  const { list, panel } = ctx;
  if (!data) { ctx.layout('one'); put(panel, head('Terms', 'Coach talk, in plain words'), soon('The glossary')); return; }
  const p = data.find((x) => x.id === id) ?? data[0];
  ctx.layout('three');
  const cats = ['all', ...new Set(data.map((x) => x.category))];
  const holder = h('div');
  const chips = h('div', { class: 'chiprow', role: 'group', 'aria-label': 'Category' });
  const paint = () => {
    put(chips, ...cats.map((c) => h('button', { type: 'button', class: 'chip small', 'aria-pressed': String(c === glossCat), onclick: () => { glossCat = c; paint(); } }, pretty(c))));
    const q = glossQuery.trim().toLowerCase();
    const found = data.filter((x) => (glossCat === 'all' || x.category === glossCat) && (!q || `${x.term} ${x.short}`.toLowerCase().includes(q)));
    put(holder, found.length ? itemList('Terms', found, 'glossary', p.id, (x) => x.term) : h('p', { class: 'muted' }, 'No term matches.'));
  };
  const box = h('input', { type: 'search', class: 'field', placeholder: 'Filter terms', 'aria-label': 'Filter terms', value: glossQuery, oninput: (e) => { glossQuery = e.target.value; paint(); } });
  put(list, h('div', { class: 'list-tools' }, box, chips), holder);
  paint();
  scrollCurrent(list);
  put(panel, head(`Terms · ${pretty(p.category)}`, p.term, p.short), h('p', {}, p.text),
    p.feel ? h('div', { class: 'callout' }, h('strong', {}, 'What to feel'), h('span', {}, p.feel)) : null,
    p.demo ? [h('button', { type: 'button', class: 'btn primary', onclick: () => { showDemo(ctx, p.demo, { speed: 0.25, play: true }); revealStage(); } }, 'Show on the model'), h('p', { class: 'muted demo-note' }, demoText(p.demo))] : null);
  showDemo(ctx, p.demo);
}

// ---------- About ----------
function markdown(text) {
  const out = h('div', { class: 'reading md' });
  const inline = (t) => t.split(/(`[^`]+`|https?:\/\/[^\s)]+)/).filter(Boolean).map((x) =>
    x.startsWith('`') ? h('code', {}, x.slice(1, -1)) : /^https?:/.test(x) ? h('a', { href: x, rel: 'noreferrer', target: '_blank' }, x) : x);
  for (const block of text.split(/\n\s*\n/)) {
    const m = block.match(/^(#{1,4})\s+(.*)/);
    if (m) out.append(h(`h${Math.min(4, m[1].length + 1)}`, {}, m[2]));
    else if (block.startsWith('>')) out.append(h('blockquote', {}, inline(block.replace(/^>\s?/gm, '').replace(/\n/g, ' '))));
    else out.append(h('p', {}, inline(block.replace(/\n/g, ' '))));
  }
  return out;
}

export async function about(ctx) {
  ctx.layout('one');
  const credits = await fetch(new URL('../../CREDITS.md', import.meta.url)).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  if (!ctx.alive()) return;
  const made = h('div', { class: 'reading' },
    h('h2', {}, 'How this was made and what is modelled'),
    h('ul', { class: 'plain' },
      h('li', {}, 'All strokes are hand-keyframed models of sound technique for a right-handed adult player. They are not motion capture. Left-handed mode is a mirror image.'),
      h('li', {}, 'The numbers on screen (speeds, angles, muscle levels) are values of the model, not measurements of a real player.'),
      h('li', {}, 'Ball flight uses gravity plus a steady spin force (topspin dips, backspin floats, sidespin curves). Air drag is left out.'),
      h('li', {}, 'The words, code, racket and court are original to Swing Atlas.')));
  put(ctx.panel, head('About', 'A field guide to the stroke', 'Swing Atlas shows fifteen tennis strokes on an anatomical figure, slowed down far enough to see what the wrist and forearm really do.'),
    made,
    credits ? markdown(credits) : h('p', {}, 'Body model: human-muscle-rig © Robin Neubauer, CC BY 4.0. 3D library: three.js, MIT licence.'));
}
