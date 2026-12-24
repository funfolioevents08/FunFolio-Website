// services.js – the six services sitting on the scroll line.
// Each pops in when the drawing tip reaches its loop: title + sticker first, speech bubble
// 0.15 s later, then the icon does a tiny wiggle. Scrolling back up reverses it.

import { initServicePhotos, addPrintsToTimeline } from './service-photos.js';
import { burstAtTip } from './delights.js';

export function initServices(app, line) {
  const { gsap, reducedMotion } = app;
  const rows = [...document.querySelectorAll('.service')];
  if (!rows.length) return;

  bindBookButtons();
  const prints = initServicePhotos(app);
  if (reducedMotion) return; // everything stays visible

  rows.forEach((row, i) => {
    const sticker = row.querySelector('[data-service-sticker]');
    const title = row.querySelector('[data-service-title]');
    const bubble = row.querySelector('[data-service-bubble]');
    const pop = { scale: 0.8, rotation: -4, opacity: 0, transformOrigin: '50% 60%' };

    const tl = gsap.timeline({ paused: true, defaults: { ease: 'back.out(1.8)' } })
      .fromTo([title, sticker], pop, { scale: 1, rotation: 0, opacity: 1, duration: 0.55, stagger: 0.05 }, 0)
      .fromTo(bubble, pop, { scale: 1, rotation: i % 2 ? 1.5 : -1.5, opacity: 1, duration: 0.55 }, 0.15) // 0.15 s after the title
      .to(sticker, { keyframes: [{ rotation: -7 }, { rotation: 6 }, { rotation: -3 }, { rotation: 0 }], duration: 0.5, ease: 'sine.inOut' }, 0.7);
    addPrintsToTimeline(tl, prints?.get(row));
    gsap.set([title, sticker, bubble], pop); // hidden until the tip arrives

    line.onReach(`service-${i + 1}`, () => { tl.timeScale(1).play(); burstAtTip(app); }, () => tl.timeScale(1.6).reverse());
  });
}

/** "Book this": remember the service and let the form (Phase 3) pre-select it. */
function bindBookButtons() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-book-service]');
    if (!btn) return;
    const service = btn.dataset.bookService;
    try { sessionStorage.setItem('ff-service', service); } catch (err) { /* ignore */ }
    window.dispatchEvent(new CustomEvent('ff:select-service', { detail: { service } }));
    // the href="#book" is handled by nav.js (smooth scroll)
  });
}
