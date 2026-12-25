// website-content.js – Website tabs that edit words: Text (home page), FAQ, and Pages (services, terms, privacy).
import { storage } from '../api.js';
import { $, $$, esc, icon, act, toast, confirmDialog, resizeImage, getServices } from '../ui.js';
import { HOME_SECTIONS, SERVICE_PAGE_FIELDS, EVENT_PAGES, EVENT_PAGE_FIELDS, TEXT_PAGE_FIELDS, TEXT_PAGE_SEO } from '../content-schema.js';
import { read, patch, published } from '../content-store.js';
import { servicePath } from '../../../js/services-data.js';
import { toText } from '../../../js/content-format.js';

/* ---------------------------------------------------------------- unsaved changes */
const dirty = new Set(); // forms with typed but unsaved changes
export const clearDirty = () => dirty.clear();
const liveDirty = () => { dirty.forEach((f) => { if (!f.isConnected) dirty.delete(f); }); return dirty.size > 0; };
/** True when it is fine to leave: nothing unsaved, or the person agrees to drop it. */
export async function mayLeave() {
  if (!liveDirty()) return true;
  const ok = await confirmDialog('You have changes that are not saved. Leave without saving?', { ok: 'Leave without saving' });
  if (ok) dirty.clear();
  return ok;
}
window.addEventListener('beforeunload', (e) => { if (liveDirty()) e.preventDefault(); });
document.addEventListener('click', async (e) => { // the console's own menu
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || !liveDirty()) return;
  e.preventDefault(); e.stopPropagation();
  if (await mayLeave()) location.hash = a.getAttribute('href');
}, true);
const norm = (s) => String(s ?? '').replace(/\r\n?/g, '\n').trim();
/** Tracks one form: marks it dirty, shows "Not saved yet", enables Save. */
function track(form) {
  const start = () => JSON.stringify([...form.querySelectorAll('input:not([type=file]), textarea')].map((el) => (el.type === 'checkbox' ? el.checked : norm(el.value))));
  let base = start();
  const update = () => {
    const changed = start() !== base;
    changed ? dirty.add(form) : dirty.delete(form);
    const s = $('[data-state]', form); if (s) s.textContent = changed ? 'Not saved yet' : '';
  };
  form.addEventListener('input', update); form.addEventListener('change', update);
  return { update, saved() { base = start(); update(); } };
}

/* ---------------------------------------------------------------- one group of fields */
const fieldHTML = ([key, label, opt = {}], value, original) => `
  <div class="field cfield" data-key="${esc(key)}">
    <label for="c-${esc(key)}">${esc(label)}${opt.optional ? ' <i class="muted">(can be empty)</i>' : ''}</label>
    ${opt.long ? `<textarea id="c-${esc(key)}" rows="${opt.rows || Math.min(6, Math.max(2, Math.ceil(value.length / 70), value.split('\n').length))}" maxlength="${opt.max || 400}">${esc(value)}</textarea>`
      : `<input id="c-${esc(key)}" type="text" maxlength="${opt.max || 200}" value="${esc(value)}">`}
    ${opt.hint ? `<small class="muted">${esc(opt.hint)}</small>` : ''}
    <button class="link-btn small" type="button" data-original${norm(value) === norm(original) ? ' hidden' : ''}>Put the original words back</button>
  </div>`;

/** Wires a form of fields. `save(changes)` gets {key: words, or null to go back to the original}. */
function bindFields(form, fields, original, save, okMsg) {
  const t = track(form);
  const inputOf = (key) => form.querySelector(`[data-key="${CSS.escape(key)}"]`).querySelector('input, textarea');
  $$('[data-key]', form).forEach((box) => {
    const el = $('input, textarea', box), back = $('[data-original]', box), key = box.dataset.key;
    const sync = () => { back.hidden = norm(el.value) === norm(original[key]); };
    el.addEventListener('input', sync);
    back.onclick = () => { el.value = original[key] || ''; sync(); t.update(); el.focus(); };
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const changes = {};
    for (const [key, label, opt = {}] of fields) {
      const el = inputOf(key), v = norm(el.value);
      if (!v && !opt.optional && norm(original[key])) { toast(`“${label}” cannot be empty.`, 'error'); el.focus(); return; }
      changes[key] = v === norm(original[key]) ? null : v;
    }
    await act(form.querySelector('[type=submit]'), () => save(changes), okMsg);
    t.saved();
  };
  return t;
}
const merge = (target, changes) => { for (const [k, v] of Object.entries(changes)) if (v === null) delete target[k]; else target[k] = v; };
const saveRow = `<div class="save-row"><button class="btn btn--primary" type="submit">Save</button><span class="small warn" data-state aria-live="polite"></span></div>`;
const NEXT = 'Saved. The website shows it the next time it loads.';

/* ---------------------------------------------------------------- home page text */
const open = new Set(['founder']);
export async function texts(panel) {
  const [content, page] = await Promise.all([read('content'), published('/')]);
  const text = content.text || {}, hide = new Set(content.hide || []), photo = content.images?.founder;
  panel.innerHTML = `
    <p class="muted">Every text on the home page, from top to bottom. Open a part, change the words, press Save.</p>
    <div class="csections">${HOME_SECTIONS.map((s) => `
      <details class="card csection" data-sec="${s.id}"${open.has(s.id) ? ' open' : ''}>
        <summary><h3>${esc(s.title)}</h3>${s.hide && hide.has(s.hide) ? '<span class="pill pill--lost">Hidden</span>' : ''}</summary>
        ${s.note ? `<p class="small muted">${esc(s.note)}</p>` : ''}
        ${s.hide ? `<label class="switch"><input type="checkbox" data-show${hide.has(s.hide) ? '' : ' checked'}><span>Show this section on the website</span></label>` : ''}
        ${s.photo ? `<div class="founder-photo">
          ${photo?.src ? `<img src="${esc(photo.src)}" alt="" width="120" height="120">` : '<span class="founder-photo__none small muted">No photo yet</span>'}
          <div class="stack">
            <div class="btn-row"><label class="btn btn--ghost btn--sm">${icon('image')}<span>${photo?.src ? 'Change photo' : 'Add photo'}</span><input type="file" accept="image/*" class="visually-hidden" data-photo></label>
              ${photo?.src ? `<button class="btn btn--ghost btn--sm btn--danger-text" type="button" data-photo-del>${icon('trash')}<span>Remove</span></button>` : ''}</div>
            <p class="small muted">A square photo with the face in the middle fits the scalloped frame best.</p>
          </div></div>` : ''}
        ${s.fields.length ? `<form class="stack" novalidate>${s.fields.map((f) => fieldHTML(f, text[f[0]] ?? page.text[f[0]] ?? '', page.text[f[0]])).join('')}${saveRow}</form>` : ''}
      </details>`).join('')}</div>`;

  $$('[data-sec]', panel).forEach((box) => {
    const s = HOME_SECTIONS.find((x) => x.id === box.dataset.sec);
    box.addEventListener('toggle', () => (box.open ? open.add(s.id) : open.delete(s.id)));
    const form = $('form', box);
    if (form) bindFields(form, s.fields, page.text, (changes) => patch('content', (c) => merge((c.text ||= {}), changes)), NEXT);

    $('[data-show]', box)?.addEventListener('change', async (e) => {
      const on = e.target.checked;
      try {
        await act(null, () => patch('content', (c) => { const h = new Set(c.hide || []); on ? h.delete(s.hide) : h.add(s.hide); c.hide = [...h]; }), on ? 'Section shown on the website.' : 'Section hidden from the website.');
        $('summary .pill', box)?.remove();
        if (!on) $('summary', box).insertAdjacentHTML('beforeend', '<span class="pill pill--lost">Hidden</span>');
      } catch { e.target.checked = !on; }
    });

    const removeFiles = (p) => (p?.path ? storage.remove([p.path]).catch(() => {}) : null);
    $('[data-photo]', box)?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file || !(await mayLeave())) { e.target.value = ''; return; }
      await act(null, async () => {
        const img = await resizeImage(file, 1000);
        const path = `site/founder-${Date.now()}.${img.ext}`;
        const src = await storage.upload(path, img.blob);
        await patch('content', (c) => { (c.images ||= {}).founder = { src, path, w: img.w, h: img.h, alt: `${c.text?.['founder.name'] || page.text['founder.name']}, founder of Funfolio Events` }; });
        await removeFiles(photo);
      }, 'Photo saved. The website shows it the next time it loads.');
      texts(panel);
    });
    $('[data-photo-del]', box)?.addEventListener('click', async (e) => {
      if (!(await mayLeave()) || !(await confirmDialog('Remove the founder photo from the website?', { ok: 'Remove' }))) return;
      await act(e.currentTarget, async () => { await patch('content', (c) => { delete c.images?.founder; }); await removeFiles(photo); }, 'Photo removed.');
      texts(panel);
    });
  });
}

/* ---------------------------------------------------------------- FAQ */
export async function faq(panel) {
  const [content, page] = await Promise.all([read('content'), published('/')]);
  const original = [...page.doc.querySelectorAll('.faq__item')].map((li) => ({ id: li.dataset.faqId, q: li.querySelector('.faq__btn span').textContent, a: toText(li.querySelector('.faq__inner'), 'blocks') }));
  const edited = Array.isArray(content.faq) && content.faq.length > 0;
  let list = (edited ? content.faq : original).map((f) => ({ ...f }));
  const save = (msg) => act(null, () => patch('content', (c) => { c.faq = list; }), msg);
  const draw = (focus) => {
    panel.innerHTML = `
      <p class="muted">Questions on the home page. The category pages repeat some of them and follow your changes.</p>
      <div class="btn-row faq-tools"><button class="btn btn--primary btn--sm" type="button" data-new>${icon('plus')}<span>Add a question</span></button>
        ${edited ? '<button class="btn btn--ghost btn--sm" type="button" data-reset>Put the original questions back</button>' : ''}</div>
      <div class="csections">${list.map((f, i) => `
        <details class="card csection" data-i="${i}"${focus === i ? ' open' : ''}>
          <summary><h3>${esc(f.q || 'New question')}</h3></summary>
          <form class="stack" novalidate>
            <label class="field"><span>Question</span><input name="q" maxlength="200" value="${esc(f.q)}"></label>
            <label class="field"><span>Answer</span><textarea name="a" rows="4" maxlength="1500">${esc(f.a)}</textarea></label>
            <div class="save-row"><button class="btn btn--primary" type="submit">Save</button><span class="small warn" data-state aria-live="polite"></span>
              <span class="photo__move">
                <button class="icon-btn" type="button" data-move="-1" aria-label="Move up"${i === 0 ? ' disabled' : ''}>${icon('up')}</button>
                <button class="icon-btn" type="button" data-move="1" aria-label="Move down"${i === list.length - 1 ? ' disabled' : ''}>${icon('down')}</button>
                <button class="icon-btn" type="button" data-del aria-label="Delete question">${icon('trash')}</button></span></div>
          </form>
        </details>`).join('')}</div>`;
    $('[data-new]', panel).onclick = async () => {
      if (!(await mayLeave())) return;
      list = list.filter((f) => f.q); // drop an earlier empty one
      list.push({ id: `q-${Date.now().toString(36)}`, q: '', a: '' });
      draw(list.length - 1);
      $(`[data-i="${list.length - 1}"] [name=q]`, panel).focus();
    };
    $('[data-reset]', panel)?.addEventListener('click', async () => {
      if (!(await confirmDialog('Put the original questions back? Your own questions and changes are removed.', { ok: 'Put back' }))) return;
      clearDirty();
      await act(null, () => patch('content', (c) => { delete c.faq; }), 'Original questions are back.');
      faq(panel);
    });
    $$('[data-i]', panel).forEach((box) => {
      const i = Number(box.dataset.i), form = $('form', box); track(form);
      form.onsubmit = async (e) => {
        e.preventDefault();
        const q = form.elements.q.value.trim(), a = norm(form.elements.a.value);
        if (!q || !a) { toast(q ? 'Write the answer.' : 'Write the question.', 'error'); form.elements[q ? 'a' : 'q'].focus(); return; }
        const others = [...dirty].filter((f) => f !== form && f.isConnected).length;
        const before = list;
        list = list.map((f, k) => (k === i ? { ...f, q, a } : f));
        const full = list; list = list.filter((f) => f.q && f.a);
        try { await save(NEXT); } catch { list = before; return; }
        dirty.delete(form);
        if (others) { list = full; $('h3', box).textContent = q; $('[data-state]', form).textContent = ''; track(form); } else faq(panel);
      };
      $$('[data-move]', box).forEach((b) => (b.onclick = async () => {
        if (!(await mayLeave())) return;
        const before = list, next = list.filter((f) => f.q && f.a), from = next.indexOf(list[i]);
        if (from < 0) return;
        next.splice(from + Number(b.dataset.move), 0, ...next.splice(from, 1)); list = next;
        try { await save('Order saved.'); } catch { list = before; }
        faq(panel);
      }));
      $('[data-del]', box).onclick = async () => {
        if (list[i].q && list.filter((f) => f.q).length === 1) { toast('Keep at least one question, or hide the FAQ section in the Text tab.', 'error'); return; }
        if (list[i].q && !(await confirmDialog('Delete this question?'))) return;
        dirty.delete(form);
        if (!(await mayLeave())) return;
        const wasSaved = Boolean(list[i].q), before = list;
        list = list.filter((f, k) => k !== i && f.q);
        if (wasSaved) try { await save('Question deleted.'); } catch { list = before; }
        faq(panel);
      };
    });
  };
  draw();
}

/* ---------------------------------------------------------------- pages */
let current = '';
export const openPage = (id) => { current = id; };
export async function pages(panel) {
  const options = [
    ...getServices().filter((s) => !s.removed).map((s) => ({ id: `services/${s.key}`, name: s.name, service: s, path: s.slug ? `/services/${s.slug}` : '/services/details', view: servicePath(s) || `/services/details?s=${s.key}` })),
    ...EVENT_PAGES.map(([k, name]) => ({ id: `events/${k}`, name, event: true, path: `/events/${k}`, view: `/events/${k}` })),
    { id: 'terms', name: 'Booking terms', path: '/terms', view: '/terms' }, { id: 'privacy', name: 'Privacy', path: '/privacy', view: '/privacy' },
  ];
  const p = options.find((x) => x.id === current) || options[0]; current = p.id;
  const [saved, page] = await Promise.all([read('pages'), published(p.path)]);
  const fields = p.service ? SERVICE_PAGE_FIELDS : p.event ? EVENT_PAGE_FIELDS : [...TEXT_PAGE_FIELDS, ...TEXT_PAGE_SEO];
  const original = { ...page.text }, own = p.service && !p.service.slug; // made in the console: starts from the category itself
  if (own) Object.assign(original, { 'page.h1': p.service.name, 'page.body': p.service.blurb, 'page.title': `${p.service.name} | Funfolio Events`, 'page.desc': p.service.blurb });
  if (p.service) original['page.lead'] = p.service.blurb;
  const mine = saved[p.id] || {};
  panel.innerHTML = `
    <div class="chips" role="group" aria-label="Page">${options.map((x) => `<button type="button" class="chip${x.id === p.id ? ' is-on' : ''}" aria-pressed="${x.id === p.id}" data-page="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>
    <form class="card stack page-form" novalidate>
      <p class="muted">${own && !p.service.page ? 'This category has no page yet. Write one and press Save: “More about…” then appears on the website.' : `<a href="${esc(p.view)}" target="_blank" rel="noopener">Open this page</a> in a new tab.`}
        ${p.service ? ' The name comes from the Categories tab, the questions from the FAQ tab.' : p.event ? ' It helps people who search for this kind of event find you.' : ' This is a legal page: keep it true to what you do.'}</p>
      ${fields.map((f) => fieldHTML(f, mine[f[0]] ?? original[f[0]] ?? '', original[f[0]])).join('')}${saveRow}
    </form>`;
  $$('[data-page]', panel).forEach((b) => (b.onclick = async () => { if (await mayLeave()) { current = b.dataset.page; pages(panel); } }));
  bindFields($('form', panel), fields, original, async (changes) => {
    await patch('pages', (all) => { merge((all[p.id] ||= {}), changes); if (!Object.keys(all[p.id]).length) delete all[p.id]; });
    if (own && !p.service.page) { const { saveServices } = await import('./website-services.js'); await saveServices((list) => { list.find((s) => s.key === p.service.key).page = true; }); }
  }, NEXT);
}
