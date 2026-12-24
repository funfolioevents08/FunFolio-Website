// walker-rig.js – walk-in-place animation for the rigged hero characters (see tools/rig.py).
//
// Why a procedural rig and not a baked GSAP timeline: legs are solved with two-bone IK from a foot
// path, so a planted foot is *mathematically* locked to the ground (the contact point slides back at
// exactly the stride speed, no foot-slip) and the knee bends by itself. Everything else (arms, torso,
// head, scarf, tails) is a sine on the same cycle phase φ with a per-part lag, which gives the
// follow-through. Only `transform` and `opacity` attributes are written. One shared ticker drives all
// walkers and only the ones on screen (IntersectionObserver).
//
// Coordinates: SVG, y down. Part rotation is clockwise-positive, a limb hangs along +y at rotation 0.

const TAU = Math.PI * 2;
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const fr = (x) => x - Math.floor(x);
// rotation (deg) that turns a limb hanging along +y onto vector (x, y)
const limbAngle = (x, y) => deg(Math.atan2(-x, y));

// Foot contact points in foot-local space (ankle = origin), y down; the sole is at +y.
const FOOT = {
  person: { heel: [-15, 24], ball: [38, 24], strike: -12, off: 34 },
  blob: { heel: [-8, 12], ball: [16, 12], strike: -10, off: 28 },
  cat: { heel: [-9, 12], ball: [16, 12], strike: -8, off: 26 },
};

class Walker {
  constructor(svg) {
    this.svg = svg;
    this.cfg = JSON.parse(svg.dataset.rig);
    this.isCat = this.cfg.type === 'cat';
    this.foot = FOOT[this.cfg.type];
    this.parts = {};
    svg.querySelectorAll('[data-part]').forEach((el) => {
      const [jx, jy] = el.dataset.j.split(' ').map(Number);
      this.parts[el.dataset.part] = { el, jx, jy, rest: +(el.dataset.rest || 0), last: '' };
    });
    // legs: name → hip x, phase offset, knee direction (+1 knee forward, −1 elbow back)
    const c = this.cfg;
    this.legs = this.isCat
      ? Object.entries(c.legs).map(([k, [hx, off, dir]]) => ({ k, hx, off, dir }))
      : [{ k: 'near', hx: c.hips[0], off: 0, dir: 1 }, { k: 'far', hx: c.hips[1], off: 0.5, dir: 1 }];
    this.eyesOpen = this.parts['eyes-open']?.el;
    this.eyesClosed = this.parts['eyes-closed']?.el;
    this.nextBlink = 1 + Math.random() * 2;
    this.blinkUntil = 0;
    this.nextTurn = 3 + Math.random() * 3;
    this.turnAt = -9;
    this.t0 = Math.random() * 3;
  }

  put(name, dx, dy, rot, sx = 1, sy = 1) {
    const p = this.parts[name];
    if (!p) return;
    const v = `translate(${(p.jx + dx).toFixed(2)} ${(p.jy + dy).toFixed(2)}) rotate(${(p.rest + rot).toFixed(2)})${sx !== 1 || sy !== 1 ? ` scale(${sx.toFixed(3)} ${sy.toFixed(3)})` : ''}`;
    if (v !== p.last) { p.el.setAttribute('transform', v); p.last = v; }
  }

  // Foot path for one leg at leg-phase ψ (0 = heel strike). Returns ankle offset from the flat-foot
  // standing position (x forward, y down) and foot angle α (deg, clockwise = toe down).
  footPath(psi, k) {
    const c = this.cfg, f = this.foot;
    const stride = c.stride * k, st = c.stance, lift = c.lift * k;
    const u1 = 0.1, u2 = this.isCat ? 0.7 : 0.62;
    const xlin = (u) => stride / 2 - stride * u;
    const aS = f.strike * k, aO = f.off * k;
    // pivot about a contact point (heel or ball) that travels back at the stride speed
    const pivot = (cp, cx, a) => {
      const r = rad(a), cs = Math.cos(r), sn = Math.sin(r), g = f.heel[1];
      return { x: cx - (cp[0] * cs - cp[1] * sn), y: g - (cp[0] * sn + cp[1] * cs), a };
    };
    const stance = (u) => {
      if (u < u1) {
        const cx = xlin(u1) + f.heel[0] - stride * (u - u1);
        return pivot(f.heel, cx, aS * (1 - smooth(u / u1)));
      }
      if (u <= u2) return { x: xlin(u), y: 0, a: 0 };
      const cx = xlin(u2) + f.ball[0] - stride * (u - u2);
      return pivot(f.ball, cx, aO * smooth((u - u2) / (1 - u2)));
    };
    if (psi < st) return stance(psi / st);
    const t = (psi - st) / (1 - st);
    const p0 = stance(1), p1 = stance(0), e = smooth(t);
    return {
      x: lerp(p0.x, p1.x, e),
      y: lerp(p0.y, p1.y, e) - lift * Math.sin(Math.PI * Math.pow(t, 0.85)),
      a: lerp(p0.a, p1.a, e),
    };
  }

  // Two-bone IK. Returns [thigh rot, shin rot (relative), foot rot (relative)] in degrees.
  solveLeg(dx, dy, alpha, dir) {
    const { T, S } = this.cfg;
    let d = Math.hypot(dx, dy);
    d = Math.min(d, T + S - 0.5);
    const g = Math.acos(Math.min(1, Math.max(-1, (T * T + d * d - S * S) / (2 * T * d))));
    const base = rad(limbAngle(dx, dy));
    const th = base - dir * g;
    const kx = -Math.sin(th) * T, ky = Math.cos(th) * T;
    const sh = rad(limbAngle(dx - kx, dy - ky));
    return [deg(th), deg(sh - th), alpha - deg(sh)];
  }

  // k = 1 walking, 0 standing still.
  pose(phi, t, k = 1) {
    const c = this.cfg, s = (x) => Math.sin(TAU * x), co = (x) => Math.cos(TAU * x);
    // hip height above the flat ankle line; lowest just after contact, highest at passing
    const h = c.hmid - c.A * k * Math.cos(2 * TAU * (phi - 0.08));
    const bobDy = c.hmid - h;
    for (const L of this.legs) {
      const fp = this.footPath(fr(phi - L.off), k);
      const ah = c.hmid; // ankle height below hip for a flat foot at ψ with no bob
      const [a, b, f] = this.solveLeg(fp.x, h + fp.y, fp.a, L.dir);
      this.put(`thigh-${L.k}`, 0, bobDy, a);
      this.put(`shin-${L.k}`, 0, 0, b);
      this.put(`foot-${L.k}`, 0, 0, f);
    }
    // keep thigh x at hip (its data-j already holds it); `ah` only documents the geometry
    if (this.isCat) this.poseCat(phi, t, k, bobDy);
    else if (c.type === 'blob') this.poseBlob(phi, t, k, bobDy);
    else this.posePerson(phi, t, k, bobDy);
    this.poseCommon(phi, t, k);
  }

  posePerson(phi, t, k, bobDy) {
    const c = this.cfg, s = (x) => Math.sin(TAU * x), co = (x) => Math.cos(TAU * x);
    const roll = c.tilt * k * s(phi);               // hips/shoulders twist, seen from the side as a gentle roll
    this.put('torso', 0, bobDy, roll);
    this.put('shadow', 0, 0, 0);
    // free arm swings against the near leg; forearm trails the upper arm
    const amp = c.armAmp * k;
    this.put('arm-far-upper', 0, 0, -amp * co(phi));
    this.put('arm-far-fore', 0, 0, -0.55 * amp * co(phi - 0.1) - 6 * k);
    // card arm moves only slightly so the card keeps its natural tilt
    this.put('arm-near-upper', 0, 0, 3.2 * k * co(phi - 0.1));
    this.put('arm-near-fore', 0, 0, -3.2 * k * co(phi - 0.1) + 1.5 * k * s(phi - 0.2));
    // head follows the body a little late and counter-rotates
    const turn = this.turnBump(t);
    this.put('head', 0, 1.2 * k * (Math.cos(2 * TAU * (phi - 0.2)) - Math.cos(2 * TAU * (phi - 0.08))), -roll + 0.8 * k * s(phi - 0.14) + turn);
    // secondary motion lags 0.15–0.3 cycle behind
    this.put('curls', 0, 0, 7 * k * s(phi - 0.25));
    this.put('hair', 0, 0, 7 * k * s(phi - 0.25));
    this.put('apron', 0, 0, 3 * k * s(phi - 0.2));
    this.put('scarf', 0, 0, 5 * k * s(phi - 0.22) + 2 * Math.sin(t * 2.1));
    this.put('hearts', 0, -3 * Math.sin(t * 3.4), 4 * Math.sin(t * 2.2));
    const m = this.parts.marks; if (m) m.el.setAttribute('opacity', (k * (0.3 + 0.7 * Math.abs(s(phi)))).toFixed(2));
  }

  // Blob: squashes at contact, stretches at passing; arms swing against the legs.
  poseBlob(phi, t, k, bobDy) {
    const s = (x) => Math.sin(TAU * x), co = (x) => Math.cos(TAU * x);
    const q = bobDy / this.cfg.A;                    // +1 at the lowest point, −1 at the highest
    this.put('torso', 0, bobDy, 3 * k * s(phi), 1 + 0.012 * k * q, 1 - 0.018 * k * q);
    this.put('arm-far', 0, 0, -26 * k * co(phi - 0.05));
    this.put('arm-near', 0, 0, 26 * k * co(phi - 0.05));
    this.put('shadow', 0, 0, 0);
  }

  poseCat(phi, t, k, bobDy) {
    const c = this.cfg, s = (x) => Math.sin(TAU * x);
    const pitch = 2.2 * k * s(phi - 0.05);
    this.put('body', 0, bobDy, pitch);
    this.put('shadow', 0, 0, 0);
    const turn = this.turnBump(t);
    this.put('head', 0, 1.2 * k * Math.cos(2 * TAU * (phi - 0.2)), -0.9 * pitch + 3 * k * s(phi - 0.14) + turn);
    const amp = (c.sleepy ? 6 : 9) * k;
    this.put('tail-1', 0, 0, amp * s(phi - 0.12) + 1.5 * Math.sin(t * 1.7));
    this.put('tail-2', 0, 0, 1.3 * amp * s(phi - 0.24));
    this.put('tail-3', 0, 0, 1.7 * amp * s(phi - 0.36));
    const tr = this.parts.trail;
    if (tr) tr.el.setAttribute('opacity', (0.7 + 0.3 * Math.sin(t * 5)).toFixed(2));
    const z = this.parts.zzz;
    if (z) { const f = (t / 2.6) % 1; this.put('zzz', 4 * f, -22 * f, 0); z.el.setAttribute('opacity', (Math.sin(Math.PI * f) * 0.95).toFixed(2)); }
    const m = this.parts.marks; if (m) m.el.setAttribute('opacity', (k * (0.3 + 0.7 * Math.abs(s(phi)))).toFixed(2));
  }

  turnBump(t) {
    if (t > this.nextTurn) { this.turnAt = t; this.nextTurn = t + 4 + Math.random() * 5; this.turnDir = Math.random() < 0.5 ? -1 : 1; }
    const x = (t - this.turnAt) / 1.1;
    return x >= 0 && x <= 1 ? (this.cfg.type === 'cat' ? 5 : 6) * Math.sin(Math.PI * x) * (this.turnDir || 1) : 0;
  }

  poseCommon(phi, t) {
    if (!this.eyesOpen) return;
    if (t > this.nextBlink) { this.blinkUntil = t + (this.cfg.sleepy ? 0.45 : 0.13); this.nextBlink = t + lerp(...this.cfg.blink, Math.random()); }
    const shut = t < this.blinkUntil;
    if (shut !== this.shut) {
      this.shut = shut;
      this.eyesOpen.setAttribute('opacity', shut ? 0 : 1);
      this.eyesClosed.setAttribute('opacity', shut ? 1 : 0);
    }
  }

  frame(time) {
    const t = time + this.t0;
    this.pose(fr(t / this.cfg.Tc + this.cfg.phase), t, 1);
  }
  stand() { this.pose(0, 0, 0); }
  setPhase(phi) { this.pose(phi, 0, 1); }
}

export function initWalkerRig(root = document) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const walkers = [...root.querySelectorAll('[data-walker][data-rig]')].map((svg) => new Walker(svg));
  const live = new Set();
  walkers.forEach((w) => w.stand()); // never show the unposed rest state
  if (reduce) return { walkers, play() {}, pause() {} };

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { const w = walkers.find((x) => x.svg === e.target); e.isIntersecting ? live.add(w) : live.delete(w); });
  }, { rootMargin: '80px' });
  walkers.forEach((w) => io.observe(w.svg));

  let on = true;
  const clock = performance.now();
  // Weak devices only (perf-low): pose at ~30 fps (a walk cycle reads fine at that rate, and it halves the SVG repaints).
  const html = document.documentElement;
  let lastPose = 0;
  // Phones and weak devices: the walkers freeze mid-stride while the page is being scrolled (the hero is
  // moving anyway, so nobody sees it) and pose at ~30 fps otherwise. Measured on a 4x-throttled 360px
  // phone, the per-frame SVG re-pose was the main source of scroll jank in the first screens.
  const light = () => html.classList.contains('is-touch') || html.classList.contains('perf-low');
  let scrolling = false, scrollTimer = 0;
  addEventListener('scroll', () => { scrolling = true; clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { scrolling = false; }, 160); }, { passive: true });
  const tick = () => {
    if (!on || document.hidden || !live.size) return;
    const now = performance.now();
    if (light() && (scrolling || now - lastPose < 30)) return;
    lastPose = now;
    const time = (performance.now() - clock) / 1000;
    live.forEach((w) => w.frame(time));
  };
  if (window.gsap) window.gsap.ticker.add(tick); else (function loop() { tick(); requestAnimationFrame(loop); })();
  return { walkers, play() { on = true; }, pause() { on = false; } };
}
