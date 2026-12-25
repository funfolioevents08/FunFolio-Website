// admin.test.mjs – admin console screens in a fake browser (jsdom) against a fake Supabase.
// Nothing here talks to the real database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body><main id="m"></main><div id="toasts"></div><div id="drawer" hidden></div></body>',
  { url: 'https://example.test/admin/', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['document', 'window', 'location', 'localStorage', 'sessionStorage', 'history', 'HTMLElement', 'Event', 'navigator', 'KeyboardEvent', 'requestAnimationFrame', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true });
}
w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
w.HTMLDialogElement.prototype.close = function (v) { this.returnValue = v; this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
// jsdom lacks the form.<name> shortcut browsers have
for (const n of ['final_amount', 'quoted_amount', 'name', 'status', 'role', 'artist_id', 'email', 'password']) {
  Object.defineProperty(w.HTMLFormElement.prototype, n, { get() { return this.elements.namedItem(n); }, configurable: true });
}
localStorage.setItem('ff-admin-session', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 9e6, email: 'o@x.com', user_id: 'OWN', role: 'owner' }));

/* ---------- fake Supabase ---------- */
const lead = { id: 'L1', name: 'Priya', status: 'quoted', quoted_amount: 18000, final_amount: null, event_date: '2026-12-31', services: ['caricature'], source: 'website' };
let jobs = [], bigTable = 0;
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const m = init.method || 'GET', body = init.body ? JSON.parse(init.body) : null;
  calls.push([m, url.split('/rest/v1/')[1] || url, body]);
  const ok = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
  if (url.includes('/functions/')) return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  if (url.includes('/expenses?') && bigTable) { // 2,500 rows served 1000 at a time, like Supabase
    const u = new URL(url), off = +u.searchParams.get('offset'), lim = +u.searchParams.get('limit');
    return ok(Array.from({ length: Math.max(0, Math.min(lim, bigTable - off)) }, (_, i) => ({ id: off + i })));
  }
  if (url.includes('/leads?') && m === 'PATCH') { Object.assign(lead, body); return ok([lead]); }
  if (url.includes('/leads?')) return ok([lead]);
  if (url.includes('/payments') && m === 'POST') return ok([{ id: 'P1', ...body }]);
  if (url.includes('/assignments?')) return ok(jobs);
  return ok([]);
};
const tick = () => new Promise((r) => setTimeout(r, 120)); // long enough on a busy computer

const ui = await import('../admin/js/ui.js');
const { db } = await import('../admin/js/api.js');
const { openLead } = await import('../admin/js/views/leads.js');

test('formData reads only the picked radio button', () => {
  const f = document.createElement('form');
  f.innerHTML = '<input type=radio name=s value=new checked><input type=radio name=s value=won><input type=radio name=s value=lost>';
  assert.deepEqual(ui.formData(f), { s: 'new' });
});

test('enquiry panel: old status shows as New, Enter records a payment, Confirm keeps the quote', async () => {
  await openLead('L1'); await tick();
  const form = document.querySelector('[data-lead-form]');
  assert.equal(form.querySelector('input[name=status]:checked')?.value, 'new');

  const amt = document.querySelector('[data-p="amount"]'); amt.value = '5000';
  calls.length = 0;
  amt.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await tick();
  assert.deepEqual(calls.map((c) => `${c[0]} ${c[1].split('?')[0]}`), ['POST payments']);

  form.querySelector('input[name=status][value=won]').checked = true;
  calls.length = 0;
  form.dispatchEvent(new w.Event('submit', { cancelable: true })); await tick();
  const patch = calls.find((c) => c[0] === 'PATCH')?.[2];
  assert.equal(patch.status, 'won');
  assert.equal(patch.final_amount, 18000);
});

test('an enquiry with a paid artist is not deleted', async () => {
  jobs = [{ id: 'J1', lead_id: 'L1', artist_id: 'A1', paid: true, fee: 3000 }];
  await openLead('L1'); await tick();
  calls.length = 0;
  document.querySelector('[data-delete]').click(); await tick();
  assert.ok(!calls.some((c) => c[0] === 'DELETE'));
  jobs = [];
});

test('CSV export neutralises formulas but keeps numbers', async () => {
  let text = '';
  URL.createObjectURL = (b) => { b.text().then((t) => (text = t)); return 'blob:x'; }; URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = () => {};
  ui.downloadCSV('t', [{ name: '=HYPERLINK("http://evil")', n: -5, ok: 'Asha' }]); await tick();
  assert.equal(text.split('\n')[1], `"'=HYPERLINK(""http://evil"")",-5,Asha`);
});

test('lists fetch every page, not just the first 1000 rows', async () => {
  bigTable = 2500;
  const rows = await db.list('expenses');
  assert.equal(rows.length, 2500);
  assert.equal(new Set(rows.map((r) => r.id)).size, 2500);
  bigTable = 0;
});

test('dashboard nudges for a backup, Settings downloads every table in one file', async () => {
  const main = document.querySelector('#m');
  const { render: dash } = await import('../admin/js/views/dashboard.js');
  await dash(main); await tick();
  assert.match(main.textContent, /not taken a backup yet/);

  const { render: settings } = await import('../admin/js/views/settings.js');
  await settings(main); await tick();
  let file = null;
  URL.createObjectURL = (b) => { b.text().then((t) => (file = JSON.parse(t))); return 'blob:x'; };
  calls.length = 0;
  main.querySelector('[data-full-backup]').click(); await tick(); await tick();
  assert.ok(file, 'backup file made');
  for (const t of ['leads', 'payments', 'artists', 'assignments', 'reviews', 'admins']) assert.ok(Array.isArray(file.tables[t]), t);
  assert.equal(file.tables.leads[0].name, 'Priya');
  assert.ok(calls.some((c) => c[0] === 'POST' && c[1].startsWith('settings') && c[2]?.key === 'backup.last'), 'date saved');
});
