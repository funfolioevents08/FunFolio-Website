// scroll-line.js – the continuous purple line that draws itself from the hero to the footer.
//
// How it works
//  1. Invisible [data-path-anchor] elements are read from the DOM (page-relative centres) and
//     turned into one smooth path (js/line-path.js). Nothing is hard-coded to pixel positions.
//  2. That path is cut into short Bézier pieces (≤ PIECE px of control polygon each). Every piece is
//     its own <path>, so when the tip moves only ONE short piece changes and the browser repaints a
//     small rectangle, not a strip the height of the whole page (that was the phone lag).
//       · pieces behind the tip: fully drawn, no dash at all (static, never repainted)
//       · the piece holding the tip: stroke-dashoffset (pathLength = PL, so no length maths in CSS)
//       · pieces ahead of the tip: hidden
//     A pale "ghost" copy of every piece is always visible underneath and shows the route ahead.
//  3. Pieces are grouped into bands one viewport tall. Bands more than a viewport away from the
//     screen are display:none, so repaints near the reader never touch the rest of the line.
//  4. Scroll → drawn length is a piecewise-linear map built from the anchors: when an anchor's
//     point sits ~62% down the viewport, the tip has just reached it. So the line is drawn
//     "just ahead of the reader", and services can pop when the tip arrives (onReach).
//  5. All geometry (lengths, anchor positions, a point lookup table for the tip dot) is computed
//     in plain JS at rebuild time. Rebuilds are debounced and happen only on real width changes,
//     font/image load and page-height changes. Nothing reads layout while scrolling.

import { buildPathWithMarks } from './line-path.js';

const NS = 'http://www.w3.org/2000/svg';
const LEAD = 0.62;   // tip reaches an anchor when it is this far down the viewport
const PIECE = 240;   // max control-polygon length of one piece (px): small enough for a cheap repaint
const SAMPLES = 16;  // samples per piece for arc length (pieces are short, so this is sub-pixel accurate)
const PL = 1000;     // pathLength of every drawn piece: dash values are in these units
const STEP = 10;     // point lookup table spacing along the path (px)
const EMPTY = 0, TIP = 1, FULL = 2;

export function initScrollLine({ gsap, ScrollTrigger, reducedMotion }) {
  const page = document.querySelector('[data-page]');
  const svg = document.querySelector('[data-scroll-line]');
  const ghostG = svg?.querySelector('[data-line-ghost]');
  const drawG = svg?.querySelector('[data-line-draw]');
  const dot = svg?.querySelector('[data-line-dot]');
  const api = { onReach() {}, lengthOf: () => 0, drawn: () => 0 };
  if (!page || !svg || !ghostG || !drawG) return api;

  let total = 0;
  let segs = [];   // { start, end, len, el, st, off }
  let bands = [];  // { top, bottom, gG, gD, on }
  let tipIdx = 0;
  let keys = [];   // [{ y: scrollY at which tip reaches anchor, len, name }]
  let lut = null;
  let lastScroll = 0;
  const state = { len: 0 };
  const reach = new Map();    // anchor name → { enter, leave, passed }
  const lenByName = new Map();

  // -------------------------------------------------------------------------------------
  function readAnchors() {
    const pr = page.getBoundingClientRect();
    const narrow = window.innerWidth < 900;
    return [...document.querySelectorAll('[data-path-anchor]')]
      .filter((el) => el.getClientRects().length) // display:none → skipped (mobile drops some anchors)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const rad = Number(narrow ? (el.dataset.rM ?? (el.dataset.r ? el.dataset.r * 0.5 : 0)) : el.dataset.r) || undefined;
        return {
          name: el.dataset.pathAnchor,
          x: r.left + r.width / 2 - pr.left,
          y: r.top + r.height / 2 - pr.top,
          loop: el.dataset.loop || undefined,
          r: rad,
        };
      });
  }

  /** Split one cubic [x0 y0 x1 y1 x2 y2 x3 y3] at t = 0.5 until its control polygon is ≤ PIECE. */
  function split(c, out) {
    const poly = Math.hypot(c[2] - c[0], c[3] - c[1]) + Math.hypot(c[4] - c[2], c[5] - c[3]) + Math.hypot(c[6] - c[4], c[7] - c[5]);
    if (poly <= PIECE) { out.push(c); return; }
    const m = (a, b) => (a + b) / 2;
    const x01 = m(c[0], c[2]), y01 = m(c[1], c[3]), x12 = m(c[2], c[4]), y12 = m(c[3], c[5]), x23 = m(c[4], c[6]), y23 = m(c[5], c[7]);
    const xa = m(x01, x12), ya = m(y01, y12), xb = m(x12, x23), yb = m(y12, y23), xm = m(xa, xb), ym = m(ya, yb);
    split([c[0], c[1], x01, y01, xa, ya, xm, ym], out);
    split([xm, ym, xb, yb, x23, y23, c[6], c[7]], out);
  }

  /** Parse the path, cut it into pieces, measure everything. Returns pieces + per-cubic start lengths. */
  function geometry(d) {
    const n = d.match(/-?\d*\.?\d+/g).map(Number);
    const xs = [n[0]], ys = [n[1]], cum = [0];
    const pieces = [];
    const cubicStart = [];
    let px = n[0], py = n[1], acc = 0;
    for (let i = 2; i + 5 < n.length; i += 6) {
      cubicStart.push(acc);
      const parts = [];
      split([px, py, n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], n[i + 5]], parts);
      for (const c of parts) {
        const start = acc;
        let top = Infinity, bottom = -Infinity, lx = c[0], ly = c[1];
        for (let k = 1; k <= SAMPLES; k++) {
          const t = k / SAMPLES, u = 1 - t;
          const x = u * u * u * c[0] + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t * t * t * c[6];
          const y = u * u * u * c[1] + 3 * u * u * t * c[3] + 3 * u * t * t * c[5] + t * t * t * c[7];
          acc += Math.hypot(x - lx, y - ly);
          xs.push(x); ys.push(y); cum.push(acc);
          lx = x; ly = y;
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
        top = Math.min(top, c[1]); bottom = Math.max(bottom, c[1]);
        pieces.push({ c, start, end: acc, len: acc - start || 0.001, top, bottom });
      }
      px = n[i + 4]; py = n[i + 5];
    }
    cubicStart.push(acc);
    total = acc;

    // Point lookup table, uniform in arc length (the tip dot reads it every frame).
    const count = Math.ceil(total / STEP) + 1;
    lut = new Float32Array(count * 2);
    let j = 1;
    for (let i = 0; i < count; i++) {
      const target = Math.min(i * STEP, total);
      while (j < cum.length - 1 && cum[j] < target) j++;
      const span = cum[j] - cum[j - 1] || 1, t = Math.max(0, Math.min(1, (target - cum[j - 1]) / span));
      lut[i * 2] = xs[j - 1] + (xs[j] - xs[j - 1]) * t;
      lut[i * 2 + 1] = ys[j - 1] + (ys[j] - ys[j - 1]) * t;
    }
    return { pieces, cubicStart };
  }

  function pointAt(len) {
    const f = Math.max(0, Math.min(len, total)) / STEP, i = Math.floor(f), t = f - i;
    const j = Math.min(i + 1, lut.length / 2 - 1);
    return { x: lut[i * 2] + (lut[j * 2] - lut[i * 2]) * t, y: lut[i * 2 + 1] + (lut[j * 2 + 1] - lut[i * 2 + 1]) * t };
  }

  /** Replace the SVG content: one ghost + one drawn <path> per piece, grouped in viewport-tall bands. */
  function buildDom(pieces) {
    const f = (v) => Math.round(v * 10) / 10;
    const bandH = Math.max(600, window.innerHeight);
    const pad = 20; // stroke half-width + round caps
    const byBand = new Map();
    const gFrag = document.createDocumentFragment(), dFrag = document.createDocumentFragment();
    bands = [];
    segs = pieces.map((p) => {
      const b = Math.max(0, Math.floor(p.top / bandH));
      let band = byBand.get(b);
      if (!band) {
        band = { top: Infinity, bottom: -Infinity, gG: document.createElementNS(NS, 'g'), gD: document.createElementNS(NS, 'g'), on: true };
        byBand.set(b, band); bands.push(band);
        gFrag.append(band.gG); dFrag.append(band.gD);
      }
      band.top = Math.min(band.top, p.top - pad);
      band.bottom = Math.max(band.bottom, p.bottom + pad);
      const c = p.c;
      const d = `M${f(c[0])} ${f(c[1])}C${f(c[2])} ${f(c[3])} ${f(c[4])} ${f(c[5])} ${f(c[6])} ${f(c[7])}`;
      const g = document.createElementNS(NS, 'path');
      g.setAttribute('d', d);
      band.gG.append(g);
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', d);
      el.setAttribute('pathLength', PL);
      el.style.visibility = 'hidden';
      band.gD.append(el);
      return { start: p.start, end: p.end, len: p.len, el, st: EMPTY, off: -1 };
    });
    ghostG.replaceChildren(gFrag);
    drawG.replaceChildren(dFrag);
  }

  function rebuild() {
    const W = page.clientWidth;
    const H = page.offsetHeight; // layout height (scrollHeight would include this svg itself and never shrink)
    const anchors = readAnchors();
    if (anchors.length < 2) return;

    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

    const narrow = window.innerWidth < 900;
    const { d, marks } = buildPathWithMarks(anchors, narrow ? { bow: 0.5, maxBow: 26 } : undefined);
    const { pieces, cubicStart } = geometry(d);
    buildDom(pieces);
    tipIdx = 0;

    // Length along the path at every anchor: marks[i] = number of whole cubics before anchor i.
    keys = anchors.map((a, i) => {
      const len = cubicStart[Math.min(marks[i], cubicStart.length - 1)] || 0;
      lenByName.set(a.name, len);
      return { name: a.name, len, y: pointAt(len).y - window.innerHeight * LEAD };
    });
    // Scroll positions must increase with length (loops can wiggle y backwards).
    for (let i = 1; i < keys.length; i++) keys[i].y = Math.max(keys[i].y, keys[i - 1].y + 1);
    keys[0].y = Math.min(keys[0].y, -window.innerHeight * 0.25); // already a bit drawn at scroll 0
    const maxScroll = Math.max(1, H - window.innerHeight);
    const last = keys[keys.length - 1];
    last.y = Math.min(last.y, maxScroll - 2);
    if (last.y <= keys[keys.length - 2].y) keys[keys.length - 2].y = last.y - 1;

    if (reducedMotion) { segs.forEach((s) => setState(s, FULL, 0)); return; } // fully drawn, all bands on, never touched again
    lastScroll = currentScroll();
    cullBands(lastScroll);
    state.len = lenAtScroll(lastScroll);
    paintSegs(state.len, true);
    apply(state.len);
  }

  // Scroll position → length of path to show (piecewise linear through the anchor keys).
  function lenAtScroll(y) {
    if (!keys.length) return 0;
    if (y <= keys[0].y) return 0;
    for (let i = 1; i < keys.length; i++) {
      if (y <= keys[i].y) {
        const a = keys[i - 1], b = keys[i];
        const t = (y - a.y) / (b.y - a.y);
        return a.len + (b.len - a.len) * t;
      }
    }
    return total;
  }

  const currentScroll = () => window.scrollY || document.documentElement.scrollTop || 0;

  /** Bands within one viewport of the screen are rendered; the rest are display:none. */
  function cullBands(y) {
    const vh = window.innerHeight;
    const lo = y - vh, hi = y + vh * 2;
    for (const b of bands) {
      const on = b.bottom >= lo && b.top <= hi;
      if (on === b.on) continue;
      b.on = on;
      b.gG.style.display = b.gD.style.display = on ? '' : 'none';
    }
  }

  /** Change only what differs: style writes on at most a few pieces per frame. */
  function setState(s, st, off) {
    if (st !== s.st) {
      s.st = st;
      s.el.style.visibility = st === EMPTY ? 'hidden' : '';
      s.el.style.strokeDasharray = st === TIP ? `${PL} ${PL}` : '';
      if (st !== TIP) { s.el.style.strokeDashoffset = ''; s.off = -1; }
    }
    if (st === TIP && off !== s.off) { s.off = off; s.el.style.strokeDashoffset = off; }
  }

  function paintSegs(len, all = false) {
    if (!segs.length) return;
    let i = Math.min(tipIdx, segs.length - 1);
    while (i < segs.length - 1 && len >= segs[i].end) i++;
    while (i > 0 && len < segs[i].start) i--;
    const lo = all ? 0 : Math.min(i, tipIdx), hi = all ? segs.length - 1 : Math.max(i, tipIdx);
    for (let j = lo; j <= hi; j++) {
      if (j < i) setState(segs[j], FULL, 0);
      else if (j > i) setState(segs[j], EMPTY, 0);
    }
    const s = segs[i], frac = (len - s.start) / s.len;
    if (frac <= 0.002) setState(s, EMPTY, 0);
    else if (frac >= 0.998) setState(s, FULL, 0);
    else setState(s, TIP, Math.round(PL * (1 - frac) * 10) / 10);
    tipIdx = i;
  }

  // Paint: drawn pieces, lead dot, "tip reached" callbacks.
  function apply(len) {
    paintSegs(len);
    if (dot) {
      dot.style.opacity = reducedMotion || len <= 1 || len >= total - 1 ? 0 : 1;
      const p = pointAt(len);
      dot.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    }
    reach.forEach((r, name) => {
      const target = lenByName.get(name);
      if (target === undefined) return;
      // ½ px slack: the tween rounds the drawn length, so the last anchor (= total length) was never quite reached
      const passed = len >= target - 0.5;
      if (passed && !r.passed) { r.passed = true; r.enter?.(); }
      else if (!passed && r.passed && len < target - 2) { r.passed = false; r.leave?.(); }
    });
  }

  // -------------------------------------------------------------------------------------
  api.onReach = (name, enter, leave) => {
    reach.set(name, { enter, leave, passed: false });
    if (reducedMotion) { enter?.(); reach.get(name).passed = true; }
  };
  api.lengthOf = (name) => lenByName.get(name) ?? 0;
  api.drawn = () => state.len;
  api.rebuild = rebuild;

  // Debounced rebuild: resize, fonts, images, and any change in page height.
  let timer = 0;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(rebuild, 150); };
  // Resize: rebuild only when the WIDTH really changed. Phones fire resize when the URL bar slides in/out
  // (height only), which must not trigger a rebuild mid-scroll.
  let lastW = window.innerWidth;
  window.addEventListener('resize', () => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; schedule(); } });
  window.addEventListener('load', schedule);
  document.fonts?.ready.then(schedule);
  // Page height changes (lazy content, gallery) also move the anchors. Width is covered by the resize rule above.
  let lastH = page.offsetHeight;
  if ('ResizeObserver' in window) new ResizeObserver((es) => {
    const h = Math.round(es[0].contentRect.height);
    if (Math.abs(h - lastH) > 1) { lastH = h; schedule(); }
  }).observe(page);
  page.querySelectorAll('img').forEach((img) => { if (!img.complete) img.addEventListener('load', schedule, { once: true }); });

  rebuild();
  if (reducedMotion) return api; // fully drawn, no dot, no scroll work

  // Smooth the tip so it eases after the scroll rather than being locked to it. Same feel on every
  // device: the per-frame cost is now one short piece, so phones no longer need a shorter ease.
  // Phones: a longer glide (1.1 s) so stop-start finger flicks blend into one continuous draw.
  const glide = matchMedia('(pointer: coarse)').matches ? 1.1 : 0.6;
  const setLen = gsap.quickTo(state, 'len', { duration: glide, ease: 'power3.out', onUpdate: () => apply(state.len) });
  const onScroll = (self) => {
    lastScroll = self.scroll();
    cullBands(lastScroll);
    setLen(lenAtScroll(lastScroll));
  };
  ScrollTrigger.create({ trigger: page, start: 'top top', end: 'bottom bottom', onUpdate: onScroll, onRefresh: onScroll });
  setLen(lenAtScroll(currentScroll()));
  return api;
}
