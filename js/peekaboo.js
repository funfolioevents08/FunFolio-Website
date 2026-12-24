// peekaboo.js – the Funfolio blob comes out to play when the visitor sits still (desktop, fine pointer only).
//
// After a few seconds with no pointer / scroll / key activity, the blob either peeks in from a screen
// edge or tiptoes up to the cursor and taps it ("tap! tap!"), with a little speech bubble. Any real
// movement and it bolts, cartoon style: the legs shoot off first, the body stretches after them like
// a rubber band and snaps along, and the eyes hang in the air for a beat before they catch up.
//
// How it is drawn: one inline SVG rig. The whole pose lives in a plain state object (S) that GSAP
// tweens; render() turns S into transform attributes once per frame (same idea as walker-rig.js).
// Only transform and opacity change. Purely decorative: aria-hidden, pointer-events none, and never
// built for touch screens or prefers-reduced-motion.

import { isLowPower } from './perf.js';

// ---------- Tuning ----------
const IDLE_FIRST = 8000;             // ms of stillness before the first visit
const IDLE_REPEAT = [11000, 17000];  // ms between later visits while the visitor stays still
const MOVE_TOLERANCE = 6;            // px of pointer drift forgiven before the blob counts as "caught"
const MIN_WIDTH = 700;               // laptop / desktop viewports only
const ORDER = ['side', 'sneak', 'bottom', 'sneak']; // visit pattern; a sneak that can't fit falls back to a peek

// Speech-bubble lines. Edit freely: keep them short (one or two lines in the bubble).
const LINES = {
  peek: [
    'psst… still there? 👀',
    'Oh! Hi. I was just… passing by.',
    'Is this a staring contest? Because I’m winning.',
    'Hello? Earth to human?',
    'I’ll wait. I’m very good at waiting.',
    'Don’t mind me. Just a purple blob.',
  ],
  tap: [
    'tap tap… anyone home?',
    'What happened? You okay in there? 👀',
    'Your cursor fell asleep. I’m fixing it.',
    'Boop! You’re it.',
    'I poked it. Nothing happened. Help.',
    'Hiii. Planning an event? 🎨',
    'Are we still scrolling, or…?',
  ],
  leave: ['Okay… bye then 👋', 'Fine. I’ll be over there.', '*sneaks away*'],
  flee: ['EEP!', 'Nope!', 'Gotta go!', 'Byeee!', 'Wasn’t me!'],
};

// ---------- Rig geometry (SVG user units; viewBox −100 −50 200 200, so the ground line is the bottom edge) ----------
const INK = '#2E2E2E', PURPLE = '#5813F8', LIME = '#C1FF72';
const GROUND = 150;
const HIPS = { a: [17, 108], b: [-17, 108] };   // a = near leg, b = far leg
const LEG_LEN = 43;                              // hip → sole
const SHOULDER = { f: [54, 74], b: [-54, 74] };  // front (facing side) and back arm
const HAND = [28, 2];                            // hand centre in arm space (front arm points along +x)
const BODY_FOOT = 117;                           // bottom of the body shape: squash / lean pivot
const BODY_BACK = [-59.5, 58];                   // back edge of the body: the run-stretch pivot
const FACE_Y = 51;
const TAP_ANGLE = -15, TAP_EXT = 1.14;           // front-arm pose at the moment of a poke
const RUN_REACH = 150;                           // how far the legs shoot ahead before the body follows
const EXTENT = 95;                               // half-width of everything incl. arms, for "fully off screen"

const LEG = `<path d="M0 0Q3 20 0 36" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><ellipse cx="5" cy="38" rx="9.5" ry="5" fill="${INK}"/>`;
const RIG = `
<div class="pk__flip">
  <svg class="pk__svg" viewBox="-100 -50 200 200" focusable="false">
    <ellipse data-p="shadow" cx="0" cy="${GROUND}" rx="44" ry="5" fill="${INK}" opacity=".14"/>
    <g data-p="wheel" opacity="0"><ellipse rx="34" ry="14" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="9 10" stroke-linecap="round"/><ellipse rx="22" ry="8" fill="none" stroke="${INK}" stroke-width="2.5" stroke-dasharray="6 9" stroke-linecap="round"/></g>
    <g data-p="leg-b">${LEG}</g>
    <g data-p="leg-a">${LEG}</g>
    <g data-p="body">
      <g data-p="arm-b"><path d="M0 0Q-14 -4 -26 1" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><circle cx="${-HAND[0]}" cy="${HAND[1]}" r="6.5" fill="${INK}"/></g>
      <g data-p="stretch"><use href="#ff-shape" transform="translate(-59.5 -2) scale(.28)" fill="${PURPLE}" stroke="${INK}" stroke-width="15"/></g>
      <g data-p="face">
        <g data-p="eyes">
          <circle cx="-17.5" cy="${FACE_Y}" r="15.5" fill="${LIME}" stroke="${INK}" stroke-width="3"/>
          <circle cx="17.5" cy="${FACE_Y}" r="15.5" fill="${LIME}" stroke="${INK}" stroke-width="3"/>
          <g data-p="pupils"><circle cx="-17.5" cy="${FACE_Y}" r="7" fill="${INK}"/><circle cx="17.5" cy="${FACE_Y}" r="7" fill="${INK}"/></g>
        </g>
        <path data-p="smile" d="M-8 75Q0 83 8 75" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
        <ellipse data-p="gasp" cx="0" cy="79" rx="5" ry="6.5" fill="${INK}" opacity="0"/>
      </g>
      <g data-p="arm-f"><path d="M0 0Q14 -4 26 1" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><circle cx="${HAND[0]}" cy="${HAND[1]}" r="6.5" fill="${INK}"/></g>
    </g>
  </svg>
</div>`;

// Neutral pose. Angles in degrees (SVG: clockwise positive); offsets in rig units unless noted.
const NEUTRAL = {
  x: -9999, y: 0,           // ground point under the body, in viewport px
  dir: 1,                   // 1 = facing right, −1 = facing left
  rot: 0, sx: 1, sy: 1,     // whole-character lean and squash (about the ground point)
  bob: 0, qx: 1, qy: 1, lean: 0,      // body bounce, squash/stretch and lean (about the body's foot)
  legsDX: 0, bodyTX: 0, rsx: 1, rsy: 1, faceLag: 0, faceY: 0, // the rubber-band run
  eyeS: 1, blink: 0, shock: 0, px: 0, py: 0,
  lega: 0, legb: 0, lifta: 0, liftb: 0, air: 0, scrAmp: 0, scrPh: 0, wheel: 0,
  armF: 65, armB: -65, armExt: 1,
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rad = (d) => (d * Math.PI) / 180;
const smooth = (t) => t * t * (3 - 2 * t);
// Layout width without the classic (Windows) scrollbar, which would otherwise hide the right edge.
const vw = () => document.documentElement.clientWidth || innerWidth;

/** Shuffle-bag picker so the same line never comes up twice in a row. */
function bag(list) {
  let pool = [], last;
  return () => {
    if (!pool.length) { pool = [...list].sort(() => Math.random() - 0.5); if (pool[0] === last && pool.length > 1) pool.push(pool.shift()); }
    return (last = pool.shift());
  };
}

/** Front-hand centre in rig units for a given arm angle and stretch. */
function handAt(angle, ext) {
  const a = rad(angle), hx = HAND[0] * ext, hy = HAND[1];
  return [SHOULDER.f[0] + hx * Math.cos(a) - hy * Math.sin(a), SHOULDER.f[1] + hx * Math.sin(a) + hy * Math.cos(a)];
}

let api = null; // set by initPeekaboo; lets tools/tests trigger a visit on demand

export function initPeekaboo({ gsap, reducedMotion }) {
  if (api || reducedMotion || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const root = document.documentElement;

  // ---------- DOM ----------
  const pk = document.createElement('div');
  pk.className = 'pk';
  pk.setAttribute('aria-hidden', 'true');
  pk.innerHTML = RIG;
  const bubble = document.createElement('div');
  bubble.className = 'pk-bubble';
  bubble.setAttribute('aria-hidden', 'true');
  bubble.innerHTML = '<p class="pk-bubble__in"></p>';
  const bubbleIn = bubble.firstChild;
  const fx = document.createElement('div');
  fx.className = 'pk-fx';
  fx.setAttribute('aria-hidden', 'true');
  document.body.append(fx, pk, bubble);

  const flip = pk.querySelector('.pk__flip');
  const P = {};
  pk.querySelectorAll('[data-p]').forEach((el) => { P[el.dataset.p] = el; });
  const cache = new Map();
  const put = (el, attr, v) => { const k = el.dataset.p + attr; if (cache.get(k) !== v) { el.setAttribute(attr, v); cache.set(k, v); } };

  const S = { ...NEUTRAL };
  const pick = { peek: bag(LINES.peek), tap: bag(LINES.tap), leave: bag(LINES.leave), flee: bag(LINES.flee) };

  let state = 'off';        // off | visit | flee
  let mode = '';            // side | bottom | sneak
  let tl = null;            // the running timeline
  let scale = 1;            // px per rig unit, measured at the start of each visit
  let px = 0, py = 0, pointerIn = false, anchorX = 0, anchorY = 0;
  let lastActive = performance.now(), waitMs = IDLE_FIRST, visits = 0, nextBlink = 0, bubbleOn = false;
  let bw = 0, bh = 0, lastTail = ''; // bubble size, measured once per line (not every frame)

  // ---------- Drawing ----------
  function render() {
    const f = (n) => n.toFixed(2);
    pk.style.transform = `translate3d(${f(S.x)}px,${f(S.y)}px,0) translate(-50%,-100%) rotate(${f(S.rot)}deg)`;
    flip.style.transform = `scale(${f(S.dir * S.sx)},${f(S.sy)})`;

    // Legs: scrambling adds a fast opposite swing; a planted leg stretches to keep its foot on the ground.
    const scr = S.scrAmp * Math.sin(S.scrPh);
    for (const k of ['a', 'b']) {
      const [hx, hy] = HIPS[k];
      const reach = LEG_LEN - S.bob * (1 - S.air) - S[`lift${k}`];
      const ly = clamp(reach / LEG_LEN, 0.45, 1.6);
      const ang = S[`leg${k}`] + (k === 'a' ? scr : -scr);
      put(P[`leg-${k}`], 'transform', `translate(${f(hx + S.legsDX)} ${f(hy + S.bob)}) rotate(${f(ang)}) scale(1 ${f(ly)})`);
    }
    put(P.wheel, 'transform', `translate(${f(S.legsDX)} 136) rotate(${f(S.scrPh * 40)})`);
    put(P.wheel, 'opacity', f(S.wheel));
    const gap = S.legsDX - S.bodyTX; // while the legs are ahead, the shadow smears between body and legs
    put(P.shadow, 'transform', `translate(${f(S.bodyTX + gap / 2)} 0) translate(0 ${GROUND}) scale(${f((1 + gap / 100) / (1 - S.bob / 60))} 1) translate(0 ${-GROUND})`);

    put(P.body, 'transform', `translate(${f(S.bodyTX)} ${f(S.bob)}) rotate(${f(S.lean)} 0 ${BODY_FOOT}) translate(0 ${BODY_FOOT}) scale(${f(S.qx)} ${f(S.qy)}) translate(0 ${-BODY_FOOT})`);
    put(P.stretch, 'transform', `translate(${BODY_BACK[0]} ${BODY_BACK[1]}) scale(${f(S.rsx)} ${f(S.rsy)}) translate(${-BODY_BACK[0]} ${-BODY_BACK[1]})`);
    put(P.face, 'transform', `translate(${f(-S.faceLag)} ${f(S.faceY)}) translate(0 ${FACE_Y}) scale(${f(S.eyeS)}) translate(0 ${-FACE_Y})`);
    put(P.eyes, 'transform', `translate(0 ${FACE_Y}) scale(1 ${f(1 - 0.9 * S.blink)}) translate(0 ${-FACE_Y})`);
    put(P.pupils, 'transform', `translate(${f(S.px)} ${f(S.py)}) translate(0 ${FACE_Y}) scale(${f(1 - 0.35 * S.shock)}) translate(0 ${-FACE_Y})`);
    put(P.smile, 'opacity', f(1 - S.shock));
    put(P.gasp, 'opacity', f(S.shock));
    // the front arm rides the body's front edge when the body is stretched for the run
    const sfx = SHOULDER.f[0] + (S.rsx - 1) * (SHOULDER.f[0] - BODY_BACK[0]), sfy = BODY_BACK[1] + (SHOULDER.f[1] - BODY_BACK[1]) * S.rsy;
    put(P['arm-f'], 'transform', `translate(${f(sfx)} ${f(sfy)}) rotate(${f(S.armF)}) scale(${f(S.armExt)} 1)`);
    put(P['arm-b'], 'transform', `translate(${SHOULDER.b[0]} ${SHOULDER.b[1]}) rotate(${f(S.armB)})`);
    if (bubbleOn) placeBubble();
  }

  /** Viewport position of a rig point (rig units), following flip, squash and lean of the whole character. */
  function toScreen(rx, ry) {
    const lx = S.dir * rx * S.sx * scale, ly = (ry - GROUND) * S.sy * scale, r = rad(S.rot);
    return [S.x + lx * Math.cos(r) - ly * Math.sin(r), S.y + lx * Math.sin(r) + ly * Math.cos(r)];
  }

  // Eyes follow the cursor (while S.track is on) and blink now and then.
  S.track = false;
  function frame(time) {
    if (S.track && pointerIn) {
      const [ex, ey] = toScreen(S.bodyTX, FACE_Y + S.bob);
      const r = rad(S.rot), vx = px - ex, vy = py - ey;
      const ux = S.dir * (vx * Math.cos(r) + vy * Math.sin(r)), uy = -vx * Math.sin(r) + vy * Math.cos(r);
      const m = Math.hypot(ux, uy) || 1, k = (Math.min(1, m / 90) * 6.5) / m;
      S.px += (ux * k - S.px) * 0.2; S.py += (uy * k - S.py) * 0.2;
    }
    if (state === 'visit' && time > nextBlink) {
      nextBlink = time + rand(2, 4.2);
      gsap.to(S, { blink: 1, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.inOut' });
    }
    render();
  }

  // ---------- Speech bubble ----------
  function placeBubble() {
    // Anchor just above the head; clamp the bubble inside the viewport and slide its tail to match.
    const [ax, ay] = toScreen(S.bodyTX, S.bob - 6);
    const W = vw();
    const left = clamp(ax - bw / 2, 10, W - bw - 10);
    const top = clamp(ay - bh - 14, 10, innerHeight - bh - 10);
    bubble.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0)`;
    const tail = `${clamp(ax - left, 18, bw - 18).toFixed(0)}px`;
    if (tail !== lastTail) { bubbleIn.style.setProperty('--tail', tail); lastTail = tail; }
  }
  function say(text) {
    bubbleIn.textContent = text;
    bubbleOn = true;
    bubble.classList.add('is-on');
    bw = bubble.offsetWidth; bh = bubble.offsetHeight;
    placeBubble();
    gsap.fromTo(bubbleIn, { scale: 0.3, opacity: 0, rotation: rand(-6, 6) }, { scale: 1, opacity: 1, rotation: 0, duration: 0.42, ease: 'back.out(2.6)', overwrite: true });
  }
  function unsay(fast) {
    if (!bubbleOn) return;
    gsap.to(bubbleIn, { scale: 0.7, opacity: 0, duration: fast ? 0.12 : 0.22, ease: 'power2.in', overwrite: true,
      onComplete: () => { bubbleOn = false; bubble.classList.remove('is-on'); } });
  }

  // ---------- Little effects in a full-screen layer ----------
  function pop(text, x, y, cls, dx = 0) {
    const el = document.createElement('span');
    el.className = `pk-pop ${cls}`;
    el.textContent = text;
    fx.append(el);
    gsap.set(el, { x, y, xPercent: -50, yPercent: -50 });
    gsap.timeline({ onComplete: () => el.remove() })
      .fromTo(el, { scale: 0.2, rotation: rand(-25, 25), opacity: 1 }, { scale: 1, rotation: rand(-12, 12), x: x + dx, y: y - 22, duration: 0.28, ease: 'back.out(3)' })
      .to(el, { opacity: 0, y: y - 40, duration: 0.35, ease: 'power1.in' }, '+=0.25');
  }
  function puffs(x, y, runDir) {
    // Dust kicked up behind the runner + three speed lines where it stood.
    for (let i = 0; i < 4; i++) {
      const el = document.createElement('span');
      el.className = 'pk-puff';
      fx.append(el);
      const size = rand(18, 34) * scale;
      gsap.set(el, { x: x - size / 2 + runDir * rand(-20, 10) * scale, y: y - size * 0.8, width: size, height: size, scale: 0.2 });
      gsap.to(el, { scale: 1, x: `-=${runDir * rand(25, 60) * scale}`, y: `-=${rand(4, 20) * scale}`, duration: 0.45, ease: 'power2.out' });
      gsap.to(el, { opacity: 0, duration: 0.3, delay: 0.3 + i * 0.05, onComplete: () => el.remove() });
    }
    [40, 70, 100].forEach((h, i) => {
      const el = document.createElement('span');
      el.className = 'pk-speed';
      fx.append(el);
      const w = rand(90, 150) * scale;
      // lines trail behind the runner: they grow backwards from its body, then shrink towards it
      gsap.set(el, { x: runDir > 0 ? x - w * 0.95 : x - w * 0.05, y: y - h * scale, width: w, transformOrigin: runDir > 0 ? '100% 50%' : '0% 50%', scaleX: 0 });
      gsap.timeline({ delay: i * 0.03, onComplete: () => el.remove() })
        .to(el, { scaleX: 1, duration: 0.16, ease: 'power2.out' })
        .to(el, { scaleX: 0, opacity: 0, duration: 0.45, ease: 'power1.in' }, '+=0.12');
    });
  }
  function releaseCursor() {
    const pupils = document.querySelector('.cursor__pupils');
    if (pupils) gsap.to(pupils, { x: 0, y: 0, duration: 0.4, ease: 'power2.out' });
  }
  function nudgeCursor(dir) {
    // The custom cursor wobbles when poked and glances at the blob.
    const blob = document.querySelector('.cursor__blob');
    if (blob) gsap.fromTo(blob, { x: 0, rotation: 0 }, { x: dir * 7, rotation: dir * 16, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.out', overwrite: true });
    const pupils = document.querySelector('.cursor__pupils');
    if (pupils) gsap.to(pupils, { x: -dir * 18, y: 8, duration: 0.18, ease: 'power2.out' });
  }

  // ---------- Visits ----------
  function begin(m, pose) {
    Object.assign(S, NEUTRAL, pose);
    S.track = false;
    mode = m;
    pk.classList.toggle('pk--side', m === 'side'); // leaning round the edge: no legs or shadow mid-air
    state = 'visit';
    anchorX = px; anchorY = py;
    nextBlink = gsap.ticker.time + rand(1, 2);
    render();
    pk.classList.add('is-on');
    gsap.ticker.add(frame);
  }

  function finish(fled) {
    tl?.kill(); tl = null;
    gsap.killTweensOf(S);
    gsap.ticker.remove(frame);
    pk.classList.remove('is-on');
    unsay(true);
    releaseCursor();
    state = 'off';
    const now = performance.now();
    if (fled) { lastActive = now; waitMs = IDLE_FIRST; }
    else waitMs = now - lastActive + rand(...IDLE_REPEAT);
  }

  /** Peek in from the left or right edge, leaning round it, wave, say something, slip back. */
  function visitSide() {
    const W = vw(), H = innerHeight;
    const dir = pointerIn ? (px < W / 2 ? 1 : -1) : (Math.random() < 0.5 ? 1 : -1);
    const y = clamp((pointerIn ? py : H * 0.55) + 70 * scale, 175 * scale, H - 30);
    const out = dir > 0 ? -150 * scale : W + 150 * scale;
    const inX = dir > 0 ? -8 * scale : W + 8 * scale;    // body about two-thirds in view
    begin('side', { dir, x: out, y, rot: dir * 28 });
    tl = gsap.timeline({ onComplete: () => finish(false) })
      .to(S, { x: inX, duration: 0.75, ease: 'back.out(1.6)' })
      .to(S, { qy: 0.92, qx: 1.06, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '-=0.25')
      .call(() => { S.track = true; })
      .to(S, { armF: -50, armExt: 1.5, duration: 0.22, ease: 'back.out(2)' })    // hand up, clear of the body…
      .to(S, { armF: -20, duration: 0.17, yoyo: true, repeat: 4, ease: 'sine.inOut' }) // …and a little wave
      .to(S, { armF: 65, armExt: 1, duration: 0.3, ease: 'power2.inOut' })
      .call(() => say(pick.peek()), null, '-=1.1')
      .to({}, { duration: 2.6 })
      .call(() => unsay())
      .to(S, { x: out, duration: 0.5, ease: 'power2.in' }, '+=0.15');
  }

  /** Rise up from the bottom edge so only the top of the head and the eyes show. */
  function visitBottom() {
    const W = vw(), H = innerHeight;
    let x = pointerIn ? clamp(px + (px < W / 2 ? 1 : -1) * rand(140, 260), 90, W - 90) : rand(0.2, 0.8) * W;
    // Keep clear of the hero walker parade (it has its own big blob) when it is in view at the bottom.
    const wr = document.querySelector('.hero__walkers')?.getBoundingClientRect();
    if (wr && wr.top < H && wr.bottom > H - 120 * scale) {
      const pad = EXTENT * scale, l = wr.left - pad, r = wr.right + pad;
      if (x > l && x < r) {
        const opts = [l >= 90 && l, r <= W - 90 && r].filter(Boolean);
        if (!opts.length) return visitSide();
        x = opts.sort((a, b) => Math.abs(a - px) - Math.abs(b - px))[0];
      }
    }
    const dir = pointerIn ? (px >= x ? 1 : -1) : 1;
    const out = H + 170 * scale, inY = H + 66 * scale;
    begin('bottom', { dir, x, y: out });
    tl = gsap.timeline({ onComplete: () => finish(false) })
      .to(S, { y: inY, duration: 0.7, ease: 'back.out(1.5)' })
      .call(() => { S.track = true; })
      .to(S, { armF: -50, armExt: 1.5, duration: 0.25, ease: 'back.out(2)' }, '+=0.2')
      .to(S, { armF: -20, duration: 0.17, yoyo: true, repeat: 3, ease: 'sine.inOut' })
      .call(() => say(pick.peek()), null, '-=0.6')
      .to(S, { armF: 65, armExt: 1, duration: 0.3, ease: 'power2.inOut' })
      .to({}, { duration: 2.6 })
      .call(() => unsay())
      .to(S, { y: out, duration: 0.45, ease: 'power2.in' }, '+=0.15');
  }

  /** Where to stand so the front hand pokes the cursor; null if the cursor is too close to an edge. */
  function planSneak() {
    if (!pointerIn) return null;
    const W = vw(), H = innerHeight;
    const cur = document.querySelector('.cursor');
    const cursorR = cur ? 17 * (Number(gsap.getProperty(cur, 'scale')) || 1) : 2; // the blob cursor is 34 px
    const [hx, hy] = handAt(TAP_ANGLE, TAP_EXT);
    const y = py + (GROUND - hy) * scale;
    if (y > H - 6 || y - 160 * scale < 4) return null;
    for (const dir of px < W / 2 ? [1, -1] : [-1, 1]) {
      const x = px - dir * (cursorR + hx * scale); // hand centre on the cursor's rim: the poke squishes into it
      if (x - EXTENT * scale < 4 || x + EXTENT * scale > W - 4) continue;
      return { dir, x, y, start: dir > 0 ? -EXTENT * scale : W + EXTENT * scale };
    }
    return null;
  }

  /** Tiptoe pose at walk progress w (0 … steps): creep, freeze, creep – smoothstep makes each step stop dead. */
  function poseSneak(p, w) {
    const n = Math.min(Math.floor(w), p.steps - 1), f = w - n, e = smooth(clamp(f, 0, 1)), L = Math.sin(Math.PI * clamp(f, 0, 1));
    S.x = p.from + ((p.to - p.from) * (n + e)) / p.steps;
    const swingA = n % 2 === 0;
    const plant = lerp(-16, 16, e), swing = lerp(16, -16, e);
    S.lega = swingA ? swing : plant; S.legb = swingA ? plant : swing;
    S.lifta = swingA ? 22 * L : 0; S.liftb = swingA ? 0 : 22 * L;
    // rubbery tiptoe: stretches tall mid-step, squashes a touch as the foot plants
    const plantSquash = f > 0.85 ? Math.sin(Math.PI * (f - 0.85) / 0.15) : 0;
    S.bob = -10 * L; S.qy = 1 + 0.12 * L - 0.06 * plantSquash; S.qx = 1 - 0.08 * L + 0.05 * plantSquash; S.lean = 9 + 4 * L;
    S.armF = -10 + 8 * L; S.armB = 50 - 10 * L;   // "sneaky hands" held up
    S.px = n % 6 === 4 ? -5 : 4; S.py = 1;          // every few steps, a shifty glance back over its shoulder
  }
  function walk(from, to, maxTime = 5) {
    const dist = Math.abs(to - from);
    const steps = clamp(Math.ceil(dist / (60 * scale)), 3, 18);
    const stepDur = clamp(maxTime / steps, 0.22, 0.42);
    const p = { from, to, steps }, w = { v: 0 };
    return gsap.to(w, { v: steps, duration: steps * stepDur, ease: 'none', onUpdate: () => poseSneak(p, w.v) });
  }

  /** Tiptoe up to the cursor, poke it twice, say something, then tiptoe away. */
  function visitSneak(plan) {
    begin('sneak', { dir: plan.dir, x: plan.start, y: plan.y });
    const poke = (t) => t
      .to(S, { armF: TAP_ANGLE, armExt: TAP_EXT, duration: 0.08, ease: 'power3.out' })
      .call(() => {
        const [hx, hy] = toScreen(...handAt(TAP_ANGLE, TAP_EXT));
        pop('tap!', hx + S.dir * 10, hy - 18, 'pk-pop--tap', S.dir * 12);
        nudgeCursor(S.dir);
      })
      .to(S, { armF: TAP_ANGLE - 9, armExt: 0.96, qx: 0.97, duration: 0.14, ease: 'power2.out' });
    tl = gsap.timeline({ onComplete: () => finish(false) });
    tl.add(walk(plan.start, plan.x))
      .to(S, { bob: 0, qx: 1, qy: 1, lean: 0, lega: 0, legb: 0, lifta: 0, liftb: 0, armB: -65, px: 6, py: -3, duration: 0.28, ease: 'power2.out' })
      .to(S, { armF: -75, armExt: 0.9, lean: -4, duration: 0.18, ease: 'power2.out' }, '+=0.15'); // wind up
    poke(tl);
    poke(tl.to({}, { duration: 0.12 }));
    tl.to(S, { armF: 65, armExt: 1, lean: 0, qx: 1, duration: 0.35, ease: 'power2.inOut' }, '+=0.2')
      .call(() => { S.track = true; say(pick.tap()); }, null, '-=0.3')
      .to(S, { qy: 0.9, qx: 1.08, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '<') // happy little bounce
      .to({}, { duration: 2.8 })
      .call(() => say(pick.leave()))
      .to(S, { qx: 1.1, qy: 0.88, armF: -30, armB: 30, duration: 0.18, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '+=0.5') // shrug
      .call(() => { unsay(); releaseCursor(); S.track = false; S.dir = -S.dir; }, null, '+=0.5') // turn round…
      .to(S, { armF: -10, armB: 50, lega: 16, legb: -16, lean: 9, qx: 1, qy: 1, duration: 0.15, ease: 'power2.out' }) // into the tiptoe pose
      .add(walk(plan.x, plan.start, 3));                                        // …and creep off the way it came, a bit quicker
  }

  // ---------- The getaway ----------
  function flee() {
    if (state !== 'visit') return;
    state = 'flee';
    tl?.kill();
    gsap.killTweensOf(S);
    S.track = false; S.blink = 0;
    const [bx, by] = toScreen(S.bodyTX, FACE_Y + S.bob);
    if (bx > 0 && bx < vw() && by > 0 && by < innerHeight) { // no orphan "EEP!" if it is already off screen
      const [hx, hy] = toScreen(S.bodyTX - 78, S.bob + 30);   // "!" pops behind the head, clear of the bubble
      if (!isLowPower()) pop('!', hx, hy, 'pk-pop--alert', -S.dir * 10);
      say(pick.flee());
    }
    if (mode === 'side') fleeSide();
    else if (mode === 'bottom') fleeBottom();
    else fleeRun();
  }

  // Peeking from an edge: eyes pop, then it gets sucked back round the corner (face trails a beat).
  function fleeSide() {
    const out = S.dir > 0 ? -150 * scale : vw() + 150 * scale;
    tl = gsap.timeline({ onComplete: () => finish(true) })
      .to(S, { eyeS: 1.35, shock: 1, qx: 0.9, qy: 1.12, armF: -120, duration: 0.12, ease: 'power2.out' })
      .to(S, { x: out, sx: 0.55, sy: 1.15, faceLag: -26, duration: 0.26, ease: 'power3.in' }, '+=0.12');
  }

  // Peeking from below: a startled hop, then yanked down, stretching tall while the face hangs on.
  function fleeBottom() {
    tl = gsap.timeline({ onComplete: () => finish(true) })
      .to(S, { eyeS: 1.35, shock: 1, bob: -12, armF: -120, duration: 0.12, ease: 'power2.out' })
      .to(S, { y: innerHeight + 220 * scale, sy: 1.45, sx: 0.8, faceY: -24, duration: 0.3, ease: 'power3.in' }, '+=0.1');
  }

  // The full Tom-and-Jerry exit.
  function fleeRun() {
    const runDir = pointerIn ? (px < S.x ? 1 : -1) : -S.dir;
    const target = runDir > 0 ? vw() + 60 * scale : -60 * scale;
    const t = (tl = gsap.timeline({ onComplete: () => finish(true) }));
    // 1 · startle: hop straight up, eyes go huge, mouth pops open, arms fly up (0 – 0.16 s)
    t.to(S, { bob: -26, qx: 0.84, qy: 1.2, eyeS: 1.3, shock: 1, armF: -120, armB: 120, air: 1, lean: 0,
      lega: 12, legb: -12, lifta: 0, liftb: 0, duration: 0.16, ease: 'power2.out' })
    // 2 · at the top: spin round to face away from the cursor; legs start scrambling in mid-air,
    //     body still hanging there, leaning back (0.16 – 0.44 s)
      .call(() => { S.dir = runDir; S.px = 5; S.py = 0; }, null, 0.16)
      .to(S, { bob: -14, qx: 1.08, qy: 0.94, lean: -12, armF: -30, armB: -10, scrAmp: 55, wheel: 1, duration: 0.14, ease: 'power2.out' }, 0.16)
      .to(S, { scrPh: 50, duration: 0.74, ease: 'none' }, 0.16)   // legs keep spinning to the very end (0.16 – 0.9 s)
      .addLabel('go', 0.44)
    // 3 · the legs shoot off first; the body stretches after them from its back edge, thin as rubber (0.11 s)
      .call(() => { if (!isLowPower()) { const [gx, gy] = toScreen(0, GROUND); puffs(gx, gy, runDir); } }, null, 'go')
      .to(S, { legsDX: RUN_REACH, rsx: (119 + RUN_REACH) / 119, rsy: 0.5, bob: -4, lean: 7, scrAmp: 32, armF: -10, armExt: 1.3, duration: 0.11, ease: 'power3.in' }, 'go')
    // 4 · the body snaps along after the legs… but the face stays put for a beat (0.1 s)
      .to(S, { bodyTX: RUN_REACH, faceLag: RUN_REACH, rsx: 1, rsy: 1, duration: 0.1, ease: 'power3.in' }, 'go+=0.12')
    // 5 · …then the eyes realise and zip after it
      .to(S, { faceLag: 0, eyeS: 1, duration: 0.1, ease: 'back.in(2)' }, 'go+=0.22')
    // 6 · and it's gone, stretched long by the speed
      .to(S, { x: target, sx: 1.8, sy: 0.65, wheel: 0.6, scrAmp: 40, duration: 0.2, ease: 'power1.in' }, 'go+=0.28'); // ends at 0.92 s
  }

  // ---------- Deciding when ----------
  function canVisit() {
    if (document.hidden || innerWidth < MIN_WIDTH) return false;
    if (!pointerIn || !document.hasFocus()) return false;    // only while someone is actually looking at the page
    if (root.classList.contains('is-loading') || root.classList.contains('menu-open')) return false;
    const lb = document.querySelector('[data-lightbox]');
    if (lb && !lb.hidden) return false;
    if (document.activeElement?.matches?.('input, textarea, select, [contenteditable]')) return false;
    return true;
  }

  function visit(force) {
    scale = pk.offsetWidth / 200;
    let m = force || ORDER[visits % ORDER.length];
    visits++;
    if (m === 'sneak') {
      const plan = planSneak();
      if (plan) return visitSneak(plan);
      m = pointerIn && py > innerHeight * 0.6 ? 'bottom' : 'side';
    }
    return m === 'bottom' ? visitBottom() : visitSide();
  }

  function activity() {
    lastActive = performance.now();
    waitMs = IDLE_FIRST;
    if (state === 'visit') flee();
  }

  window.addEventListener('pointermove', (e) => {
    px = e.clientX; py = e.clientY; pointerIn = true;
    if (state === 'visit') { if (Math.hypot(px - anchorX, py - anchorY) > MOVE_TOLERANCE) activity(); }
    else if (state === 'off') { lastActive = performance.now(); waitMs = IDLE_FIRST; }
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { pointerIn = false; });
  ['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach((t) => window.addEventListener(t, activity, { passive: true }));
  window.addEventListener('scroll', () => { if (state !== 'flee') activity(); }, { passive: true });
  window.addEventListener('resize', () => { if (state !== 'off') finish(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state !== 'off') finish(true); lastActive = performance.now(); });

  setInterval(() => {
    if (state === 'off' && performance.now() - lastActive >= waitMs && canVisit()) visit();
  }, 500);

  api = { visit: (m) => { if (state === 'off' && canVisit()) visit(m); }, flee: () => flee(), get state() { return state; } };
}

/** For manual testing in the console: `(await import('/js/peekaboo.js')).peekaboo?.visit('sneak')`. */
export const peekaboo = { visit: (m) => api?.visit(m), flee: () => api?.flee(), get state() { return api?.state ?? 'off'; } };
