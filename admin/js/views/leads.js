// leads.js – Enquiries: every query from the website (and ones added by hand), its status, price,
// payments and calendar sync. openLead(id) is also used by the dashboard and calendar.
import { db, calendar, MODE } from '../api.js';
import {
  $, $$, esc, icon, fmtMoney, fmtDate, fmtAgo, today, sum, SERVICES, serviceChoices, STATUS, SOURCES, statusPill, payControl,
  waTo, gcalLink, toast, act, openDrawer, closeDrawer, confirmDialog, formData, downloadCSV,
} from '../ui.js';

const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'];
const METHODS = { upi: 'UPI', cash: 'Cash', bank: 'Bank transfer', card: 'Card', other: 'Other' };

const SHOW_STEP = 100; // rows drawn at a time: a long table makes the screen slow on phones
let state = { filter: 'all', q: '', show: SHOW_STEP };

export async function render(main, { params }) {
  main.innerHTML = `
    <header class="page-head">
      <div><h1>Enquiries</h1><p class="muted">Every query from the website, plus any you add by hand.</p></div>
      <div class="page-head__actions">
        <button class="btn btn--ghost" type="button" data-export>${icon('download')}<span>Export CSV</span></button>
        <button class="btn btn--primary" type="button" data-new>${icon('plus')}<span>Add enquiry</span></button>
      </div>
    </header>
    <div class="toolbar">
      <label class="search">${icon('search')}<span class="visually-hidden">Search enquiries</span>
        <input type="search" placeholder="Search name, phone, venue…" value="${esc(state.q)}" data-q></label>
      <div class="chips" role="group" aria-label="Filter by status" data-filters></div>
    </div>
    <div data-list><div class="skeleton"></div></div>`;

  $('[data-new]', main).onclick = () => openLead(null);
  $('[data-q]', main).oninput = (e) => { state.q = e.target.value; state.show = SHOW_STEP; paint(); };

  let leads = [];
  const load = async () => { leads = (await db.list('leads', { order: 'created_at.desc' })).map((l) => (['contacted', 'quoted'].includes(l.status) ? { ...l, status: 'new' } : l)); paint(); }; // old Contacted / Quoted rows show as New

  $('[data-export]', main).onclick = async () => {
    const pays = await db.list('payments');
    downloadCSV('funfolio-enquiries', leads.map((l) => ({
      received: l.created_at?.slice(0, 10), name: l.name, phone: l.phone, status: STATUS[l.status]?.label, source: SOURCES[l.source] || l.source,
      services: (l.services || []).map((s) => SERVICES[s] || s), event_date: l.event_date, timing: l.timing, venue: l.venue, state: l.state,
      guests: l.guests, quoted: l.quoted_amount, final: l.final_amount, paid: sum(pays.filter((p) => p.lead_id === l.id), 'amount'), notes: l.notes, internal_notes: l.internal_notes,
    })));
  };

  function paint() {
    const counts = { all: leads.length };
    Object.keys(STATUS).forEach((s) => (counts[s] = 0));
    leads.forEach((l) => { counts[l.status]++; });
    const chips = [['new', 'New'], ['won', 'Confirmed'], ['lost', 'Lost'], ['all', 'All']];
    $('[data-filters]', main).innerHTML = chips.map(([k, label]) =>
      `<button type="button" class="chip${state.filter === k ? ' is-on' : ''}" aria-pressed="${state.filter === k}" data-f="${k}">${label}<b>${counts[k]}</b></button>`).join('');
    $$('[data-f]', main).forEach((b) => (b.onclick = () => { state.filter = b.dataset.f; state.show = SHOW_STEP; paint(); }));

    const q = state.q.toLowerCase().trim();
    const rows = leads.filter((l) =>
      (state.filter === 'all' || l.status === state.filter) &&
      (!q || [l.name, l.phone, l.venue, l.state, l.notes].some((v) => String(v || '').toLowerCase().includes(q))));

    const list = $('[data-list]', main);
    if (!leads.length) {
      list.innerHTML = `<div class="empty"><h2>No enquiries yet</h2><p>${MODE === 'live' ? 'When someone fills the booking form on the website, it appears here.' : 'Demo data was cleared.'} You can also add one by hand.</p></div>`;
      return;
    }
    if (!rows.length) { list.innerHTML = `<div class="empty"><p>Nothing matches. Try another filter or search.</p></div>`; return; }
    list.innerHTML = `<table class="table table--leads">
      <thead><tr><th scope="col">Customer</th><th scope="col">Services</th><th scope="col">Event date</th><th scope="col">Status</th><th scope="col" class="num">Deal</th><th scope="col">Received</th></tr></thead>
      <tbody>${rows.slice(0, state.show).map((l) => `
        <tr data-id="${l.id}" class="${l.status === 'new' ? 'is-new' : ''}${l.status === 'lost' && state.filter === 'all' ? ' is-lost' : ''}">
          <td data-label="Customer"><button type="button" class="link-btn" data-open="${l.id}">${esc(l.name)}</button><span class="sub">${esc(l.phone || SOURCES[l.source] || '')}</span></td>
          <td data-label="Services">${(l.services || []).map((s) => `<span class="tagx">${esc(SERVICES[s] || s)}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
          <td data-label="Event date">${fmtDate(l.event_date)}${l.event_date && l.event_date < today() && l.status !== 'won' ? ' <span class="muted">(past)</span>' : ''}</td>
          <td data-label="Status"><label class="visually-hidden" for="st-${l.id}">Status for ${esc(l.name)}</label>
            <select id="st-${l.id}" class="status-select status-select--${l.status}" data-status="${l.id}">${Object.entries(STATUS).map(([k, s]) => `<option value="${k}"${k === l.status ? ' selected' : ''}>${s.label}</option>`).join('')}</select></td>
          <td data-label="Deal" class="num">${fmtMoney(l.final_amount ?? l.quoted_amount)}</td>
          <td data-label="Received"><span title="${esc(fmtDate(l.created_at))}">${fmtAgo(l.created_at)}</span></td>
        </tr>`).join('')}</tbody></table>
      ${rows.length > state.show ? `<div class="btn-row"><button class="btn btn--ghost" type="button" data-more>Show more (${rows.length - state.show} left)</button></div>` : ''}`;
    $('[data-more]', list)?.addEventListener('click', () => { state.show += SHOW_STEP; paint(); $('[data-more]', list)?.focus(); }); // keep keyboard focus in place
    $$('[data-open]', list).forEach((b) => (b.onclick = () => openLead(b.dataset.open, { onChange: load })));
    $$('[data-status]', list).forEach((sel) => (sel.onchange = async () => {
      const lead = leads.find((x) => x.id === sel.dataset.status);
      const prev = lead.status;
      const change = { status: sel.value };
      if (sel.value === 'won' && lead.final_amount == null && lead.quoted_amount != null) change.final_amount = lead.quoted_amount; // confirmed at the quoted price
      const updated = await act(sel, () => db.update('leads', lead.id, change), `Marked as ${STATUS[sel.value].label}.`).catch(() => null);
      if (!updated) { sel.value = prev; return; }
      Object.assign(lead, updated);
      if (prev === 'won' || sel.value === 'won') syncCalendar(lead);
      paint();
    }));
  }

  await load();
  if (params[0]) openLead(params[0], { onChange: load });
  // reopen the list's panel callback for new leads too
  $('[data-new]', main).onclick = () => openLead(null, { onChange: load });
}

/* =============================================================== lead panel */
export async function openLead(id, { onChange } = {}) {
  const lead = id ? (await db.list('leads', { eq: { id } }))[0] : { status: 'new', source: 'manual', services: [], name: '' };
  if (!lead) { toast('That enquiry no longer exists.', 'error'); return; }
  if (['contacted', 'quoted'].includes(lead.status)) lead.status = 'new'; // old statuses show as New
  const isNew = !id;
  const payments = id ? await db.list('payments', { eq: { lead_id: id }, order: 'paid_on.asc' }) : [];
  const priceList = await db.list('price_list', { order: 'sort.asc' }).catch(() => []);
  // artists: who is on this event, plus everyone's bookings to warn about double-booking
  const [artists, allJobs, allLeads] = id ? await Promise.all([db.list('artists', { order: 'name.asc' }), db.list('assignments'), db.list('leads')]) : [[], [], []];
  const jobs = allJobs.filter((j) => j.lead_id === id);

  const body = openDrawer(`
    ${isNew ? '' : `<div class="lead-actions">
      ${lead.phone ? `<a class="btn btn--wa btn--sm" href="${esc(waTo(lead.phone, `Hi ${lead.name}, this is Funfolio Events.`))}" target="_blank" rel="noopener">${icon('wa')}<span>WhatsApp</span></a>
      <a class="btn btn--ghost btn--sm" href="tel:${esc(lead.phone)}">Call</a>` : ''}
      ${lead.event_date ? `<a class="btn btn--ghost btn--sm" href="${esc(gcalLink(lead))}" target="_blank" rel="noopener">${icon('calendar')}<span>Add to Google Calendar</span></a>` : ''}
      <span class="muted small">Received ${fmtAgo(lead.created_at)} · ${esc(SOURCES[lead.source] || lead.source)}</span>
    </div>`}

    <form class="stack" data-lead-form novalidate>
      <fieldset class="seg" aria-label="Status">
        <legend class="label">Status</legend>
        ${Object.entries(STATUS).map(([k, s]) => `<label class="seg__opt seg__opt--${k}"><input type="radio" name="status" value="${k}"${lead.status === k ? ' checked' : ''}><span>${s.label}</span></label>`).join('')}
      </fieldset>
      <label class="field" data-lost ${lead.status === 'lost' ? '' : 'hidden'}><span>Why was it lost?</span>
        <input name="lost_reason" value="${esc(lead.lost_reason)}" placeholder="e.g. Budget, date taken, went with another vendor"></label>

      <section class="card card--deal">
        <h3>Deal</h3>
        <div class="grid2">
          <label class="field"><span>Quoted price (₹)</span><input name="quoted_amount" type="number" min="0" step="100" inputmode="numeric" value="${lead.quoted_amount ?? ''}"></label>
          <label class="field"><span>Final price (₹)</span><input name="final_amount" type="number" min="0" step="100" inputmode="numeric" value="${lead.final_amount ?? ''}"></label>
        </div>
        ${priceList.length ? `<p class="small muted">Price list: ${priceList.map((p) => `${esc(p.label)} ${fmtMoney(p.price)}`).join(' · ')}</p>` : ''}
        ${isNew ? '' : `<div class="deal-sum" data-deal-sum></div>
        <h4>Payments received</h4>
        <ul class="pay-list" data-pays></ul>
        <details class="add-pay"><summary class="btn btn--ghost btn--sm">${icon('plus')}<span>Record a payment</span></summary>
          <div class="grid4" data-pay-form>
            <label class="field"><span>Amount (₹)</span><input type="number" min="1" step="1" inputmode="numeric" data-p="amount"></label>
            <label class="field"><span>Date</span><input type="date" value="${today()}" data-p="paid_on"></label>
            <label class="field"><span>Method</span><select data-p="method">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
            <label class="field"><span>Note</span><input placeholder="Advance, balance…" data-p="note"></label>
            <button class="btn btn--primary btn--sm" type="button" data-add-pay>Save payment</button>
          </div>
        </details>`}
      </section>

      ${isNew ? '' : `<section class="card">
        <h3>Artists</h3>
        <ul class="job-list" data-jobs></ul>
        <div class="grid4 add-job">
          <label class="field"><span>Artist</span><select data-j="artist_id"></select></label>
          <label class="field"><span>Doing</span><select data-j="service"><option value="">Any</option>${serviceChoices(lead.services || []).map(([k, v]) => `<option value="${k}"${(lead.services || [])[0] === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
          <label class="field"><span>Fee (₹)</span><input type="number" min="0" step="100" inputmode="numeric" data-j="fee"></label>
          <button class="btn btn--primary btn--sm" type="button" data-add-job>${icon('plus')}<span>Assign</span></button>
        </div>
        <p class="small warn" data-clash aria-live="polite"></p>
      </section>`}

      <section class="card">
        <h3>Event</h3>
        <div class="grid2">
          <label class="field"><span>Customer name *</span><input name="name" required maxlength="120" value="${esc(lead.name)}" ${isNew ? 'autofocus' : ''}></label>
          <label class="field"><span>Phone / WhatsApp</span><input name="phone" type="tel" inputmode="tel" maxlength="30" value="${esc(lead.phone)}"></label>
        </div>
        <fieldset class="field"><legend>Services</legend>
          <div class="opts">${serviceChoices(lead.services || []).map(([k, v]) => `<label class="opt"><input type="checkbox" name="services" value="${k}" data-multi${(lead.services || []).includes(k) ? ' checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>
        </fieldset>
        <div class="grid2">
          <label class="field"><span>Event date</span><input name="event_date" type="date" value="${esc(lead.event_date)}"></label>
          <label class="field"><span>Timing</span><input name="timing" maxlength="80" value="${esc(lead.timing)}" placeholder="7 PM – 11 PM"></label>
        </div>
        <label class="field"><span>Venue</span><textarea name="venue" rows="2" maxlength="400">${esc(lead.venue)}</textarea></label>
        <div class="grid3">
          <label class="field"><span>State</span><select name="state"><option value="">—</option>${STATES.map((s) => `<option${s === lead.state ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
          <label class="field"><span>Guests</span><input name="guests" type="number" min="1" max="100000" value="${lead.guests ?? ''}"></label>
          <label class="field"><span>Came from</span><select name="source">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}"${k === lead.source ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>Customer's message</span><textarea name="notes" rows="2" maxlength="1000">${esc(lead.notes)}</textarea></label>
      </section>

      <label class="field"><span>Internal notes <span class="muted">(only your team sees these)</span></span><textarea name="internal_notes" rows="3">${esc(lead.internal_notes)}</textarea></label>

      <div class="drawer__foot">
        ${isNew ? '' : `<button class="btn btn--ghost btn--danger-text" type="button" data-delete>${icon('trash')}<span>Delete</span></button>`}
        <button class="btn btn--primary" type="submit">${isNew ? 'Add enquiry' : 'Save changes'}</button>
      </div>
    </form>`, { title: isNew ? 'New enquiry' : lead.name, wide: true });

  const form = $('[data-lead-form]', body);
  form.addEventListener('change', (e) => { if (e.target.name === 'status') $('[data-lost]', form).hidden = e.target.value !== 'lost'; });

  const paintPays = () => {
    if (isNew) return;
    const paid = sum(payments, 'amount');
    const total = Number(form.final_amount.value || lead.final_amount || 0);
    $('[data-deal-sum]', body).innerHTML = `
      <div><span class="small muted">Received</span><b>${fmtMoney(paid)}</b></div>
      <div><span class="small muted">Still due</span><b class="${total - paid > 0 ? 'due' : ''}">${total ? fmtMoney(Math.max(0, total - paid)) : '—'}</b></div>`;
    $('[data-pays]', body).innerHTML = payments.length ? payments.map((p) => `
      <li><span>${fmtDate(p.paid_on)}</span><span>${esc(METHODS[p.method] || p.method)}${p.note ? ` · ${esc(p.note)}` : ''}</span><b>${fmtMoney(p.amount)}</b>
        <button class="icon-btn" type="button" data-del-pay="${p.id}" aria-label="Delete payment of ${fmtMoney(p.amount)}">${icon('trash')}</button></li>`).join('')
      : '<li class="muted">No payments yet.</li>';
    $$('[data-del-pay]', body).forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog('Delete this payment?'))) return;
      await act(b, () => db.remove('payments', b.dataset.delPay), 'Payment deleted.');
      payments.splice(payments.findIndex((p) => p.id === b.dataset.delPay), 1);
      paintPays(); onChange?.();
    }));
  };
  paintPays();
  form.final_amount.addEventListener('input', paintPays);

  /* ---- artists on this event ---- */
  const artistById = Object.fromEntries(artists.map((a) => [a.id, a]));
  const leadById = Object.fromEntries(allLeads.map((l) => [l.id, l]));
  const busyOn = (artistId) => allJobs.filter((j) => j.artist_id === artistId && j.lead_id !== lead.id && leadById[j.lead_id]?.event_date && leadById[j.lead_id].event_date === lead.event_date && leadById[j.lead_id].status !== 'lost');
  const paintJobs = () => {
    const ul = $('[data-jobs]', body); if (!ul) return;
    ul.innerHTML = jobs.length ? jobs.map((j) => `<li data-job="${j.id}">
      <div><b>${esc(artistById[j.artist_id]?.name || 'Unknown artist')}</b><span class="sub">${esc(SERVICES[j.service] || 'Any service')}</span></div>
      <b>${fmtMoney(j.fee)}</b>
      ${payControl(j, 'data-jpaid')}
      <button class="icon-btn" type="button" data-jdel aria-label="Remove ${esc(artistById[j.artist_id]?.name || 'artist')} from this event">${icon('trash')}</button></li>`).join('')
      : '<li class="muted">No artists assigned yet.</li>';
    // artists not on this event yet: active ones, best skill match first
    const pick = $('[data-j="artist_id"]', body);
    const options = artists.filter((a) => a.active !== false && !jobs.some((j) => j.artist_id === a.id))
      .sort((x, y) => (lead.services || []).filter((k) => (y.skills || []).includes(k)).length - (lead.services || []).filter((k) => (x.skills || []).includes(k)).length);
    pick.innerHTML = options.length ? options.map((a) => `<option value="${a.id}">${esc(a.name)}${(a.skills || []).length ? ` (${(a.skills || []).map((k) => esc(SERVICES[k]?.split(' ').pop() || k)).join(', ')})` : ''}${busyOn(a.id).length ? ' · busy that day' : ''}</option>`).join('') : '<option value="">No more active artists</option>';
    const fee = $('[data-j="fee"]', body);
    const syncFee = () => { const a = artistById[pick.value]; fee.value = a?.default_fee ?? ''; const c = a && lead.event_date ? busyOn(a.id) : []; $('[data-clash]', body).textContent = c.length ? `${a.name} is already booked on ${fmtDate(lead.event_date)} for ${c.map((j) => leadById[j.lead_id].name).join(', ')}.` : ''; };
    pick.onchange = syncFee; syncFee();
    $$('[data-job]', body).forEach((li) => {
      const j = jobs.find((x) => x.id === li.dataset.job);
      $('[data-jpaid]', li).onchange = async (e) => {
        const paid = e.target.checked;
        try { Object.assign(j, await act(null, () => db.update('assignments', j.id, { paid, paid_on: paid ? today() : null }), paid ? 'Artist marked as paid.' : 'Marked as unpaid.')); } catch { e.target.checked = !paid; }
        paintJobs(); onChange?.();
      };
      $('[data-jdel]', li).onclick = async (e) => {
        if (!(await confirmDialog(`Remove ${artistById[j.artist_id]?.name || 'this artist'} from this event?`, { ok: 'Remove' }))) return;
        await act(e.currentTarget, () => db.remove('assignments', j.id), 'Artist removed.');
        jobs.splice(jobs.indexOf(j), 1); allJobs.splice(allJobs.indexOf(j), 1); paintJobs(); onChange?.();
      };
    });
  };
  paintJobs();
  $('[data-add-job]', body)?.addEventListener('click', async (e) => {
    const get = (k) => $(`[data-j="${k}"]`, body);
    if (!get('artist_id').value) { toast('Add artists first (Artists page).', 'error'); return; }
    const row = await act(e.currentTarget, () => db.insert('assignments', { lead_id: lead.id, artist_id: get('artist_id').value, service: get('service').value || null, fee: Number(get('fee').value) || 0, paid: false, paid_on: null }), 'Artist assigned.');
    jobs.push(row); allJobs.push(row); paintJobs(); onChange?.();
  });

  $('[data-add-pay]', body)?.addEventListener('click', async (e) => {
    const get = (k) => $(`[data-p="${k}"]`, body);
    const amount = Number(get('amount').value);
    if (!(amount > 0)) { toast('Enter the amount received.', 'error'); get('amount').focus(); return; }
    const p = await act(e.currentTarget, () => db.insert('payments', { lead_id: lead.id, amount, paid_on: get('paid_on').value || today(), method: get('method').value, note: get('note').value.trim() || null }), 'Payment saved.');
    payments.push(p); get('amount').value = ''; get('note').value = '';
    paintPays(); onChange?.();
  });

  // Enter inside "Record a payment" or "Assign artist" presses that row's button, not "Save changes"
  [['[data-pay-form]', '[data-add-pay]'], ['.add-job', '[data-add-job]']].forEach(([box, btn]) => {
    $(box, body)?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      e.preventDefault(); $(btn, body).click();
    });
  });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = formData(form);
    if (!v.name) { toast('Add the customer name.', 'error'); form.name.focus(); return; }
    v.services = v.services || [];
    if (v.status !== 'lost') v.lost_reason = null;
    if (v.status === 'won' && v.final_amount == null && v.quoted_amount != null) v.final_amount = v.quoted_amount; // confirmed at the quoted price
    const btn = form.querySelector('[type="submit"]');
    let saved;
    try {
      saved = isNew ? await act(btn, () => db.insert('leads', v), 'Enquiry added.') : await act(btn, () => db.update('leads', lead.id, v), 'Saved.');
    } catch { return; }
    const calRelevant = !isNew && (lead.status === 'won' || saved.status === 'won') &&
      ['status', 'event_date', 'timing', 'venue', 'state', 'name', 'services', 'final_amount'].some((k) => JSON.stringify(lead[k] ?? null) !== JSON.stringify(saved[k] ?? null));
    if ((isNew && saved.status === 'won') || calRelevant) syncCalendar(saved);
    closeDrawer(); onChange?.();
  };

  $('[data-delete]', body)?.addEventListener('click', async (e) => {
    if (jobs.some((j) => j.paid)) { toast('An artist on this event is marked as paid, so it cannot be deleted. Mark it Lost instead.', 'error'); return; }
    if (!(await confirmDialog(`Delete the enquiry from ${lead.name}? Its payments and artist bookings are deleted too.`))) return;
    await act(e.currentTarget, () => db.remove('leads', lead.id), 'Enquiry deleted.');
    if (lead.calendar_event_id) calendar.sync(lead, { deleted: true });
    closeDrawer(); onChange?.();
  });
}

/** Push a confirmed deal to Google Calendar (or remove it). Quiet in demo mode except for a hint. */
export async function syncCalendar(lead) {
  const r = await calendar.sync(lead);
  if (r.quiet) return; // calendar not set up: nothing to report, the status was saved
  if (r.ok) toast(r.message);
  else if (lead.status === 'won') toast(r.message, MODE === 'live' ? 'error' : 'info');
}
