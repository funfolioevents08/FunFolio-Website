// plug.js – the end of the scroll line: the footer plug wakes up when the line reaches it.
//
// Sequence (≈1.1 s), all transform / opacity:
//   0.00  plug is pushed in (drops 7 px, squashes), sleepy eyes open
//   0.08  lime ring pulses out, 8 little sparks fly off
//   0.15  the lime footer headings flicker on like neon tubes (power reached the footer)
//   0.35  the footer blob hops and waves
// Scrolling back up puts the plug back to sleep, so it can happen again.
// prefers-reduced-motion: the plug is simply awake, nothing moves.

export function initPlug({ gsap, reducedMotion }, line) {
  const svg = document.querySelector('[data-plug]');
  if (!svg) return;
  const body = svg.querySelector('[data-plug-body]');
  const sleep = svg.querySelector('[data-plug-sleep]');
  const awake = svg.querySelector('[data-plug-awake]');
  const mouth = svg.querySelector('[data-plug-mouth]');
  const ring = svg.querySelector('[data-plug-ring]');
  const sparks = svg.querySelector('[data-plug-sparks]');
  const bolts = [...sparks.querySelectorAll('path')];
  const neon = document.querySelectorAll('.site-footer__heading, .site-footer__hand'); // in view right under the plug
  const mascot = document.querySelector('[data-mascot]');

  const wake = () => {
    if (reducedMotion) { gsap.set(sleep, { opacity: 0 }); gsap.set(awake, { opacity: 1 }); return; }
    gsap.timeline({ defaults: { overwrite: 'auto' } })
      // pushed into the socket: down, squash, settle a little lower than before
      .to(body, { y: 7, scaleY: 0.9, scaleX: 1.06, svgOrigin: '45 78', duration: 0.12, ease: 'power2.in' }, 0)
      .to(body, { y: 4, scaleY: 1, scaleX: 1, svgOrigin: '45 78', duration: 0.5, ease: 'elastic.out(1, 0.45)' }, 0.12)
      .to(sleep, { opacity: 0, duration: 0.08 }, 0.05)
      .to(awake, { opacity: 1, duration: 0.08 }, 0.05)
      .fromTo(mouth, { scaleY: 1 }, { scaleY: 2.2, svgOrigin: '45 60', duration: 0.18, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0.1)
      // power: ring + sparks
      .fromTo(ring, { opacity: 0.9, scale: 0.7, svgOrigin: '45 51' }, { opacity: 0, scale: 1.7, svgOrigin: '45 51', duration: 0.6, ease: 'power2.out' }, 0.08)
      .set(sparks, { opacity: 1 }, 0.08)
      .fromTo(bolts, { y: 6, opacity: 0, scale: 0.4, transformOrigin: '50% 100%' },
        { y: -12, opacity: 1, scale: 1, duration: 0.22, ease: 'power2.out', stagger: { each: 0.015, from: 'random' } }, 0.08)
      .to(bolts, { opacity: 0, y: -22, duration: 0.3, ease: 'power1.in', stagger: { each: 0.015, from: 'random' } }, 0.32)
      // the lime headings flicker on like neon tubes
      .fromTo(neon, { opacity: 1 }, { keyframes: [{ opacity: 0.3, duration: 0.06 }, { opacity: 1, duration: 0.05 }, { opacity: 0.5, duration: 0.07 }, { opacity: 1, duration: 0.05 }, { opacity: 0.75, duration: 0.05 }, { opacity: 1, duration: 0.1 }], stagger: 0.05 }, 0.15)
      // the blob is delighted
      .to(mascot, { y: -22, duration: 0.22, ease: 'power2.out' }, 0.35)
      .to(mascot, { y: 0, duration: 0.45, ease: 'bounce.out' }, 0.57);
    mascot?.dispatchEvent(new CustomEvent('plug:wake'));
  };
  const nap = () => {
    if (reducedMotion) return;
    gsap.to(body, { y: 0, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
    gsap.to(awake, { opacity: 0, duration: 0.15 });
    gsap.to(sleep, { opacity: 1, duration: 0.15 });
  };

  line.onReach('footer', wake, nap);
}
