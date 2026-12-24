// voices.js – testimonials: a stack of cards on a purple panel that shuffle (buttons or swipe).
// The section is hidden (data-live="false") until js/config.js TESTIMONIALS has real quotes.
// Design preview only: open the page with ?preview=testimonials to see clearly-labelled placeholder cards.

import { TESTIMONIALS } from './config.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PREVIEW = [
  { quote: 'PLACEHOLDER – not a real testimonial. A real guest quote will appear here.', name: 'Name TODO', event: 'Event TODO', preview: true },
  { quote: 'PLACEHOLDER – not a real testimonial. Layout preview only.', name: 'Name TODO', event: 'Event TODO', preview: true },
  { quote: 'PLACEHOLDER – not a real testimonial. Add real quotes in js/config.js.', name: 'Name TODO', event: 'Event TODO', preview: true },
];

export function initVoices({ gsap, reducedMotion }) {
  const root = document.querySelector('[data-voices]');
  if (!root) return;
  const preview = new URLSearchParams(location.search).get('preview') === 'testimonials';
  const data = TESTIMONIALS.length ? TESTIMONIALS : preview ? PREVIEW : [];
  root.dataset.live = data.length ? 'true' : 'false';
  if (!data.length) return;

  const stack = root.querySelector('[data-voices-stack]');
  const count = root.querySelector('[data-voices-count]');
  stack.innerHTML = data.map((d) => `
    <figure class="quote${d.preview ? ' quote--ph' : ''}">
      <blockquote><p>${esc(d.quote)}</p></blockquote>
      <figcaption><b>${esc(d.name)}</b><span>${esc(d.event)}</span>${d.verified ? '<small class="quote__ok">Verified client review</small>' : ''}</figcaption>
    </figure>`).join('');
  let cards = [...stack.children];
  root.querySelector('.voices__controls').hidden = cards.length < 2;

  const place = (animate = true) => {
    cards.forEach((c, i) => {
      const vis = i < 3;
      const to = { x: 0, y: i * 16, rotation: i ? (i % 2 ? 1 : -1) * (1.5 + i) : -0.6, scale: 1 - i * 0.045, opacity: vis ? 1 : 0, zIndex: 10 - i };
      c.toggleAttribute('inert', i !== 0);
      c.setAttribute('aria-hidden', i !== 0);
      if (animate && !reducedMotion) gsap.to(c, { ...to, duration: 0.6, ease: 'back.out(1.5)', overwrite: true });
      else gsap.set(c, to);
    });
  };
  let top = 0;
  const label = () => { count.textContent = `${top + 1} / ${cards.length}`; };

  function next() {
    const c = cards.shift();
    cards.push(c); top = (top + 1) % cards.length; label();
    if (reducedMotion) { place(false); return; }
    gsap.timeline()
      .to(c, { x: 260, rotation: 14, opacity: 0, duration: 0.35, ease: 'power2.in' })
      .add(() => place(true), '-=0.05');
  }
  function prev() {
    const c = cards.pop();
    cards.unshift(c); top = (top - 1 + cards.length) % cards.length; label();
    if (reducedMotion) { place(false); return; }
    gsap.set(c, { x: -260, opacity: 0, rotation: -14 });
    place(true);
  }
  root.querySelector('[data-voices-next]').addEventListener('click', next);
  root.querySelector('[data-voices-prev]').addEventListener('click', prev);
  root.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') prev(); });

  // swipe the top card
  let sx = null;
  stack.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  window.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 60) (dx < 0 ? next : prev)();
  });

  place(false); label();
  // equal-height stack: tallest card sets the height
  const size = () => { stack.style.minHeight = `${Math.max(...cards.map((c) => c.offsetHeight)) + 48}px`; };
  size(); addEventListener('resize', size);
}
