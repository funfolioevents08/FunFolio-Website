// review.js – the client review page (/review/?t=<token>).
// A client rates Funfolio and each artist with the Funfolio blob (1–5), can write a few words,
// and chooses whether Funfolio may show them on the website. The link works once, for 30 days.
// The database side is supabase/reviews.sql: this page can only call review_form() and submit_review().
//
// Preview without a real link: /review/?demo  (nothing is saved).

import { SUPABASE_URL, SUPABASE_ANON_KEY, waLink, setContact } from '/js/config.js';
import { DEFAULT_SERVICES, normaliseServices } from '/js/services-data.js';
import { fetchSettings } from '/js/site-data.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const token = (params.get('t') || '').trim().toLowerCase();
const DEMO = params.has('demo') || !SUPABASE_URL;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const SERVICES = Object.fromEntries(DEFAULT_SERVICES.map((x) => [x.key, x.label])); // start() adds the console's own categories
const LEVELS = ['Not good', 'Could be better', 'Okay', 'Good', 'Loved it!'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/* ---------------------------------------------------------------- the blob faces */
// Five expressions on the Funfolio blob (viewBox 0 0 425 425, eyes from the logo).
// p = pupil offset (where the blob looks), m = mouth, cheeks = blush on the happiest one.
const FACES = [
  { p: [0, 24], m: '<path class="mouth" d="M164 322 Q212 268 260 322"/>', brows: '<path class="mouth" d="M84 104 L146 82 M340 104 L278 82"/>' },
  { p: [-14, 18], m: '<path class="mouth" d="M166 304 Q189 288 212 304 T258 304"/>' },
  { p: [0, 6], m: '<path class="mouth" d="M172 300 H252"/>' },
  { p: [0, 0], m: '<path class="mouth" d="M160 284 Q212 340 264 284"/>' },
  { p: [0, -10], m: '<path class="mouth mouth--open" d="M150 274 Q212 378 274 274 Z"/>', cheeks: true },
];
function face(i) {
  const f = FACES[i];
  const eye = (cx) => `<circle cx="${cx}" cy="167" r="76" class="eye"/><ellipse cx="${cx + f.p[0]}" cy="${167 + f.p[1]}" rx="24" ry="40" class="pupil"/>`;
  return `<svg class="blob" viewBox="-12 -12 449 449" aria-hidden="true" focusable="false">
    <use href="#ff-shape" class="blob__body"/>
    ${eye(132)}${eye(292)}
    ${f.cheeks ? '<circle cx="92" cy="262" r="26" class="cheek"/><circle cx="332" cy="262" r="26" class="cheek"/>' : ''}
    ${f.brows || ''}${f.m}
  </svg>`;
}

/** One 1–5 blob rating as a radio group: native keyboard (arrow keys) and screen-reader support. */
function rating(name, legend, hint = '') {
  return `<fieldset class="rate" data-rate="${esc(name)}">
    <legend>${legend}</legend>${hint ? `<p class="rate__hint">${hint}</p>` : ''}
    <div class="rate__row">${LEVELS.map((label, i) => `
      <label class="rate__opt">
        <input type="radio" name="${esc(name)}" value="${i + 1}" required>
        ${face(i)}<span class="rate__label">${label}</span>
      </label>`).join('')}
    </div>
    <p class="rate__err" role="alert" hidden>Pick one.</p>
  </fieldset>`;
}

/* ---------------------------------------------------------------- data */
async function rpc(fn, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!r.ok) throw new Error(data?.message || 'Something went wrong. Please try again.');
  return data;
}
async function googleLink() {
  if (!SUPABASE_URL) return '';
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/settings?select=value&key=eq.public.socials`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } });
    const u = r.ok ? (await r.json())[0]?.value?.google_review : '';
    return typeof u === 'string' && /^https:\/\//i.test(u.trim()) ? u.trim() : '';
  } catch { return ''; }
}

/* ---------------------------------------------------------------- screens */
function show(html) {
  app.innerHTML = html;
  const h = app.querySelector('h1');
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
}
function message(title, text, { blob = 2, wa = '' } = {}) {
  show(`<section class="card card--msg">
    <div class="hero-blob">${face(blob)}</div>
    <h1>${title}</h1><p>${text}</p>
    ${wa ? `<a class="btn btn--ghost" href="${esc(waLink(wa))}" target="_blank" rel="noopener">Message us on WhatsApp</a>` : ''}
  </section>`);
}

function form(d) {
  const svc = (d.services || []).map((s) => SERVICES[s] || s).join(' + ');
  const artists = d.artists || [];
  show(`
    ${DEMO ? '<p class="demo-note"><b>Preview.</b> This is a sample. Nothing you send here is saved.</p>' : ''}
    <form class="card" novalidate data-form>
      <header class="card__head">
        <p class="eyebrow">${esc([svc, fmtDate(d.event_date)].filter(Boolean).join(' · '))}</p>
        <h1>How did it go${d.first_name ? `, ${esc(d.first_name)}` : ''}?</h1>
        <p class="lead">Thank you for having Funfolio at your event. It takes a minute.</p>
      </header>
      ${rating('overall', 'Your experience with Funfolio')}
      ${artists.map((a) => rating(`artist:${a.id}`, `Your artist, ${esc(a.name)}`, 'Only the Funfolio team sees this. It is never shown on the website.')).join('')}
      <label class="field">
        <span>Tell us about it <i>(optional)</i></span>
        <textarea name="comment" rows="4" maxlength="1000" placeholder="What did your guests love?"></textarea>
        <small class="count" data-count aria-live="polite">0 / 1000</small>
      </label>
      <div class="grid2">
        <label class="field"><span>Your name, as you'd like it shown</span><input name="name" maxlength="80" autocomplete="given-name" value="${esc(d.first_name || '')}"></label>
        <label class="field"><span>City <i>(optional)</i></span><input name="city" maxlength="80" autocomplete="address-level2"></label>
      </div>
      <label class="consent">
        <input type="checkbox" name="consent">
        <span>Funfolio may show my words, first name and city on their website.</span>
      </label>
      <p class="form-err" role="alert" data-err hidden></p>
      <button class="btn btn--primary" type="submit">Send my review</button>
    </form>`);

  const f = app.querySelector('[data-form]');
  const count = f.querySelector('[data-count]');
  f.comment.addEventListener('input', () => { count.textContent = `${f.comment.value.length} / 1000`; });
  f.addEventListener('change', (e) => {
    if (e.target.type !== 'radio') return;
    e.target.closest('.rate').querySelector('.rate__err').hidden = true;
    e.target.closest('.rate').classList.remove('is-missing');
  });

  let sending = false;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const err = f.querySelector('[data-err]');
    err.hidden = true;
    const pick = (name) => Number(f.querySelector(`input[name="${CSS.escape(name)}"]:checked`)?.value) || null;
    // every rating is needed: point at the first one that is missing
    const missing = [...f.querySelectorAll('[data-rate]')].filter((fs) => !pick(fs.dataset.rate));
    missing.forEach((fs) => { fs.classList.add('is-missing'); fs.querySelector('.rate__err').hidden = false; });
    if (missing.length) { missing[0].querySelector('input').focus(); return; }

    const payload = {
      p_token: token, p_overall: pick('overall'),
      p_artists: Object.fromEntries(artists.map((a) => [a.id, pick(`artist:${a.id}`)])),
      p_comment: f.comment.value.trim(), p_name: f.name.value.trim(), p_city: f.city.value.trim(),
      p_consent: f.consent.checked,
    };
    const btn = f.querySelector('[type=submit]');
    sending = true; btn.disabled = true; btn.textContent = 'Sending…';
    try {
      if (DEMO) await new Promise((r) => setTimeout(r, 600));
      else await rpc('submit_review', payload);
      thanks(payload);
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      sending = false; btn.disabled = false; btn.textContent = 'Send my review';
    }
  });
}

async function thanks(p) {
  const g = await googleLink();
  show(`<section class="card card--msg">
    <div class="hero-blob hero-blob--yay">${face(4)}</div>
    <h1>Thank you${p.p_name ? `, ${esc(p.p_name)}` : ''}!</h1>
    <p>Your review reached the Funfolio team. ${p.p_consent && p.p_comment ? 'If we put it on our website, it shows your words, first name and city, nothing else.' : ''}</p>
    ${g ? `<div class="google">
      <p><b>Got one more minute?</b> A Google review helps other families find us.</p>
      <a class="btn btn--primary" href="${esc(g)}" target="_blank" rel="noopener">Review us on Google</a>
    </div>` : ''}
    <a class="btn btn--ghost" href="/">Visit Funfolio Events</a>
  </section>`);
  if (!reducedMotion) app.querySelector('.hero-blob--yay')?.classList.add('is-bouncing');
}

/* ---------------------------------------------------------------- start */
async function start() {
  const site = SUPABASE_URL ? await fetchSettings(['content', 'services'], 2500) : null; // never blocks: null on failure
  if (site) {
    setContact(site.content?.contact);
    normaliseServices(site.services).forEach((x) => { SERVICES[x.key] = x.label; });
  }
  if (DEMO) {
    const day = new Date(Date.now() - 2 * 864e5);
    form({ first_name: 'Priya', event_date: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, services: ['caricature', 'doodle'], artists: [{ id: 'demo-1', name: 'Ravi' }] });
    return;
  }
  if (!/^[0-9a-f]{64}$/.test(token)) {
    message('This link doesn’t work', 'Please open the full link we sent you on WhatsApp. If it still doesn’t work, message us and we’ll send a new one.', { blob: 1, wa: 'Hi Funfolio! My review link is not working. Could you send a new one?' });
    return;
  }
  let d;
  try { d = await rpc('review_form', { p_token: token }); }
  catch {
    message('We couldn’t load the form', 'Please check your internet connection and reload this page.', { blob: 1 });
    return;
  }
  if (d?.state === 'open') form(d);
  else if (d?.state === 'done') message('We already have your review', 'Thank you so much for taking the time. It means a lot to our team.', { blob: 4 });
  else if (d?.state === 'expired') message('This link has expired', 'Review links work for 30 days. Message us and we’ll happily send a new one.', { blob: 1, wa: 'Hi Funfolio! My review link has expired. Could you send a new one?' });
  else message('This link doesn’t work', 'Please open the full link we sent you on WhatsApp. If it still doesn’t work, message us and we’ll send a new one.', { blob: 1, wa: 'Hi Funfolio! My review link is not working. Could you send a new one?' });
}
start();
