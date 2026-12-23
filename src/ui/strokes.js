// Strokes (the default section): stroke list, stage, and the coaching panel.
import { h, clear, put, pretty, soon, loadData, store } from './dom.js';
import { STROKES, FAMILIES, strokeInfo, loadStroke } from '../data/strokes/index.js';
import { openComparison } from './compare.js';
import { DEFAULT_VIEW } from './stage.js';

const TABS = [['overview', 'Overview'], ['micro', 'Micro moves'], ['technique', 'Step by step'], ['mistakes', 'Fixes'],
  ['when', 'Use or skip'], ['muscles', 'Muscles'], ['drill', 'Try it'], ['check', 'Checks']];
let tab = 'overview';

export function strokeList(current) {
  return h('nav', { class: 'item-list', 'aria-label': 'Strokes' }, FAMILIES.map((f) => h('div', { class: 'group' },
    h('h2', {}, f.name),
    STROKES.filter((x) => x.family === f.id).map((x) => h('a', { class: 'item', href: `#/strokes/${x.id}`, 'aria-current': x.id === current ? 'page' : null }, x.name)))));
}

/** One dismissible line saying what this is; above the stage on a phone, above the notes otherwise. */
function intro(ctx) {
  if (store.get('intro', false)) return null;
  const el = h('aside', { class: 'intro', 'aria-label': 'About Swing Atlas' },
    h('p', {}, 'Scrub 15 tennis strokes in 3D down to the wrist. The figure is keyframed by hand from coaching biomechanics, not motion capture. ', h('a', { href: '#/about' }, 'More')),
    h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Dismiss introduction', onclick: () => { store.set('intro', true); el.remove(); } }, '×'));
  if (matchMedia('(max-width: 760px)').matches) {
    document.querySelector('.layout').before(el);
    ctx.onLeave(() => el.remove());
    return null;
  }
  return el;
}

/** Load of a muscle entry at time t: linear between the middle of each phase. */
export function loadAt(entry, t, phases, duration) {
  if (!phases.length) return 0;
  const pts = phases.map((p, i) => [(p.t + (phases[i + 1]?.t ?? duration)) / 2, entry.load?.[p.id] ?? 0]);
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i][0]) {
      const [a, va] = pts[i - 1], [b, vb] = pts[i];
      return va + (vb - va) * ((t - a) / (b - a || 1));
    }
  }
  return pts[pts.length - 1][1];
}

export async function showStroke(ctx, id, query) {
  const { list, panel, stage } = ctx;
  const info = strokeInfo(id) ?? STROKES[0];
  put(list, strokeList(info.id));
  list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  put(panel, h('p', { class: 'muted' }, 'Loading…'));
  const mod = await loadStroke(info.id);
  if (!ctx.alive()) return;
  const t = query.get('t'), phase = query.get('p'), view = query.get('view'), speed = Number(query.get('speed'));
  const deep = t != null || phase;
  stage.load(info.id, mod, info.name, {
    t: t != null && Number.isFinite(Number(t)) ? Number(t) : null, phase, view: view ?? DEFAULT_VIEW, speed: speed || null,
    play: !deep && !matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
  if (mod.motion) stage.tune.attach(info, mod.motion, query.get('tune'));
  renderPanel(ctx, info, mod.content);
}

async function renderPanel(ctx, info, c) {
  const { panel, stage } = ctx;
  const [glossary, faults] = await Promise.all([loadData('glossary').then((x) => x ?? []), loadData('faults').then((x) => (x ?? []).filter((f) => f.base === info.id))]);
  if (!ctx.alive()) return;
  const body = h('div', { class: 'tabbody', role: 'tabpanel', id: 'tabbody', tabindex: 0 });
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Coaching notes' }, TABS.map(([k, label]) =>
    h('button', { type: 'button', role: 'tab', class: k === 'micro' ? 'tab star' : 'tab', 'data-tab': k, 'aria-controls': 'tabbody', onclick: () => { tab = k; fill(); } }, label)));
  tabs.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault(); e.stopPropagation();
    const i = (TABS.findIndex(([k]) => k === tab) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
    tab = TABS[i][0]; fill(); tabs.children[i].focus();
  });
  const share = h('button', { type: 'button', class: 'btn small', onclick: async (e) => {
    const tuned = stage.tune.query();
    const hash = `#/strokes/${info.id}?t=${stage.state.t.toFixed(2)}&view=${stage.state.view}${tuned ? `&tune=${tuned}` : ''}`;
    history.replaceState(null, '', hash);
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copied'; } catch { b.textContent = 'Link in address bar'; }
    setTimeout(() => { b.textContent = 'Link to this moment'; }, 1600);
  } }, 'Link to this moment');

  put(panel, intro(ctx),
    h('header', { class: 'panel-head' },
      h('h1', {}, info.name),
      c?.stage ? h('span', { class: 'learn-chip' }, `Learn it: step ${c.stage} of 5`) : null, share),
    h('p', { class: 'note' }, stage.state.hand === 'left' ? 'Notes are written for a right-hander. Mirror “right” and “left” as you read.' : 'Notes assume a right-handed player.'),
    c ? tabs : null, c ? body : soon(`The coaching text for the ${info.name.toLowerCase()}`));
  if (!c) { ctx.onTime(null); return; }

  let live = () => {};
  const jumpMicro = (m) => { stage.setView('wrist'); stage.setSpeed(0.25); stage.jump(m.phase); stage.play(); revealStage(); };
  const revealStage = () => { if (matchMedia('(max-width: 760px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const stat = (label, value, key) => h('div', { 'data-stat': key }, h('dt', {}, label), h('dd', {}, value));
  const fact = (label, text) => (text ? [h('dt', {}, label), h('dd', {}, text)] : null);

  const builders = {
    overview: () => {
      const speed = h('span', {}, '–');
      // peak racket-head speed of the motion on the stage, once it has been compiled
      live = () => { if (stage.state.key === info.id && stage.state.peakSpeed) speed.textContent = `${Math.round(stage.state.peakSpeed * 3.6)} km/h`; };
      return [
        h('p', { class: 'lead' }, c.summary),
        h('dl', { class: 'stats' }, stat('Racket speed', speed, 'speed'), stat('Hand', c.hand, 'hand')),
        c.stageWhy ? h('p', { class: 'note stage-why' }, h('strong', {}, `Why step ${c.stage}: `), c.stageWhy) : null,
        h('dl', { class: 'facts' }, fact('Aim', c.target), fact('Meet it here', c.contact), fact('Hold', c.grip ? [h('strong', {}, c.grip.name), '. ', c.grip.text] : null),
          fact('Ball shape', c.spin), fact('Engine', c.power), fact('Rhythm', c.tempo)),
        h('button', { type: 'button', class: 'callout link', onclick: () => { tab = 'micro'; fill(); } }, h('strong', {}, `${c.micro?.length ?? 0} micro movements`), h('span', {}, 'The wrist, forearm and hand details, in slow motion →')),
      ];
    },
    micro: () => {
      const cards = (c.micro ?? []).map((m, i) => h('li', {}, h('button', { type: 'button', class: 'micro', 'data-phase': m.phase, onclick: () => jumpMicro(m) },
        h('span', { class: 'micro-top' }, h('span', { class: 'n' }, i + 1), h('span', { class: `tag j-${m.joint}` }, pretty(m.joint)), h('span', { class: 'when' }, pretty(m.phase))),
        h('strong', {}, m.title), h('span', { class: 'text' }, m.text), m.cue ? h('span', { class: 'cue' }, `“${m.cue}”`) : null)));
      live = (e) => cards.forEach((li) => li.firstChild.classList.toggle('now', li.firstChild.dataset.phase === e?.phase));
      return [h('p', { class: 'muted' }, 'The small actions that make the stroke. Tap one to watch it on the hand cam at quarter speed.'), h('ol', { class: 'micro-list' }, cards)];
    },
    technique: () => {
      const steps = (c.steps ?? []).map((st) => h('li', { 'data-phase': st.phase }, h('button', { type: 'button', class: 'step', onclick: () => { stage.jump(st.phase); revealStage(); } },
        h('span', { class: 'when' }, pretty(st.phase)), h('strong', {}, st.title), h('span', {}, st.text))));
      live = (e) => steps.forEach((li) => li.classList.toggle('now', li.dataset.phase === e?.phase));
      return [h('ol', { class: 'steps' }, steps)];
    },
    mistakes: () => [
      faults.length ? h('section', { class: 'common-faults' }, h('h3', {}, 'Ghost compare'),
        h('p', { class: 'muted' }, 'Put a common error next to the model swing.'),
        h('ul', {}, faults.map((f) => h('li', {}, h('button', { type: 'button', class: 'btn compare-btn', 'data-compare': f.id, onclick: () => { openComparison(ctx, f); revealStage(); } },
          f.title, h('span', {}, 'Ghost compare')))))) : null,
      ...(c.mistakes ?? []).map((m) => h('article', { class: 'card' }, h('h3', {}, m.fault), h('p', {}, h('span', { class: 'label' }, 'You notice'), m.sign), h('p', {}, h('span', { class: 'label good' }, 'Change'), m.fix))),
    ],
    when: () => [h('h3', {}, 'Use it when'), h('ul', { class: 'ticks' }, (c.useWhen ?? []).map((x) => h('li', {}, x))), h('h3', {}, 'Skip it when'), h('ul', { class: 'ticks no' }, (c.avoid ?? []).map((x) => h('li', {}, x)))],
    muscles: () => {
      const rows = (c.muscles ?? []).map((m) => {
        const fill = h('i'), pct = h('b', {}, '0%');
        return { m, fill, pct, el: h('li', {}, h('span', { class: 'mname' }, pretty(m.group), h('small', {}, `${m.side === 'both' ? 'both sides' : m.side} · ${m.role}`)), h('span', { class: 'track', 'aria-hidden': 'true' }, fill), pct) };
      });
      live = () => {
        const { t, phases, duration } = stage.state;
        for (const r of rows) {
          const v = loadAt(r.m, t, phases, duration);
          r.fill.style.width = `${v * 100}%`; r.pct.textContent = `${Math.round(v * 100)}%`;
          r.el.dataset.hot = v > 0.66 ? '2' : v > 0.33 ? '1' : '0';
        }
      };
      const tgl = h('button', { type: 'button', class: 'toggle', 'aria-pressed': String(stage.state.opts.muscles), onclick: (e) => {
        stage.setOption('muscles', !stage.state.opts.muscles); e.currentTarget.setAttribute('aria-pressed', String(stage.state.opts.muscles));
      } }, 'Highlight on the figure');
      return [h('p', { class: 'muted' }, 'Estimated working level at this instant. Scrub to watch the load travel.'), tgl, h('ul', { class: 'loads' }, rows.map((r) => r.el))];
    },
    drill: () => (c.drill ? [h('article', { class: 'card' }, h('h3', {}, c.drill.title), h('p', {}, c.drill.text)), h('p', {}, h('a', { href: '#/practice' }, 'More on court →'))] : [soon('A drill')]),
    check: () => [h('p', { class: 'muted' }, 'Freeze at contact from the side and tick these off against your own video.'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => { stage.pause(); stage.setView('contact'); stage.seek(stage.state.contact); revealStage(); } }, 'See contact side on'),
      h('ul', { class: 'ticks' }, (c.checkpoints ?? []).map((x) => h('li', {}, x)))],
  };

  const related = (c.related ?? []).map((gid) => h('a', { class: 'chip', href: `#/glossary/${gid}` }, glossary.find((g) => g.id === gid)?.term ?? pretty(gid)));
  function fill() {
    for (const b of tabs.children) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    live = () => {};
    put(body, ...[builders[tab]()].flat().filter(Boolean), ...(related.length ? [h('div', { class: 'related' }, h('h3', {}, 'See also'), h('div', { class: 'chiprow' }, related))] : []));
    live(stage.state);
  }
  fill();
  ctx.onTime((e) => live(e));
}
