// content.test.mjs – website texts, categories and FAQ managed in the console: format, page updates, and that the
// console's field list matches the HTML files. Runs on the real index.html / services / terms / privacy in jsdom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { HOME_SECTIONS, SERVICE_PAGE_FIELDS, EVENT_PAGES, EVENT_PAGE_FIELDS, TEXT_PAGE_FIELDS, TEXT_PAGE_SEO } from '../admin/js/content-schema.js';
import { toHTML, toText } from '../js/content-format.js';
import { DEFAULT_SERVICES, ICONS, normaliseServices, shownServices, servicePath } from '../js/services-data.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const page = (p, url = 'https://example.test/') => {
  const w = new JSDOM(read(p), { url }).window;
  for (const k of ['window', 'document', 'location', 'localStorage', 'NodeFilter']) Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true });
  globalThis.CSS ??= { escape: (s) => s };
  return w.document;
};
const { applyHome, applyPage } = await import('../js/site-content.js');
const { SERVICE_LABELS, buildMessage } = await import('../js/booking-message.js');
const cfg = await import('../js/config.js');
const texts = (doc) => Object.fromEntries([...doc.querySelectorAll('[data-c]')].map((el) => [el.dataset.c, el]));
const SERVICE_PAGES = DEFAULT_SERVICES.map((s) => `services/${s.slug}.html`);
const EVENTS = EVENT_PAGES.map(([k]) => `events/${k}.html`);
const custom = { key: 'tattoo', name: 'Live Tattoo Art', label: 'Tattoo', short: 'Tattoo', blurb: 'Small temporary tattoos.', icon: 'icon-star' };

test('every text on the pages can be edited, and every field exists on the page', () => {
  const home = Object.keys(texts(page('index.html'))).sort();
  assert.deepEqual(HOME_SECTIONS.flatMap((s) => s.fields.map((f) => f[0])).sort(), home);
  const doc = page('index.html');
  for (const s of HOME_SECTIONS) if (s.hide) assert.ok(doc.querySelector(`[data-section="${s.hide}"]`), s.hide);
  for (const p of [...SERVICE_PAGES, 'services/details.html']) for (const [k] of SERVICE_PAGE_FIELDS) assert.ok(texts(page(p))[k], `${p} ${k}`);
  for (const p of EVENTS) assert.deepEqual(EVENT_PAGE_FIELDS.filter(([k]) => !texts(page(p))[k]), [], p);
  for (const p of ['terms.html', 'privacy.html']) for (const [k] of [...TEXT_PAGE_FIELDS, ...TEXT_PAGE_SEO]) assert.ok(texts(page(p))[k], `${p} ${k}`);
  for (const id of Object.keys(ICONS)) assert.ok(doc.getElementById(id), id);
});

test('built-in categories say the same as index.html', () => {
  const doc = page('index.html');
  for (const s of DEFAULT_SERVICES) {
    const row = doc.querySelector(`.service[data-service="${s.key}"]`);
    assert.equal(row.querySelector('h3').textContent, s.name);
    assert.equal(row.querySelector('.service__bubble p').textContent.trim(), s.blurb);
    assert.ok(fs.existsSync(new URL(`../services/${s.slug}.html`, import.meta.url)));
  }
});

test('reading a text and putting it back changes nothing visible', () => {
  const same = (a, b) => assert.equal(a.replace(/\s+/g, ''), b.replace(/\s+/g, ''));
  for (const p of ['index.html', ...SERVICE_PAGES, ...EVENTS, 'terms.html', 'privacy.html']) {
    const doc = page(p);
    for (const el of doc.querySelectorAll('[data-c]:not([data-c-attr])')) {
      const t = toText(el, el.dataset.cMode), copy = el.cloneNode(false);
      copy.innerHTML = toHTML(t, el.dataset.cMode, 6);
      same(copy.textContent, el.textContent);
      assert.equal(toText(copy, el.dataset.cMode), t, el.dataset.c);
      assert.equal(copy.querySelectorAll('a, b, strong, h2, li').length, el.querySelectorAll('a, b, strong, h2, li').length, `${p} ${el.dataset.c}`);
    }
  }
});

test('typed HTML, scripts and unsafe links never become markup', () => {
  for (const mode of ['', 'rich', 'title', 'story', 'list', 'blocks']) {
    const out = toHTML('<img src=x onerror=alert(1)> **<script>x</script>** [a](javascript:alert(1)) [b](//evil.test) [c](https://ok.test/"onclick="x)', mode);
    const d = new JSDOM(out).window.document;
    assert.equal(d.querySelectorAll('img, script').length, 0, mode);
    for (const a of d.querySelectorAll('a')) { assert.match(a.getAttribute('href'), /^https:/); assert.equal(a.getAttribute('onclick'), null); }
  }
});

test('home page: nothing saved leaves the page exactly as published', () => {
  const doc = page('index.html'), before = doc.documentElement.outerHTML;
  applyHome({ content: null, services: null }); applyHome(null);
  doc.querySelectorAll('script[src*="googletagmanager"]').forEach((s) => s.remove()); // the analytics tag is meant to be added
  assert.equal(doc.documentElement.outerHTML, before);
});

test('home page: texts, categories, FAQ, photo, number and hidden sections', () => {
  const doc = page('index.html'), gallery = DEFAULT_SERVICES.map((s) => ({ id: s.key, service: s.key, label: s.label, photos: [], placeholders: 9 }));
  const services = [{ ...custom, shown: true }, { key: 'doodle', name: 'Fun Doodles', label: 'Doodles' }, { key: 'glitter', shown: false }, { key: 'painting' }];
  applyHome({
    services,
    content: {
      text: { 'founder.story': 'She **draws** all\nday.', 'hero.tag1': '', 'hero.title': 'Art\n**that moves**', 'form.timing_ph': 'evening' },
      hide: ['how', 'faq-x', 'gallery'], images: { founder: { src: 'https://x.test/f.webp', alt: 'V' } }, contact: { number: '919999900000' },
      faq: [{ id: 'cost', q: 'Price?', a: 'Ask **us**.' }, { id: 'n', q: 'New?', a: 'Yes' }, { id: 'broken' }],
    },
  }, { gallery });
  assert.deepEqual([...doc.querySelectorAll('.service')].map((r) => [r.dataset.service, r.className, r.querySelector('.service__pin').dataset.pathAnchor]),
    [['tattoo', 'service service--left', 'service-1'], ['doodle', 'service service--right', 'service-2'], ['painting', 'service service--left', 'service-3']]);
  assert.deepEqual([...doc.querySelectorAll('input[name=services]')].map((i) => i.value), ['tattoo', 'doodle', 'painting']);
  assert.deepEqual(gallery.map((g) => g.service), ['tattoo', 'doodle', 'painting']);
  assert.equal(gallery[1].placeholders, 9, 'existing gallery entry kept');
  assert.equal(doc.querySelectorAll('.marquee__group span').length, 3);
  assert.match(doc.querySelector('#services-title').textContent, /^Three ways/);
  assert.equal(doc.querySelector('.service[data-service=tattoo] .service__more').hidden, true, 'no page yet, no link');
  assert.equal(doc.querySelector('.service[data-service=doodle] h3').textContent, 'Fun Doodles');
  assert.equal(SERVICE_LABELS.tattoo, 'Live Tattoo Art');
  assert.match(buildMessage({ name: 'A', services: ['tattoo'] }), /Live Tattoo Art/);

  assert.equal(doc.querySelector('[data-pop=artist]').textContent, 'draws');
  assert.equal(doc.querySelector('.tag--1').hidden, true);
  assert.equal(doc.querySelectorAll('.hero__line .accent').length, 1);
  assert.equal(doc.querySelector('#f-timing').placeholder, 'evening');
  assert.equal(doc.querySelector('.founder__photo img').alt, 'V');
  assert.equal(doc.querySelector('#how'), null); assert.equal(doc.querySelector('#gallery'), null);
  assert.equal(doc.querySelectorAll('a[href="#gallery"]').length, 0, 'links to a hidden section are gone');
  assert.deepEqual([...doc.querySelectorAll('.faq__btn span')].map((s) => s.textContent), ['Price?', 'New?']);
  const btn = doc.querySelectorAll('.faq__btn')[1]; assert.ok(doc.getElementById(btn.getAttribute('aria-controls')));

  assert.equal(cfg.waLink(''), 'https://wa.me/919999900000');
  assert.equal(doc.querySelectorAll('a[href*="918860136503"]').length, 0);
  const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
  assert.equal(graph.find((g) => g['@type'] === 'FAQPage').mainEntity[0].acceptedAnswer.text, 'Ask us.');
  assert.equal(graph[0].telephone, '+919999900000');
  assert.equal(graph[0].hasOfferCatalog.itemListElement.length, 3);
  cfg.setContact({ number: '918860136503' });
});

test('category and text pages', () => {
  let doc = page('services/live-doodle-art.html');
  assert.equal(applyPage({ services: [{ key: 'doodle', name: 'Fun Doodles', blurb: 'New line.' }, custom], pages: { 'services/doodle': { 'page.events': 'Picnics\nFairs' } }, content: { faq: [{ id: 'cost', q: 'Price?', a: 'Ask.' }] } }, 'services/doodle'), true);
  assert.equal(doc.querySelector('.lead').textContent, 'New line.');
  assert.deepEqual([...doc.querySelectorAll('.chips li')].map((l) => l.textContent), ['Picnics', 'Fairs']);
  assert.deepEqual([...doc.querySelectorAll('[data-faq-id] h3')].map((h) => h.textContent), ['Price?']);
  assert.deepEqual([...doc.querySelectorAll('.more a')].map((a) => a.textContent), ['Live Tattoo Art']);
  assert.equal(applyPage({ services: [custom] }, 'services/doodle'), false, 'removed category');

  doc = page('services/details.html'); doc.body.dataset.service = 'tattoo';
  assert.equal(applyPage({ services: [{ ...custom, page: true }] }, 'services/tattoo'), true);
  assert.equal(doc.querySelector('h1').textContent, 'Live Tattoo Art'); assert.equal(doc.title, 'Live Tattoo Art | Funfolio Events');

  doc = page('terms.html');
  applyPage({ pages: { terms: { 'page.body': '## One\nText [here](/privacy)\n\n- a\n- b' } } }, 'terms');
  assert.equal(doc.querySelectorAll('main li').length, 2 + 2, 'two crumbs and two bullets');
  assert.equal(doc.querySelector('main [data-c="page.body"] a').getAttribute('href'), '/privacy');
});

test('a damaged category list never empties the website', () => {
  for (const bad of [null, {}, 'x', [], [null, 5, { key: '../x', name: 'a' }, { key: 'x"y', name: 'b' }]]) assert.equal(shownServices(normaliseServices(bad)).length, 6);
  const l = normaliseServices([{ key: 'tattoo', name: 'T', icon: 'nope"' }, { key: 'tattoo', name: 'dup' }]);
  assert.equal(l.filter((s) => s.key === 'tattoo').length, 1);
  assert.equal(l[0].icon, 'icon-star'); assert.equal(servicePath(l[0]), '');
  assert.equal(l.find((s) => s.key === 'doodle').label, 'Live Doodle Art', 'missing built-in ones keep their name');
});

test('every public page is in the sitemap, with its own title and a canonical address, and its links work', () => {
  const map = read('sitemap.xml'), titles = new Set();
  for (const p of ['index.html', ...SERVICE_PAGES, ...EVENTS, 'terms.html', 'privacy.html']) {
    const doc = page(p), url = doc.querySelector('link[rel="canonical"]').href;
    assert.ok(map.includes(`<loc>${url}</loc>`), url);
    assert.equal(new URL(url).pathname, p === 'index.html' ? '/' : `/${p.replace('.html', '')}`);
    assert.ok(!titles.has(doc.title), doc.title); titles.add(doc.title);
    assert.equal(doc.querySelectorAll('h1').length, 1, p);
    for (const a of doc.querySelectorAll('a[href^="/services/"], a[href^="/events/"]')) assert.ok(fs.existsSync(new URL(`..${a.getAttribute('href')}.html`, import.meta.url)), `${p} ${a.getAttribute('href')}`);
    JSON.parse(doc.querySelector('script[type="application/ld+json"]')?.textContent || '{}');
  }
});

test('Google Analytics: console ID wins, empty or broken means off, nothing saved uses config.js', async () => {
  const run = async (n, data) => { // a fresh copy of the module each time: it starts only once
    const { startAnalytics } = await import(`../js/analytics.js?${n}`);
    page('terms.html');
    data.forEach((v) => startAnalytics(v));
    return [...document.querySelectorAll('script[src*="googletagmanager"]')].map((x) => x.src.split('id=')[1]);
  };
  assert.deepEqual(await run(1, ['']), []);
  assert.deepEqual(await run(2, ['"><script>']), []);
  assert.deepEqual(await run(3, ['g-abc123xyz9', 'G-OTHER12345']), ['G-ABC123XYZ9']);
  assert.deepEqual(await run(4, [undefined]), [cfg.GA_MEASUREMENT_ID]);
});
