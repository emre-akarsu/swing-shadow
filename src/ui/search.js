// Global search over strokes, terms, problems, drills and tactics.
import { h, clear, put, loadData } from './dom.js';
import { STROKES, FAMILIES, loadContent } from '../data/strokes/index.js';

let index = null;
async function build() {
  const [gl, dg, pr, tc, contents] = await Promise.all([loadData('glossary'), loadData('diagnose'), loadData('practice'), loadData('tactics'), Promise.all(STROKES.map((x) => loadContent(x.id)))]);
  const row = (kind, title, href, extra) => ({ kind, title, href, hay: `${title} ${extra}`.toLowerCase() });
  return [
    ...STROKES.map((x, i) => row('Stroke', x.name, `#/strokes/${x.id}`, `${x.id} ${FAMILIES.find((f) => f.id === x.family).name} ${contents[i]?.summary ?? ''}`)),
    ...(gl ?? []).map((x) => row('Term', x.term, `#/glossary/${x.id}`, x.short)),
    ...(dg ?? []).map((x) => row('Problem', x.problem, `#/diagnose/${x.id}`, `${(x.keywords ?? []).join(' ')} ${x.intro}`)),
    ...(pr ?? []).map((x) => row('Drill', x.name, `#/practice/${x.id}`, x.summary)),
    ...(tc ?? []).map((x) => row('Match', x.name, `#/tactics/${x.id}`, x.summary)),
    row('Page', 'Shadow coach', '#/shadow', 'camera follow live mirror'),
    row('Page', 'My swing', '#/analyse', 'analyse analyze analysis upload record video swing camera clip'),
    row('Page', 'Fix a shot', '#/diagnose', 'diagnose problem symptom'),
    row('Page', 'Feet', '#/footwork', 'footwork movement split step'),
    row('Page', 'Match play', '#/tactics', 'tactics patterns'),
    row('Page', 'On court', '#/practice', 'practice drills plans'),
    row('Page', 'Fitness', '#/body', 'body warm up strength care'),
    row('Page', 'Terms', '#/glossary', 'glossary words'),
  ];
}

export function createSearch(dialog) {
  const input = h('input', { type: 'search', class: 'field', placeholder: 'Search strokes, terms, fixes, drills, match play', 'aria-label': 'Search everything', autocomplete: 'off' });
  const results = h('ul', { class: 'results' });
  let found = [], sel = 0;
  const paint = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const all = index ?? [];
    found = (words.length
      ? all.map((r) => ({ r, s: words.every((w) => r.hay.includes(w)) ? 1 + words.filter((w) => r.title.toLowerCase().includes(w)).length : 0 })).filter((x) => x.s).sort((a, b) => b.s - a.s).map((x) => x.r)
      : all.filter((r) => r.kind === 'Stroke' || r.kind === 'Page')).slice(0, 30);
    sel = Math.min(sel, Math.max(0, found.length - 1));
    put(results, ...(found.length ? found.map((r, i) => h('li', {}, h('a', { href: r.href, class: i === sel ? 'sel' : null, onclick: () => dialog.close() }, h('span', { class: 'kind' }, r.kind), r.title))) : [h('li', { class: 'muted' }, index ? 'No matches.' : 'Loading…')]));
    results.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', () => { sel = 0; paint(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % (found.length || 1); paint(); }
    else if (e.key === 'Enter' && found[sel]) { e.preventDefault(); location.hash = found[sel].href; dialog.close(); }
    else if (e.key === 'Escape') { e.preventDefault(); dialog.close(); }
  });
  dialog.append(h('div', { class: 'dialog-head' }, input, h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Close search', onclick: () => dialog.close() }, '×')), results);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  return {
    async open() {
      if (dialog.open) return;
      input.value = ''; sel = 0;
      dialog.showModal(); input.focus(); paint();
      index ??= await build();
      paint();
    },
  };
}
