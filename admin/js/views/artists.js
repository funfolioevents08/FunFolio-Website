// artists.js – the artists Funfolio sends to events: who they are, which events they did,
// what they earned and what is still owed to them. Artists are assigned to events from an enquiry.
import { db } from '../api.js';
import { $, $$, esc, icon, fmtMoney, fmtDate, today, sum, SERVICES, serviceChoices, payState, payControl, act, toast, openDrawer, closeDrawer, confirmDialog, formData, waTo, downloadCSV } from '../ui.js';
import { openLead } from './leads.js';

let showInactive = false;

export async function render(main) {
  const [artists, jobs, leads, rels, scores] = await Promise.all([db.list('artists', { order: 'name.asc' }), db.list('assignments'), db.list('leads'), db.list('artist_reliability').catch(() => []), db.list('review_artist_ratings').catch(() => [])]);
  const relBy = Object.fromEntries(rels.map((r) => [r.artist_id, r]));
  const leadById = Object.fromEntries(leads.map((l) => [l.id, l]));
  const t = today(), month = t.slice(0, 7);
  const stats = (a) => {
    const mine = jobs.filter((j) => j.artist_id === a.id);
    const done = mine.filter((j) => (leadById[j.lead_id]?.event_date || '') < t);
    return {
      jobs: mine.length, done: done.length,
      upcoming: mine.filter((j) => (leadById[j.lead_id]?.event_date || '') >= t).length,
      earned: sum(mine, 'fee'), paid: sum(mine.filter((j) => j.paid), 'fee'), owed: sum(mine.filter((j) => !j.paid), 'fee'),
      thisMonth: sum(mine.filter((j) => (leadById[j.lead_id]?.event_date || '').startsWith(month)), 'fee'),
    };
  };
  const visible = artists.filter((a) => showInactive || a.active !== false);
  const owedTotal = sum(jobs.filter((j) => !j.paid), 'fee');
  const disputed = jobs.filter((j) => payState(j).key === 'disputed');

  main.innerHTML = `
    <header class="page-head">
      <div><h1>Artists</h1><p class="muted">Assign artists to a confirmed event from its enquiry. Their work and pay add up here.</p></div>
      <div class="page-head__actions">
        <button class="btn btn--ghost" type="button" data-export>${icon('download')}<span>Export CSV</span></button>
        <button class="btn btn--primary" type="button" data-new>${icon('plus')}<span>Add artist</span></button>
      </div>
    </header>
    <section class="kpis" aria-label="Artists summary">
      <div class="kpi"><span>Active artists</span><b>${artists.filter((a) => a.active !== false).length}</b><small>${artists.length} in total</small></div>
      <div class="kpi"><span>Jobs assigned</span><b>${jobs.length}</b><small>${jobs.filter((j) => (leadById[j.lead_id]?.event_date || '') >= t).length} coming up</small></div>
      <div class="kpi"><span>Paid to artists</span><b>${fmtMoney(sum(jobs.filter((j) => j.paid), 'fee'))}</b><small>All time</small></div>
      <div class="kpi kpi--accent"><span>Still owed to artists</span><b>${fmtMoney(owedTotal)}</b><small>${jobs.filter((j) => !j.paid).length} unpaid job${jobs.filter((j) => !j.paid).length === 1 ? '' : 's'}</small></div>
    </section>
    ${disputed.length ? `<div class="alert alert--warn" role="status"><b>Needs your attention.</b> ${disputed.map((j) => { const a = artists.find((x) => x.id === j.artist_id); const n = j.artist_dispute_note ? ` “${esc(j.artist_dispute_note)}”` : ''; return `<button type="button" class="link-btn" data-open="${j.artist_id}">${esc(a?.name || 'An artist')}</button> says they did not receive ${fmtMoney(j.fee)}.${n}`; }).join(' ')} Check, then un-mark “paid” and pay again, or call them.</div>` : ''}
    <div class="toolbar"><label class="switch"><input type="checkbox" data-inactive${showInactive ? ' checked' : ''}><span>Show inactive artists</span></label></div>
    ${visible.length ? `<table class="table table--artists">
      <thead><tr><th scope="col">Artist</th><th scope="col">Skills</th><th scope="col" class="num">Events done</th><th scope="col" class="num">Coming up</th><th scope="col" class="num">Earned</th><th scope="col" class="num">Owed</th><th scope="col">Payment record</th><th scope="col">Client rating</th></tr></thead>
      <tbody>${visible.map((a) => { const s = stats(a); return `<tr class="${a.active === false ? 'is-hidden' : ''}">
        <td data-label="Artist"><button type="button" class="link-btn" data-open="${a.id}">${esc(a.name)}</button><span class="sub">${esc([a.city, a.phone].filter(Boolean).join(' · '))}</span></td>
        <td data-label="Skills">${(a.skills || []).map((k) => `<span class="tagx">${esc(SERVICES[k] || k)}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
        <td data-label="Events done" class="num">${s.done}</td>
        <td data-label="Coming up" class="num">${s.upcoming}</td>
        <td data-label="Earned" class="num">${fmtMoney(s.earned)}</td>
        <td data-label="Owed" class="num${s.owed ? ' due' : ''}">${fmtMoney(s.owed)}</td>
        <td data-label="Payment record">${reliability(relBy[a.id])}${a.user_id ? '<span class="sub">Portal login active</span>' : ''}</td>
        <td data-label="Client rating">${clientRating(scores.filter((x) => x.artist_id === a.id))}</td></tr>`; }).join('')}</tbody></table>`
      : `<div class="empty"><h2>No artists yet</h2><p>Add the artists you work with, then assign them to events.</p></div>`}`;

  const reload = () => render(main);
  $('[data-new]', main).onclick = () => openArtist(null, { onChange: reload });
  $('[data-inactive]', main).onchange = (e) => { showInactive = e.target.checked; reload(); };
  $$('[data-open]', main).forEach((b) => (b.onclick = () => openArtist(b.dataset.open, { onChange: reload })));
  $('[data-export]', main).onclick = () => downloadCSV('funfolio-artist-jobs', jobs.map((j) => {
    const a = artists.find((x) => x.id === j.artist_id), l = leadById[j.lead_id];
    return { artist: a?.name, event_date: l?.event_date, customer: l?.name, venue: l?.venue, service: SERVICES[j.service] || j.service, fee: j.fee, paid: j.paid ? 'yes' : 'no', paid_on: j.paid_on, note: j.note };
  }));
}

/** Average of the ratings clients gave this artist in reviews (supabase/reviews.sql). Private: never on the website. */
function clientRating(list) {
  if (!list.length) return '<span class="muted">No reviews yet</span>';
  const avg = list.reduce((t, x) => t + x.rating, 0) / list.length;
  const low = list.filter((x) => x.rating <= 2).length;
  return `<b>${avg.toFixed(1)}</b> / 5<span class="sub">${list.length} review${list.length === 1 ? '' : 's'}${low ? ` · ${low} low` : ''}</span>`;
}

/** How the artist behaves when we pay them: do they confirm "received" within 48 h? Shown only to staff. */
function reliability(r) {
  if (!r || !r.paid_jobs) return '<span class="muted">No payments yet</span>';
  const slow = r.verified_late + r.never_verified;
  const level = r.open_disputes > 0 ? 'bad' : (slow >= 2 || r.disputes_ever >= 2) ? 'warn' : (slow > 0 || r.disputes_ever > 0) ? 'note' : 'good';
  const parts = [`${r.verified_on_time} on time`];
  if (r.verified_late) parts.push(`${r.verified_late} late`);
  if (r.never_verified) parts.push(`${r.never_verified} no reply`);
  if (r.disputes_ever) parts.push(`${r.disputes_ever} said “not received”`);
  const lead = { good: 'Reliable', note: 'Watch', warn: 'Often slow to confirm', bad: 'Open dispute' }[level];
  return `<span class="rel rel--${level}" title="Out of ${r.paid_jobs} paid job${r.paid_jobs === 1 ? '' : 's'}. “No reply” means they did not confirm within 48 hours.">${lead}</span><span class="sub">${esc(parts.join(' · '))}</span>`;
}

/* ---------------------------------------------------------------- artist panel */
export async function openArtist(id, { onChange } = {}) {
  const a = id ? (await db.list('artists', { eq: { id } }))[0] : { name: '', skills: [], active: true };
  const isNew = !id;
  const [jobs, leads] = isNew ? [[], []] : await Promise.all([db.list('assignments', { eq: { artist_id: id } }), db.list('leads')]);
  const leadById = Object.fromEntries(leads.map((l) => [l.id, l]));
  jobs.sort((x, y) => (leadById[y.lead_id]?.event_date || '').localeCompare(leadById[x.lead_id]?.event_date || ''));

  const body = openDrawer(`
    ${isNew ? '' : `<div class="lead-actions">
      ${a.phone ? `<a class="btn btn--wa btn--sm" href="${esc(waTo(a.phone))}" target="_blank" rel="noopener">${icon('wa')}<span>WhatsApp</span></a><a class="btn btn--ghost btn--sm" href="tel:${esc(a.phone)}">Call</a>` : ''}
    </div>
    <div class="deal-sum deal-sum--3">
      <div><span class="small muted">Events</span><b>${jobs.length}</b></div>
      <div><span class="small muted">Earned</span><b>${fmtMoney(sum(jobs, 'fee'))}</b></div>
      <div><span class="small muted">Owed</span><b class="${sum(jobs.filter((j) => !j.paid), 'fee') ? 'due' : ''}">${fmtMoney(sum(jobs.filter((j) => !j.paid), 'fee'))}</b></div>
    </div>
    <section class="card">
      <h3>Work history</h3>
      ${jobs.length ? `<ul class="job-list">${jobs.map((j) => { const l = leadById[j.lead_id] || {}; return `<li data-job="${j.id}">
        <div><button type="button" class="link-btn" data-lead="${j.lead_id}">${esc(l.name || 'Deleted event')}</button>
          <span class="sub">${fmtDate(l.event_date)} · ${esc(SERVICES[j.service] || j.service || 'Any service')}${l.venue ? ` · ${esc(l.venue)}` : ''}</span></div>
        <b>${fmtMoney(j.fee)}</b>
        ${payControl(j)}
      </li>`; }).join('')}</ul>` : '<p class="empty-line">Not assigned to any event yet. Open a confirmed enquiry and add this artist under “Artists”.</p>'}
    </section>`}

    <form class="stack" data-artist-form novalidate>
      <section class="card">
        <h3>Details</h3>
        <div class="grid2">
          <label class="field"><span>Name *</span><input name="name" required maxlength="120" value="${esc(a.name)}" ${isNew ? 'autofocus' : ''}></label>
          <label class="field"><span>Phone / WhatsApp</span><input name="phone" type="tel" inputmode="tel" value="${esc(a.phone)}"></label>
          <label class="field"><span>City</span><input name="city" value="${esc(a.city)}"></label>
          <label class="field"><span>Usual fee per event (₹)</span><input name="default_fee" type="number" min="0" step="100" inputmode="numeric" value="${a.default_fee ?? ''}"></label>
        </div>
        <fieldset class="field"><legend>Skills</legend>
          <div class="opts">${serviceChoices(a.skills || []).map(([k, v]) => `<label class="opt"><input type="checkbox" name="skills" value="${k}" data-multi${(a.skills || []).includes(k) ? ' checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>
        </fieldset>
        <label class="field"><span>Notes</span><textarea name="notes" rows="2">${esc(a.notes)}</textarea></label>
        <label class="switch"><input type="checkbox" name="active"${a.active !== false ? ' checked' : ''}><span>Active (can be assigned to new events)</span></label>
      </section>
      <div class="drawer__foot">
        ${isNew ? '' : `<button class="btn btn--ghost btn--danger-text" type="button" data-delete>${icon('trash')}<span>Delete</span></button>`}
        <button class="btn btn--primary" type="submit">${isNew ? 'Add artist' : 'Save changes'}</button>
      </div>
    </form>`, { title: isNew ? 'New artist' : a.name, wide: true });

  $$('[data-lead]', body).forEach((b) => (b.onclick = () => { closeDrawer(); setTimeout(() => openLead(b.dataset.lead, { onChange }), 240); }));
  const bindPay = (li) => {
    const j = jobs.find((x) => x.id === li.dataset.job);
    $('[data-paid]', li).onchange = async (e) => {
      const paid = e.target.checked;
      try { Object.assign(j, await act(null, () => db.update('assignments', j.id, { paid, paid_on: paid ? today() : null }), paid ? 'Marked as paid. The artist has 48 hours to confirm.' : 'Marked as unpaid.')); }
      catch { e.target.checked = !paid; return; }
      $('.pay', li).outerHTML = payControl(j);
      bindPay(li);
      onChange?.();
    };
  };
  $$('[data-job]', body).forEach(bindPay);

  const form = $('[data-artist-form]', body);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = formData(form);
    if (!v.name) { toast('Add the artist’s name.', 'error'); form.name.focus(); return; }
    v.skills = v.skills || [];
    try { await act(form.querySelector('[type=submit]'), () => (isNew ? db.insert('artists', v) : db.update('artists', a.id, v)), isNew ? 'Artist added.' : 'Saved.'); } catch { return; }
    closeDrawer(); onChange?.();
  };
  $('[data-delete]', body)?.addEventListener('click', async (e) => {
    if (jobs.length) { toast('This artist has work history, so it cannot be deleted. Untick “Active” instead.', 'error'); return; }
    if (!(await confirmDialog(`Delete ${a.name}?`))) return;
    await act(e.currentTarget, () => db.remove('artists', a.id), 'Artist deleted.');
    closeDrawer(); onChange?.();
  });
}
