// Skeleton, phase label and angle annotations drawn over the video, in video pixel coordinates.
import { L, angleAt } from './analysis.js';

const LEFT = '#4cc3ff', RIGHT = '#ff9b3d', MID = '#ffffff';
const BONES = [
  [11, 13, LEFT], [13, 15, LEFT], [12, 14, RIGHT], [14, 16, RIGHT], [11, 23, LEFT], [12, 24, RIGHT], [11, 12, MID], [23, 24, MID],
  [23, 25, LEFT], [25, 27, LEFT], [27, 31, LEFT], [24, 26, RIGHT], [26, 28, RIGHT], [28, 32, RIGHT],
];

export function drawSkeleton(g, lm, size) {
  const w = Math.max(2, size * 0.014);
  g.lineCap = 'round';
  for (const [a, b, colour] of BONES) {
    const p = lm[a], q = lm[b];
    g.globalAlpha = Math.min(p.v ?? 1, q.v ?? 1) < 0.35 ? 0.4 : 1;
    g.strokeStyle = '#0009'; g.lineWidth = w * 1.9;
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    g.strokeStyle = colour; g.lineWidth = w;
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = MID;
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    g.beginPath(); g.arc(lm[i].x, lm[i].y, w * 0.75, 0, 7); g.fill();
  }
}

function tag(g, text, x, y, px, colour = '#fff') {
  g.font = `600 ${px}px system-ui, sans-serif`;
  const w = g.measureText(text).width + px * 0.8, h = px * 1.5;
  x = Math.max(2, Math.min(g.canvas.width - w - 2, x));
  y = Math.max(2, Math.min(g.canvas.height - h - 2, y - h / 2));
  g.fillStyle = '#000b';
  g.fillRect(x, y, w, h);
  g.fillStyle = colour;
  g.textBaseline = 'middle';
  g.fillText(text, x + px * 0.4, y + h / 2 + 1);
}

function arc(g, a, b, c, radius, colour) {
  const s = Math.atan2(a.y - b.y, a.x - b.x), e = Math.atan2(c.y - b.y, c.x - b.x);
  let d = e - s;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  g.strokeStyle = colour; g.lineWidth = Math.max(2, radius * 0.12);
  g.beginPath(); g.arc(b.x, b.y, radius, s, s + d, d < 0); g.stroke();
}

export function phaseAt(stroke, t) {
  const p = stroke.phases;
  if (t < p.prepStart || t > p.finishEnd) return null;
  if (Math.abs(t - p.contact) <= 0.07) return 'Contact';
  if (t < p.forwardStart) return 'Preparation';
  return t < p.contact ? 'Forward swing' : 'Finish';
}

/** Draw one frame. frame = cleaned frame, stroke = the stroke to annotate (or null). px = font size in canvas pixels. */
export function drawOverlay(g, frame, { stroke = null, label = '', hand = 'right', size, px, angles = false, t }) {
  if (frame?.lm) {
    const lm = frame.lm;
    drawSkeleton(g, lm, size);
    if (angles && frame.wl) {
      // angle values come from the 3D (world) points, the arcs are drawn on the picture
      const arm = hand === 'left' ? [L.lShoulder, L.lElbow, L.lWrist] : [L.rShoulder, L.rElbow, L.rWrist];
      const radius = size * 0.07;
      const joint = (name, ids, colour, dx) => {
        const bend = Math.round(180 - angleAt(frame.wl[ids[0]], frame.wl[ids[1]], frame.wl[ids[2]]));
        arc(g, lm[ids[0]], lm[ids[1]], lm[ids[2]], radius, colour);
        tag(g, `${name} ${bend}°`, lm[ids[1]].x + dx, lm[ids[1]].y, px, colour);
      };
      joint('Elbow', arm, '#ffe066', radius + 4);
      joint('L knee', [L.lHip, L.lKnee, L.lAnkle], '#8ce3ff', -radius - px * 5);
      joint('R knee', [L.rHip, L.rKnee, L.rAnkle], '#ffc38a', radius + 4);
    }
  }
  const phase = stroke && phaseAt(stroke, t);
  if (phase) tag(g, `${label} · ${phase}`, px * 0.6, px * 1.4, px * 1.1, phase === 'Contact' ? '#ffe066' : '#fff');
}
