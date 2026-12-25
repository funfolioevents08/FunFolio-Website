// website.js – edit what the public site shows: categories, texts, FAQ, pages (their code is in website-services.js and
// website-content.js), gallery photos, clients, testimonials, contact links, plus the internal price list. In live mode changes appear on the website on the next page load.
import { db, storage, MODE, myRole } from '../api.js';
import { $, $$, esc, icon, fmtMoney, act, toast, confirmDialog, resizeImage, SERVICES, serviceChoices } from '../ui.js';
import { patch, read } from '../content-store.js';
import { texts, faq, pages, mayLeave } from './website-content.js';
import { services } from './website-services.js';
import { GA_MEASUREMENT_ID, WHATSAPP_NUMBER, WHATSAPP_GREETING, BOOKING_TEMPLATE, displayNumber } from '../../../js/config.js';

const ALL_TABS = { text: 'Text', services: 'Categories', faq: 'FAQ', pages: 'Pages', gallery: 'Gallery photos', clients: 'Clients', testimonials: 'Testimonials', contact: 'Contact & social', prices: 'Price list' };
let tab = 'text';
let service = 'caricature';

export async function render(main) {
  // the price list is internal: only owner and manager can read it (the database enforces this too)
  const TABS = { ...ALL_TABS };
  if (!['owner', 'manager'].includes(myRole())) delete TABS.prices;
  if (!TABS[tab]) tab = 'text';
  main.innerHTML = `
    <header class="page-head"><div><h1>Website</h1>
      <p class="muted">${MODE === 'live' ? 'Changes show on the website the next time a page loads.' : 'Demo mode: changes stay in this browser and do not reach the website.'}</p></div></header>
    <div class="tabs" role="tablist" aria-label="Website sections">${Object.entries(TABS).map(([k, v]) =>
      `<button type="button" role="tab" id="tab-${k}" aria-controls="tabpanel" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" data-tab="${k}">${v}</button>`).join('')}</div>
    <section id="tabpanel" role="tabpanel" aria-labelledby="tab-${tab}" data-panel></section>`;
  const goTo = (t) => { tab = t; return render(main).then(() => $(`[data-tab="${tab}"]`, main).focus()); };
  const tabs = $$('[data-tab]', main);
  tabs.forEach((b, i) => {
    b.onclick = async () => { if (await mayLeave()) goTo(b.dataset.tab); };
    b.onkeydown = (e) => { if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return; const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.click(); };
  });
  $('[aria-selected="true"]', main).scrollIntoView({ block: 'nearest', inline: 'nearest' }); // phones: the tab row scrolls sideways
  await ({ text: texts, services, faq, pages, gallery, clients, testimonials, contact, prices })[tab]($('[data-panel]', main), { goTo });
}

/* ---------------------------------------------------------------- gallery */
async function gallery(panel) {
  const all = await db.list('gallery_photos', { order: 'sort.asc' });
  const choices = serviceChoices();
  if (!choices.some(([k]) => k === service)) service = choices[0][0];
  const photos = all.filter((p) => p.service === service);
  panel.innerHTML = `
    <div class="chips" role="group" aria-label="Service">${choices.map(([k, v]) =>
      `<button type="button" class="chip${k === service ? ' is-on' : ''}" aria-pressed="${k === service}" data-svc="${k}">${esc(v)}<b>${all.filter((p) => p.service === k).length}</b></button>`).join('')}</div>
    <label class="drop" data-drop>
      <input type="file" accept="image/*" multiple class="visually-hidden" data-file>
      ${icon('image')}<b>Add photos to ${esc(SERVICES[service])}</b>
      <span class="small muted">Drop images here or click to choose. They are resized and compressed automatically (WebP, 1600 px + 600 px thumbnail).</span>
      <span class="small" data-progress aria-live="polite"></span>
    </label>
    ${photos.length ? `<ul class="photos">${photos.map((p, i) => `
      <li class="photo${p.published ? '' : ' is-hidden'}" data-id="${p.id}">
        <img src="${esc(p.thumb)}" alt="" width="${p.w}" height="${p.h}" loading="lazy">
        <label class="field"><span>Description (alt text)</span><input value="${esc(p.alt)}" maxlength="200" data-alt placeholder="e.g. Guest laughing at her live caricature"></label>
        <div class="photo__bar">
          <label class="switch"><input type="checkbox" data-pub${p.published ? ' checked' : ''}><span>Shown</span></label>
          <span class="photo__move">
            <button class="icon-btn" type="button" data-move="-1" aria-label="Move earlier"${i === 0 ? ' disabled' : ''}>${icon('left')}</button>
            <button class="icon-btn" type="button" data-move="1" aria-label="Move later"${i === photos.length - 1 ? ' disabled' : ''}>${icon('right')}</button>
            <button class="icon-btn" type="button" data-del aria-label="Delete photo">${icon('trash')}</button>
          </span>
        </div>
      </li>`).join('')}</ul>` : `<p class="empty-line">No photos for ${esc(SERVICES[service])} yet. The website shows placeholder tiles until you add some.</p>`}`;

  $$('[data-svc]', panel).forEach((b) => (b.onclick = () => { service = b.dataset.svc; gallery(panel); }));

  const input = $('[data-file]', panel), drop = $('[data-drop]', panel), prog = $('[data-progress]', panel);
  const upload = async (files) => {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    let n = 0, sort = photos.length ? Math.max(...photos.map((p) => p.sort || 0)) + 1 : 0;
    for (const file of list) {
      prog.textContent = `Uploading ${++n} of ${list.length}…`;
      try {
        const id = (crypto.randomUUID?.() || String(Date.now())).slice(0, 8);
        const base = `${service}/${Date.now()}-${id}`;
        const big = await resizeImage(file, MODE === 'live' ? 1600 : 900);
        const small = await resizeImage(file, 600);
        const thumb = await storage.upload(`${base}-600.${small.ext}`, small.blob);
        const src = MODE === 'live' ? await storage.upload(`${base}-1600.${big.ext}`, big.blob) : thumb; // demo: keep storage small
        await db.insert('gallery_photos', { service, src, thumb, path: base, alt: `${SERVICES[service]} by Funfolio Events`, w: big.w, h: big.h, sort: sort++, published: true });
      } catch (e) { toast(`${file.name}: ${e.message}`, 'error'); }
    }
    prog.textContent = '';
    toast(`${list.length} photo${list.length === 1 ? '' : 's'} added. Add a short description to each for search engines and screen readers.`);
    gallery(panel);
  };
  input.onchange = () => upload(input.files);
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); upload(e.dataTransfer.files); });

  $$('.photo', panel).forEach((li) => {
    const p = photos.find((x) => x.id === li.dataset.id);
    $('[data-alt]', li).onchange = (e) => act(null, () => db.update('gallery_photos', p.id, { alt: e.target.value.trim() }), 'Description saved.');
    $('[data-pub]', li).onchange = async (e) => { await act(null, () => db.update('gallery_photos', p.id, { published: e.target.checked }), e.target.checked ? 'Shown on the website.' : 'Hidden from the website.'); li.classList.toggle('is-hidden', !e.target.checked); };
    $$('[data-move]', li).forEach((b) => (b.onclick = async () => {
      const i = photos.indexOf(p), j = i + Number(b.dataset.move);
      const other = photos[j];
      await act(b, async () => { await db.update('gallery_photos', p.id, { sort: j }); await db.update('gallery_photos', other.id, { sort: i }); });
      // normalise sort values so future moves stay simple
      photos.forEach((x, k) => { x.sort = k; });
      gallery(panel);
    }));
    $('[data-del]', li).onclick = async (e) => {
      if (!(await confirmDialog('Delete this photo from the website?'))) return;
      await act(e.currentTarget, async () => { await db.remove('gallery_photos', p.id); await storage.remove(['webp', 'jpg'].flatMap((x) => [`${p.path}-600.${x}`, `${p.path}-1600.${x}`])); }, 'Photo deleted.');
      gallery(panel);
    };
  });
}

/* ---------------------------------------------------------------- simple lists */
async function listEditor(panel, { table, intro, fields, title, empty, render: row }) {
  const rows = await db.list(table, { order: 'sort.asc' });
  panel.innerHTML = `
    <p class="muted">${intro}</p>
    <form class="card stack add-row" data-add novalidate>
      <h3>${title}</h3>
      ${fields.map((f) => f.type === 'textarea'
        ? `<label class="field"><span>${f.label}</span><textarea name="${f.name}" rows="3" ${f.required ? 'required' : ''} maxlength="${f.max || 600}"></textarea></label>`
        : `<label class="field"><span>${f.label}</span><input name="${f.name}" type="${f.type || 'text'}" ${f.required ? 'required' : ''} ${f.min != null ? `min="${f.min}"` : ''} maxlength="${f.max || 200}" placeholder="${esc(f.placeholder || '')}"></label>`).join('')}
      <button class="btn btn--primary btn--sm" type="submit">${icon('plus')}<span>Add</span></button>
    </form>
    ${rows.length ? `<ul class="list-rows">${rows.map((r) => `<li data-id="${r.id}" class="${r.published === false ? 'is-hidden' : ''}">
      <div class="list-rows__main">${row(r)}</div>
      ${'published' in r ? `<label class="switch"><input type="checkbox" data-pub${r.published ? ' checked' : ''}><span>Shown</span></label>` : ''}
      <button class="icon-btn" type="button" data-del aria-label="Delete">${icon('trash')}</button></li>`).join('')}</ul>` : `<p class="empty-line">${empty}</p>`}`;

  const form = $('[data-add]', panel);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = {};
    for (const f of fields) {
      const val = form[f.name].value.trim();
      if (f.required && !val) { toast(`Fill in “${f.label}”.`, 'error'); form[f.name].focus(); return; }
      if (val === '') continue; // left blank: let the database default apply (e.g. testimonial event '', price unit 'per event')
      v[f.name] = f.type === 'number' ? Number(val) : val;
    }
    v.sort = rows.length;
    await act(form.querySelector('[type=submit]'), () => db.insert(table, v), 'Added.');
    listEditor(panel, arguments[1]);
  };
  $$('[data-id]', panel).forEach((li) => {
    $('[data-pub]', li)?.addEventListener('change', (e) => { act(null, () => db.update(table, li.dataset.id, { published: e.target.checked }), e.target.checked ? 'Shown on the website.' : 'Hidden.'); li.classList.toggle('is-hidden', !e.target.checked); });
    $('[data-del]', li).onclick = async (e) => {
      if (!(await confirmDialog('Delete this item?'))) return;
      await act(e.currentTarget, () => db.remove(table, li.dataset.id), 'Deleted.');
      listEditor(panel, arguments[1]);
    };
  });
}

const clients = (panel) => listEditor(panel, {
  table: 'clients', title: 'Add a client or event',
  intro: 'Names in the “Events and clients we’ve done” strip. The strip stays hidden until at least one is shown. Only add clients you have actually worked with.',
  fields: [{ name: 'name', label: 'Client or event name', required: true, placeholder: 'Company, venue or event' }, { name: 'logo', label: 'Logo URL (optional)', type: 'url', placeholder: 'https://…' }],
  empty: 'No clients yet.',
  render: (r) => `<b>${esc(r.name)}</b>${r.logo ? `<span class="sub">${esc(r.logo)}</span>` : ''}`,
});

const testimonials = (panel) => listEditor(panel, {
  table: 'testimonials', title: 'Add a testimonial',
  intro: 'The “What our guests say” section appears once at least one testimonial is shown. Only use real words from real customers, with their permission.',
  fields: [{ name: 'quote', label: 'What they said', type: 'textarea', required: true, max: 600 }, { name: 'name', label: 'Name (or company)', required: true }, { name: 'event', label: 'Event and city', placeholder: 'Wedding, Jaipur' }],
  empty: 'No testimonials yet.',
  render: (r) => `<q>${esc(r.quote)}</q><span class="sub">${esc(r.name)}${r.event ? ` · ${esc(r.event)}` : ''}</span>`,
});

const prices = (panel) => listEditor(panel, {
  table: 'price_list', title: 'Add a price',
  intro: 'Your internal rate card. It is never shown on the website; it appears as a reminder when you quote an enquiry.',
  fields: [
    { name: 'label', label: 'Item', required: true, placeholder: 'Caricature, 1 artist, 3 hours' },
    { name: 'service', label: 'Service key', required: true, placeholder: serviceChoices().map(([k]) => k).join(' / ') },
    { name: 'price', label: 'Price (₹)', type: 'number', min: 0, required: true },
    { name: 'unit', label: 'Per', placeholder: 'per event, per hour, per artist' },
    { name: 'note', label: 'Note', placeholder: 'Travel extra outside NCR' },
  ],
  empty: 'No prices yet.',
  render: (r) => `<b>${esc(r.label)}</b> <span>${fmtMoney(r.price)} ${esc(r.unit || '')}</span>${r.note ? `<span class="sub">${esc(r.note)}</span>` : ''}`,
});

/* ---------------------------------------------------------------- contact */
async function contact(panel) {
  const [socials, content] = await Promise.all([db.getSetting('public.socials'), read('content')]);
  const s = socials || {}, c = content.contact || {};
  panel.innerHTML = `
    <form class="card stack" data-contact novalidate>
      <p class="muted">Shown in the website footer. Leave a field empty to hide it.</p>
      <label class="field"><span>Instagram link</span><input name="instagram" type="url" placeholder="https://instagram.com/yourhandle" value="${esc(s.instagram)}"></label>
      <label class="field"><span>Facebook page link</span><input name="facebook" type="url" placeholder="https://facebook.com/yourpage" value="${esc(s.facebook)}"></label>
      <label class="field"><span>Email</span><input name="email" type="email" placeholder="hello@yourdomain.com" value="${esc(s.email)}"></label>
      <label class="field"><span>Google review link</span><input name="google_review" type="url" placeholder="https://g.page/r/…/review" value="${esc(s.google_review)}">
        <small class="muted">Shown on the thank-you screen after a client sends a review (to everyone, whatever rating they gave). Not in the footer. Find it in Google Business Profile → “Ask for reviews”.</small></label>
      <div><button class="btn btn--primary" type="submit">Save</button></div>
    </form>
    <form class="card stack" data-wa novalidate>
      <h3>WhatsApp and phone</h3>
      <label class="field"><span>WhatsApp and call number</span><input name="number" type="tel" value="${esc(displayNumber(c.number || WHATSAPP_NUMBER))}">
        <small class="muted">Used by every WhatsApp button, the call link and the booking form. A wrong number means enquiries reach someone else: test it after saving.</small></label>
      <label class="field"><span>First message from the “Chat on WhatsApp” buttons</span><textarea name="greeting" rows="2" maxlength="300">${esc(c.greeting || WHATSAPP_GREETING)}</textarea></label>
      <label class="field"><span>Booking message</span><textarea name="template" rows="15" maxlength="900">${esc(c.template || BOOKING_TEMPLATE)}</textarea>
        <small class="muted">The words in {curly brackets} are filled in from the form. A line whose answer is empty is left out.</small></label>
      <div><button class="btn btn--primary" type="submit">Save</button></div>
    </form>
    <form class="card stack" data-ga novalidate>
      <h3>Google Analytics</h3>
      <label class="field"><span>Measurement ID</span><input name="ga" placeholder="G-XXXXXXXXXX" maxlength="20" autocomplete="off" spellcheck="false" value="${esc(content.google?.ga ?? GA_MEASUREMENT_ID)}">
        <small class="muted">From analytics.google.com → Admin → Data streams → your website. Counts visits, filled-in booking forms, WhatsApp and call clicks. Leave empty to switch it off.</small></label>
      <div><button class="btn btn--primary" type="submit">Save</button></div>
    </form>`;
  const g = $('[data-ga]', panel);
  g.onsubmit = async (e) => {
    e.preventDefault();
    const ga = g.elements.ga.value.trim().toUpperCase();
    if (ga && !/^G-[A-Z0-9]{6,14}$/.test(ga)) { toast('The Measurement ID looks like G-ABC123XYZ9.', 'error'); g.elements.ga.focus(); return; }
    await act(g.querySelector('[type=submit]'), () => patch('content', (x) => { if (ga === GA_MEASUREMENT_ID) delete x.google; else x.google = { ga }; }), ga ? 'Saved. Google Analytics is on.' : 'Saved. Google Analytics is off.');
    contact(panel);
  };
  const w = $('[data-wa]', panel);
  w.onsubmit = async (e) => {
    e.preventDefault();
    const el = w.elements;
    let number = el.number.value.replace(/\D/g, '');
    if (number.length === 10) number = `91${number}`; // an Indian number typed without the country code
    if (!/^\d{11,15}$/.test(number) || (number.startsWith('91') && number.length !== 12)) { toast('Check the number: 10 digits, or with the country code.', 'error'); el.number.focus(); return; }
    const missing = ['name', 'services', 'date', 'timing', 'venue', 'state'].filter((k) => !el.template.value.includes(`{${k}}`));
    if (missing.length) { toast(`The booking message needs ${missing.map((k) => `{${k}}`).join(', ')}.`, 'error'); el.template.focus(); return; }
    const before = c.number || WHATSAPP_NUMBER;
    if (number !== before && !(await confirmDialog(`Change the number to ${displayNumber(number)}? All new enquiries go there.`, { ok: 'Change number', danger: false }))) return;
    const pick = (v, original) => (v.trim() && v.trim() !== original ? v.trim().replace(/\r\n?/g, '\n') : undefined); // undefined = keep the original
    await act(w.querySelector('[type=submit]'), () => patch('content', (x) => {
      x.contact = { number: number === WHATSAPP_NUMBER ? undefined : number, greeting: pick(el.greeting.value, WHATSAPP_GREETING), template: pick(el.template.value, BOOKING_TEMPLATE) };
    }), 'Saved. The website uses it the next time it loads.');
    contact(panel);
  };
  const f = $('[data-contact]', panel);
  f.onsubmit = async (e) => {
    e.preventDefault();
    for (const el of [f.instagram, f.facebook, f.email, f.google_review]) if (el.value && !el.checkValidity()) { toast(`Check the ${el.name} value.`, 'error'); el.focus(); return; }
    await act(f.querySelector('[type=submit]'), () => db.setSetting('public.socials', { instagram: f.instagram.value.trim(), facebook: f.facebook.value.trim(), email: f.email.value.trim(), google_review: f.google_review.value.trim() }), 'Contact links saved.');
  };
}
