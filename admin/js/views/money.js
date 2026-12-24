// money.js – what came in, what went out, what is still owed. Month by month.
import { db } from '../api.js';
import { $, $$, esc, icon, fmtMoney, fmtDate, today, sum, act, confirmDialog, toast, downloadCSV } from '../ui.js';
import { openLead } from './leads.js';

const METHODS = { upi: 'UPI', cash: 'Cash', bank: 'Bank transfer', card: 'Card', other: 'Other' };
const CATS = { artist: 'Artist fees', travel: 'Travel', materials: 'Materials', marketing: 'Marketing', other: 'Other' };
let cursor = today().slice(0, 7);

export async function render(main) {
  const [leads, payments, expenses, jobs, artists] = await Promise.all([db.list('leads'), db.list('payments', { order: 'paid_on.desc' }), db.list('expenses', { order: 'spent_on.desc' }), db.list('assignments'), db.list('artists')]);
  const byId = Object.fromEntries(leads.map((l) => [l.id, l]));
  const artistName = Object.fromEntries(artists.map((a) => [a.id, a.name]));
  // Artist fees marked paid (on an enquiry or the Artists page) count as spending on the day they were paid.
  const payouts = () => jobs.filter((j) => j.paid && j.fee > 0).map((j) => ({ id: 'job-' + j.id, amount: j.fee, spent_on: j.paid_on || '', category: 'artist', note: artistName[j.artist_id] || 'Artist', lead_id: j.lead_id, auto: true }));

  const paint = () => {
    const [y, m] = cursor.split('-').map(Number);
    const label = new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const inM = (d) => (d || '').startsWith(cursor);
    const pays = payments.filter((p) => inM(p.paid_on));
    const exps = [...expenses, ...payouts()].filter((e) => inM(e.spent_on)).sort((a, b) => (b.spent_on || '').localeCompare(a.spent_on || ''));
    const booked = leads.filter((l) => l.status === 'won' && inM(l.event_date));
    const collected = sum(pays, 'amount'), spent = sum(exps, 'amount');
    const dues = leads.filter((l) => l.status === 'won').map((l) => ({ l, due: (Number(l.final_amount ?? l.quoted_amount) || 0) - sum(payments.filter((p) => p.lead_id === l.id), 'amount') }))
      .filter((x) => x.due > 0).sort((a, b) => (a.l.event_date || '').localeCompare(b.l.event_date || ''));

    // last 6 months: collected vs spent (bars scaled to the largest value)
    const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(y, m - 6 + i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
    const series = months.map((k) => ({ k, in: sum(payments.filter((p) => (p.paid_on || '').startsWith(k)), 'amount'), out: sum([...expenses, ...payouts()].filter((e) => (e.spent_on || '').startsWith(k)), 'amount') }));
    const max = Math.max(1, ...series.flatMap((s) => [s.in, s.out]));

    main.innerHTML = `
      <header class="page-head">
        <div><h1>Money</h1><p class="muted">Payments are recorded on each enquiry. Log costs here.</p></div>
        <div class="page-head__actions month-nav">
          <button class="icon-btn" type="button" data-step="-1" aria-label="Previous month">${icon('left')}</button>
          <h2 class="month-nav__label" aria-live="polite">${label}</h2>
          <button class="icon-btn" type="button" data-step="1" aria-label="Next month">${icon('right')}</button>
          <button class="btn btn--ghost btn--sm" type="button" data-export>${icon('download')}<span>Export</span></button>
        </div>
      </header>

      <section class="kpis" aria-label="${esc(label)} summary">
        <div class="kpi"><span>Booked (events this month)</span><b>${fmtMoney(sum(booked.map((l) => ({ v: l.final_amount ?? l.quoted_amount })), 'v'))}</b><small>${booked.length} event${booked.length === 1 ? '' : 's'}</small></div>
        <div class="kpi"><span>Collected</span><b>${fmtMoney(collected)}</b><small>${pays.length} payment${pays.length === 1 ? '' : 's'}</small></div>
        <div class="kpi"><span>Spent</span><b>${fmtMoney(spent)}</b><small>incl. ${fmtMoney(sum(exps.filter((e) => e.auto), 'amount'))} artist fees</small></div>
        <div class="kpi kpi--accent"><span>Net (collected − spent)</span><b>${fmtMoney(collected - spent)}</b><small>Cash basis</small></div>
      </section>

      <section class="panel">
        <header class="panel__head"><h2>Last 6 months</h2><span class="legend"><i class="sw sw--in"></i>Collected <i class="sw sw--out"></i>Spent</span></header>
        <div class="bars" role="img" aria-label="${esc(series.map((s) => `${s.k}: collected ${fmtMoney(s.in)}, spent ${fmtMoney(s.out)}`).join('; '))}">
          ${series.map((s) => `<div class="bars__col${s.k === cursor ? ' is-current' : ''}">
            <div class="bars__pair"><i class="bar bar--in" style="--h:${(s.in / max) * 100}%" title="${fmtMoney(s.in)}"></i><i class="bar bar--out" style="--h:${(s.out / max) * 100}%" title="${fmtMoney(s.out)}"></i></div>
            <span>${new Date(s.k + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short' })}</span></div>`).join('')}
        </div>
      </section>

      <div class="dash-grid">
        <section class="panel">
          <header class="panel__head"><h2>Payments received</h2></header>
          ${pays.length ? `<table class="table table--compact"><thead><tr><th scope="col">Date</th><th scope="col">From</th><th scope="col">Method</th><th scope="col" class="num">Amount</th></tr></thead><tbody>
            ${pays.map((p) => `<tr><td data-label="Date">${fmtDate(p.paid_on)}</td><td data-label="From">${p.lead_id && byId[p.lead_id] ? `<button type="button" class="link-btn" data-open="${p.lead_id}">${esc(byId[p.lead_id].name)}</button>` : '—'}${p.note ? `<span class="sub">${esc(p.note)}</span>` : ''}</td><td data-label="Method">${esc(METHODS[p.method] || p.method)}</td><td data-label="Amount" class="num">${fmtMoney(p.amount)}</td></tr>`).join('')}
          </tbody></table>` : '<p class="empty-line">No payments this month. Record them from an enquiry.</p>'}
        </section>

        <section class="panel">
          <header class="panel__head"><h2>Expenses</h2></header>
          <form class="grid2 add-exp" data-exp-form novalidate>
            <label class="field"><span>Amount (₹)</span><input name="amount" type="number" min="1" inputmode="numeric" required></label>
            <label class="field"><span>Date</span><input name="spent_on" type="date" value="${cursor === today().slice(0, 7) ? today() : cursor + '-01'}"></label>
            <label class="field"><span>Type</span><select name="category">${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
            <label class="field"><span>For event</span><select name="lead_id"><option value="">General</option>${leads.filter((l) => l.status === 'won').map((l) => `<option value="${l.id}">${esc(l.name)}${l.event_date ? ` · ${fmtDate(l.event_date)}` : ''}</option>`).join('')}</select></label>
            <label class="field"><span>Note</span><input name="note" maxlength="200" placeholder="e.g. Cab, glitter stock"></label>
            <button class="btn btn--primary" type="submit">${icon('plus')}<span>Add expense</span></button>
          </form>
          ${exps.length ? `<table class="table table--compact"><thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col" class="num">Amount</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead><tbody>
            ${exps.map((e) => `<tr><td data-label="Date">${fmtDate(e.spent_on)}</td><td data-label="What">${esc(CATS[e.category] || e.category)}${e.note ? `<span class="sub">${esc(e.note)}</span>` : ''}${e.lead_id && byId[e.lead_id] ? `<span class="sub">for ${esc(byId[e.lead_id].name)}</span>` : ''}</td><td data-label="Amount" class="num">${fmtMoney(e.amount)}</td>
              <td>${e.auto ? '<a class="small" href="#/artists">Artists</a>' : `<button class="icon-btn" type="button" data-del-exp="${e.id}" aria-label="Delete expense of ${fmtMoney(e.amount)}">${icon('trash')}</button>`}</td></tr>`).join('')}
          </tbody></table>` : '<p class="empty-line">No expenses this month.</p>'}
        </section>

        <section class="panel panel--span">
          <header class="panel__head"><h2>Still to collect</h2><span class="small muted">All confirmed deals with money due</span></header>
          ${dues.length ? `<table class="table table--compact"><thead><tr><th scope="col">Customer</th><th scope="col">Event</th><th scope="col" class="num">Deal</th><th scope="col" class="num">Due</th></tr></thead><tbody>
            ${dues.map(({ l, due }) => `<tr><td data-label="Customer"><button type="button" class="link-btn" data-open="${l.id}">${esc(l.name)}</button></td><td data-label="Event">${fmtDate(l.event_date)}${l.event_date && l.event_date < today() ? ' <span class="pill pill--lost">Event done</span>' : ''}</td><td data-label="Deal" class="num">${fmtMoney(l.final_amount ?? l.quoted_amount)}</td><td data-label="Due" class="num due">${fmtMoney(due)}</td></tr>`).join('')}
          </tbody></table>` : '<p class="empty-line">Everyone has paid in full.</p>'}
        </section>
      </div>`;

    $$('[data-step]', main).forEach((b) => (b.onclick = () => { const d = new Date(y, m - 1 + Number(b.dataset.step), 1); cursor = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; paint(); }));
    $$('[data-open]', main).forEach((b) => (b.onclick = () => openLead(b.dataset.open, { onChange: () => render(main) })));
    $('[data-export]', main).onclick = () => downloadCSV(`funfolio-money-${cursor}`, [
      ...pays.map((p) => ({ type: 'payment', date: p.paid_on, amount: p.amount, method_or_category: METHODS[p.method] || p.method, customer: byId[p.lead_id]?.name || '', note: p.note || '' })),
      ...exps.map((e) => ({ type: 'expense', date: e.spent_on, amount: -e.amount, method_or_category: CATS[e.category] || e.category, customer: byId[e.lead_id]?.name || '', note: e.note || '' })),
    ]);

    const f = $('[data-exp-form]', main);
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const amount = Number(f.amount.value);
      if (!(amount > 0)) { toast('Enter the amount spent.', 'error'); f.amount.focus(); return; }
      const row = await act(f.querySelector('[type=submit]'), () => db.insert('expenses', { amount, spent_on: f.spent_on.value || today(), category: f.category.value, lead_id: f.lead_id.value || null, note: f.note.value.trim() || null }), 'Expense added.');
      expenses.unshift(row); paint();
    };
    $$('[data-del-exp]', main).forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog('Delete this expense?'))) return;
      await act(b, () => db.remove('expenses', b.dataset.delExp), 'Expense deleted.');
      expenses.splice(expenses.findIndex((e) => e.id === b.dataset.delExp), 1); paint();
    }));
  };
  paint();
}
