// voices.js – testimonials: the real cards drift slowly from right to left across the full page width,
// like a conveyor belt. They travel together, side by side; each card slides out past the left edge of
// the screen and comes back in from the right, so there are NO copies: two approved reviews means
// exactly two cards going round.
// Visitors can drag / swipe / scroll it sideways, or use the arrow buttons and arrow keys.
// The drift never stops on its own: it slows down while the mouse is over a card (time to read),
// and pauses only while the visitor drags it, uses the keyboard on it, when it is off screen, and with
// prefers-reduced-motion (then it only moves when the visitor moves it).
// The section is hidden (data-live="false") until there is at least one real quote:
// js/config.js TESTIMONIALS, or reviews approved in the admin (loaded by site-data.js).
// Design preview only: open the page with ?preview=testimonials to see clearly-labelled placeholder cards.

import { TESTIMONIALS } from './config.js';

const SPEED = 32;          // drift, px per second: slow enough to read a card as it passes
const HOVER_SPEED = 10;    // still moving, slower, while the mouse rests on a card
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
     Every card sits on a loop of length L, one card width (step) apart, so the cards stay together.
     offset grows over time; card i is drawn at (i * step - offset) wrapped into [-step, L - step), so
     it slides off the left edge and re-enters from the right. L is at least the track (page) width
     plus one card, so a card is always fully off screen before it jumps round. */
  let step = 0, L = 0, offset = 0, inset = 0;
  // tallest card + room for its top offset and drop shadow (the track has border-box sizing)
  const tallest = () => Math.max(...cards.map((c) => c.offsetHeight)) + 24;
  function measure() {
    const gap = parseFloat(getComputedStyle(track).columnGap) || 16;
    const w = cards[0].offsetWidth;
    step = w + gap;
    const first = !L;
    L = Math.max(n * step, track.clientWidth + step);
    // where the page content starts (the heading's left edge): cards line up there when they stop
    inset = Math.max(0, root.querySelector('.voices__head').getBoundingClientRect().left - track.getBoundingClientRect().left);
    if (first) offset = -step - inset; // start with the first card under the heading
    track.style.height = `${tallest()}px`;
    markLong();
    paint();
  }
  const xOf = (i) => mod(i * step - offset, L) - step;
  function paint() {
    cards.forEach((c, i) => {
      const x = xOf(i);
      c.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    });
  }

  /* ---------- moving it by hand ---------- */
  let glide = null; // { from, to, t0 }
  // bring the next card (dir 1) or the previous one (dir -1) to the content edge
  function stepBy(dir) {
    const d = cards.map((_, i) => xOf(i) - inset);
    const move = dir > 0
      ? Math.min(...d.filter((x) => x > 8).concat(L))
      : Math.max(...d.map((x) => (x < -8 ? x : x - L)));
    const to = offset + move;
    if (reducedMotion) { offset = to; paint(); return; }
    glide = { from: offset, to, t0: performance.now() };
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
    const x = xOf(cards.indexOf(c));
    if (x >= 0 && x + step <= track.clientWidth + 1) return;
    glide = { from: offset, to: offset + x - inset, t0: performance.now() };
  });

  /* ---------- drift ---------- */
  let inView = false, hovering = false, focused = false, heldUntil = 0;
  function hold() { heldUntil = performance.now() + RESUME_MS; }
  track.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') hovering = Boolean(e.target.closest('.quote')); });
  track.addEventListener('pointerleave', () => { hovering = false; });
  // keyboard users: hold still while they are reading or pressing Tab inside the row
  track.addEventListener('focusin', (e) => { focused = e.target.matches(':focus-visible'); }); // a mouse click does not count
  track.addEventListener('focusout', () => { focused = false; });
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
      } else if (!reducedMotion && !down && !focused && now > heldUntil) {
        offset += (hovering ? HOVER_SPEED : SPEED) * dt; paint();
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
