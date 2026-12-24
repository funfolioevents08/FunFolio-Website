// reviews.js – ask clients for a review after their event, then choose which ones go on the website.
// Owner and managers only. The rules live in supabase/reviews.sql: the link works once, for 30 days;
// nothing reaches the website without the client's consent; artist ratings are never public.
import { MODE, db } from '../api.js';
import { REVIEW_MESSAGE } from '../config.js';
import { $, $$, esc, icon, fmtDate, fmtAgo, SERVICES, act, waTo, toast } from '../ui.js';

const LEVELS = ['', 'Not good', 'Could be better', 'Okay', 'Good', 'Loved it!'];
const TABS = [['ask', 'To ask'], ['new', 'New'], ['waiting', 'Waiting'], ['approved', 'On website'], ['hidden', 'Hidden']];
let tab = null;

/** Local (India) date as YYYY-MM-DD: an event "is over" from the next day. */
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const svcText = (list) => (list || []).map((s) => SERVICES[s] || s).join(' + ');
const linkFor = (token) => `${location.origin}/review/?t=${token}`;
const message = (name, url) => REVIEW_MESSAGE.replace('{name}', String(name || '').split(' ')[0] || 'there').replace('{link}', url);

export async function render(main) {
  main.innerHTML = `<header class="page-head"><div><h1>Reviews</h1>
    <p class="muted">Send a review link after an event. Choose which reviews appear on the website. Artist ratings stay private to you.</p></div>
    <div class="page-head__actions"><a class="btn btn--ghost" href="/review/?demo" target="_blank" rel="noopener">${icon('eye')}<span>Preview the form</span></a></div></header>
    <div data-body></div>`;
  const body = $('[data-body]', main);
  if (MODE !== 'live') { body.innerHTML = '<div class="empty"><h2>Reviews need live mode</h2><p>They work once Supabase is connected. You can still preview the client form above.</p></div>'; return; }

  let reviews, leads, jobs, artists, ratings;
  try {
    [reviews, leads, jobs, artists, ratings] = await Promise.all([
      db.list('reviews', { order: 'created_at.desc' }), db.list('leads'), db.list('assignments'),
      db.list('artists'), db.list('review_artist_ratings'),
    ]);
  } catch (e) {
    body.innerHTML = `<div class="empty"><h2>Reviews are not set up yet</h2><p>Run <code>supabase/reviews.sql</code> once in Supabase → SQL Editor, then reload this page.</p><p class="small">${esc(e.message)}</p></div>`;
    return;
  }
  const t = localToday();
  const reviewed = new Set(reviews.map((r) => r.lead_id));
  const toAsk = leads.filter((l) => l.status === 'won' && l.event_date && l.event_date < t && !reviewed.has(l.id))
    .sort((a, b) => b.event_date.localeCompare(a.event_date));
  const by = { ask: toAsk, new: [], waiting: [], approved: [], hidden: [] };
  reviews.forEach((r) => by[r.status]?.push(r));
  by.new.sort((a, b) => (b.submitted_at || '').localeCompare(a.submitted_at || ''));
  if (!tab) tab = by.new.length ? 'new' : 'ask';
  setNavCount(by.new.length);

  const leadById = Object.fromEntries(leads.map((l) => [l.id, l]));
  const artistName = Object.fromEntries(artists.map((a) => [a.id, a.name]));
  const reload = () => render(main);

  body.innerHTML = `
    <div class="toolbar"><div class="chips" role="group" aria-label="Show">${TABS.map(([k, label]) =>
      `<button type="button" class="chip${tab === k ? ' is-on' : ''}" aria-pressed="${tab === k}" data-tab="${k}">${label}<b>${by[k].length}</b></button>`).join('')}</div></div>
    <div data-list></div>`;
  $$('[data-tab]', body).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; reload(); }));
  const list = $('[data-list]', body);

  /* ---------- to ask: confirmed events that are over, no link yet ---------- */
  if (tab === 'ask') {
    if (!toAsk.length) { list.innerHTML = '<div class="empty"><h2>Nobody to ask right now</h2><p>Confirmed events show up here the day after they happen.</p></div>'; return; }
    list.innerHTML = `<p class="small muted rv-tip">Send the link within a day or two of the event. That is when most people reply.</p>
      <ul class="rv-list">${toAsk.map((l) => {
        const days = Math.round((new Date(`${t}T00:00:00`) - new Date(`${l.event_date}T00:00:00`)) / 864e5);
        const jobsHere = jobs.filter((j) => j.lead_id === l.id).length;
        return `<li class="rv-row" data-lead="${l.id}">
          <div><b>${esc(l.name)}</b><span class="sub">${fmtDate(l.event_date)} · ${days === 1 ? 'yesterday' : `${days} days ago`}${svcText(l.services) ? ` · ${esc(svcText(l.services))}` : ''}</span>
          ${jobsHere ? '' : '<span class="sub rv-warn">No artist assigned, so the form only asks about Funfolio.</span>'}</div>
          <div class="rv-actions"><button type="button" class="btn btn--primary btn--sm" data-make>Get review link</button></div>
        </li>`; }).join('')}</ul>`;
    $$('[data-make]', list).forEach((b) => (b.onclick = async () => {
      const row = b.closest('[data-lead]'), l = leadById[row.dataset.lead];
      let token;
      try { token = await act(b, () => db.rpc('review_link', { p_lead: l.id })); } catch { return; }
      $('.rv-actions', row).innerHTML = sendButtons(l, token);
      bindCopy(row);
    }));
    return;
  }

  const rows = by[tab];
  if (!rows.length) {
    const empty = { new: 'No new reviews. When a client sends one, it shows here.', waiting: 'No links waiting for an answer.', approved: 'No reviews on the website yet.', hidden: 'Nothing hidden.' }[tab];
    list.innerHTML = `<div class="empty"><p>${empty}</p></div>`;
    return;
  }

  /* ---------- waiting: link sent, no answer yet ---------- */
  if (tab === 'waiting') {
    list.innerHTML = `<ul class="rv-list">${rows.map((r) => {
      const l = leadById[r.lead_id] || { name: r.client_name, phone: '' };
      const expired = new Date(r.expires_at) < new Date();
      return `<li class="rv-row" data-review="${r.id}">
        <div><b>${esc(l.name || r.client_name || 'Client')}</b>
          <span class="sub">${fmtDate(r.event_date)}${svcText(r.services) ? ` · ${esc(svcText(r.services))}` : ''}</span>
          <span class="sub">${r.link_sent_at ? `Link made ${fmtAgo(r.link_sent_at)} · ` : ''}${expired ? '<span class="rv-warn">Link expired</span>' : `works until ${fmtDate(r.expires_at)}`}</span></div>
        <div class="rv-actions">${expired || !r.lead_id ? (r.lead_id ? '<button type="button" class="btn btn--primary btn--sm" data-renew>Make a new link</button>' : '<span class="muted small">Enquiry deleted</span>') : sendButtons(l, r.token)}</div>
      </li>`; }).join('')}</ul>`;
    $$('[data-review]', list).forEach(bindCopy);
    $$('[data-renew]', list).forEach((b) => (b.onclick = async () => {
      const row = b.closest('[data-review]'), r = rows.find((x) => x.id === row.dataset.review), l = leadById[r.lead_id];
      let token;
      try { token = await act(b, () => db.rpc('review_link', { p_lead: r.lead_id }), 'New link made. It works for 30 days.'); } catch { return; }
      $('.rv-actions', row).innerHTML = sendButtons(l, token);
      bindCopy(row);
    }));
    return;
  }

  /* ---------- answered: new / on website / hidden ---------- */
  list.innerHTML = `<ul class="rv-cards">${rows.map((r) => {
    const mine = ratings.filter((x) => x.review_id === r.id);
    const canShow = r.consent && r.comment;
    const why = !r.consent ? 'The client did not allow showing it on the website.' : !r.comment ? 'No written words to show.' : '';
    return `<li class="card rv-card" data-review="${r.id}">
      <div class="rv-card__head">
        <div><b>${esc(leadById[r.lead_id]?.name || r.client_name || 'Client')}</b><span class="sub">${fmtDate(r.event_date)}${svcText(r.services) ? ` · ${esc(svcText(r.services))}` : ''} · sent ${fmtAgo(r.submitted_at)}</span></div>
        <span class="pill ${r.consent ? 'pill--won' : 'pill--lost'}">${r.consent ? 'OK to show' : 'Private'}</span>
      </div>
      <dl class="rv-scores">
        <div><dt>Funfolio</dt><dd>${score(r.overall)}</dd></div>
        ${mine.map((x) => `<div><dt>${esc(artistName[x.artist_id] || 'Artist')} <small>(private)</small></dt><dd>${score(x.rating)}</dd></div>`).join('')}
      </dl>
      ${r.comment ? `<blockquote class="rv-quote">“${esc(r.comment)}”<footer>${esc([r.display_name, r.city].filter(Boolean).join(', '))}</footer></blockquote>` : '<p class="muted small">No written review.</p>'}
      <div class="rv-actions">
        ${tab === 'new' ? `<button type="button" class="btn btn--primary btn--sm" data-do="approve"${canShow ? '' : ` disabled title="${esc(why)}"`}>Show on website</button>
          <button type="button" class="btn btn--ghost btn--sm" data-do="hide">Hide</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}` : ''}
        ${tab === 'approved' ? '<button type="button" class="btn btn--ghost btn--sm" data-do="restore">Remove from website</button>' : ''}
        ${tab === 'hidden' ? '<button type="button" class="btn btn--ghost btn--sm" data-do="restore">Move back to New</button>' : ''}
      </div>
    </li>`; }).join('')}</ul>`;

  $$('[data-do]', list).forEach((b) => (b.onclick = async () => {
    const r = rows.find((x) => x.id === b.closest('[data-review]').dataset.review);
    const action = b.dataset.do;
    const event = [svcText(r.services), r.city].filter(Boolean).join(' · ');
    const ok = { approve: 'Now on the website.', hide: 'Hidden.', restore: tab === 'approved' ? 'Removed from the website.' : 'Moved back to New.' }[action];
    try { await act(b, () => db.rpc('review_moderate', { p_id: r.id, p_action: action, p_event: event }), ok); } catch { return; }
    reload();
  }));
}

function score(n) {
  return n ? `<span class="rv-score rv-score--${n}"><b>${n}</b>/5 · ${LEVELS[n]}</span>` : '—';
}

/** WhatsApp (pre-filled, to the client's number) + copy, for one review link. */
function sendButtons(l, token) {
  const url = linkFor(token);
  const wa = waTo(l?.phone, message(l?.name, url));
  return `${wa ? `<a class="btn btn--wa btn--sm" href="${esc(wa)}" target="_blank" rel="noopener">${icon('wa')}<span>Send on WhatsApp</span></a>` : '<span class="small muted">No phone number saved.</span>'}
    <button type="button" class="btn btn--ghost btn--sm" data-copy="${esc(url)}">Copy link</button>`;
}
function bindCopy(row) {
  $$('[data-copy]', row).forEach((b) => (b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); toast('Link copied. Paste it in WhatsApp.'); }
    catch { prompt('Copy this link:', b.dataset.copy); }
  }));
}

/** Nav label "Reviews (n)" for reviews nobody has checked yet. */
export function setNavCount(n) {
  const s = document.querySelector('[data-route="reviews"] span');
  if (s) s.textContent = n ? `Reviews (${n})` : 'Reviews';
}
