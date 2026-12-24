// extras.js – audit v2 additions. transform / opacity only; everything is optional and fails quietly.
//   1 · phone "Book your event" dock (after the hero, hidden over the booking form and footer)
//   2 · live WhatsApp message preview next to the booking form (desktop)
//   3 · "How it works" cards rise in and their numbers stamp down
//   4 · tap a hero character and it hops (with a few hearts)
//   5 · magnetic primary buttons (mouse / trackpad only)

import { buildMessage } from './booking-message.js';

export function initExtras({ gsap, ScrollTrigger, reducedMotion }) {
  initDock();
  initPreview();
  initHow(gsap, ScrollTrigger, reducedMotion);
  if (!reducedMotion) {
    initHop(gsap);
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) initMagnets();
  }
}

/* 1 ---------------------------------------------------------------------- */
function initDock() {
  const dock = document.querySelector('[data-dock]');
  if (!dock) return;
  const hero = document.querySelector('.hero');
  const blockers = [document.getElementById('book'), document.querySelector('.site-footer')].filter(Boolean);
  let heroIn = true;
  const blocked = new Set();
  const update = () => dock.classList.toggle('is-shown', !heroIn && blocked.size === 0);
  if (hero) new IntersectionObserver(([e]) => { heroIn = e.isIntersecting; update(); }, { rootMargin: '0px 0px -40% 0px' }).observe(hero);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? blocked.add(e.target) : blocked.delete(e.target)));
    update();
  }, { rootMargin: '0px 0px -15% 0px' });
  blockers.forEach((b) => io.observe(b));
}

/* 2 ---------------------------------------------------------------------- */
function initPreview() {
  const form = document.querySelector('[data-book-form]');
  const out = document.querySelector('[data-book-preview-text]');
  if (!form || !out) return;
  const read = () => ({
    name: form.elements.name.value,
    services: [...form.querySelectorAll('input[name="services"]:checked')].map((c) => c.value),
    date: form.elements.date.value,
    timing: form.elements.timing.value,
    venue: form.elements.venue.value,
    maps: form.elements.maps.value,
    state: form.elements.state.value,
    guests: form.elements.guests.value,
    notes: form.elements.notes.value,
  });
  let raf = 0;
  const paint = () => { raf = 0; out.textContent = buildMessage(read()); };
  const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };
  form.addEventListener('input', queue);
  form.addEventListener('change', queue);
  window.addEventListener('ff:select-service', () => setTimeout(queue, 0));
  paint();
}

/* 3 ---------------------------------------------------------------------- */
function initHow(gsap, ScrollTrigger, reducedMotion) {
  const steps = gsap.utils.toArray('.how__step');
  if (!steps.length || reducedMotion) return;
  ScrollTrigger.create({
    trigger: '.how__steps', start: 'top 82%', once: true,
    onEnter: () => {
      gsap.from(steps, { y: 40, opacity: 0, duration: 0.7, stagger: 0.12, ease: 'power3.out', clearProps: 'transform,opacity' });
      // numbers land like a rubber stamp, just after their card arrives
      gsap.from('.how__num', { scale: 2.2, rotation: -24, opacity: 0, duration: 0.55, stagger: 0.12, delay: 0.25, ease: 'back.out(2.2)', clearProps: 'transform,opacity' });
    },
  });
}

/* 4 ---------------------------------------------------------------------- */
function initHop(gsap) {
  const COLORS = ['#C1FF72', '#FF8FC7', '#5813F8'];
  document.querySelectorAll('.hero__walkers .walker').forEach((w) => {
    let busy = false;
    w.addEventListener('pointerdown', (e) => {
      if (busy) return;
      busy = true;
      // squash, jump, land: ~0.6 s in total
      gsap.timeline({ onComplete: () => { busy = false; } })
        .to(w, { scaleY: 0.9, scaleX: 1.06, transformOrigin: '50% 100%', duration: 0.09, ease: 'power1.out' })
        .to(w, { y: -38, scaleY: 1.05, scaleX: 0.97, duration: 0.22, ease: 'power2.out' })
        .to(w, { y: 0, scaleY: 1, scaleX: 1, duration: 0.3, ease: 'bounce.out' });
      hearts(gsap, e.clientX, e.clientY, COLORS);
    });
  });
}

function hearts(gsap, x, y, colors) {
  for (let i = 0; i < 4; i++) {
    const h = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    h.setAttribute('viewBox', '-10 -10 20 20');
    h.setAttribute('aria-hidden', 'true');
    h.style.cssText = `position:fixed;left:${x - 9}px;top:${y - 9}px;width:18px;height:18px;overflow:visible;pointer-events:none;z-index:70;fill:${colors[i % colors.length]};stroke:#2E2E2E;stroke-width:1.4`;
    h.innerHTML = '<path d="M0 7C-9 1-8-7-3-7 0-7 0-4 0-4S0-7 3-7C8-7 9 1 0 7Z"/>';
    document.body.append(h);
    gsap.fromTo(h, { scale: 0, opacity: 1 }, {
      x: (Math.random() - 0.5) * 70, y: -50 - Math.random() * 40, scale: 0.8 + Math.random() * 0.6, rotation: (Math.random() - 0.5) * 60,
      duration: 0.7, ease: 'power2.out',
      onComplete: () => gsap.to(h, { opacity: 0, duration: 0.3, onComplete: () => h.remove() }),
    });
  }
}

/* 5 ---------------------------------------------------------------------- */
// Uses the CSS `translate` property, so it stacks with each button's own hover `transform`.
function initMagnets() {
  document.querySelectorAll('.hero__ctas .btn, .btn-book, .how__cta .btn, .form__submit').forEach((el) => {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const loop = () => {
      x += (tx - x) * 0.2; y += (ty - y) * 0.2;
      el.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(loop) : 0;
      if (!raf && !tx && !ty) el.style.translate = '';
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      tx = (e.clientX - (r.left + r.width / 2)) * 0.22;
      ty = (e.clientY - (r.top + r.height / 2)) * 0.3;
      kick();
    });
    el.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
  });
}
