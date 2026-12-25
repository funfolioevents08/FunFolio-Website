// main.js – boot: GSAP + ScrollTrigger + Lenis, then each feature module.
import { WHATSAPP_NUMBER, WHATSAPP_DISPLAY, WHATSAPP_GREETING, SOCIAL, waLink } from './config.js';
import { runLoader, afterIntroDraw } from './loader.js';
import './perf.js';
import { initNav } from './nav.js';
import { initReveals, playHeroIntro } from './reveal.js';
import { initWalkerRig } from './walker-rig.js';
import { initScrollLine } from './scroll-line.js';
import { initPlug } from './plug.js';
import { initServices } from './services.js';
import { initDelights } from './delights.js';
import { isFinePointer, probeFps } from './perf.js';
import { fetchSite, mergeSite } from './site-data.js';
import { applyHome, readCache, writeCache } from './site-content.js';
import { GALLERY } from './gallery-data.js';

window.__ffBooted = true; // tells the inline failsafe in index.html that JS is running
const root = document.documentElement;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const { gsap, ScrollTrigger, Lenis } = window;

// Text, categories and photos managed in /admin. Requested right away, while the intro plays.
const site = fetchSite();
site.then((d) => { if (d?.settings) writeCache(d.settings); });

/** Put the managed content on the page before anything measures or animates it. Waits for the database only
 *  briefly; after that the last copy this browser saw (or the wording in index.html) is used for this visit. */
async function applyManagedContent() {
  const cached = readCache();
  const fresh = await Promise.race([site, new Promise((r) => setTimeout(r, cached ? 1200 : 2500, null))]);
  try { applyHome(fresh?.settings || cached, { gallery: GALLERY }); }
  catch (e) { console.warn('[Funfolio] managed content skipped:', e); }
  mergeSite(fresh); // photos, clients, testimonials, social links
}

// If the vendor scripts failed to load, never leave the visitor behind a loader.
if (!gsap || !ScrollTrigger) {
  root.classList.remove('is-loading');
  root.classList.add('intro-skip');
  applyManagedContent().then(() => { root.classList.remove('c-wait'); fillContactLinks(); });
  console.warn('[Funfolio] GSAP failed to load – animations disabled.');
} else {
  // Held until the intro's outline draw has finished so the draw never competes with boot work.
  afterIntroDraw(boot);
}

// Give the browser a turn between heavy init steps, so no single task blocks input/paint for hundreds of ms.
function yieldToMain() { return window.scheduler?.yield ? window.scheduler.yield() : new Promise((r) => setTimeout(r, 0)); }

async function boot() {
  await applyManagedContent();
  gsap.registerPlugin(ScrollTrigger);
  // The mobile URL bar showing/hiding resizes the viewport; that must not rebuild every trigger.
  ScrollTrigger.config({ ignoreMobileResize: true });

  // Lenis smooth scroll: desktop mouse/trackpad only. Phones, tablets and reduced motion scroll natively.
  let lenis = null;
  // Test switch: add ?smooth=1 to the URL to try Lenis touch smoothing on phones (syncTouch). Off by default.
  const smoothTouch = /[?&]smooth=1\b/.test(location.search);
  if (Lenis && !reducedMotion && (isFinePointer || smoothTouch)) {
    lenis = new Lenis(smoothTouch && !isFinePointer
      ? { lerp: 0.1, anchors: false, syncTouch: true, syncTouchLerp: 0.075 }
      : { lerp: 0.1, anchors: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const app = { gsap, ScrollTrigger, lenis, reducedMotion };

  fillContactLinks();
  initNav(app);
  initReveals(app);          // sets the hero's hidden start states: must run before the next paint
  root.classList.remove('c-wait');
  await yieldToMain();
  initWalkerRig(document);
  await yieldToMain();
  const line = initScrollLine(app);
  await yieldToMain();
  initServices(app, line);
  initPlug(app, line);        // the line's end: the footer plug wakes up when the tip reaches it
  await yieldToMain();
  initDelights(app);
  loadLater(app);

  // Loader runs first (or is skipped); the hero entrance and the walkers' parade start as it lifts away.
  runLoader(app, { onReveal: () => {
    probeFps(); playHeroIntro(app); gsap.from('.hero__walkers .walker', { opacity: 0, duration: 0.8, stagger: 0.12, ease: 'power1.out', delay: 0.3 }); } });

  // Arriving on /#book etc.: managed content may have moved the target since the browser jumped to it.
  if (location.hash.length > 1 && readCache()) document.getElementById(location.hash.slice(1))?.scrollIntoView();

  // Fonts change text metrics; recalc trigger positions once they're in.
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

/** Gallery, lightbox, cursor, peekaboo blob, form, FAQ and testimonials are not needed for first paint: load them when the browser is idle. */
function loadLater(app) {
  const run = async () => {
    const [g, c, v, f, b, x, d, p] = await Promise.all([
      import('./gallery.js'), import('./cursor.js'), import('./voices.js'), import('./faq.js'), import('./booking.js'), import('./extras.js'), site, import('./peekaboo.js'),
    ]);
    // If the database answered too late for boot, its photos, clients and testimonials still make it in here.
    if (mergeSite(d)) fillContactLinks();
    g.initGallery(app); c.initCursor(app); v.initVoices(app); f.initFaq(); b.initBooking(app); x.initExtras(app); p.initPeekaboo(app);
    ScrollTrigger.refresh();
  };
  // Bounded wait: idle callback, but never later than 1.5 s, and always before the user can scroll that far.
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 400);
}

/** WhatsApp links + social placeholders from config.js. */
function fillContactLinks() {
  document.querySelectorAll('[data-wa-link]').forEach((a) => { a.href = waLink(WHATSAPP_GREETING); });
  document.querySelectorAll('[data-wa-display]').forEach((el) => { el.textContent = WHATSAPP_DISPLAY; });
  document.querySelectorAll('[data-tel-link]').forEach((a) => { a.href = `tel:+${WHATSAPP_NUMBER}`; }); // same number as WhatsApp (js/config.js)

  const list = document.querySelector('[data-social]');
  if (!list) return;
  list.querySelectorAll('[data-social-added]').forEach((li) => li.remove()); // safe to call again after admin-managed links load
  const items = [
    ['Instagram', SOCIAL.instagram],
    ['Facebook', SOCIAL.facebook],
    ['Email', SOCIAL.email ? `mailto:${SOCIAL.email}` : ''],
  ];
  for (const [label, href] of items) {
    const li = document.createElement('li');
    li.dataset.socialAdded = '';
    if (href) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
      li.append(a);
    } else {
      continue; // Audit v2: unset links are omitted rather than advertising "coming soon". Fill SOCIAL in js/config.js.
    }
    list.append(li);
  }
}
