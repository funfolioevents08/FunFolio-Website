// booking.js – the booking form. Validates inline, then opens a PRE-FILLED WhatsApp chat.
// It cannot send a WhatsApp message silently: the visitor still has to tap Send in WhatsApp.
// When the admin database is connected (js/config.js SUPABASE_URL), the enquiry is ALSO saved for the team,
// and the page copy says so (index.html; STATIC_COPY below covers the other case). Without it, nothing is stored anywhere.

import { bookingLink, SERVICE_LABELS } from './booking-message.js';
import { LIVE, saveEnquiry } from './site-data.js';
import { initStatePicker, canonicalState } from './state-picker.js';

// index.html holds the wording for a connected site (enquiries are saved). When the database is not connected
// nothing is stored, so the page must say that instead.
const STATIC_COPY = {
  '.form__fine': 'We only use what you type to build the WhatsApp message in your browser. Nothing is stored or sent until you tap Send in WhatsApp.',
  '.book__note': 'This form does not send anything by itself. It opens a pre-filled WhatsApp chat, and your enquiry only reaches us when you tap Send.',
  '[data-faq-id="after"] .faq__inner p': 'The form opens WhatsApp with your details already typed in. Tap Send there, and our team replies with availability and a quote. Nothing is sent until you tap Send in WhatsApp.',
};

const $ = (s, c = document) => c.querySelector(s);

/** Optional field: any https link on a Google Maps host (google.*, maps.app.goo.gl, goo.gl, g.co). */
const isMapsLink = (raw) => {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return /(^|\.)google\.[a-z.]+$|(^|\.)goo\.gl$|^g\.co$/i.test(u.hostname);
  } catch { return false; }
};

export function initBooking({ gsap, reducedMotion }) {
  const form = $('[data-book-form]');
  if (!form) return;
  const thanks = $('[data-book-thanks]');
  const fallback = $('[data-book-fallback]');
  const dateEl = form.elements.date;
  initStatePicker(form); // type-ahead (trie) instead of the long dropdown

  if (LIVE) {
    form.querySelectorAll('[data-live-only]').forEach((el) => { el.hidden = false; });
  } else {
    for (const [sel, text] of Object.entries(STATIC_COPY)) { const el = document.querySelector(sel); if (el) el.textContent = text; }
  }

  // no past dates (local today)
  const t = new Date();
  dateEl.min = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;

  /* ---------- pre-select a service ("Book this", ?service=, lightbox button) ---------- */
  const pick = (ids) => {
    ids.forEach((id) => { const box = form.querySelector(`input[name="services"][value="${CSS.escape(id)}"]`); if (box) box.checked = true; });
    clearError('services');
  };
  const fromUrl = new URLSearchParams(location.search).get('service');
  if (fromUrl) pick(fromUrl.split(',').map((x) => x.trim()).filter((x) => SERVICE_LABELS[x]));
  try { const s = sessionStorage.getItem('ff-service'); if (s && SERVICE_LABELS[s]) pick([s]); sessionStorage.removeItem('ff-service'); } catch (e) { /* ignore */ }
  window.addEventListener('ff:select-service', (e) => { if (SERVICE_LABELS[e.detail?.service]) pick([e.detail.service]); });

  /* ---------- validation ---------- */
  const val = () => ({
    name: form.elements.name.value.trim(),
    phone: LIVE ? form.elements.phone.value.trim() : '',
    services: [...form.querySelectorAll('input[name="services"]:checked')].map((c) => c.value),
    date: dateEl.value,
    timing: form.elements.timing.value.trim(),
    venue: form.elements.venue.value.trim(),
    maps: (m => (m && !/^https?:\/\//i.test(m) ? `https://${m}` : m))(form.elements.maps.value.trim()), // add https:// if pasted without it
    state: canonicalState(form.elements.state.value), // '' unless it is exactly a real state
    guests: form.elements.guests.value.trim(),
    notes: form.elements.notes.value.trim(),
  });

  function validate(v) {
    const e = {};
    if (v.name.length < 2) e.name = 'Please tell us your name.';
    if (LIVE && (v.phone.replace(/\D/g, '').length < 10 || !/^[+\d\s()-]+$/.test(v.phone))) e.phone = 'Add your WhatsApp number, e.g. 98765 43210.';
    if (!v.services.length) e.services = 'Pick at least one service.';
    if (!v.date) e.date = 'When is your event?';
    else if (v.date < dateEl.min) e.date = 'Please choose today or a future date.';
    if (!v.timing) e.timing = 'Add the timing, e.g. 7 PM – 11 PM.';
    if (v.venue.length < 3) e.venue = 'Add the venue name and address.';
    if (v.maps && !isMapsLink(v.maps)) e.maps = 'Paste a Google Maps link, e.g. https://maps.app.goo.gl/…';
    if (!v.state) e.state = 'Start typing and pick your state from the suggestions.';
    if (v.guests && !(Number.isInteger(+v.guests) && +v.guests >= 1 && +v.guests <= 100000)) e.guests = 'Use a whole number, like 150.';
    return e;
  }

  function fieldOf(key) { return form.querySelector(`[data-field="${key}"]`); }
  function setError(key, msg) {
    const f = fieldOf(key); if (!f) return;
    f.classList.add('has-error');
    f.querySelector('.field__err').textContent = msg;
    f.querySelectorAll('input, select, textarea').forEach((i) => i.setAttribute('aria-invalid', 'true'));
  }
  function clearError(key) {
    const f = fieldOf(key); if (!f) return;
    f.classList.remove('has-error');
    const err = f.querySelector('.field__err'); if (err) err.textContent = ''; // some fields (notes) have no error line
    f.querySelectorAll('input, select, textarea').forEach((i) => i.removeAttribute('aria-invalid'));
  }
  form.addEventListener('input', (e) => { const f = e.target.closest('[data-field]'); if (f) clearError(f.dataset.field); });
  form.addEventListener('change', (e) => { const f = e.target.closest('[data-field]'); if (f) clearError(f.dataset.field); });

  /* ---------- submit ---------- */
  let busy = false; // a double tap must not open two chats or save two enquiries
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (busy || form.classList.contains('is-sent')) return;
    const v = val(), errs = validate(v);
    ['name', 'phone', 'services', 'date', 'timing', 'venue', 'maps', 'state', 'guests'].forEach(clearError);
    const keys = Object.keys(errs);
    if (keys.length) {
      keys.forEach((k) => setError(k, errs[k]));
      const first = fieldOf(keys[0]);
      first.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
      (first.querySelector('input, select, textarea'))?.focus({ preventScroll: true });
      return;
    }
    busy = true; setTimeout(() => { busy = false; }, 2000);
    const link = bookingLink(v);
    // The link holds the visitor's details, so it is not put in href: Google Analytics records the address of clicked links.
    fallback.onclick = (e) => { e.preventDefault(); const t = window.open(link, '_blank'); if (t) t.opener = null; else location.href = link; };
    const w = window.open(link, '_blank');   // user gesture: allowed. If blocked, the fallback link is right below.
    if (w) w.opener = null;
    // Google Analytics conversion (only exists when GA_MEASUREMENT_ID is set in config.js). No personal details sent.
    window.gtag?.('event', 'generate_lead', { method: 'booking_form', services: (v.services || []).join(', ') });
    // Save for the admin console (no-op when not connected). Skipped when the hidden spam-trap field was filled.
    let warn = $('[data-save-warn]', thanks);
    if (!warn) { warn = document.createElement('p'); warn.className = 'book__warn'; warn.dataset.saveWarn = ''; warn.setAttribute('role', 'status'); thanks.append(warn); }
    warn.hidden = true; warn.textContent = '';
    if (!form.elements.company?.value) {
      saveEnquiry(v).then((ok) => {
        if (ok) return;
        warn.textContent = 'We could not save your details on our side. Please tap Send in WhatsApp so we get your enquiry.';
        warn.hidden = false;
      });
    }
    form.classList.add('is-sent');
    thanks.hidden = false;
    if (!reducedMotion) gsap.fromTo(thanks, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' });
    thanks.focus({ preventScroll: false });
  });

  $('[data-book-again]')?.addEventListener('click', () => { form.classList.remove('is-sent'); thanks.hidden = true; form.elements.name.focus(); });
}
