// calendar.js – month grid of events: confirmed deals solid, quoted / in-discussion dates outlined.
import { db } from '../api.js';
import { $, $$, esc, icon, today, SERVICES } from '../ui.js';
import { openLead } from './leads.js';

let cursor = today().slice(0, 7); // YYYY-MM

export async function render(main) {
  const leads = (await db.list('leads')).filter((l) => l.event_date && ['won', 'quoted', 'contacted', 'new'].includes(l.status));

  const paint = () => {
    const [y, m] = cursor.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Monday first
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(null);
    for (let d = 1; d <= days; d++) cells.push(`${cursor}-${String(d).padStart(2, '0')}`);
    while (cells.length % 7) cells.push(null);
    const byDay = {};
    leads.forEach((l) => (byDay[l.event_date] ||= []).push(l));
    const t = today();
    const inMonth = leads.filter((l) => l.event_date.startsWith(cursor));

    main.innerHTML = `
      <header class="page-head">
        <div><h1>Calendar</h1><p class="muted">Confirmed events are filled in. Outlined ones are still being discussed.</p></div>
        <div class="page-head__actions month-nav">
          <button class="icon-btn" type="button" data-step="-1" aria-label="Previous month">${icon('left')}</button>
          <h2 class="month-nav__label" aria-live="polite">${first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
          <button class="icon-btn" type="button" data-step="1" aria-label="Next month">${icon('right')}</button>
          <button class="btn btn--ghost btn--sm" type="button" data-today>Today</button>
        </div>
      </header>
      <div class="cal" role="grid" aria-label="Events this month">
        <div class="cal__row cal__row--head" role="row">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span role="columnheader">${d}</span>`).join('')}</div>
        ${Array.from({ length: cells.length / 7 }, (_, r) => `<div class="cal__row" role="row">${cells.slice(r * 7, r * 7 + 7).map((d) => d ? `
          <div class="cal__day${d === t ? ' is-today' : ''}${d < t ? ' is-past' : ''}" role="gridcell" aria-label="${new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}">
            <span class="cal__num">${Number(d.slice(8))}</span>
            ${(byDay[d] || []).map((l) => `<button type="button" class="ev ev--${l.status}" data-open="${l.id}" title="${esc(l.name)}">${esc(l.name)}<span class="visually-hidden">, ${l.status === 'won' ? 'confirmed' : 'not confirmed yet'}</span></button>`).join('')}
          </div>` : '<div class="cal__day is-blank" role="gridcell"></div>').join('')}</div>`).join('')}
      </div>
      <section class="panel cal-list">
        <header class="panel__head"><h2>This month</h2></header>
        ${inMonth.length ? `<ul class="rows">${inMonth.sort((a, b) => a.event_date.localeCompare(b.event_date)).map((l) => `
          <li class="row"><span class="datebox"><b>${Number(l.event_date.slice(8))}</b><small>${new Date(l.event_date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' })}</small></span>
            <button type="button" class="row__main" data-open="${l.id}"><b>${esc(l.name)}</b><span class="small muted">${(l.services || []).map((s) => esc(SERVICES[s] || s)).join(', ')}${l.timing ? ` · ${esc(l.timing)}` : ''}</span></button>
            <span class="pill pill--${l.status}">${l.status === 'won' ? 'Confirmed' : 'Not confirmed'}</span></li>`).join('')}</ul>` : '<p class="empty-line">No events this month.</p>'}
      </section>`;

    $$('[data-step]', main).forEach((b) => (b.onclick = () => { const d = new Date(y, m - 1 + Number(b.dataset.step), 1); cursor = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; paint(); $('[data-step="' + b.dataset.step + '"]', main).focus(); }));
    $('[data-today]', main).onclick = () => { cursor = today().slice(0, 7); paint(); };
    $$('[data-open]', main).forEach((b) => (b.onclick = () => openLead(b.dataset.open, { onChange: () => render(main) })));
  };
  paint();
}
