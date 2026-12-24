// voices.js – testimonials: a compact row of cards on a purple panel that slides on its own.
// Visitors can also swipe / drag / scroll it sideways, or use the arrow buttons and arrow keys.
// Autoplay pauses while the visitor hovers, focuses or touches it, when it is off screen, and with
// prefers-reduced-motion (then it is a plain swipeable row).
// The section is hidden (data-live="false") until there is at least one real quote:
// js/config.js TESTIMONIALS, or reviews approved in the admin (loaded by site-data.js).
// Design preview only: open the page with ?preview=testimonials to see clearly-labelled placeholder cards.

import { TESTIMONIALS } from './config.js';

const AUTOPLAY_MS = 5000;   // time each card stays before the row moves on
const RESUME_MS = 8000;     // after the visitor touches the row, wait this long before sliding again

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PREVIEW = [
  { quote: 'PLACEHOLDER – not a real testimonial. A real guest quote will appear here.', name: 'Name TODO', event: 'Event TODO', preview: true },
  { quote: 'PLACEHOLDER – not a real testimonial. Layout preview only.', name: 'Name TODO', event: 'Event TODO', preview: true },
  { quote: 'PLACEHOLDER – not a real testimonial. Add real quotes in js/config.js.', name: 'Name TODO', event: 'Event TODO', preview: true },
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
  const originals = [...track.children];
  const looping = originals.length > 1;

  // "Read more" only on quotes that are cut off by the line clamp (one listener for real cards and copies).
  const markLong = () => track.querySelectorAll('.quote').forEach((c) => {
    if (c.classList.contains('is-open')) return;
    const p = c.querySelector('blockquote p');
    c.querySelector('.quote__more').hidden = p.scrollHeight <= p.clientHeight + 2;
  });
  track.addEventListener('click', (e) => {
    const more = e.target.closest('.quote__more');
    if (!more) return;
    const open = more.closest('.quote').classList.toggle('is-open');
    more.setAttribute('aria-expanded', open);
    more.textContent = open ? 'Show less' : 'Read more';
    hold();
  });

  // Endless row: with 2+ quotes the set is repeated (copies are hidden from screen readers and skipped by
  // the Tab key), so the row always has room to slide. When the view passes the end of the first set it
  // jumps back by exactly one set width; the cards there look identical, so the jump is invisible.
  let setW = 0;
  function build() {
    track.querySelectorAll('[data-copy]').forEach((c) => c.remove());
    track.classList.toggle('is-static', !looping);
    controls.hidden = !looping;
    if (looping) {
      const copy = () => originals.forEach((c) => {
        const k = c.cloneNode(true);
        k.dataset.copy = '';
        k.setAttribute('aria-hidden', 'true');
        k.querySelector('.quote__more').tabIndex = -1; // still clickable, but out of the tab order
        track.append(k);
      });
      copy();
      setW = track.children[originals.length].offsetLeft - originals[0].offsetLeft;
      for (let i = 0; i < 12 && track.scrollWidth < setW + track.clientWidth * 2; i++) copy();
    }
    markLong();
  }
  const normalise = () => {
    if (!looping || !setW) return;
    if (track.scrollLeft >= setW) track.scrollLeft -= setW;
  };
  let settle;
  track.addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(normalise, 160); }, { passive: true });

  /* ---------- moving ---------- */
  const behavior = reducedMotion ? 'auto' : 'smooth';
  const left = (c) => c.offsetLeft - originals[0].offsetLeft;
  function go(dir) {
    if (!looping) return;
    if (dir < 0 && track.scrollLeft < 8) track.scrollLeft += setW; // step back from the very first card: use the copy
    const x = track.scrollLeft;
    const all = [...track.children];
    const next = dir > 0 ? all.find((c) => left(c) > x + 8) : all.reverse().find((c) => left(c) < x - 8);
    if (next) track.scrollTo({ left: left(next), behavior });
  }
  root.querySelector('[data-voices-next]').addEventListener('click', () => { go(1); hold(); });
  root.querySelector('[data-voices-prev]').addEventListener('click', () => { go(-1); hold(); });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); hold(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); hold(); }
  });

  /* ---------- autoplay ---------- */
  let inView = false, hovering = false, focused = false, heldUntil = 0;
  function hold() { heldUntil = Date.now() + RESUME_MS; }
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) track.addEventListener(ev, hold, { passive: true });
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hovering = true; });
  root.addEventListener('pointerleave', () => { hovering = false; });
  root.addEventListener('focusin', () => { focused = true; });
  root.addEventListener('focusout', () => { focused = false; });
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; }, { threshold: 0.4 }).observe(track);

  if (!reducedMotion) {
    setInterval(() => {
      if (!looping || !inView || hovering || focused || document.hidden || Date.now() < heldUntil) return;
      go(1);
    }, AUTOPLAY_MS);
  }

  build();
  let lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; build(); } }); // phones fire resize on scroll
  document.fonts?.ready.then(build);
}
