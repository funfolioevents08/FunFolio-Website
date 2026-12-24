// dashboard.js – the morning view: what needs a reply, what is coming up, how the month is going.
import { db } from '../api.js';
import { $$, esc, fmtMoney, fmtDate, fmtAgo, today, sum, SERVICES, statusPill, waTo, icon } from '../ui.js';
import { openLead } from './leads.js';

export async function render(main) {
  const [leads, payments, expenses] = await Promise.all([db.list('leads', { order: 'created_at.desc' }), db.list('payments'), db.list('expenses')]);
  const t = today();
  const month = t.slice(0, 7);
  const inMonth = (d) => (d || '').slice(0, 7) === month;
  const won = leads.filter((l) => l.status === 'won');

  const newOnes = leads.filter((l) => l.status === 'new');
  const pipeline = leads.filter((l) => ['contacted', 'quoted'].includes(l.status));
  const pipelineValue = sum(pipeline, 'quoted_amount');
  const bookedThisMonth = won.filter((l) => inMonth(l.event_date));
  const collected = sum(payments.filter((p) => inMonth(p.paid_on)), 'amount');
  const spent = sum(expenses.filter((e) => inMonth(e.spent_on)), 'amount');
  const dues = won.map((l) => ({ l, due: (Number(l.final_amount) || 0) - sum(payments.filter((p) => p.lead_id === l.id), 'amount') })).filter((x) => x.due > 0)
    .sort((a, b) => (a.l.event_date || '').localeCompare(b.l.event_date || ''));
  const upcoming = won.filter((l) => l.event_date && l.event_date >= t).sort((a, b) => a.event_date.localeCompare(b.event_date)).slice(0, 6);
  const decided = leads.filter((l) => ['won', 'lost'].includes(l.status));
  const winRate = decided.length ? Math.round((won.length / decided.length) * 100) : null;
  const monthName = new Date().toLocaleDateString('en-IN', { month: 'long' });

  main.innerHTML = `
    <header class="page-head"><div><h1>Hello!</h1><p class="muted">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></header>

    <section class="kpis" aria-label="This month at a glance">
      <a class="kpi kpi--accent" href="#/leads"><span>New enquiries waiting</span><b>${newOnes.length}</b><small>${newOnes.length ? 'Reply to these first' : 'All caught up'}</small></a>
      <a class="kpi" href="#/leads"><span>In discussion</span><b>${pipeline.length}</b><small>${pipelineValue ? `${fmtMoney(pipelineValue)} quoted` : 'No open quotes'}</small></a>
      <a class="kpi" href="#/calendar"><span>Events in ${monthName}</span><b>${bookedThisMonth.length}</b><small>${fmtMoney(sum(bookedThisMonth, 'final_amount'))} booked</small></a>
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
          ${[['new', newOnes.length], ['contacted', leads.filter((l) => l.status === 'contacted').length], ['quoted', leads.filter((l) => l.status === 'quoted').length], ['won', won.length], ['lost', leads.filter((l) => l.status === 'lost').length]]
            .map(([k, n]) => `<li><span>${statusPill(k)}</span><span class="funnel__bar"><i style="--w:${leads.length ? (n / leads.length) * 100 : 0}%"></i></span><b>${n}</b></li>`).join('')}
        </ul>
        <p class="small muted">${winRate == null ? 'Win rate shows once deals are confirmed or lost.' : `You convert <b>${winRate}%</b> of decided enquiries.`}</p>
      </section>
    </div>`;

  $$('[data-open]', main).forEach((b) => (b.onclick = () => openLead(b.dataset.open, { onChange: () => render(main) })));
}
