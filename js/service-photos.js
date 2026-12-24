// service-photos.js – "pinned prints" beside each service title.
//
// Layers (each owns ONE kind of motion so they never fight):
//   figure.print        → GSAP pop-in (scale / rotation / opacity), driven by services.js when the line arrives
//   .print__par         → scroll parallax (ScrollTrigger scrub, translateY)
//   .print__float       → tiny continuous float (CSS keyframes)
//   .print__tilt        → 3D hover tilt toward the cursor (≈ 8°)
//   .print__frame       → the per-service frame (easel, notebook, paper, sticker, elegant)

import { GALLERY } from './gallery-data.js';
import { itemsFor, mediaHTML, esc } from './gallery-items.js';

const KIND = { caricature: 'easel', doodle: 'notebook', copperplate: 'paper', calligraphy: 'paper', glitter: 'sticker', painting: 'elegant' };
const LAYOUT = [{ rot: -4, par: 34 }, { rot: 5, par: -26 }];

const SPARK = '<svg class="spark" viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-9 2.4-2.4 9 0 2.4 2.4 0 9-2.4 2.4-9 0-2.4-2.4Z"/></svg>';
const DECOR = {
  easel: '<span class="print__clip" aria-hidden="true"></span>',
  notebook: '<span class="print__scribble" aria-hidden="true"><svg viewBox="0 0 60 40"><path d="M4 30c8-18 14 6 22-12s12 8 20-6 6 4 10-2"/></svg></span><span class="print__tape" aria-hidden="true"></span>',
  paper: '<span class="print__blot" aria-hidden="true"><svg viewBox="0 0 50 50"><path d="M25 5c8 0 9 7 15 9s9 8 3 14-2 12-10 12-9-5-15-6-11-8-6-15 4-14 13-14Z"/></svg></span><span class="print__tape" aria-hidden="true"></span>',
  sticker: `<span class="print__sparks" aria-hidden="true">${SPARK}${SPARK}${SPARK}</span>`,
  elegant: '<span class="print__heart" aria-hidden="true">♥</span><span class="print__tape print__tape--thin" aria-hidden="true"></span>',
};

export function initServicePhotos({ gsap, ScrollTrigger, reducedMotion }) {
  const map = new Map();
  document.querySelectorAll('.service[data-service]').forEach((row) => {
    const cat = GALLERY.find((c) => c.service === row.dataset.service);
    if (!cat) return;
    const real = cat.photos.length > 0;
    // real photos: 1–2 (never invent a second one); placeholders: 2 so the layout can be judged
    const items = itemsFor(cat).slice(0, real ? Math.min(2, cat.photos.length) : 2);
    const kind = KIND[cat.service] || 'paper';
    const box = document.createElement('div');
    box.className = `service__photos service__photos--${kind}`;
    box.innerHTML = items.map((it, i) => `
      <figure class="print print--${kind} print--${i ? 'b' : 'a'}" data-rot="${LAYOUT[i].rot}" ${it.isPlaceholder ? `role="img" aria-label="${esc(it.alt)}"` : ''}>
        <div class="print__par"><div class="print__float" style="--d:${(i * 1.7 + 0.4).toFixed(1)}s;--t:${5.2 + i * 1.4}s"><div class="print__tilt">
          <div class="print__frame">${DECOR[kind]}<div class="print__media" style="aspect-ratio:${i ? '1 / 1' : '4 / 5'}">${mediaHTML(it).replace('alt=""', `alt="${esc(it.alt)}"`)}</div></div>
        </div></div></div>
      </figure>`).join('');
    row.append(box);
    const prints = [...box.querySelectorAll('.print')];
    map.set(row, prints);

    if (reducedMotion) { prints.forEach((p) => { p.style.transform = `rotate(${p.dataset.rot}deg)`; }); return; }
    gsap.set(prints, { opacity: 0, scale: 0.6, rotation: (i) => LAYOUT[i].rot - 16, y: -70, transformOrigin: '50% 0%' });

    // scroll parallax: each print drifts at its own speed while its row crosses the screen
    // Phones: skip it. A drift tied to a stop-start finger looks jerky; the time-based drop-in stays.
    if (!matchMedia('(pointer: coarse)').matches) prints.forEach((p, i) => gsap.fromTo(p.querySelector('.print__par'), { y: -LAYOUT[i].par }, {
      y: LAYOUT[i].par, ease: 'none',
      // own layer only while the row is on screen, so the drift never repaints the print
      scrollTrigger: { trigger: row, start: 'top bottom', end: 'bottom top', scrub: 0.6, onToggle: (st) => { p.querySelector('.print__par').style.willChange = st.isActive ? 'transform' : 'auto'; } },
    }));

    // hover tilt toward the cursor (fine pointers only)
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) prints.forEach((p) => {
      const tilt = p.querySelector('.print__tilt');
      const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.4, ease: 'power3.out' });
      const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.4, ease: 'power3.out' });
      p.addEventListener('pointermove', (e) => {
        const r = p.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - 0.5) * 16);   // ±8°
        rx(-((e.clientY - r.top) / r.height - 0.5) * 16);
      });
      p.addEventListener('pointerleave', () => { rx(0); ry(0); });
    });
  });

  // pause the CSS float of prints that are off-screen
  if (!reducedMotion) {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: '100px' });
    map.forEach((prints) => prints.forEach((p) => io.observe(p)));
  }
  return map;
}

/** Pop-in tween for one row's prints. Added to the service timeline at +0.30 s (title 0, bubble 0.15). */
export function addPrintsToTimeline(tl, prints) {
  if (!prints?.length) return;
  tl.to(prints, { opacity: 1, scale: 1, rotation: (i) => LAYOUT[i].rot, y: 0, duration: 0.9, ease: 'back.out(2.4)', stagger: 0.12 }, 0.3);
}
