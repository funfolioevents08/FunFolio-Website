// voices.js – testimonials: the real cards drift slowly from right to left on a purple panel, like a
// conveyor belt. Each card leaves on the left and comes back in on the right, so there are NO copies:
// two approved reviews means exactly two cards going round, spread evenly along the belt.
// Visitors can drag / swipe / scroll it sideways, or use the arrow buttons and arrow keys.
// The drift pauses while the visitor hovers, focuses or touches it, when it is off screen, and with
// prefers-reduced-motion (then it only moves when the visitor moves it).
// The section is hidden (data-live="false") until there is at least one real quote:
// js/config.js TESTIMONIALS, or reviews approved in the admin (loaded by site-data.js).
// Design preview only: open the page with ?preview=testimonials to see clearly-labelled placeholder cards.

import { TESTIMONIALS } from './config.js';

const SPEED = 32;          // drift, px per second: slow enough to read a card as it passes
const RESUME_MS = 2500;    // after the visitor drags or clicks, wait this long before drifting again
const STEP_MS = 650;       // arrow button / arrow key glide

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mod = (a, n) => ((a % n) + n) % n;
const ease = (t) => 1 - (1 - t) ** 3;
const PREVIEW = [
  { quote: 'PLACEHOLDER – not a real testimonial. A real guest quote will appear here.', name: 'Name TODO', event: 'Event TODO', preview: true },
  { quote: 'PLACEHOLDER – not a real testimonial. Layout preview only.', name: 'Name TODO', event: 'Event TODO', preview: true },
];

export function initVoices({ reducedMotion }) {
  const root = document.querySelector('[data-voices]');
  if (!root) return;
  const preview = new URLSearchParams(location.search).get('preview') === 'testimonials';
  const data = TESTIMONIALS.length ? TESTIMONIALS : preview ? PREVIEW : [];
  root.dataset.live = data.length ? 'true' : 'false';
  if (!data.length) return;

  const track = root.querySelector('[data-voices-track]');
  const controls = root.querySelector('.voices__controls');
  track.innerHTML = data.map((d, i) => `
    <figure class="quote${d.preview ? ' quote--ph' : ''}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${data.length}">
      <blockquote><p>${esc(d.quote)}</p></blockquote>
      <button type="button" class="quote__more" hidden aria-expanded="false">Read more</button>
      <figcaption><b>${esc(d.name)}</b>${d.event ? `<span>${esc(d.event)}</span>` : ''}${d.verified ? '<small class="quote__ok">Verified client review</small>' : ''}</figcaption>
    </figure>`).join('');
  const cards = [...track.children];
  const n = cards.length;
  const belt = n > 1;
  track.classList.toggle('is-static', !belt);
  track.classList.toggle('is-belt', belt);
  controls.hidden = !belt;

  // "Read more" only on quotes that are cut off by the line clamp.
  const markLong = () => cards.forEach((c) => {
    if (c.classList.contains('is-open')) return;
    const p = c.querySelector('blockquote p');
    c.querySelector('.quote__more').hidden = p.scrollHeight <= p.clientHeight + 2;
  });
  let dragged = false;
  track.addEventListener('click', (e) => {
    const more = e.target.closest('.quote__more');
    if (!more || dragged) return;
    const open = more.closest('.quote').classList.toggle('is-open');
    more.setAttribute('aria-expanded', open);
    more.textContent = open ? 'Show less' : 'Read more';
    hold(); measure();
  });
  if (!belt) { markLong(); document.fonts?.ready.then(markLong); return; }

  /* ---------- the belt ----------
     Every card sits on a loop of length L. offset grows over time; card i is drawn at
     (i * spacing - offset) wrapped into [-step, L - step), so it slides off the left edge and
     re-enters from the right. L is at least the track width plus one card, so a card is always
     fully out of view before it jumps round. */
  let step = 0, L = 0, spacing = 0, offset = 0;
  // tallest card + room for its top offset and drop shadow (the track has border-box sizing)
  const tallest = () => Math.max(...cards.map((c) => c.offsetHeight)) + 24;
  function measure() {
    const gap = parseFloat(getComputedStyle(track).columnGap) || 16;
    const w = cards[0].offsetWidth;
    step = w + gap;
    const first = !L;
    L = Math.max(n * step, track.clientWidth + step);
    spacing = L / n;
    if (first) offset = -step; // start with the first card at the left edge
    track.style.height = `${tallest()}px`;
    markLong();
    paint();
  }
  function paint() {
    cards.forEach((c, i) => {
      const x = mod(i * spacing - offset, L) - step;
      c.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    });
  }

  /* ---------- moving it by hand ---------- */
  let glide = null; // { from, to, t0 }
  function stepBy(dir) {
    const from = offset;
    // land on the nearest card position in that direction
    const to = (Math.round((offset + step) / spacing) + dir) * spacing - step;
    if (reducedMotion) { offset = to; paint(); return; }
    glide = { from, to, t0: performance.now() };
  }
  root.querySelector('[data-voices-next]').addEventListener('click', () => { stepBy(1); hold(); });
  root.querySelector('[data-voices-prev]').addEventListener('click', () => { stepBy(-1); hold(); });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(1); hold(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); hold(); }
  });

  // drag / swipe (vertical page scroll still works: touch-action: pan-y in CSS)
  let down = null, fling = 0;
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = { x: e.clientX, off: offset, lastX: e.clientX, lastT: performance.now(), id: e.pointerId };
    dragged = false; glide = null; fling = 0; hold();
  });
  track.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x;
    if (!dragged && Math.abs(dx) > 6) { dragged = true; track.setPointerCapture(e.pointerId); track.classList.add('is-dragging'); }
    if (!dragged) return;
    const now = performance.now();
    fling = (down.lastX - e.clientX) / Math.max(1, now - down.lastT) * 1000; // px/s, belt direction
    down.lastX = e.clientX; down.lastT = now;
    offset = down.off - dx; paint(); hold();
  });
  const up = () => {
    if (!down) return;
    down = null; track.classList.remove('is-dragging');
    if (reducedMotion) fling = 0;
    setTimeout(() => { dragged = false; }, 0); // swallow the click that ends a drag
  };
  track.addEventListener('pointerup', up);
  track.addEventListener('pointercancel', up);

  // trackpad / shift+wheel sideways scrolling
  track.addEventListener('wheel', (e) => {
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!dx) return;
    e.preventDefault(); glide = null; fling = 0;
    offset += dx; paint(); hold();
  }, { passive: false });

  // keyboard users: a focused card glides to the left edge so it is fully visible
  track.addEventListener('focusin', (e) => {
    const c = e.target.closest('.quote'); if (!c) return;
    const i = cards.indexOf(c);
    const x = mod(i * spacing - offset, L) - step;
    if (x >= 0 && x + step <= track.clientWidth + 1) return;
    glide = { from: offset, to: offset + x, t0: performance.now() };
  });

  /* ---------- drift ---------- */
  let inView = false, hovering = false, focused = false, heldUntil = 0;
  function hold() { heldUntil = performance.now() + RESUME_MS; }
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hovering = true; });
  root.addEventListener('pointerleave', () => { hovering = false; });
  root.addEventListener('focusin', () => { focused = true; });
  root.addEventListener('focusout', () => { focused = false; });
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; }, { threshold: 0.2 }).observe(track);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); // cap: no jump after a background tab
    last = now;
    if (inView && !document.hidden) {
      if (glide) {
        const t = Math.min(1, (now - glide.t0) / STEP_MS);
        offset = glide.from + (glide.to - glide.from) * ease(t);
        if (t >= 1) glide = null;
        paint();
      } else if (!down && Math.abs(fling) > 20) {
        offset += fling * dt; fling *= 0.92; paint(); // let a swipe coast to a stop
      } else if (!reducedMotion && !down && !hovering && !focused && now > heldUntil) {
        offset += SPEED * dt; paint();
      }
    }
    requestAnimationFrame(frame);
  }

  measure();
  requestAnimationFrame(frame);
  let lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; measure(); } }); // phones fire resize on scroll
  document.fonts?.ready.then(measure);
  const ro = new ResizeObserver(() => { track.style.height = `${tallest()}px`; }); // "Read more" makes a card taller
  cards.forEach((c) => ro.observe(c));
}
