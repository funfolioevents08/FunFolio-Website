// cursor.js – the Funfolio blob as a custom cursor (desktop, fine pointers only).
// Pupils look where the pointer is heading; over [data-cursor="view"] it swells into a "VIEW" blob;
// over links/buttons it grows a little. Hidden on touch and with prefers-reduced-motion.

export function initCursor({ gsap, reducedMotion }) {
  if (reducedMotion || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const el = document.createElement('div');
  el.className = 'cursor';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <svg class="cursor__blob" viewBox="-20 -20 465 465">
      <use href="#ff-shape" fill="#5813F8" stroke="#2E2E2E" stroke-width="16"/>
      <g class="cursor__eyes">
        <circle cx="150" cy="190" r="58" fill="#C1FF72" stroke="#2E2E2E" stroke-width="10"/>
        <circle cx="275" cy="190" r="58" fill="#C1FF72" stroke="#2E2E2E" stroke-width="10"/>
        <g class="cursor__pupils"><circle cx="150" cy="190" r="26" fill="#2E2E2E"/><circle cx="275" cy="190" r="26" fill="#2E2E2E"/></g>
      </g>
    </svg>
    <span class="cursor__label">VIEW</span>`;
  document.body.append(el);
  document.documentElement.classList.add('has-cursor');

  const pupils = el.querySelector('.cursor__pupils');
  const eyes = el.querySelector('.cursor__eyes');
  const label = el.querySelector('.cursor__label');
  const setX = gsap.quickSetter(el, 'x', 'px'), setY = gsap.quickSetter(el, 'y', 'px');
  // Element is 88px (the full "VIEW" size); rest = 34px, link = 51px. Only ever scaled down, so it stays sharp.
  const REST = 34 / 88, LINK = 51 / 88, VIEW = 1;
  let tx = -100, ty = -100, x = -100, y = -100, lx = -100, ly = -100, scale = REST, shown = false, mode = '';
  gsap.set(el, { xPercent: -50, yPercent: -50, opacity: 0, scale: REST });

  window.addEventListener('pointermove', (e) => {
    tx = e.clientX; ty = e.clientY;
    if (!shown) { shown = true; x = tx; y = ty; gsap.to(el, { opacity: 1, duration: 0.25 }); }
    const t = e.target.closest?.('[data-cursor], a, button, [role="tab"], summary, label');
    const m = t ? (t.dataset.cursor || 'link') : '';
    if (m !== mode) {
      mode = m;
      const view = m === 'view';
      scale = view ? VIEW : m ? LINK : REST;
      gsap.to(el, { scale, duration: 0.35, ease: 'back.out(1.6)' });
      gsap.to(eyes, { opacity: view ? 0 : 1, duration: 0.2 });
      gsap.to(label, { opacity: view ? 1 : 0, scale: view ? 1 : 0.6, duration: 0.3 });
    }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { shown = false; gsap.to(el, { opacity: 0, duration: 0.2 }); });
  window.addEventListener('pointerdown', () => gsap.to(el, { scale: scale * 0.85, duration: 0.1, yoyo: true, repeat: 1 }));

  const px = gsap.quickTo(pupils, 'x', { duration: 0.25, ease: 'power2.out' });
  const py = gsap.quickTo(pupils, 'y', { duration: 0.25, ease: 'power2.out' });
  let idle;
  gsap.ticker.add(() => {
    x += (tx - x) * 0.22; y += (ty - y) * 0.22;
    setX(x); setY(y);
    const vx = tx - lx, vy = ty - ly; lx = tx; ly = ty;
    const m = Math.hypot(vx, vy);
    if (m > 0.6) {
      const k = Math.min(1, m / 14) * 22 / m;
      px(vx * k); py(vy * k);
      clearTimeout(idle); idle = setTimeout(() => { px(0); py(0); }, 500);
    }
  });
}
