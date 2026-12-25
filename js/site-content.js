// site-content.js – puts the text, categories, FAQ and photos saved in the admin console onto the page.
//
// The HTML files hold the original wording. An element with data-c="some.key" can be changed in the console;
// only changed texts are stored (settings "public.content", "public.services", "public.pages"), so everything
// else keeps the wording from the HTML. Which keys exist, and their labels: admin/js/content-schema.js.
// Runs once per page load, before any animation measures the page.

import { toHTML, countWord, safeHref } from './content-format.js';
import { DEFAULT_SERVICES, normaliseServices, shownServices, servicePath } from './services-data.js';
import { WHATSAPP_NUMBER, WHATSAPP_DISPLAY, setContact } from './config.js';
import { SERVICE_LABELS } from './booking-message.js';
import { startAnalytics } from './analytics.js';

const CACHE = 'ff-content'; // last seen content, used when the database is slow or unreachable
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** settings rows → { content, services, pages } */
export const fromRows = (rows) => Object.fromEntries(rows.map((r) => [String(r.key).replace('public.', ''), r.value]));

export function readCache() { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { return null; } }
export function writeCache(data) {
  try {
    const keep = { ...readCache(), ...data };
    localStorage.setItem(CACHE, JSON.stringify({ content: keep.content, services: keep.services, pages: keep.pages }));
  } catch { /* private mode: no cache */ }
}

/** Apply one map of texts. An empty text hides the element (or the box around it, data-c-box). */
export function applyTexts(texts, root = document, n = DEFAULT_SERVICES.length) {
  for (const el of $$('[data-c]', root)) {
    const v = obj(texts)[el.dataset.c];
    if (typeof v !== 'string') continue;
    if (el.dataset.cAttr) { el.setAttribute(el.dataset.cAttr, v); continue; }
    if (el.tagName === 'TITLE') { if (v) document.title = v; continue; }
    (el.closest('[data-c-box]') || el).hidden = !v.trim();
    if (v.trim()) el.innerHTML = toHTML(v, el.dataset.cMode, n);
  }
}

/** WhatsApp number, greeting and booking message (js/config.js holds the defaults). */
export function applyContact(content) {
  const before = { number: WHATSAPP_NUMBER, display: WHATSAPP_DISPLAY };
  setContact(obj(obj(content).contact));
  if (WHATSAPP_NUMBER === before.number) return;
  for (const a of $$(`a[href*="wa.me/${before.number}"], a[href^="tel:"]`)) {
    a.href = a.getAttribute('href').replace(before.number, WHATSAPP_NUMBER);
    const walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) walker.currentNode.data = walker.currentNode.data.replace(before.display, WHATSAPP_DISPLAY);
  }
}

/** Keep the answers Google reads (JSON-LD) the same as the ones on the page. */
function updateSchema(fn) {
  const tag = document.querySelector('script[type="application/ld+json"]');
  if (!tag) return;
  try { const d = JSON.parse(tag.textContent); fn(d['@graph'] || [d]); tag.textContent = JSON.stringify(d); } catch { /* leave it as it was */ }
}
const faqSchema = (list) => list.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') } }));
const validFaq = (v) => (Array.isArray(v) ? v.filter((f) => f && typeof f.q === 'string' && f.q.trim() && typeof f.a === 'string' && f.a.trim()) : null);

/* ---------------------------------------------------------------- home page */
function applyServices(list, gallery) {
  const shown = shownServices(list);
  list.forEach((s) => { SERVICE_LABELS[s.key] = s.name; });

  // gallery tabs and the prints beside each category read this array
  gallery?.splice(0, gallery.length, ...shown.map((s) => {
    const old = gallery.find((g) => g.service === s.key);
    return { id: s.key, service: s.key, dir: '', photos: [], placeholders: 3, ...old, label: s.label, short: s.short, icon: s.icon };
  }));

  // the road: one stop per category, alternating sides
  const road = document.querySelector('.services__road');
  if (road) {
    const rows = $$('.service', road), template = rows[0].cloneNode(true);
    const next = shown.map((s, i) => {
      const row = rows.find((r) => r.dataset.service === s.key) || template.cloneNode(true);
      const q = (sel) => row.querySelector(sel);
      row.className = `service service--${i % 2 ? 'right' : 'left'}`;
      row.dataset.service = s.key;
      row.setAttribute('aria-labelledby', `svc-${s.key}`);
      const pin = q('.service__pin');
      pin.dataset.pathAnchor = `service-${i + 1}`; // js/services.js pops row i when the line reaches this
      pin.dataset.loop = i % 2 ? 'under' : 'over';
      q('.service__sticker use[href^="#icon-"]').setAttribute('href', `#${s.icon}`);
      const title = q('.service__title');
      title.id = `svc-${s.key}`; title.textContent = s.name;
      const blurb = q('.service__bubble p');
      blurb.textContent = s.blurb; blurb.hidden = !s.blurb;
      const book = q('[data-book-service]');
      book.dataset.bookService = s.key;
      q('[data-book-service] .visually-hidden').textContent = ` – ${s.name}`;
      const more = q('.service__more'), path = servicePath(s);
      more.hidden = !path;
      if (path) more.href = path;
      if (s.label !== DEFAULT_SERVICES.find((d) => d.key === s.key)?.label) more.textContent = `More about ${s.label}`;
      return row;
    });
    road.replaceChildren(...next);
  }

  const node = (tag, set) => { const el = document.createElement(tag); set(el); return el; };
  document.querySelector('.marquee__group')?.replaceChildren(...shown.flatMap((s) => [node('span', (e) => { e.textContent = s.label; }), document.createElement('i')]));
  const spoken = document.querySelector('.marquee > .visually-hidden');
  if (spoken) spoken.textContent = `${shown.map((s) => s.label).join(', ')}.`;
  document.querySelector('[data-field="services"] .opts')?.replaceChildren(...shown.map((s) => node('label', (e) => {
    e.className = 'opt';
    const box = node('input', (b) => { b.type = 'checkbox'; b.name = 'services'; b.value = s.key; });
    e.append(box, node('span', (t) => { t.textContent = s.label; }));
  })));
  serviceLinks(document.querySelector('[data-service-links]'), shown);
  $$('[data-count]').forEach((el) => {
    el.textContent = countWord(shown.length);
    // "One way", not "One ways".
    const after = el.nextSibling;
    if (shown.length === 1 && after?.nodeType === 3) after.data = after.data.replace(/^ ways\b/, ' way');
  });
  updateSchema((graph) => {
    const c = graph.find((g) => g.hasOfferCatalog)?.hasOfferCatalog;
    if (c) c.itemListElement = shown.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, ...(servicePath(s) ? { url: new URL(servicePath(s), location.origin).href } : {}) } }));
  });
}
function serviceLinks(ul, shown, except = '') {
  if (!ul) return;
  ul.replaceChildren(...shown.filter((s) => s.key !== except).map((s) => {
    const li = document.createElement('li'), a = document.createElement('a');
    a.href = servicePath(s) || '/#services'; a.textContent = s.name;
    li.append(a); return li;
  }));
}

function applyFaq(list, n) {
  const ul = document.querySelector('[data-faq]');
  if (!ul) return;
  const template = ul.querySelector('.faq__item');
  ul.replaceChildren(...list.map((f, i) => {
    const li = template.cloneNode(true), btn = li.querySelector('.faq__btn'), panel = li.querySelector('.faq__panel');
    btn.id = `faq-q${i}`; btn.setAttribute('aria-controls', `faq-a${i}`); btn.querySelector('span').textContent = f.q;
    panel.id = `faq-a${i}`; panel.setAttribute('aria-labelledby', `faq-q${i}`);
    panel.querySelector('.faq__inner').innerHTML = toHTML(f.a, 'blocks', n);
    li.dataset.faqId = f.id || '';
    return li;
  }));
}

/** Home page. `data` is { content, services }; anything missing keeps the wording in index.html. */
export function applyHome(data, { gallery } = {}) {
  const content = obj(data?.content);
  const list = normaliseServices(data?.services);
  if (Array.isArray(data?.services) && data.services.length) applyServices(list, gallery);
  const n = shownServices(list).length;
  applyTexts(content.text, document, n);
  applyContact(content);
  startAnalytics(obj(content.google).ga);

  const faq = validFaq(content.faq);
  if (faq?.length) applyFaq(faq, n);
  if (faq?.length || content.contact?.number) updateSchema((graph) => {
    const page = graph.find((g) => g['@type'] === 'FAQPage'), biz = graph.find((g) => g['@type'] === 'LocalBusiness');
    if (page && faq?.length) page.mainEntity = faqSchema(faq);
    if (biz) { biz.telephone = `+${WHATSAPP_NUMBER}`; if (biz.contactPoint) biz.contactPoint.telephone = `+${WHATSAPP_NUMBER}`; }
  });

  const photo = obj(obj(content.images).founder), frame = document.querySelector('.founder__photo');
  if (frame && /^https:\/\//i.test(photo.src || '')) {
    const img = document.createElement('img');
    img.src = safeHref(photo.src); img.alt = photo.alt || ''; img.width = photo.w || 800; img.height = photo.h || 800; img.loading = 'lazy'; img.decoding = 'async';
    frame.replaceChildren(img);
  }

  // Hidden sections leave the page completely, together with the menu links that point at them.
  for (const id of Array.isArray(content.hide) ? content.hide : []) {
    const sec = document.querySelector(`[data-section="${CSS.escape(String(id))}"]`);
    if (!sec) continue;
    if (sec.id) $$(`a[href="#${sec.id}"]`).forEach((a) => (a.closest('li') || a).remove());
    sec.remove();
  }
}

/* ---------------------------------------------------------------- /services/*, /terms, /privacy */
/** Returns false when the page's category is hidden, removed or unknown. */
export function applyPage(data, id) {
  const content = obj(data?.content), list = normaliseServices(data?.services), shown = shownServices(list);
  const key = document.body.dataset.service;
  const texts = { ...obj(content.text), ...obj(obj(data?.pages)[id]) };
  if (key) {
    const s = shown.find((x) => x.key === key);
    if (!s) return false;
    const saved = obj(obj(data?.pages)[id]);
    const base = DEFAULT_SERVICES.find((d) => d.key === key);
    if (!saved['page.lead'] && s.blurb !== base?.blurb) texts['page.lead'] = s.blurb;
    if (!base) { // a category made in the console: its page starts from its name
      texts['page.h1'] ||= s.name; texts['page.title'] ||= `${s.name} | Funfolio Events`; texts['page.desc'] ||= s.blurb; texts['page.body'] ||= s.blurb;
    }
    $$('[data-svc-name]').forEach((el) => { el.textContent = el.dataset.svcName === 'lower' ? s.name.toLowerCase() : s.name; });
    $$('a[href^="/?service="]').forEach((a) => { a.href = `/?service=${encodeURIComponent(key)}#book`; });
    const ask = document.querySelector('[data-ask]');
    if (ask) ask.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi Funfolio team! 👋 I'd like to know more about ${s.name} for my event.`)}`;
  }
  applyTexts(texts, document, shown.length);
  applyContact(content);
  startAnalytics(obj(content.google).ga);
  $$('[data-service-links]').forEach((ul) => serviceLinks(ul, shown, ul.dataset.serviceLinks === 'others' ? key : ''));

  // the page repeats some of the home page's questions: keep them in step with the FAQ editor
  const faq = validFaq(content.faq);
  if (faq?.length) $$('[data-faq-id]').forEach((box) => {
    const f = faq.find((x) => x.id === box.dataset.faqId);
    if (!f) { box.remove(); return; }
    box.querySelector('h3').textContent = f.q;
    box.querySelector('div').innerHTML = toHTML(f.a, 'blocks', shown.length);
  });
  if (document.querySelector('.faq') && !document.querySelector('[data-faq-id]')) document.querySelector('.faq').remove();
  updateSchema((graph) => {
    const q = graph.find((g) => g['@type'] === 'FAQPage'), svc = graph.find((g) => g['@type'] === 'Service');
    if (q) q.mainEntity = $$('[data-faq-id]').map((b) => ({ '@type': 'Question', name: b.querySelector('h3').textContent, acceptedAnswer: { '@type': 'Answer', text: b.querySelector('div').textContent.trim() } }));
    if (svc && key) { svc.name = svc.serviceType = shown.find((x) => x.key === key).name; svc.description = document.querySelector('.lead')?.textContent || svc.description; }
  });
  return true;
}
