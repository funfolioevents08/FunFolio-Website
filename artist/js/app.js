// app.js – the artist portal. An artist sees only their own events and what they are owed.
// All privacy is enforced by the database (supabase/artist-portal.sql): this page can only read the
// `my_jobs` / `my_profile` views and call two functions. It never touches leads, client payments or other artists.
import { MODE, auth, db } from '../../admin/js/api.js';
import { $, $$, esc, icon, fmtMoney, fmtDate, toast, act, confirmDialog, SERVICES, setServices } from '../../admin/js/ui.js';
import { loadContacts, mountChat, watchUnread } from '../../admin/js/chat.js';

const TABS = {
  events: { label: 'Events', icon: 'brush' },
  calendar: { label: 'Calendar', icon: 'calendar' },
  money: { label: 'My pay', icon: 'wallet' },
  chat: { label: 'Chat', icon: 'wa' },
  profile: { label: 'Profile', icon: 'cog' },
};

// How each payment state reads to the artist (the database calls them due / awaiting_verification / …).
const STATE = {
  due: { label: 'Payment pending', cls: 'p-due' },
  awaiting_verification: { label: 'Paid · please confirm', cls: 'p-awaiting' },
  verified: { label: 'Received', cls: 'p-done' },
  auto_verified: { label: 'Paid', cls: 'p-done' },
  disputed: { label: 'Reported not received', cls: 'p-disputed' },
};

let jobs = [];
let profile = null;
let calMonth = '';
let chatUnread = 0;

const main = $('#main');
const pad = (n) => String(n).padStart(2, '0');
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const sumFee = (rows) => rows.reduce((t, j) => t + (Number(j.fee) || 0), 0);
const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const awaiting = () => jobs.filter((j) => j.pay_status === 'awaiting_verification');

// an event saved without a date would break the lists and calendar: keep it, sorted to the end as "date to be fixed"
const withDates = (rows) => rows.map((j) => (j.event_date ? j : { ...j, event_date: '9999-12-31', no_date: true }));

/* ---------------------------------------------------------------- one event */
function jobCard(j) {
  const st = STATE[j.pay_status] || STATE.due;
  const d = new Date(`${j.event_date}T00:00:00`);
  const where = [j.venue, j.state].filter(Boolean).join(', ');
  const meta = [where, j.timing].filter(Boolean).join(' · ');
  const hint = {
    due: 'Funfolio pays you after the event.',
    awaiting_verification: `Please confirm by ${when(j.verify_deadline)}. If you do not reply, it is confirmed automatically.`,
    verified: j.verified_late ? 'You confirmed this payment.' : 'You confirmed this payment. Thank you.',
    auto_verified: 'Confirmed automatically, because there was no reply within 48 hours.',
    disputed: `You told Funfolio this was not received. They have been notified.${j.artist_dispute_note ? ` Your note: “${j.artist_dispute_note}”` : ''}`,
  }[j.pay_status] || '';
  const canConfirm = j.pay_status === 'awaiting_verification' || j.pay_status === 'auto_verified';
  const buttons = canConfirm
    ? `<div class="job__btns"><button class="btn btn--primary btn--sm" type="button" data-verify="${esc(j.assignment_id)}" data-fee="${esc(j.fee)}">I received it</button>
       ${j.pay_status === 'awaiting_verification' ? `<button class="btn btn--ghost btn--sm" type="button" data-notrec="${esc(j.assignment_id)}">Not received</button>` : ''}</div>`
    : '';
  return `<article class="job">
    <div class="job__head">
      <span class="datebox">${j.no_date ? '<b>?</b><small>Date TBC</small>' : `<b>${d.getDate()}</b><small>${d.toLocaleDateString('en-IN', { month: 'short' })}</small>`}</span>
      <div><h3>${esc(SERVICES[j.service] || 'Event')}</h3>${meta ? `<p class="job__meta">${esc(meta)}</p>` : ''}</div>
      <b class="job__fee">${fmtMoney(j.fee)}</b>
    </div>
    ${j.customer_name ? `<p class="job__client">Client: <b>${esc(j.customer_name)}</b>${j.customer_phone ? ` · <a href="tel:${esc(j.customer_phone)}">${esc(j.customer_phone)}</a>` : ''}</p>` : ''}
    <div class="job__pay"><span class="pill pill--${st.cls}">${st.label}</span>${hint ? `<span class="job__hint">${esc(hint)}</span>` : ''}${buttons}</div>
  </article>`;
}
const cards = (rows, empty) => (rows.length ? rows.map(jobCard).join('') : `<p class="empty-line">${esc(empty)}</p>`);

/* ---------------------------------------------------------------- screens */
const SCREENS = {
  events() {
    const t = localToday();
    const upcoming = jobs.filter((j) => j.event_date >= t).sort((a, b) => a.event_date.localeCompare(b.event_date));
    const past = jobs.filter((j) => j.event_date < t).sort((a, b) => b.event_date.localeCompare(a.event_date));
    const n = awaiting().length;
    return `<h1>My events</h1><p class="portal__sub">Events Funfolio has booked you for.</p>
      ${n ? `<a class="note" href="#/money" style="display:block;text-decoration:none;color:inherit"><b>${n} payment${n === 1 ? '' : 's'} waiting for your confirmation.</b> Tap to review.</a>` : ''}
      <h2 class="sec">Coming up</h2>${cards(upcoming, 'No upcoming events yet.')}
      <h2 class="sec">Past events</h2>${cards(past, 'Nothing here yet.')}`;
  },

  calendar() {
    if (!calMonth) calMonth = localToday().slice(0, 7);
    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Monday first
    const byDay = {};
    jobs.filter((j) => j.event_date.startsWith(calMonth)).forEach((j) => { (byDay[Number(j.event_date.slice(8))] ||= []).push(j); });
    const t = localToday();
    const cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span class="cal__dow">${d}</span>`).join('')
      + '<span class="cal__day cal__day--pad"></span>'.repeat(lead)
      + Array.from({ length: days }, (_, i) => {
        const day = i + 1, iso = `${calMonth}-${pad(day)}`;
        const n = byDay[day]?.length || 0;
        // the purple fill is backed by words for screen readers and a dot for colour-blind users
        const sr = [n ? `${n} event${n === 1 ? '' : 's'}` : '', iso === t ? 'today' : ''].filter(Boolean).join(', ');
        return `<span class="cal__day${n ? ' has' : ''}${iso === t ? ' is-today' : ''}"${n ? ` title="${n} event${n === 1 ? '' : 's'}"` : ''}>${day}${sr ? `<span class="vh">, ${sr}</span>` : ''}</span>`;
      }).join('');
    const month = jobs.filter((j) => j.event_date.startsWith(calMonth)).sort((a, b) => a.event_date.localeCompare(b.event_date));
    return `<h1>Calendar</h1><p class="portal__sub">Your booked dates.</p>
      <div class="cal__bar"><button class="btn btn--ghost btn--sm" type="button" data-cal="-1" aria-label="Previous month">${icon('left')}</button>
        <h2>${first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
        <button class="btn btn--ghost btn--sm" type="button" data-cal="1" aria-label="Next month">${icon('right')}</button></div>
      <div class="cal">${cells}</div>
      ${cards(month, 'No events this month.')}`;
  },

  money() {
    const by = (...keys) => jobs.filter((j) => keys.includes(j.pay_status));
    const received = by('verified', 'auto_verified'), toConfirm = by('awaiting_verification'), due = by('due', 'disputed');
    const order = { awaiting_verification: 0, disputed: 1, due: 2, auto_verified: 3, verified: 4 };
    const list = [...jobs].sort((a, b) => (order[a.pay_status] - order[b.pay_status]) || b.event_date.localeCompare(a.event_date));
    return `<h1>My pay</h1><p class="portal__sub">What Funfolio has agreed to pay you, and what has been paid.</p>
      <div class="pkpis">
        <div class="pkpi pkpi--accent"><span>Received</span><b>${fmtMoney(sumFee(received))}</b><small>${received.length} event${received.length === 1 ? '' : 's'}</small></div>
        <div class="pkpi"><span>Please confirm</span><b>${fmtMoney(sumFee(toConfirm))}</b><small>${toConfirm.length} payment${toConfirm.length === 1 ? '' : 's'}</small></div>
        <div class="pkpi"><span>Still to be paid</span><b>${fmtMoney(sumFee(due))}</b><small>${due.length} event${due.length === 1 ? '' : 's'}</small></div>
        <div class="pkpi"><span>All events together</span><b>${fmtMoney(sumFee(jobs))}</b><small>${jobs.length} event${jobs.length === 1 ? '' : 's'}</small></div>
      </div>
      <p class="note">After an event, Funfolio pays you and marks it paid. You then have <b>48 hours</b> to tap <b>I received it</b>. If you do not reply, it is confirmed automatically. Once confirmed, it cannot be changed by anyone, so both sides have the same record.</p>
      ${cards(list, 'No events yet.')}`;
  },

  chat() {
    return `<h1>Chat</h1><p class="portal__sub">Message the Funfolio team. Only you and the person you write to can read it, and it is deleted after 24 hours.</p><div data-chat><div class="skeleton" aria-hidden="true"></div></div>`;
  },

  profile() {
    const p = profile || {};
    const skills = (p.skills || []).map((k) => SERVICES[k] || k).join(', ');
    return `<h1>Profile</h1><p class="portal__sub">These details are kept by Funfolio. To change them, message the owner.</p>
      <div class="prof"><dl>
        <dt>Name</dt><dd>${esc(p.name || '—')}</dd>
        <dt>Email</dt><dd>${esc(auth.session()?.email || '—')}</dd>
        <dt>Phone</dt><dd>${esc(p.phone || '—')}</dd>
        <dt>City</dt><dd>${esc(p.city || '—')}</dd>
        <dt>Skills</dt><dd>${esc(skills || '—')}</dd>
      </dl></div>
      <button class="btn btn--ghost" type="button" data-signout>${icon('out')}<span>Sign out</span></button>`;
  },
};

/* ---------------------------------------------------------------- actions */
function askNote() {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'note-dialog';
    dlg.setAttribute('aria-labelledby', 'note-dlg-title');
    dlg.innerHTML = `<p id="note-dlg-title">Tell Funfolio what happened (optional)</p><textarea aria-labelledby="note-dlg-title" maxlength="500" placeholder="For example: I have not seen the money in my account yet."></textarea>
      <div class="row"><button class="btn btn--ghost" value="no">Cancel</button><button class="btn btn--danger" value="yes">Send: not received</button></div>`;
    document.body.append(dlg);
    dlg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => dlg.close(b.value)));
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'yes' ? dlg.querySelector('textarea').value.trim() : null); dlg.remove(); });
    dlg.showModal();
    dlg.querySelector('textarea').focus();
  });
}

async function reload() { jobs = withDates(await db.list('my_jobs', { order: 'event_date.asc' })); paintNav(); route(); }

main.addEventListener('click', async (e) => {
  const v = e.target.closest('[data-verify]');
  if (v) {
    if (!(await confirmDialog(`Confirm that you received ${fmtMoney(v.dataset.fee)} from Funfolio? This cannot be undone.`, { ok: 'Yes, I received it', danger: false }))) return;
    try { await act(v, () => db.rpc('artist_verify_payment', { p_assignment: v.dataset.verify }), 'Thanks, confirmed.'); } catch { return; }
    return reload();
  }
  const n = e.target.closest('[data-notrec]');
  if (n) {
    const note = await askNote();
    if (note === null) return;
    try { await act(n, () => db.rpc('artist_report_not_received', { p_assignment: n.dataset.notrec, p_note: note }), 'Funfolio has been told.'); } catch { return; }
    return reload();
  }
  const c = e.target.closest('[data-cal]');
  if (c) {
    const [y, m] = calMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + Number(c.dataset.cal), 1);
    calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    return route();
  }
  if (e.target.closest('[data-signout]')) { await auth.signOut(); location.replace('../admin/'); }
});

/* ---------------------------------------------------------------- shell */
function paintNav() {
  const cur = (location.hash.replace(/^#\/?/, '') || 'events').split('/')[0];
  const n = awaiting().length;
  $('#nav').innerHTML = Object.entries(TABS).map(([k, t]) =>
    `<a href="#/${k}" class="${k === cur ? 'is-active' : ''}"${k === cur ? ' aria-current="page"' : ''}>${icon(t.icon)}<span>${t.label}${k === 'money' && n ? ` (${n})` : ''}${k === 'chat' && chatUnread ? ` (${chatUnread})` : ''}</span></a>`).join('');
}

function route() {
  const key = (location.hash.replace(/^#\/?/, '') || 'events').split('/')[0];
  const screen = SCREENS[key] ? key : 'events';
  document.title = `${TABS[screen].label} · Funfolio artist portal`;
  main.innerHTML = SCREENS[screen]();
  paintNav();
  if (screen === 'chat') {
    loadContacts().then((contacts) => {
      const box = main.querySelector('[data-chat]'); if (!box) return;
      if (contacts.length) mountChat(box, contacts);
      else box.innerHTML = '<p class="empty-line">There is nobody to chat with yet.</p>';
    }).catch((e) => { const box = main.querySelector('[data-chat]'); if (box) box.innerHTML = `<p class="empty-line">${esc(e.message || 'Could not load the chat.')}</p>`; });
  }
}

function message(html) { main.innerHTML = `<div class="portal-msg">${html}</div>`; $('#nav').innerHTML = ''; }

async function boot() {
  await db.getSetting('public.services').then(setServices).catch(() => {}); // category names from the console
  try {
    [jobs, profile] = await Promise.all([db.list('my_jobs', { order: 'event_date.asc' }).then(withDates), db.list('my_profile').then((r) => r[0] || null)]);
  } catch (e) {
    message(`<h1>Something went wrong</h1><p>${esc(e.message || e)}</p><button class="btn btn--primary" type="button" onclick="location.reload()">Reload</button> <button class="btn btn--ghost" type="button" data-signout>Sign out</button>`);
    return;
  }
  if (!profile) {
    message('<h1>No artist profile yet</h1><p>Your login is not linked to an artist record. Please ask the Funfolio owner to add you again.</p><button class="btn btn--ghost" type="button" data-signout>Sign out</button>');
    return;
  }
  window.addEventListener('hashchange', route);
  watchUnread((n) => { if (n !== chatUnread) { chatUnread = n; paintNav(); } });
  route();
}

const session = auth.session();
if (MODE !== 'live') message('<h1>Artist portal</h1><p>The portal works once Supabase is connected.</p>');
else if (!session || session.role !== 'artist') location.replace('../admin/'); // staff and signed-out visitors use the admin sign-in
else boot();
