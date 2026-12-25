// content-store.js – reads and saves the website texts for the console's Website screens.
//   settings "public.content"  { text: {key: words}, hide: [section], faq: [{id,q,a}], images: {founder}, contact: {…} }
//   settings "public.services" [category, …]      settings "public.pages" { "services/doodle": {key: words}, terms: {…} }
// Only differences from the published HTML are stored, so an untouched text keeps following the website files.
import { db } from './api.js';
import { toText } from '../../js/content-format.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export async function read(name) { const v = await db.getSetting(`public.${name}`); return isObj(v) ? v : {}; }

/** Read the newest copy, change only one part, save. Two people editing different sections do not undo each other. */
export async function patch(name, change) {
  const v = await read(name);
  change(v);
  await db.setSetting(`public.${name}`, v);
  return v;
}

const pages = new Map();
/** The published page (as a document) and its original wording: { doc, text: {key: words} }. */
export async function published(path) {
  if (!pages.has(path)) {
    const r = await fetch(path, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`Could not open the website page ${path} (${r.status}). Reload and try again.`);
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    const text = {};
    doc.querySelectorAll('[data-c]').forEach((el) => { text[el.dataset.c] ??= toText(el, el.dataset.cMode); });
    pages.set(path, { doc, text });
  }
  return pages.get(path);
}

/** Put the website's icon drawings into the console once, so <use href="#icon-…"> works here too. */
export async function loadIcons() {
  if (document.querySelector('#site-icons')) return;
  const { doc } = await published('/');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'site-icons'; svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'visually-hidden');
  doc.querySelectorAll('symbol[id^="icon-"]').forEach((s) => svg.append(document.importNode(s, true)));
  document.body.append(svg);
}
export const siteIcon = (id) => `<svg class="svc-icon" viewBox="0 0 120 120" aria-hidden="true"><use href="#${id}"/></svg>`;
