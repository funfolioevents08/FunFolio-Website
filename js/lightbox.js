// lightbox.js – accessible photo viewer: arrows / Esc / swipe, focus trap, focus restore.
// Items are { alt, src? | placeholder?: html | video?: {webm,mp4} }. Opened by gallery.js.
// Open/close use a hand-rolled FLIP: the photo flies from (and back to) the thumbnail that was clicked.

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function createLightbox({ gsap, lenis, reducedMotion }) {
  const root = document.querySelector('[data-lightbox]');
  const stage = root.querySelector('[data-lb-stage]');
  const el = {
    service: root.querySelector('[data-lb-service]'),
    count: root.querySelector('[data-lb-count]'),
    alt: root.querySelector('[data-lb-alt]'),
    book: root.querySelector('[data-lb-book]'),
    live: root.querySelector('[data-lb-live]'),
  };
  let items = [], index = 0, startIndex = 0, meta = null, opener = null, origin = null, isOpen = false;

  function render(dir = 0) {
    const it = items[index];
    const node = document.createElement('div');
    node.className = 'lightbox__slide';
    if (it.video) {
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.controls = true; v.poster = it.poster || '';
      v.setAttribute('aria-label', it.alt);
      [['webm', 'video/webm'], ['mp4', 'video/mp4']].forEach(([k, type]) => { if (it.video[k]) { const s = document.createElement('source'); s.src = it.video[k]; s.type = type; v.append(s); } });
      node.append(v);
    } else if (it.src) {
      const img = new Image();
      img.alt = it.alt;
      img.decoding = 'async';
      img.src = it.src;
      node.append(img);
    } else {
      node.innerHTML = it.placeholder;
    }
    const old = stage.firstElementChild;
    stage.append(node);
    if (old) old.remove();
    if (!reducedMotion && dir) gsap.fromTo(node, { x: dir * 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'power2.out' });
    el.service.textContent = meta.label;
    el.count.textContent = `${index + 1} / ${items.length}`;
    el.alt.textContent = it.alt;
    el.book.dataset.bookService = meta.service;
    el.book.setAttribute('aria-label', `Book this service – ${meta.label}`);
    el.live.textContent = `${meta.label}, photo ${index + 1} of ${items.length}. ${it.alt}`;
    // warm the neighbours
    [-1, 1].forEach((d) => { const n = items[(index + d + items.length) % items.length]; if (n.src) new Image().src = n.src; });
    root.classList.toggle('lightbox--single', items.length < 2);
  }

  function go(d) { if (items.length < 2) return; index = (index + d + items.length) % items.length; render(d); }

  const mediaOf = () => stage.querySelector('img, video, .ph');

  // FLIP: map the full-size media onto the source rect, then animate to identity.
  function flipIn() {
    const media = mediaOf();
    if (!origin || !media || reducedMotion) return;
    const f = origin.getBoundingClientRect(), t = media.getBoundingClientRect();
    if (!f.width || !t.width) return;
    const sc = f.width / t.width;
    gsap.fromTo(media, { x: f.left - t.left, y: f.top - t.top, scale: sc, transformOrigin: '0 0' },
      { x: 0, y: 0, scale: 1, duration: 0.6, ease: 'power3.out', clearProps: 'transform' });
    gsap.fromTo(root.querySelector('.lightbox__caption'), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4, delay: 0.25, ease: 'power2.out' });
    origin.style.visibility = 'hidden';
  }

  function open(list, i, m, from, originEl) {
    items = list; index = i; startIndex = i; meta = m; opener = from || document.activeElement; origin = originEl || null; isOpen = true;
    root.hidden = false;
    document.documentElement.classList.add('is-locked');
    lenis?.stop();
    render(0);
    if (!reducedMotion) gsap.fromTo(root.querySelector('.lightbox__backdrop'), { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' });
    flipIn();
    root.querySelector('.lightbox__close').focus();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    const done = () => {
      root.hidden = true; stage.innerHTML = '';
      if (origin) origin.style.visibility = '';
      document.documentElement.classList.remove('is-locked');
      lenis?.start();
      opener?.focus?.({ preventScroll: true });
    };
    const media = mediaOf();
    // fly back to the thumbnail only if it is the photo we opened from and is still on screen
    const f = origin && index === startIndex ? origin.getBoundingClientRect() : null;
    const onScreen = f && f.bottom > 0 && f.top < innerHeight && f.right > 0 && f.left < innerWidth;
    if (reducedMotion) { done(); return; }
    if (media && onScreen) {
      const t = media.getBoundingClientRect();
      gsap.to(root.querySelector('.lightbox__caption'), { opacity: 0, duration: 0.15 });
      gsap.to(root.querySelector('.lightbox__backdrop'), { opacity: 0, duration: 0.4 });
      gsap.to(media, { x: f.left - t.left, y: f.top - t.top, scale: f.width / t.width, transformOrigin: '0 0', duration: 0.45, ease: 'power3.inOut', onComplete: done });
    } else {
      gsap.to(root, { opacity: 0, duration: 0.2, ease: 'power1.in', onComplete: () => { gsap.set(root, { clearProps: 'opacity' }); done(); } });
    }
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-lb-close]')) close();
    else if (e.target.closest('[data-lb-prev]')) go(-1);
    else if (e.target.closest('[data-lb-next]')) go(1);
    else if (e.target.closest('[data-lb-book]')) close(); // the global handler remembers the service, nav.js scrolls
  });

  document.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'Tab') { // focus trap
      const f = [...root.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // swipe
  let sx = 0, sy = 0, tracking = false;
  stage.addEventListener('pointerdown', (e) => { tracking = true; sx = e.clientX; sy = e.clientY; });
  stage.addEventListener('pointerup', (e) => {
    if (!tracking) return; tracking = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) go(dx < 0 ? 1 : -1);
  });
  stage.addEventListener('pointercancel', () => { tracking = false; });

  return { open, close };
}
