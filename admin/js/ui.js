// ui.js – small DOM + formatting helpers shared by every view.
import { CURRENCY, LOCALE } from './config.js';
import { DEFAULT_SERVICES, normaliseServices } from '../../js/services-data.js';

export const $ = (s, c = document) => c.querySelector(s);
export const $$ = (s, c = document) => [...c.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const money = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 });
export const fmtMoney = (n) => (n == null || n === '' ? '—' : money.format(Number(n)));
export const fmtDate = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString(LOCALE, opts) : '—';
export const fmtAgo = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(iso);
};
export const today = () => new Date().toISOString().slice(0, 10);
export const sum = (rows, key) => rows.reduce((t, r) => t + (Number(r[key]) || 0), 0);

// Categories. SERVICES maps every known key (also removed ones, so old enquiries keep a name) to its short name.
// setServices() refreshes both when the console starts and after each change in Website → Categories.
let serviceList = normaliseServices(null);
export const SERVICES = Object.fromEntries(DEFAULT_SERVICES.map((s) => [s.key, s.label]));
export function setServices(saved) { serviceList = normaliseServices(saved); serviceList.forEach((s) => { SERVICES[s.key] = s.label; }); }
export const getServices = () => serviceList;
/** [key, name] pairs to choose from in forms: current categories, plus removed ones that are already picked. */
export const serviceChoices = (picked = []) => serviceList.filter((s) => !s.removed || picked.includes(s.key)).map((s) => [s.key, s.label]);
export const STATUS = {
  new: { label: 'New', hint: 'Just arrived' },
  won: { label: 'Confirmed', hint: 'Deal won' },
  lost: { label: 'Lost', hint: 'Did not convert' },
};
/** Where an artist payment stands. Mirrors the database rules (48 h to verify, then locked): supabase/artist-portal.sql. */
export const VERIFY_HOURS = 48;
export function payState(j) {
  const marked = j.paid_marked_at ? new Date(j.paid_marked_at).getTime() : null;
  const windowMs = VERIFY_HOURS * 3600e3;
  if (j.artist_verified_at) return { key: 'verified', label: 'Verified by artist', locked: true, late: marked != null && new Date(j.artist_verified_at).getTime() > marked + windowMs };
  if (!j.paid) return { key: 'due', label: 'Unpaid', locked: false };
  if (marked == null) return { key: 'paid', label: 'Paid', locked: false };
  if (j.artist_disputed_at) return { key: 'disputed', label: 'Artist says not received', locked: false };
  if (marked + windowMs <= Date.now()) return { key: 'auto', label: 'Auto-verified (48 h)', locked: true };
  return { key: 'awaiting', label: 'Paid · awaiting artist', locked: false, until: marked + windowMs };
}
/** The paid switch plus the payment state, for one artist job. The switch is disabled once the payment is locked. */
export function payControl(j, attr = 'data-paid') {
  const s = payState(j);
  const hint = s.key === 'awaiting' ? `Artist can confirm until ${new Date(s.until).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
    : s.key === 'verified' ? `Locked${s.late ? ' · confirmed late' : ''}` : s.key === 'auto' ? 'Locked · the artist did not reply in time' : s.key === 'disputed' ? 'Un-mark “paid” to fix it' : '';
  return `<div class="pay"><label class="switch"><input type="checkbox" ${attr}${j.paid ? ' checked' : ''}${s.locked ? ' disabled' : ''}><span>${j.paid ? 'Paid' : 'Unpaid'}</span></label>`
    + `<span class="pill pill--pay-${s.key}"${hint ? ` title="${esc(hint)}"` : ''}>${esc(s.label)}</span></div>`;
}
export const SOURCES = { website: 'Website', manual: 'Added by hand', whatsapp: 'WhatsApp', instagram: 'Instagram', referral: 'Referral', other: 'Other' };
export const statusPill = (s) => `<span class="pill pill--${esc(s)}">${esc(STATUS[s]?.label || s)}</span>`;

/** wa.me link for a customer phone (Indian numbers get +91 when no country code was typed). */
export function waTo(phone, text = '') {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  if (!d) return '';
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** One-click Google Calendar link (works with no setup; the automatic sync needs SETUP-ADMIN.md step 6). */
export function gcalLink(lead) {
  if (!lead.event_date) return '';
  const d = lead.event_date.replace(/-/g, '');
  const n = new Date(lead.event_date + 'T00:00:00'); n.setDate(n.getDate() + 1);
  const d2 = `${n.getFullYear()}${String(n.getMonth() + 1).padStart(2, '0')}${String(n.getDate()).padStart(2, '0')}`;
  const svc = (lead.services || []).map((s) => SERVICES[s] || s).join(' + ');
  const details = [`Client: ${lead.name} ${lead.phone || ''}`, lead.timing && `Timing: ${lead.timing}`, lead.guests && `Guests: ${lead.guests}`, lead.final_amount && `Deal: ${fmtMoney(lead.final_amount)}`].filter(Boolean).join('\n');
  const p = new URLSearchParams({ action: 'TEMPLATE', text: `Funfolio · ${svc} · ${lead.name}`, dates: `${d}/${d2}`, details, location: [lead.venue, lead.state].filter(Boolean).join(', ') });
  return `https://calendar.google.com/calendar/render?${p}`;
}

/* ---------- toast ---------- */
export function toast(msg, kind = 'ok') {
  const host = $('#toasts');
  const t = document.createElement('div');
  t.className = `toast toast--${kind}`;
  t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  t.textContent = msg;
  host.append(t);
  setTimeout(() => { t.classList.add('is-out'); setTimeout(() => t.remove(), 300); }, kind === 'error' ? 6000 : 3200);
}

/** Run an async action with a busy button and error toast. */
export async function act(btn, fn, okMsg) {
  if (btn) { btn.disabled = true; btn.dataset.busy = '1'; }
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(e.message || String(e), 'error'); if (e && typeof e === 'object') e.shown = true; throw e; }
  finally { if (btn) { btn.disabled = false; delete btn.dataset.busy; } }
}

/* ---------- drawer (side panel) ---------- */
let lastFocus = null, clearing = 0;
export function openDrawer(html, { title = '', wide = false } = {}) {
  const d = $('#drawer');
  clearTimeout(clearing); // reopened while the last one was still sliding out: keep the new content
  lastFocus = document.activeElement;
  d.innerHTML = `<div class="drawer__backdrop" data-close></div>
    <section class="drawer__panel${wide ? ' drawer__panel--wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <header class="drawer__head"><h2 id="drawer-title">${esc(title)}</h2><button class="icon-btn" type="button" data-close aria-label="Close panel">${icon('x')}</button></header>
      <div class="drawer__body">${html}</div>
    </section>`;
  d.hidden = false;
  document.body.classList.add('no-scroll');
  requestAnimationFrame(() => d.classList.add('is-open'));
  d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeDrawer));
  d.addEventListener('keydown', trap);
  setTimeout(() => (d.querySelector('[autofocus]') || d.querySelector('.drawer__body input, .drawer__body select, .drawer__body textarea, .drawer__body button') || d.querySelector('[data-close]'))?.focus(), 30);
  return d.querySelector('.drawer__body');
}
export function closeDrawer() {
  const d = $('#drawer');
  if (d.hidden) return;
  d.classList.remove('is-open');
  d.removeEventListener('keydown', trap);
  document.body.classList.remove('no-scroll');
  clearing = setTimeout(() => { d.hidden = true; d.innerHTML = ''; }, 220);
  lastFocus?.focus?.();
}
function trap(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeDrawer(); return; }
  if (e.key !== 'Tab') return;
  const f = $$('.drawer__panel a[href], .drawer__panel button:not([disabled]), .drawer__panel input, .drawer__panel select, .drawer__panel textarea', $('#drawer')).filter((x) => x.offsetParent !== null);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
  else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
}

/** Confirm with a native dialog element (keyboard + screen reader friendly). */
export function confirmDialog(message, { ok = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'confirm';
    const id = `dlg-${Date.now()}`;
    dlg.setAttribute('aria-labelledby', id); // screen readers announce the question when it opens
    dlg.innerHTML = `<p id="${id}">${esc(message)}</p><div class="confirm__row"><button class="btn btn--ghost" value="no">Cancel</button><button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" value="yes">${esc(ok)}</button></div>`;
    document.body.append(dlg);
    dlg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => dlg.close(b.value)));
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'yes'); dlg.remove(); });
    dlg.showModal();
    dlg.querySelector('[value="no"]').focus();
  });
}

/** Read a form into a plain object; empty strings become null, number inputs become numbers. */
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.type === 'submit' || el.type === 'button') continue;
    if (el.type === 'checkbox' && el.dataset.multi !== undefined) { (o[el.name] ||= []); if (el.checked) o[el.name].push(el.value); continue; }
    if (el.type === 'checkbox') { o[el.name] = el.checked; continue; }
    if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; continue; } // only the picked option counts
    const v = el.value.trim();
    o[el.name] = v === '' ? null : el.type === 'number' ? Number(v) : v;
  }
  return o;
}

/* ---------- icons: one 24px, 2px-stroke set, authored here ---------- */
const P = {
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  wallet: '<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7V6a2 2 0 0 1 2-2h11"/><circle cx="16.5" cy="13.5" r="1.2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  brush: '<path d="M14 4l6 6-8 8H6v-6z"/><path d="M12 6l6 6M4 20c1.5-.2 2-1 2-2"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1.2-1.2 2 .8v1.6c-4 .5-8.4-3.9-8-8h1.6l.8 2z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  out: '<path d="M14 4h6v16h-6M10 8l-4 4 4 4M6 12h11"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.3-1"/>',
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[name] || ''}</svg>`;

/** Resize an image file in the browser → WebP blob, or JPEG where WebP is not supported ({ blob, w, h, ext }). Keeps uploads small and fast. */
export async function resizeImage(file, maxW) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxW / bmp.width);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  let blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
  // Safari cannot encode WebP and silently returns a large PNG instead: use JPEG there
  if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  return { blob, w, h, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' };
}

/** Download rows as a CSV file (opens in Excel / Google Sheets). */
export function downloadCSV(name, rows) {
  if (!rows.length) { toast('Nothing to export yet.'); return; }
  const cols = Object.keys(rows[0]);
  const cell = (v) => {
    let s = Array.isArray(v) ? v.join(' + ') : String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = `'${s}`; // stop Excel/Sheets reading customer text as a formula
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = `${name}-${today()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
