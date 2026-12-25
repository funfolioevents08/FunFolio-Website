// gallery.js – the washing-line gallery.
//
//  • Tabs (one per service) → a clothes line with pegged photos that sway like pendulums.
//  • The page scrolls normally (nothing is pinned, no scroll-linked movement). The line is a horizontal
//    scroller: the user moves it with a trackpad swipe / shift+wheel / drag / arrow buttons / scrollbar.
//  • Mobile (<900px): the same line as a swipeable scroll-snap carousel.
//  • prefers-reduced-motion: a plain wrapped grid, no sway, no pin, no wipes.
//  • Sway = one damped spring per photo, driven by the line's velocity + hover impulses, integrated
//    in a single GSAP ticker that only runs while the gallery is on screen.
//  • Hover (desktop): photo lifts + tilts toward the cursor, neighbours dim, line-art → colour brush wipe.
// All content: gallery-data.js. Photos / videos: see the how-to at the top of that file.

import { GALLERY, CLIENTS, CLIENT_PLACEHOLDERS } from './gallery-data.js';
import { createLightbox } from './lightbox.js';
import { itemsFor, mediaHTML, esc } from './gallery-items.js';

const WOBBLE = [0.8, -0.6, 1, -0.9, 0.5, -1, 0.7];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Text that only this script shows; its wording sits in index.html (.gallery__strings) so the console can edit it. */
const str = (key, fallback) => { const el = document.querySelector(`[data-c="${key}"]`); return el ? el.textContent : fallback; };

/** Ragged, brush-like left→right reveal. p: 0 (nothing) … 1 (everything). */
function raggedClip(p) {
  const amp = 34, rows = WOBBLE.length, pts = ['0% 0%'];
  for (let j = 0; j < rows; j++) {
    const x = clamp(p * (100 + amp) - amp / 2 + WOBBLE[j] * 14 * Math.sin(Math.PI * p), 0, 100);
    pts.push(`${x.toFixed(1)}% ${((j / (rows - 1)) * 100).toFixed(1)}%`);
  }
  pts.push('0% 100%');
  return `polygon(${pts.join(',')})`;
}

export function initGallery(app) {
  const { gsap, ScrollTrigger, lenis, reducedMotion } = app;
  const tabsEl = document.querySelector('[data-gallery-tabs]');
  const pinEl = document.querySelector('[data-gallery-pin]');
  const wash = document.querySelector('[data-wash]');
  const scroller = document.querySelector('[data-wash-scroller]');
  const track = document.querySelector('[data-wash-track]');
  const wipe = document.querySelector('[data-wash-wipe]');
  if (!tabsEl || !track) { initClients(); return; }
  const lightbox = createLightbox(app);

  let active = 0, items = [], hangs = [], mode = '', trackW = 0, sW = 0, lastW = innerWidth;
  let visible = false, firstDrop = false, busy = false;

  /* ---------- tabs ---------- */
  tabsEl.innerHTML = GALLERY.map((c, i) => `
    <button class="gtab" role="tab" type="button" id="gtab-${c.id}" aria-controls="gallery-panel" aria-selected="false" tabindex="-1" data-i="${i}">
      <svg viewBox="0 0 120 120" aria-hidden="true"><use href="#${c.icon}"/></svg><span>${esc(c.short)}</span>
    </button>`).join('');
  const tabs = [...tabsEl.querySelectorAll('.gtab')];
  const markTab = (i) => tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });

  /* ---------- layout + render ---------- */
  const currentMode = () => (reducedMotion ? 'static' : innerWidth < 900 ? 'swipe' : 'scroll');

  function build() {
    const cat = GALLERY[active];
    mode = currentMode();
    items = itemsFor(cat);
    const sparse = items.length <= 4;
    const withSoon = sparse || cat.photos.length > 0;
    wash.dataset.mode = mode;
    wash.classList.toggle('wash--sparse', sparse);
    wash.setAttribute('aria-label', `${cat.label} gallery`);
    scroller.scrollLeft = 0;

    sW = scroller.clientWidth;
    const sH = scroller.clientHeight || 520;
    const n = items.length + (withSoon ? 1 : 0);
    let pw, gap, pad;
    if (mode === 'static') { pw = clamp(sW * 0.42, 150, 300); gap = 16; pad = 0; }
    else if (mode === 'swipe') { pw = clamp(sW * 0.6, 170, 280); gap = 26; pad = (sW - pw) / 2; }
    else if (sparse) { pw = Math.max(150, Math.min((sW - (n + 1) * 36) / n, sH * 0.5, 400)); gap = Math.max(28, (sW - n * pw) / (n + 1)); pad = gap; }
    else { pw = Math.min(sW * 0.23, sH * 0.46, 330); gap = Math.max(34, pw * 0.2); pad = sW * 0.1; }
    trackW = Math.max(sW, pad * 2 + n * pw + (n - 1) * gap);
    const y0 = mode === 'static' ? 0 : Math.max(18, sH * 0.1);
    const sag = Math.min(18, sH * 0.025);
    const lineY = (x) => y0 + sag * Math.sin((x / (pw + gap)) * Math.PI * 0.9 + 0.6);

    track.style.width = mode === 'static' ? '' : `${trackW}px`;
    track.style.height = mode === 'static' ? '' : `${sH}px`;
    const line = mode === 'static' ? '' : (() => {
      let d = '';
      for (let x = -20; x <= trackW + 20; x += 24) d += `${d ? 'L' : 'M'}${x} ${lineY(x).toFixed(1)}`;
      return `<svg class="wash__line" width="${trackW}" height="${Math.ceil(y0 + sag * 2 + 8)}" aria-hidden="true"><path d="${d}" pathLength="1"/></svg>`;
    })();

    const html = items.map((it, k) => {
      const x = pad + k * (pw + gap) + pw / 2;
      const vid = !!it.video;
      return `<div class="hang" data-k="${k}" style="width:${pw}px;${mode === 'static' ? '' : `left:${x}px;top:${lineY(x) - 3}px`}">
        <div class="hang__drop">
          <button class="wp" type="button" data-cursor="view" aria-label="Open photo ${k + 1} of ${items.length}: ${esc(it.alt)}">
            <span class="wp__tilt" style="aspect-ratio:${it.ratio}">
              <span class="wp__layer wp__ink">${mediaHTML(vid ? { ...it, video: null } : it)}</span>
              <span class="wp__layer wp__color">${mediaHTML(it, { alt: true })}</span>
            </span>
          </button>
          <span class="peg peg--l" aria-hidden="true"></span><span class="peg peg--r" aria-hidden="true"></span>
        </div>
      </div>`;
    }).join('') + (withSoon ? (() => {
      const k = items.length, x = pad + k * (pw + gap) + pw / 2;
      return `<div class="hang hang--soon" aria-hidden="true" style="width:${pw}px;${mode === 'static' ? '' : `left:${x}px;top:${lineY(x) - 3}px`}">
        <div class="hang__drop"><div class="soon-card">
          <svg viewBox="0 0 120 90" aria-hidden="true"><path d="M14 70c10-30 22-46 36-46s8 30 22 30 18-20 34-26" /><path d="M20 26l4 8 8 4-8 4-4 8-4-8-8-4 8-4z" /><circle cx="92" cy="22" r="6"/></svg>
          <b>${esc(str('gallery.soon', 'More coming soon'))}</b><i>${esc(str('gallery.soon_note', 'New events are added all the time.'))}</i>
        </div><span class="peg peg--l"></span><span class="peg peg--r"></span></div>
      </div>`;
    })() : '');
    track.innerHTML = line + html;

    // spring state per hanging photo
    hangs = [...track.querySelectorAll('.hang')].map((el, k) => ({
      el, k, th: 0, w: 0, K: 46 + Math.random() * 22, Z: 0.16 + Math.random() * 0.09, ph: Math.random() * 6.28, reveal: { p: 0 },
      drop: el.querySelector('.hang__drop'),
    }));
    hangs.forEach((h) => bindPhoto(h));
    vel = 0; prevX = posX();
    markTab(active);
    wash.setAttribute('aria-labelledby', `gtab-${cat.id}`);

    updateArrows();
  }

  /* ---------- sideways scrolling: drag (mouse) + arrow buttons. Vertical wheel always scrolls the page. ---------- */
  const arrows = ['prev', 'next'].map((d) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `wash__arrow wash__arrow--${d}`; b.setAttribute('aria-label', d === 'prev' ? 'Scroll photos left' : 'Scroll photos right');
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d === 'prev' ? 'M15 4l-8 8 8 8' : 'M9 4l8 8-8 8'}"/></svg>`;
    b.addEventListener('click', () => scroller.scrollBy({ left: (d === 'prev' ? -1 : 1) * scroller.clientWidth * 0.7, behavior: reducedMotion ? 'auto' : 'smooth' }));
    wash.append(b);
    return b;
  });
  function updateArrows() {
    const over = mode !== 'static' && scroller.scrollWidth - scroller.clientWidth > 24;
    arrows[0].hidden = arrows[1].hidden = !over || mode === 'swipe';
    arrows[0].disabled = scroller.scrollLeft < 4;
    arrows[1].disabled = scroller.scrollLeft > scroller.scrollWidth - scroller.clientWidth - 4;
  }
  scroller.addEventListener('scroll', updateArrows, { passive: true });
  let drag = null, moved = false;
  scroller.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || mode !== 'scroll') return;
    drag = { x: e.clientX, left: scroller.scrollLeft }; moved = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) { moved = true; wash.classList.add('is-dragging'); }
    if (moved) scroller.scrollLeft = drag.left - dx;
  });
  window.addEventListener('pointerup', () => { drag = null; wash.classList.remove('is-dragging'); });
  scroller.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);

  /* ---------- per-photo behaviour ---------- */
  function bindPhoto(h) {
    const btn = h.el.querySelector('.wp');
    if (!btn) return;
    const tilt = btn.querySelector('.wp__tilt');
    const color = btn.querySelector('.wp__color');
    const vid = color.querySelector('video');
    gsap.set(color, { clipPath: mode === 'scroll' ? raggedClip(0) : 'none' });
    const setReveal = (to, d = 0.7) => {
      if (mode !== 'scroll') return;
      gsap.to(h.reveal, { p: to, duration: d, ease: 'power2.out', overwrite: true, onUpdate: () => { color.style.clipPath = to === 1 && h.reveal.p > 0.995 ? 'none' : raggedClip(h.reveal.p); } });
    };
    h.setReveal = setReveal;
    btn.addEventListener('click', () => {
      lightbox.open(items.map((it) => it.video ? { alt: it.alt, video: it.video, poster: it.poster } : it.src || it.thumb ? { alt: it.alt, src: it.src || it.thumb } : { alt: it.alt, placeholder: it.placeholder }),
        h.k, { label: GALLERY[active].label, service: GALLERY[active].service }, btn, tilt);
    });
    btn.addEventListener('focus', () => setReveal(1, 0.4)); // the browser scrolls the focused photo into view
    btn.addEventListener('blur', () => setReveal(0, 0.4));

    if (!matchMedia('(hover: hover) and (pointer: fine)').matches || mode === 'static') {
      if (vid) videoInView(vid);
      return;
    }
    const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.4, ease: 'power3.out' });
    const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.4, ease: 'power3.out' });
    btn.addEventListener('pointerenter', (e) => {
      wash.classList.add('is-hovering'); h.el.classList.add('is-hover');
      const r = btn.getBoundingClientRect();
      const dir = Math.sign(e.clientX - (r.left + r.width / 2)) || 1;
      h.w += dir * 150;
      const nb = [hangs[h.k - 1], hangs[h.k + 1]]; nb.forEach((o, i) => { if (o) o.w += dir * 55 * (i ? 1 : 1); });
      gsap.to(tilt, { y: -12, scale: 1.05, duration: 0.45, ease: 'back.out(2)' });
      setReveal(1);
      if (vid) playVideo(vid);
    });
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 16);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 16);
    });
    btn.addEventListener('pointerleave', () => {
      wash.classList.remove('is-hovering'); h.el.classList.remove('is-hover');
      rx(0); ry(0); gsap.to(tilt, { y: 0, scale: 1, duration: 0.5, ease: 'power3.out' });
      setReveal(0, 0.6);
      if (vid) vid.pause();
    });
  }

  function playVideo(v) {
    if (!v.dataset.ready) {
      [['webm', 'video/webm'], ['mp4', 'video/mp4']].forEach(([k, type]) => { if (v.dataset[k]) { const s = document.createElement('source'); s.src = v.dataset[k]; s.type = type; v.append(s); } });
      v.dataset.ready = '1'; v.load();
    }
    v.play().catch(() => {});
  }
  function videoInView(v) {
    new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? playVideo(v) : v.pause())), { threshold: 0.6 }).observe(v);
  }

  /* ---------- pendulum physics (one ticker, only while visible) ---------- */
  let prevX = 0, vel = 0, spot = -1, spotT = 0;
  const posX = () => (mode === 'static' ? 0 : -scroller.scrollLeft);
  gsap.ticker.add((time, deltaMs) => {
    if (!visible || mode === 'static' || !hangs.length) return;
    const dt = Math.min(deltaMs / 1000, 1 / 30) || 1 / 60;
    const x = posX(); vel += (((x - prevX) / dt) - vel) * 0.2; prevX = x;
    const drive = clamp(vel * 0.011, -15, 15);      // content moving left → photos trail to the right
    for (const h of hangs) {
      const target = drive + 1.1 * Math.sin(time * 0.9 + h.ph);   // + a faint breeze
      const a = -h.K * (h.th - target) - 2 * h.Z * Math.sqrt(h.K) * h.w;
      h.w += a * dt; h.th = clamp(h.th + h.w * dt, -24, 24);
      h.el.style.rotate = `${h.th.toFixed(2)}deg`;
    }
    // spotlight: with no hover, the photo nearest the middle of the screen reveals its colour
    if (mode === 'scroll' && time - spotT > 0.12 && !wash.classList.contains('is-hovering')) {
      spotT = time;
      const mid = scroller.getBoundingClientRect().left + scroller.clientWidth / 2;
      let best = -1, bd = 1e9;
      hangs.forEach((h, i) => { if (h.el.classList.contains('hang--soon')) return; const r = h.el.getBoundingClientRect(); const d = Math.abs(r.left + r.width / 2 - mid); if (d < bd) { bd = d; best = i; } });
      if (best !== spot) { if (hangs[spot]) hangs[spot].setReveal?.(0, 0.5); spot = best; hangs[best]?.setReveal?.(1, 0.6); }
    }
  });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { rootMargin: '100px' }).observe(wash);

  /* ---------- drop-in + brush wipe between tabs ---------- */
  function dropIn(delay = 0) {
    if (reducedMotion) return;
    const drops = hangs.map((h) => h.drop);
    gsap.fromTo(drops, { y: -160, opacity: 0, rotation: () => gsap.utils.random(-10, 10), transformOrigin: '50% 0' },
      { y: 0, opacity: 1, rotation: 0, duration: 0.9, ease: 'bounce.out', stagger: 0.09, delay, clearProps: 'rotation' });
    const lp = track.querySelector('.wash__line path');
    if (lp) gsap.fromTo(lp, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' });
  }

  function show(i, { focus = false } = {}) {
    if (i === active && firstDrop) { if (focus) tabs[i].focus(); return; }
    if (busy) return;
    active = i; markTab(i);
    if (focus) tabs[i].focus();
    if (reducedMotion) { build(); return; }
    if (!firstDrop) { build(); gsap.set(hangs.map((h) => h.drop), { opacity: 0 }); return; }
    busy = true;
    gsap.fromTo(wipe, { xPercent: -108 }, { xPercent: 0, duration: 0.45, ease: 'power3.inOut', onComplete: () => {
      build();
      gsap.set(hangs.map((h) => h.drop), { opacity: 0 });
      vel = 0; prevX = posX(); // a rebuild is not "scrolling": no pendulum kick
      dropIn(0.1);
      gsap.to(wipe, { xPercent: 108, duration: 0.55, delay: 0.05, ease: 'power3.inOut', onComplete: () => { busy = false; gsap.set(wipe, { xPercent: -108 }); } });
    } });
  }

  tabsEl.addEventListener('click', (e) => { const t = e.target.closest('.gtab'); if (t) show(+t.dataset.i); });
  tabsEl.addEventListener('keydown', (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    let n = null;
    if (k) n = (active + k + tabs.length) % tabs.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    if (n === null) return;
    e.preventDefault(); show(n, { focus: true });
  });

  // rebuild when the width really changes (not for mobile URL-bar height jitter)
  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (Math.abs(innerWidth - lastW) < 2 && currentMode() === mode) return; lastW = innerWidth; build(); if (firstDrop) gsap.set(hangs.map((h) => h.drop), { opacity: 1 }); }, 250);
  });

  /* ---------- go ---------- */
  build();
  if (reducedMotion) firstDrop = true;
  else {
    gsap.set(hangs.map((h) => h.drop), { opacity: 0 });
    ScrollTrigger.create({ trigger: wash, start: 'top 85%', once: true, onEnter: () => { firstDrop = true; dropIn(); } });
    // if the line ever failed to trigger, never leave photos hidden
    setTimeout(() => { if (!firstDrop && wash.getBoundingClientRect().top < innerHeight) { firstDrop = true; dropIn(); } }, 4000);
  }
  initClients();
}

/** Events and clients: infinite strip, grayscale → colour on hover. Placeholders are explicit, never invented names. */
function initClients() {
  const strip = document.querySelector('[data-clients]');
  if (!strip) return;
  const real = CLIENTS.length > 0;
  // Audit v2: no real clients yet → hide the whole section instead of showing public 'TODO' chips.
  if (!real) { strip.closest('section')?.setAttribute('hidden', ''); return; }
  const list = real ? CLIENTS : Array.from({ length: CLIENT_PLACEHOLDERS }, (_, i) => ({ placeholder: true, name: `Client name ${i + 1}` }));
  const chip = (c, hidden) => `<li class="chip${c.placeholder ? ' chip--ph' : ''}"${hidden ? ' aria-hidden="true"' : ''}>${
    c.logo ? `<img src="${esc(c.logo)}" alt="${hidden ? '' : esc(c.name)}" loading="lazy" height="48">` : `<span>${esc(c.name)}</span>`}${c.placeholder ? '<small>TODO</small>' : ''}</li>`;
  strip.innerHTML = `<ul class="clients__track" data-clients-track>${list.map((c) => chip(c)).join('')}${list.map((c) => chip(c, true)).join('')}</ul>`;
}
