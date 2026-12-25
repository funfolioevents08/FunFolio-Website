// website-services.js – Website → Categories: rename, reorder, hide, remove, restore and add the service categories.
import { db, MODE } from '../api.js';
import { $, $$, esc, icon, act, toast, confirmDialog, openDrawer, closeDrawer, getServices, setServices } from '../ui.js';
import { loadIcons, siteIcon } from '../content-store.js';
import { ICONS, KEY_RE, normaliseServices } from '../../../js/services-data.js';
import { openPage } from './website-content.js';

/** Re-read the saved list, apply one change, save, and update the names used all over the console. */
export async function saveServices(change) {
  const list = normaliseServices(await db.getSetting('public.services'));
  change(list);
  if (!list.some((s) => s.shown && !s.removed)) throw new Error('Keep at least one category on the website.');
  await db.setSetting('public.services', list);
  setServices(list);
  return list;
}
const byKey = (list, key) => { const s = list.find((x) => x.key === key); if (!s) throw new Error('This category was changed by someone else. Reload the page.'); return s; };

/** "Tattoo artist" → "tattoo-artist". Names without Latin letters get a neutral key. */
export function makeKey(name, taken) {
  let base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
  if (!KEY_RE.test(base)) base = 'category';
  let key = base, n = 2;
  while (taken.includes(key)) key = `${base}-${n++}`;
  return key;
}

export async function services(panel, { goTo }) {
  const [saved, setup] = await Promise.all([db.getSetting('public.services'), db.getSetting('setup.site_content').catch(() => null), loadIcons()]);
  const list = normaliseServices(saved); setServices(list);
  const active = list.filter((s) => !s.removed), removed = list.filter((s) => s.removed);
  const canAdd = MODE !== 'live' || Boolean(setup);
  const redraw = () => services(panel, { goTo });
  panel.innerHTML = `
    <p class="muted">These categories appear in the services section, moving strip, gallery, booking form and footer. The website follows this order.</p>
    ${canAdd ? '' : '<p class="alert alert--warn"><b>One setup step before you can add new categories:</b> run <code>supabase/site-content.sql</code> once in Supabase → SQL Editor (SETUP-ADMIN.md, “Website text and categories”). Everything else on this screen already works.</p>'}
    <div class="btn-row"><button class="btn btn--primary btn--sm" type="button" data-new${canAdd ? '' : ' disabled'}>${icon('plus')}<span>Add a category</span></button></div>
    <ul class="list-rows svc-rows">${active.map((s, i) => `<li data-key="${esc(s.key)}" class="${s.shown ? '' : 'is-hidden'}">
      ${siteIcon(s.icon)}
      <div class="list-rows__main"><button class="link-btn" type="button" data-edit>${esc(s.name)}</button><span class="sub">${esc(s.blurb)}</span></div>
      <label class="switch"><input type="checkbox" data-shown${s.shown ? ' checked' : ''}><span>Shown</span></label>
      <span class="photo__move">
        <button class="icon-btn" type="button" data-move="-1" aria-label="Move ${esc(s.name)} up"${i === 0 ? ' disabled' : ''}>${icon('up')}</button>
        <button class="icon-btn" type="button" data-move="1" aria-label="Move ${esc(s.name)} down"${i === active.length - 1 ? ' disabled' : ''}>${icon('down')}</button>
        <button class="icon-btn" type="button" data-del aria-label="Remove ${esc(s.name)}">${icon('trash')}</button>
      </span></li>`).join('')}</ul>
    ${removed.length ? `<section class="card removed"><h3>Removed categories</h3><p class="small muted">Not on the website. Old enquiries, photos and artist skills still keep them.</p>
      <ul class="list-rows">${removed.map((s) => `<li data-gone="${esc(s.key)}"><div class="list-rows__main">${esc(s.name)}</div><button class="btn btn--ghost btn--sm" type="button" data-restore>Bring back</button></li>`).join('')}</ul></section>` : ''}`;

  const run = async (btn, change, msg) => { try { await act(btn, () => saveServices(change), msg); } finally { redraw(); } };
  $('[data-new]', panel).onclick = () => edit(null, redraw, goTo);
  $$('[data-key]', panel).forEach((li) => {
    const key = li.dataset.key, s = byKey(list, key);
    $('[data-edit]', li).onclick = () => edit(s, redraw, goTo);
    $('[data-shown]', li).onchange = (e) => { const on = e.target.checked; run(null, (l) => { byKey(l, key).shown = on; }, on ? 'Shown on the website.' : 'Hidden from the website.').catch(() => {}); };
    $$('[data-move]', li).forEach((b) => (b.onclick = () => run(b, (l) => {
      const order = l.filter((x) => !x.removed), i = order.findIndex((x) => x.key === key), j = i + Number(b.dataset.move);
      if (i < 0 || !order[j]) return;
      const a = l.indexOf(order[i]), c = l.indexOf(order[j]); [l[a], l[c]] = [l[c], l[a]];
    }, 'Order saved.').catch(() => {})));
    $('[data-del]', li).onclick = async (e) => {
      const btn = e.currentTarget;
      if (!(await confirmDialog(`Remove “${s.name}” from the website? Old enquiries and photos are kept, and you can bring it back later.`, { ok: 'Remove' }))) return;
      run(btn, (l) => { const x = byKey(l, key); x.removed = true; x.shown = false; }, 'Category removed.').catch(() => {});
    };
  });
  $$('[data-gone]', panel).forEach((li) => { $('[data-restore]', li).onclick = (e) => run(e.currentTarget, (l) => { const x = byKey(l, li.dataset.gone); x.removed = false; x.shown = true; }, 'Category is back on the website.').catch(() => {}); });
}

function edit(s, redraw, goTo) {
  const v = s || { name: '', label: '', short: '', blurb: '', icon: 'icon-star' };
  const body = openDrawer(`
    <form class="stack" data-svc-form novalidate>
      <label class="field"><span>Name *</span><input name="name" maxlength="60" required value="${esc(v.name)}" placeholder="Live Tattoo Art"><small class="muted">The big title on the website, also used in the WhatsApp message.</small></label>
      <label class="field"><span>Shorter name</span><input name="label" maxlength="40" value="${esc(v.label)}"><small class="muted">Booking form, moving strip and this console. Empty = same as the name.</small></label>
      <label class="field"><span>Gallery tab name</span><input name="short" maxlength="24" value="${esc(v.short)}"><small class="muted">One or two words.</small></label>
      <label class="field"><span>Sentence in the bubble *</span><textarea name="blurb" rows="3" maxlength="300" required>${esc(v.blurb)}</textarea></label>
      <fieldset class="field"><legend>Picture</legend><div class="icon-pick">${Object.entries(ICONS).map(([id, label]) => `<label title="${esc(label)}"><input type="radio" name="icon" value="${id}"${id === v.icon ? ' checked' : ''}><span>${siteIcon(id)}</span><b class="visually-hidden">${esc(label)}</b></label>`).join('')}</div></fieldset>
      <div class="drawer__foot">${s ? '<button class="btn btn--ghost" type="button" data-page>Edit its page</button>' : ''}<button class="btn btn--primary" type="submit">${s ? 'Save' : 'Add category'}</button></div>
    </form>`, { title: s ? s.name : 'New category' });
  const f = $('[data-svc-form]', body);
  $('[data-page]', f)?.addEventListener('click', () => { closeDrawer(); openPage(`services/${s.key}`); goTo('pages'); });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const get = (n) => f.elements[n].value.trim();
    const row = { name: get('name'), label: get('label') || get('name').slice(0, 40), short: get('short') || (get('label') || get('name')).slice(0, 24), blurb: get('blurb'), icon: f.elements.icon.value || 'icon-star' };
    if (!row.name) { toast('Write a name.', 'error'); f.elements.name.focus(); return; }
    if (!row.blurb) { toast('Write one sentence for the bubble.', 'error'); f.elements.blurb.focus(); return; }
    if (getServices().some((x) => !x.removed && x.key !== s?.key && x.name.toLowerCase() === row.name.toLowerCase())) { toast('There is already a category with this name.', 'error'); f.elements.name.focus(); return; }
    await act(f.querySelector('[type=submit]'), () => saveServices((l) => {
      if (s) Object.assign(byKey(l, s.key), row);
      else {
        const firstRemoved = l.findIndex((x) => x.removed), at = firstRemoved < 0 ? l.length : firstRemoved;
        l.splice(at, 0, { key: makeKey(row.name, l.map((x) => x.key)), slug: '', page: false, shown: true, removed: false, ...row });
      }
    }), s ? 'Saved. The website shows it the next time it loads.' : 'Category added. Add its photos in the Gallery photos tab.');
    closeDrawer(); redraw();
  };
}
