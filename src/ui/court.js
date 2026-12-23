// Top-down court diagram. Court metres: net at z = 0, our player on +z, +x is on our LEFT.
import { s } from './dom.js';

const X = (x) => -x, Y = (z) => z;
const CURVE = { drive: 0.08, serve: 0.05, lob: 0.24, drop: 0.14, volley: 0.04, slice: -0.14, move: 0 };

export function courtDiagram(diagram, upto = Infinity, title = 'Court diagram') {
  const svg = s('svg', { class: 'court', viewBox: '-7.6 -14.6 15.2 29.2', role: 'img', 'aria-label': title });
  svg.append(s('rect', { class: 'apron', x: -7.6, y: -14.6, width: 15.2, height: 29.2, rx: 0.6 }));
  svg.append(s('rect', { class: 'surface', x: -5.485, y: -11.885, width: 10.97, height: 23.77 }));
  const line = (x1, y1, x2, y2) => s('line', { class: 'courtline', x1, y1, x2, y2 });
  for (const x of [-5.485, -4.115, 4.115, 5.485]) svg.append(line(x, -11.885, x, 11.885));
  for (const y of [-11.885, 11.885]) svg.append(line(-5.485, y, 5.485, y));
  for (const y of [-6.4, 6.4]) svg.append(line(-4.115, y, 4.115, y));
  svg.append(line(0, -6.4, 0, 6.4), line(0, -11.885, 0, -11.65), line(0, 11.65, 0, 11.885));
  svg.append(s('line', { class: 'net', x1: -6.4, y1: 0, x2: 6.4, y2: 0 }));

  for (const z of diagram?.zones ?? []) {
    const x = Math.min(X(z.x1), X(z.x2)), y = Math.min(Y(z.z1), Y(z.z2)), w = Math.abs(z.x2 - z.x1), hgt = Math.abs(z.z2 - z.z1);
    svg.append(s('rect', { class: `zone ${z.tone ?? 'target'}`, x, y, width: w, height: hgt, rx: 0.3 }));
    if (z.label) svg.append(s('text', { class: 'zlabel', x: x + w / 2, y: y + Math.min(hgt / 2, 0.7) + 0.2 }, z.label));
  }
  (diagram?.shots ?? []).slice(0, upto).forEach((sh, i) => {
    const [ax, ay] = [X(sh.from[0]), Y(sh.from[1])], [bx, by] = [X(sh.to[0]), Y(sh.to[1])];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, k = CURVE[sh.kind] ?? 0.08;
    const cx = (ax + bx) / 2 - dy * k, cy = (ay + by) / 2 + dx * k;
    const kind = sh.kind ?? 'drive';
    const g = s('g', { class: `shot ${kind}${i === upto - 1 ? ' latest' : ''}` });
    g.append(s('path', { d: `M${ax} ${ay}Q${cx} ${cy} ${bx} ${by}` }));
    const ang = Math.atan2(by - cy, bx - cx), head = (a) => `${bx - 0.62 * Math.cos(ang + a)} ${by - 0.62 * Math.sin(ang + a)}`;
    g.append(s('polygon', { points: `${bx} ${by} ${head(0.45)} ${head(-0.45)}` }));
    const mx = 0.25 * ax + 0.5 * cx + 0.25 * bx, my = 0.25 * ay + 0.5 * cy + 0.25 * by;
    g.append(s('circle', { cx: mx, cy: my, r: 0.62 }), s('text', { x: mx, y: my + 0.27 }, sh.label ?? String(i + 1)));
    svg.append(g);
  });
  for (const p of diagram?.players ?? []) {
    const cx = X(p.x), cy = Y(p.z);
    svg.append(s('g', { class: `player ${p.team ?? 'us'}` }, s('circle', { cx, cy, r: 0.6 }), s('text', { x: cx, y: cy + (cy > 0 ? 1.45 : -0.9) }, p.label ?? p.id)));
  }
  return svg;
}
