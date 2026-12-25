// reveal.js – hero entrance, tag parallax, marquee, word-by-word story reveal, small scroll reveals.
// Everything animates transform / opacity only (stroke-dashoffset for line doodles).

const q = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

// ---------------------------------------------------------------------------
// Set up initial states + scroll-driven effects. Called once at boot.
// ---------------------------------------------------------------------------
export function initReveals(app) {
  const { gsap, ScrollTrigger, reducedMotion } = app;

  splitStoryWords();

  if (reducedMotion) { // everything stays visible and still; the marquee text still sits on the arc
    const track = document.querySelector('[data-marquee]'), band = document.querySelector('[data-marquee-band]');
    if (track && band) {
      const bend = bendMarquee(track, band);
      const place = () => { bend.measure(); bend.update(0); };
      place(); document.fonts?.ready.then(place); addEventListener('resize', place);
    }
    return;
  }

  // Hero starts hidden; playHeroIntro() brings it in as the loader lifts away.
  gsap.set('.hero__line-inner', { yPercent: 108 });
  gsap.set(['.hero__sub', '.hero__ctas'], { opacity: 0, y: 24 });
  gsap.set(['.hero__tags .tag', '.hero .sticker'], { scale: 0 });
  gsap.set('.doodle--note', { opacity: 0 });
  q('.hero .draw').forEach((p) => {
    const len = p.getTotalLength();
    gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
  });

  initMarquee(app);
  initStory(app);
  initRise(app);
  initFooterMascot(app);

  // Founder photo + heading float in.
  if (document.querySelector('.founder')) gsap.from('.founder__media > :not(.path-anchor)', { // the section can be hidden in the console
    y: 60, opacity: 0, rotation: -4, duration: 0.9, ease: 'power3.out',
    scrollTrigger: { trigger: '.founder', start: 'top 75%' },
  });
  if (document.querySelector('.founder')) gsap.from(['.founder .label', '.founder__role'], {
    y: 30, opacity: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out',
    scrollTrigger: { trigger: '.founder__text', start: 'top 80%' },
  });

  // Footer wordmark rises in.
  gsap.from('.site-footer__word', {
    yPercent: 35, opacity: 0, duration: 0.9, ease: 'power3.out',
    scrollTrigger: { trigger: '.site-footer__word', start: 'top 95%' },
  });

  // Mouse parallax on hero tags + doodles (desktop with a real pointer only).
  ScrollTrigger.matchMedia({
    '(min-width: 900px) and (pointer: fine)': () => initParallax(app),
  });
}

// ---------------------------------------------------------------------------
// Hero entrance – runs when the loader starts lifting (or immediately on repeat visits).
// ---------------------------------------------------------------------------
export function playHeroIntro({ gsap, reducedMotion }) {
  if (reducedMotion) return;
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.to('.hero__line-inner', { yPercent: 0, duration: 0.9, stagger: 0.1 }, 0.15)
    .to('.hero__tags .tag', { scale: 1, duration: 0.6, stagger: 0.08, ease: 'back.out(2)' }, 0.55)
    .to(['.hero__sub', '.hero__ctas'], { opacity: 1, y: 0, duration: 0.7, stagger: 0.1 }, 0.6)
    .to('.hero .draw', { strokeDashoffset: 0, duration: 1, stagger: 0.15, ease: 'power2.inOut' }, 0.8)
    .to('.doodle--note', { opacity: 1, duration: 0.5 }, 1.6)
    .fromTo('.hero .sticker', { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: 0.9, ease: 'back.out(1.6)' }, 0.9);
  return tl;
}

// ---------------------------------------------------------------------------
// Marquee: seamless loop whose speed (and direction) follows scroll velocity.
// ---------------------------------------------------------------------------
function initMarquee({ gsap, ScrollTrigger }) {
  const track = document.querySelector('[data-marquee]');
  if (!track) return;
  const band = document.querySelector('[data-marquee-band]');
  const bend = band ? bendMarquee(track, band) : null; // splits the words into letters, so it runs before the clone
  const group = track.querySelector('.marquee__group');
  track.append(group.cloneNode(true)); // two identical groups → shift by −50% loops seamlessly
  if (bend) {
    bend.measure();
    document.fonts?.ready.then(bend.measure);
    new ResizeObserver(bend.measure).observe(band);
  }

  // Touch devices: one CSS transform animation, no per-frame JS, no velocity lean (it runs on the compositor).

  const loop = gsap.to(track, { xPercent: -50, duration: 32, ease: 'none', repeat: -1 });

  // Target speed jumps with scroll velocity, then decays back to 1× (or −1× after scrolling up).
  let dir = 1;
  let boost = 0;
  let vel = 0;      // signed scroll velocity (px/s), smoothed → leans the band
  let rawVel = 0;
  let active = false;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let lastK = NaN; // last lean written to the band; skip identical writes (each one restyles + repaints the clipped band)
  ScrollTrigger.create({
    trigger: '.marquee',
    start: 'top bottom',
    end: 'bottom top',
    onToggle: (self) => { active = self.isActive; active ? loop.resume() : loop.pause(); }, // idle when offscreen
    onUpdate(self) {
      if (coarse) return; // phones: steady speed, no lean (finger flicks made it lurch)
      dir = self.direction;
      boost = Math.min(Math.abs(self.getVelocity()) / 350, 4);
      rawVel = self.getVelocity();
    },
  });
  gsap.ticker.add(() => {
    if (!active) return; // offscreen: nothing to steer
    boost *= 0.92; // decay ≈ 0.6 s at 60fps
    const target = dir * (1 + boost);
    loop.timeScale(loop.timeScale() + (target - loop.timeScale()) * 0.1);
    bend?.update((gsap.getProperty(track, 'xPercent') / 100) * track.offsetWidth);

    // Lean: faster scrolling tilts the band up to 4° more and skews it a few degrees.
    rawVel *= 0.9;
    vel += (rawVel - vel) * 0.15;
    if (band) {
      const k = Math.round(Math.max(-1, Math.min(1, vel / 2500)) * 200) / 200; // 0.5% steps: invisible, but lets idle frames skip
      if (k !== lastK) { lastK = k; gsap.set(band, { rotation: -3 + k * 4, skewX: k * -6 }); }
    }
  });
}

// ---------------------------------------------------------------------------
// Marquee arc: the band is clipped to a bow (index.html #marquee-clip: top edge M0 .2 Q.5 -.2 1 .2,
// bottom edge M0 1 Q.5 .62 1 1). Its centre line is the average of the two edges:
//   mid(u) = 0.6 − 0.78·u·(1−u)   (u = 0 at the band's left edge, 1 at its right edge; in band heights)
// Each letter is moved up/down onto that line and turned to its slope, using transforms only.
// Letters off the band are skipped, and a letter is only written when its rounded value changes.
// ---------------------------------------------------------------------------
function bendMarquee(track, band) {
  for (const span of track.querySelectorAll('.marquee__group span')) {
    const text = span.textContent;
    span.textContent = '';
    for (const ch of text) { const b = document.createElement('b'); b.className = 'mq-ch'; b.textContent = ch; span.append(b); }
  }
  let items = [], W = 1, H = 1, x0 = 0, mid0 = 0.5;
  function measure() {
    W = band.offsetWidth; H = band.offsetHeight; x0 = track.offsetLeft;
    mid0 = (track.offsetTop + track.offsetHeight / 2) / H; // where the text sits now (straight)
    items = [...track.querySelectorAll('.mq-ch, .marquee__group i')].map((el) => ({ el, c: el.offsetLeft + el.offsetWidth / 2, last: '' }));
  }
  function update(shift) {
    for (const it of items) {
      const u = (x0 + it.c + shift) / W;
      if (u < -0.06 || u > 1.06) continue; // not on the band: leave it
      const dy = Math.round((0.6 - 0.78 * u * (1 - u) - mid0) * H * 4) / 4;            // ¼ px steps
      const deg = Math.round(Math.atan((0.78 * (2 * u - 1) * H) / W) * 57.2958 * 20) / 20; // 0.05° steps
      const t = `translate3d(0,${dy}px,0) rotate(${deg}deg)`;
      if (t !== it.last) { it.last = t; it.el.style.transform = t; }
    }
  }
  return { measure, update };
}

// ---------------------------------------------------------------------------
// Founder story: words go from 25% to full opacity as you scroll; tags pop on cue words.
// ---------------------------------------------------------------------------
function splitStoryWords() {
  const story = document.querySelector('[data-word-reveal]');
  if (!story || story.dataset.split) return;
  story.dataset.split = '1';

  const wrap = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(' '); return; }
        const w = document.createElement('span');
        w.className = 'w';
        w.textContent = part;
        frag.append(w);
      });
      node.replaceWith(frag);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      [...node.childNodes].forEach(wrap);
    }
  };
  [...story.childNodes].forEach(wrap);
}

function initStory({ gsap }) {
  const story = document.querySelector('[data-word-reveal]');
  if (!story) return;
  const words = q('.w', story);

  // One ScrollTrigger lights words up in order. Only the words that cross the threshold are touched
  // (a class toggle + CSS transition), instead of scrubbing ~100 opacity tweens every frame.
  let lit = 0;
  ScrollTrigger.create({
    trigger: story, start: 'top 80%', end: 'bottom 50%',
    onUpdate(self) {
      const n = Math.round(self.progress * (words.length + 4)); // +4: the last words light just before the end
      if (n === lit) return;
      const hi = Math.min(n, words.length), lo = Math.min(lit, words.length);
      for (let i = Math.min(lo, hi); i < Math.max(lo, hi); i++) words[i].classList.toggle('is-lit', n > lit);
      lit = n;
    },
  });

  // Each cue word (<b data-pop="key">) pops the matching tags once it lights up. A story edited in the console may
  // have fewer highlighted words: tags without a cue pop with the end of the story.
  const cues = new Map(q('[data-pop]', story).map((c) => [c.dataset.pop, c]));
  new Set(q('[data-pop-tag]').map((t) => t.dataset.popTag)).forEach((key) => {
    const cue = cues.get(key) || words[words.length - 1] || story;
    const tags = q(`[data-pop-tag="${key}"]`);
    if (!tags.length) return;
    gsap.fromTo(tags, { scale: 0, opacity: 0 }, {
      scale: 1, opacity: 1, duration: 0.5, stagger: 0.12, ease: 'back.out(2.4)',
      scrollTrigger: { trigger: cue, start: 'top 62%', toggleActions: 'play none none reverse' },
    });
  });
}

// ---------------------------------------------------------------------------
// Mouse parallax (returns cleanup for ScrollTrigger.matchMedia).
// ---------------------------------------------------------------------------
function initParallax({ gsap }) {
  const items = q('.hero [data-depth]');
  const movers = items.map((el) => ({
    depth: parseFloat(el.dataset.depth || '0.5'),
    x: gsap.quickTo(el, 'x', { duration: 0.8, ease: 'power3.out' }),
    y: gsap.quickTo(el, 'y', { duration: 0.8, ease: 'power3.out' }),
  }));
  const onMove = (e) => {
    const nx = e.clientX / window.innerWidth - 0.5;
    const ny = e.clientY / window.innerHeight - 0.5;
    movers.forEach((m) => { m.x(nx * 36 * m.depth); m.y(ny * 24 * m.depth); });
  };
  window.addEventListener('pointermove', onMove);
  return () => {
    window.removeEventListener('pointermove', onMove);
    gsap.to(items, { x: 0, y: 0, duration: 0.4 });
  };
}

// ---------------------------------------------------------------------------
// Section headings rise out of a mask (<h2 class="rise"><span class="rise__in">…).
// ---------------------------------------------------------------------------
function initRise({ gsap }) {
  q('.rise').forEach((h) => {
    const inner = h.querySelector('.rise__in');
    gsap.fromTo(inner, { yPercent: 110 }, {
      yPercent: 0, duration: 0.9, ease: 'power3.out',
      scrollTrigger: { trigger: h, start: 'top 88%', toggleActions: 'play none none reverse' },
    });
  });
}

// ---------------------------------------------------------------------------
// Footer: the line has plugged in – the mascot waves, and blinks every few seconds.
// ---------------------------------------------------------------------------
function initFooterMascot({ gsap, ScrollTrigger }) {
  const m = document.querySelector('[data-mascot]');
  if (!m) return;
  const arm = m.querySelector('[data-part="arm"]');
  const eyes = m.querySelector('[data-eyes]');
  const wave = gsap.timeline({ paused: true, repeat: 2, repeatDelay: 0.2 })
    .to(arm, { rotation: -26, svgOrigin: arm.dataset.pivot, duration: 0.22, ease: 'sine.inOut', yoyo: true, repeat: 3 });
  const blink = gsap.timeline({ repeat: -1, repeatDelay: 2.6, paused: true })
    .to(eyes, { scaleY: 0.08, duration: 0.07, ease: 'power1.in', yoyo: true, repeat: 1 });
  ScrollTrigger.create({
    trigger: '.site-footer',
    start: 'top 70%',
    onEnter: () => { blink.play(); wave.restart(); },
    onLeaveBack: () => { blink.pause(); },
  });
  m.addEventListener('plug:wake', () => wave.restart()); // js/plug.js: the line just plugged in
}
