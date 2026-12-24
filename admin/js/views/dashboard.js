// dashboard.js – the morning view: what needs a reply, what is coming up, how the month is going.
import { db, myRole } from '../api.js';
import { $$, esc, fmtMoney, fmtDate, fmtAgo, today, sum, SERVICES, statusPill, waTo, icon } from '../ui.js';
import { openLead } from './leads.js';

export async function render(main) {
  const [leads, payments, expenses, lastBackup] = await Promise.all([db.list('leads', { order: 'created_at.desc' }), db.list('payments'), db.list('expenses'), db.getSetting('backup.last').catch(() => null)]);
  // weekly backup nudge for owner / manager, once there is data worth keeping
  const backupDays = lastBackup?.at ? Math.floor((Date.now() - new Date(lastBackup.at)) / 864e5) : null;
  const needsBackup = ['owner', 'manager'].includes(myRole()) && leads.length > 0 && (backupDays === null || backupDays >= 7);
  const t = today();
  const month = t.slice(0, 7);
  const inMonth = (d) => (d || '').slice(0, 7) === month;
  const won = leads.filter((l) => l.status === 'won');

  const newOnes = leads.filter((l) => ['new', 'contacted', 'quoted'].includes(l.status)); // old statuses count as New
  const bookedThisMonth = won.filter((l) => inMonth(l.event_date));
  const collected = sum(payments.filter((p) => inMonth(p.paid_on)), 'amount');
  const spent = sum(expenses.filter((e) => inMonth(e.spent_on)), 'amount');
  const dues = won.map((l) => ({ l, due: (Number(l.final_amount ?? l.quoted_amount) || 0) - sum(payments.filter((p) => p.lead_id === l.id), 'amount') })).filter((x) => x.due > 0)
    .sort((a, b) => (a.l.event_date || '').localeCompare(b.l.event_date || ''));
  const upcoming = won.filter((l) => l.event_date && l.event_date >= t).sort((a, b) => a.event_date.localeCompare(b.event_date)).slice(0, 6);
  const decided = leads.filter((l) => ['won', 'lost'].includes(l.status));
  const winRate = decided.length ? Math.round((won.length / decided.length) * 100) : null;
  const monthName = new Date().toLocaleDateString('en-IN', { month: 'long' });

  main.innerHTML = `
    <header class="page-head"><div><h1>Hello!</h1><p class="muted">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></header>
    ${needsBackup ? `<p class="alert alert--warn">${backupDays === null ? 'You have not taken a backup yet.' : `Your last backup was ${backupDays} days ago.`} <a href="#/settings">Download one in Settings</a> and keep it somewhere private.</p>` : ''}

    <section class="kpis" aria-label="This month at a glance">
      <a class="kpi kpi--accent" href="#/leads"><span>New enquiries waiting</span><b>${newOnes.length}</b><small>${newOnes.length ? 'Reply to these first' : 'All caught up'}</small></a>
      <a class="kpi" href="#/leads"><span>Confirmed deals</span><b>${won.length}</b><small>${fmtMoney(sum(won.map((l) => ({ v: l.final_amount ?? l.quoted_amount })), 'v'))} booked</small></a>
      <a class="kpi" href="#/calendar"><span>Events in ${monthName}</span><b>${bookedThisMonth.length}</b><small>${fmtMoney(sum(bookedThisMonth.map((l) => ({ v: l.final_amount ?? l.quoted_amount })), 'v'))} booked</small></a>
      <a class="kpi" href="#/money"><span>Collected in ${monthName}</span><b>${fmtMoney(collected)}</b><small>${spent ? `${fmtMoney(spent)} spent` : 'No expenses logged'}</small></a>
    </section>

    <div class="dash-grid">
      <section class="panel">
        <header class="panel__head"><h2>Reply to these</h2><a href="#/leads" class="small">All enquiries</a></header>
        ${newOnes.length ? `<ul class="rows">${newOnes.slice(0, 6).map((l) => `
          <li class="row">
            <button type="button" class="row__main" data-open="${l.id}">
              <b>${esc(l.name)}</b>
              <span class="small muted">${(l.services || []).map((s) => esc(SERVICES[s] || s)).join(', ') || 'No service picked'} · ${l.event_date ? fmtDate(l.event_date) : 'no date'}</span>
            </button>
            <span class="small muted">${fmtAgo(l.created_at)}</span>
            ${l.phone ? `<a class="icon-btn icon-btn--wa" href="${esc(waTo(l.phone, `Hi ${l.name}, this is Funfolio Events. Thank you for your enquiry!`))}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(l.name)}">${icon('wa')}</a>` : ''}
          </li>`).join('')}</ul>` : '<p class="empty-line">No new enquiries. Nice work.</p>'}
      </section>

      <section class="panel">
        <header class="panel__head"><h2>Coming up</h2><a href="#/calendar" class="small">Calendar</a></header>
        ${upcoming.length ? `<ul class="rows">${upcoming.map((l) => {
          const d = new Date(l.event_date + 'T00:00:00');
          return `<li class="row">
            <span class="datebox"><b>${d.getDate()}</b><small>${d.toLocaleDateString('en-IN', { month: 'short' })}</small></span>
            <button type="button" class="row__main" data-open="${l.id}"><b>${esc(l.name)}</b>
              <span class="small muted">${(l.services || []).map((s) => esc(SERVICES[s] || s)).join(', ')}${l.venue ? ` · ${esc(l.venue)}` : ''}</span></button>
          </li>`; }).join('')}</ul>` : '<p class="empty-line">No confirmed events ahead yet.</p>'}
      </section>

      <section class="panel">
        <header class="panel__head"><h2>Payments due</h2><a href="#/money" class="small">Money</a></header>
        ${dues.length ? `<ul class="rows">${dues.slice(0, 6).map(({ l, due }) => `
          <li class="row"><button type="button" class="row__main" data-open="${l.id}"><b>${esc(l.name)}</b>
            <span class="small muted">${l.event_date ? `Event ${fmtDate(l.event_date)}` : ''}${l.event_date && l.event_date < t ? ' · event done' : ''}</span></button>
            <b class="due">${fmtMoney(due)}</b></li>`).join('')}</ul>` : '<p class="empty-line">Nothing outstanding.</p>'}
      </section>

      <section class="panel">
        <header class="panel__head"><h2>Pipeline</h2></header>
        <ul class="funnel">
          ${[['new', leads.filter((l) => ['new', 'contacted', 'quoted'].includes(l.status)).length], ['won', won.length], ['lost', leads.filter((l) => l.status === 'lost').length]]
            .map(([k, n]) => `<li><span>${statusPill(k)}</span><span class="funnel__bar"><i style="--w:${leads.length ? (n / leads.length) * 100 : 0}%"></i></span><b>${n}</b></li>`).join('')}
        </ul>
        <p class="small muted">${winRate == null ? 'Win rate shows once deals are confirmed or lost.' : `You convert <b>${winRate}%</b> of decided enquiries.`}</p>
      </section>
    </div>`;

  $$('[data-open]', main).forEach((b) => (b.onclick = () => openLead(b.dataset.open, { onChange: () => render(main) })));
}
