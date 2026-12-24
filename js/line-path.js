// line-path.js – pure geometry for the scroll-drawn doodle line.
// No DOM reads here: callers pass anchor points in page pixels and get an SVG path "d" back.
//
// Anchor: { x, y, loop?: 'over' | 'under', r?: number }
//   loop → a cursive loop-the-loop of radius r at that point, curling to one side of travel.

/**
 * Expand anchors into a dense point list:
 *  - between anchors, one mid point pushed sideways (alternating) so straight runs become swoops;
 *  - at loop anchors, one full turn around a circle beside the anchor.
 */
export function expandAnchors(anchors, { bow = 0.14, maxBow = Infinity } = {}) {
  const pts = [];
  const marks = []; // marks[i] = index in pts where anchor i is "reached" (loops: where the loop starts)
  let sign = 1;
  anchors.forEach((a, i) => {
    const prev = anchors[i - 1];
    // Swoop: mid point between previous anchor and this one, offset along the segment normal.
    if (prev && bow) {
      const sx = a.x - prev.x, sy = a.y - prev.y;
      const len = Math.hypot(sx, sy) || 1;
      const off = Math.min(len * bow, maxBow) * sign;
      pts.push([(prev.x + a.x) / 2 - (sy / len) * off, (prev.y + a.y) / 2 + (sx / len) * off]);
      sign = -sign;
    }
    if (!a.loop) { marks[i] = pts.length; pts.push([a.x, a.y]); return; }

    const p = anchors[i - 1] || a;
    const n = anchors[i + 1] || a;
    let dx = n.x - p.x, dy = n.y - p.y;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    const side = a.loop === 'under' ? -1 : 1;
    const nx = dy * side, ny = -dx * side; // which side the curl bulges to
    const r = a.r || 80;
    // The anchor is the circle's "bottom"; moving along +d there keeps the travel direction.
    // A drift along d makes entry and exit pass beside each other (a cursive loop, not a cusp).
    const cx = a.x + nx * r, cy = a.y + ny * r;
    const STEPS = 10;
    marks[i] = pts.length;
    for (let k = 0; k <= STEPS; k++) {
      const t = k / STEPS;
      const th = t * Math.PI * 2;
      const drift = (t - 0.5) * 0.9 * r;
      const ux = -nx * Math.cos(th) + dx * Math.sin(th);
      const uy = -ny * Math.cos(th) + dy * Math.sin(th);
      pts.push([cx + ux * r + dx * drift, cy + uy * r + dy * drift]);
    }
  });
  pts.marks = marks;
  return pts;
}

/**
 * Centripetal Catmull-Rom (alpha 0.5) → cubic Béziers.
 * Centripetal avoids the kinks and overshoot uniform Catmull-Rom makes when
 * point spacing changes a lot (long runs next to tight loops).
 */
export function catmullRom(pts, alpha = 0.5) {
  if (pts.length < 2) return '';
  const f = (v) => Math.round(v * 10) / 10;
  const dist = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-4, alpha);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const d1 = i === 0 ? dist(p1, p2) : dist(p0, p1);
    const d2 = dist(p1, p2);
    const d3 = i + 2 >= pts.length ? d2 : dist(p2, p3);
    const c1 = [0, 1].map((k) =>
      (d1 * d1 * p2[k] - d2 * d2 * p0[k] + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1[k]) / (3 * d1 * (d1 + d2)));
    const c2 = [0, 1].map((k) =>
      (d3 * d3 * p1[k] - d2 * d2 * p3[k] + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2[k]) / (3 * d3 * (d3 + d2)));
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

export const buildPath = (anchors, opts) => catmullRom(expandAnchors(anchors, opts));

/**
 * Path plus the point index of every anchor, so callers can ask "how far along the path is
 * anchor i?" with prefixD(): the path "d" that stops at a given point index.
 */
export function buildPathWithMarks(anchors, opts) {
  const pts = expandAnchors(anchors, opts);
  return { d: catmullRom(pts), marks: pts.marks, count: pts.length };
}

/** The first `k` segments of a path produced by catmullRom (M… then k × C…). */
export function prefixD(d, k) {
  if (k <= 0) return d.slice(0, d.indexOf('C'));
  let idx = -1;
  for (let n = 0; n < k; n++) {
    idx = d.indexOf('C', idx + 1);
    if (idx === -1) return d;
  }
  const end = d.indexOf('C', idx + 1);
  return end === -1 ? d : d.slice(0, end);
}
