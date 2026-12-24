// delights.js – small, subtle extras: self-drawing heading underlines, sparkles at the line tip,
// and the mascot-tip's eyes looking in the scroll direction. transform / opacity / stroke-dashoffset only.

const STAR = '<path d="M0-9 2.4-2.4 9 0 2.4 2.4 0 9-2.4 2.4-9 0-2.4-2.4Z"/>';
const HEART = '<path d="M0 7C-9 1-8-7-3-7 0-7 0-4 0-4S0-7 3-7C8-7 9 1 0 7Z"/>';
const COLORS = ['#C1FF72', '#FF8FC7', '#5813F8', '#FFD84D', '#FF6B5B'];

let layer;
function fxLayer() {
  if (!layer) {
    layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden';
    document.body.append(layer);
  }
  return layer;
}

/** A little burst of sparkles and hearts where the line tip is right now. */
export function burstAtTip({ gsap, reducedMotion }) {
  if (reducedMotion) return;
  const dot = document.querySelector('[data-line-dot]');
  if (!dot) return;
  const r = dot.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const host = fxLayer();
  const N = 9;
  for (let i = 0; i < N; i++) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '-10 -10 20 20');
    el.style.cssText = `position:absolute;left:${cx - 9}px;top:${cy - 9}px;width:18px;height:18px;overflow:visible;fill:${COLORS[i % COLORS.length]};stroke:#2E2E2E;stroke-width:1.4`;
    el.innerHTML = i % 3 === 2 ? HEART : STAR;
    host.append(el);
    const a = (i / N) * Math.PI * 2 + Math.random() * 0.6, d = 46 + Math.random() * 46;
    gsap.fromTo(el, { scale: 0, rotation: 0, opacity: 1 }, {
      x: Math.cos(a) * d, y: Math.sin(a) * d - 14, scale: 0.8 + Math.random() * 0.7, rotation: (Math.random() - 0.5) * 140,
      duration: 0.5, ease: 'back.out(2)',
      onComplete: () => gsap.to(el, { opacity: 0, y: '+=18', duration: 0.5, ease: 'power1.in', onComplete: () => el.remove() }),
    });
  }
}

export function initDelights({ gsap, ScrollTrigger, reducedMotion }) {
  // 1 · doodle underline that draws itself beneath each section heading
  document.querySelectorAll('.services__title, .gallery__title, .clients__title, .how__title, .faq__title, .book__title').forEach((h) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 300 22');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('rise__line');
    svg.innerHTML = '<path pathLength="1" d="M4 13C52 3 98 20 152 9s96-7 144 3"/>';
    h.insertAdjacentElement('afterend', svg);
    if (reducedMotion) return;
    const path = svg.firstChild;
    gsap.set(path, { strokeDasharray: 1, strokeDashoffset: 1 });
    ScrollTrigger.create({ trigger: svg, start: 'top 88%', once: true,
      onEnter: () => gsap.to(path, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut', delay: 0.25 }) });
  });

  // 2 · the mascot at the line tip looks the way you scroll
  const eyes = document.querySelector('[data-line-eyes]');
  if (eyes && !reducedMotion) {
    const look = gsap.quickTo(eyes, 'y', { duration: 0.35, ease: 'power2.out' });
    let timer;
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: (self) => {
        look(self.direction * 3.2);
        clearTimeout(timer);
        timer = setTimeout(() => look(0), 450);
      },
    });
  }
}
