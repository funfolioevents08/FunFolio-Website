// nav.js – header hide/show on scroll, smooth anchor links, mobile full-screen menu.

export function initNav({ gsap, ScrollTrigger, lenis, reducedMotion }) {
  const root = document.documentElement;
  const header = document.querySelector('[data-header]');
  const menu = document.querySelector('[data-menu]');
  const openBtn = document.querySelector('[data-menu-open]');
  const closeBtn = document.querySelector('[data-menu-close]');

  // ---------- Hide on scroll down, show on scroll up ----------
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate(self) {
      const y = self.scroll();
      header.classList.toggle('is-scrolled', y > 24);
      if (header.contains(document.activeElement) || root.classList.contains('menu-open')) return;
      header.classList.toggle('is-hidden', y > 160 && self.direction === 1);
    },
  });
  // Keyboard users tabbing into a hidden header should see it.
  header.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) header.classList.remove('is-hidden'); });

  // ---------- Smooth in-page anchors ----------
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const target = id === 'top' ? document.body : document.getElementById(id);
    if (!target) return;
    e.preventDefault();

    const go = () => {
      const offset = -(header.offsetHeight + 8);
      if (lenis) lenis.scrollTo(id === 'top' ? 0 : target, { offset, duration: 1.2 });
      else window.scrollTo({ top: id === 'top' ? 0 : target.getBoundingClientRect().top + window.scrollY + offset, behavior: reducedMotion ? 'auto' : 'smooth' });
      // Move focus for keyboard and screen-reader users without a second jump.
      if (id !== 'top' && id !== 'main') {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
      history.replaceState(null, '', `#${id}`);
    };
    if (menu && !menu.hidden) closeMenu({ returnFocus: false }).then(go);
    else go();
  });

  // ---------- Mobile menu ----------
  if (!menu || !openBtn) return;
  const links = [...menu.querySelectorAll('.mobile-menu__links a')];
  const panel = menu.querySelector('[data-menu-panel]');
  // Click on the dimmed page behind the panel closes the menu.
  menu.addEventListener('click', (e) => { if (e.target === menu) closeMenu(); });

  function openMenu() {
    menu.hidden = false;
    root.classList.add('menu-open');
    openBtn.setAttribute('aria-expanded', 'true');
    header.classList.remove('is-hidden');
    lenis?.stop();
    document.body.style.overflow = 'hidden';
    if (!reducedMotion) {
      gsap.fromTo(menu, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' });
      gsap.fromTo(panel, { opacity: 0, scale: 0.92, y: -14 }, { opacity: 1, scale: 1, y: 0, duration: 0.45, ease: 'power3.out' });
      gsap.fromTo(links, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, delay: 0.12, ease: 'power3.out' });
    }
    closeBtn.focus();
    document.addEventListener('keydown', onMenuKey);
  }

  function closeMenu({ returnFocus = true } = {}) {
    document.removeEventListener('keydown', onMenuKey);
    const done = () => {
      menu.hidden = true;
      root.classList.remove('menu-open');
      openBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      lenis?.start();
      if (returnFocus) openBtn.focus();
    };
    if (reducedMotion) { done(); return Promise.resolve(); }
    return new Promise((resolve) => {
      gsap.to(panel, { opacity: 0, scale: 0.94, y: -10, duration: 0.25, ease: 'power2.in' });
      gsap.to(menu, { opacity: 0, duration: 0.3, ease: 'power1.in', onComplete: () => { gsap.set([menu, panel, links], { clearProps: 'all' }); done(); resolve(); } });
    });
  }

  // Esc closes; Tab stays inside the menu (focus trap).
  function onMenuKey(e) {
    if (e.key === 'Escape') { closeMenu(); return; }
    if (e.key !== 'Tab') return;
    const focusables = [closeBtn, ...links];
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  openBtn.addEventListener('click', openMenu);

  // Laptop: when the "Book Now" pill has squeezed into the three-line circle, a click opens the menu.
  const bookBtn = header.querySelector('.btn-book');
  bookBtn?.addEventListener('click', (e) => {
    if (!header.classList.contains('is-hidden') || !window.matchMedia('(min-width: 900px)').matches) return;
    e.preventDefault();
    e.stopPropagation();
    openMenu();
  });
  closeBtn.addEventListener('click', () => closeMenu());

  // Close if the viewport grows past the mobile breakpoint while open.
  window.matchMedia('(min-width: 900px)').addEventListener('change', (mq) => {
    if (mq.matches && !menu.hidden) closeMenu({ returnFocus: false });
  });
}
