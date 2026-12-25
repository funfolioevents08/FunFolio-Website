// settings.js – account, team access (roles), Google Calendar status, exports, demo reset.
import { MODE, auth, db, team, clearDemo, myRole, ROLE_LABEL } from '../api.js';
import { $, $$, esc, icon, act, toast, confirmDialog, downloadCSV, fmtDate } from '../ui.js';

const ROLE_HELP = {
  owner: 'Everything, including money and who has access.',
  manager: 'Enquiries, calendar, artists, money and website. Cannot change team access.',
  editor: 'Website content only: texts, categories, FAQ, pages, photos, clients, testimonials and contact links.',
  artist: 'Opens only the artist portal: their own events, the fee they are owed and whether it was paid. No client money, no other artists.',
};
const STAFF_ROLES = ['owner', 'manager', 'editor'];

export async function render(main) {
  const role = myRole();
  const isOwner = role === 'owner';
  const members = await team.list().catch(() => []);
  const artists = isOwner ? await db.list('artists', { order: 'name.asc' }).catch(() => []) : [];
  const artistOf = (uid) => artists.find((a) => a.user_id === uid);
  const unlinked = artists.filter((a) => !a.user_id && a.active !== false);
  const me = auth.session();
  const isMe = (m) => (me?.user_id ? m.user_id === me.user_id : (m.email || '').toLowerCase() === (me?.email || '').toLowerCase()); // by id: emails can differ in case
  main.innerHTML = `
    <header class="page-head"><div><h1>Settings</h1><p class="muted">Signed in as ${esc(auth.session()?.email || '')} · ${esc(ROLE_LABEL[role] || role)}</p></div></header>

    <section class="panel">
      <header class="panel__head"><h2>Team and access</h2></header>
      <p class="muted">Give each person only what they need. The database enforces these roles, not just this screen.</p>
      <ul class="role-help">${Object.entries(ROLE_HELP).map(([k, v]) => `<li><b>${ROLE_LABEL[k]}</b> ${v}</li>`).join('')}</ul>
      <table class="table table--compact"><thead><tr><th scope="col">Person</th><th scope="col">Role</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead><tbody>
        ${members.map((m) => `<tr data-uid="${esc(m.user_id)}"><td data-label="Person">${esc(m.email || m.user_id)}<span class="sub">Added ${fmtDate(m.created_at)}</span></td>
          <td data-label="Role">${isOwner && m.role !== 'artist' && !isMe(m) ? `<label class="visually-hidden" for="r-${esc(m.user_id)}">Role for ${esc(m.email)}</label><select id="r-${esc(m.user_id)}" data-role>${STAFF_ROLES.map((k) => `<option value="${k}"${k === m.role ? ' selected' : ''}>${ROLE_LABEL[k]}</option>`).join('')}</select>` : esc(ROLE_LABEL[m.role] || m.role)}${m.role === 'artist' ? `<span class="sub">${artistOf(m.user_id) ? `Artist record: ${esc(artistOf(m.user_id).name)}` : 'Not linked to an artist record'}</span>` : ''}</td>
          <td>${isOwner && !isMe(m) ? `<button class="icon-btn" type="button" data-remove aria-label="Remove ${esc(m.email)}">${icon('trash')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table>
      ${isOwner && MODE === 'live' ? `<form class="grid4 add-member" data-add-member novalidate>
        <label class="field field--wide"><span>Email of the person</span><input name="email" type="email" required placeholder="artist@example.com" autocomplete="off"></label>
        <label class="field"><span>Role</span><select name="role">${Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}"${k === 'artist' ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <div class="field--wide" data-artist-fields>
          <label class="field"><span>Which artist is this?</span><select name="artist_id"><option value="">New artist (fill in below)</option>${unlinked.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}${a.city ? ` · ${esc(a.city)}` : ''}</option>`).join('')}</select></label>
          <div class="grid3" data-new-artist>
            <label class="field"><span>Name *</span><input name="artist_name" maxlength="120" autocomplete="off"></label>
            <label class="field"><span>Phone</span><input name="artist_phone" type="tel" autocomplete="off"></label>
            <label class="field"><span>City</span><input name="artist_city" autocomplete="off"></label>
          </div>
        </div>
        <details class="field--wide"><summary class="small">Set a password myself instead of sending an invite email</summary>
          <label class="field"><span>Password (min. 10 characters, you share it with them privately)</span><input name="password" type="text" autocomplete="off" minlength="10"></label>
        </details>
        <button class="btn btn--primary btn--sm" type="submit">${icon('plus')}<span>Give access</span></button>
      </form>
      <p class="small muted">Type the email and pick a role. They get an email with a link to choose their own password. Artists see only their own events and pay. Adding someone again who never set a password sends them a fresh link. (This uses the invite function in Supabase, see SETUP-ADMIN.md.)</p>` : ''}
    </section>

    ${MODE === 'live' ? `<section class="panel">
      <header class="panel__head"><h2>Your password</h2></header>
      <form class="grid4" data-pw novalidate>
        <label class="field field--wide"><span>New password (min. 10 characters)</span><input name="pw" type="password" autocomplete="new-password" minlength="10" required></label>
        <button class="btn btn--primary btn--sm" type="submit">Change password</button>
      </form>
    </section>` : ''}

    <section class="panel">
      <header class="panel__head"><h2>Google Calendar</h2></header>
      ${MODE === 'live'
        ? '<p>When an enquiry is marked <b>Confirmed</b>, it is added to the shared Google Calendar automatically, and updated or removed when it changes. If it is not set up yet, the console shows a message and you can still use “Add to Google Calendar” on each enquiry. Setup: SETUP-ADMIN.md, step 6.</p>'
        : '<p>Demo mode: use “Add to Google Calendar” on an enquiry. Automatic sync starts once Supabase and the calendar are set up (SETUP-ADMIN.md, step 6).</p>'}
    </section>

    ${role !== 'editor' ? `<section class="panel">
      <header class="panel__head"><h2>Backup</h2></header>
      <p class="muted">Supabase's free plan keeps no backup you can download. Take one about once a week and keep the file somewhere private (it holds customer phone numbers).</p>
      <div class="btn-row"><button class="btn btn--primary btn--sm" type="button" data-full-backup>${icon('download')}<span>Download full backup</span></button></div>
      <p class="small muted" data-last-backup></p>
      <p class="muted">Or one table as a spreadsheet (CSV opens in Excel or Google Sheets):</p>
      <div class="btn-row">${['leads', 'payments', 'expenses', 'artists', 'assignments'].map((t) => `<button class="btn btn--ghost btn--sm" type="button" data-dump="${t}">${icon('download')}<span>${t[0].toUpperCase() + t.slice(1)}</span></button>`).join('')}</div>
    </section>` : ''}

    ${MODE === 'demo' ? `<section class="panel">
      <header class="panel__head"><h2>Demo data</h2></header>
      <p class="muted">Everything here is sample data stored only in this browser.</p>
      <div class="btn-row"><button class="btn btn--ghost btn--sm" type="button" data-reset>Reset demo data</button></div>
    </section>` : ''}`;

  $$('[data-uid]', main).forEach((tr) => {
    $('[data-role]', tr)?.addEventListener('change', async (e) => {
      const sel = e.target, prev = members.find((m) => m.user_id === tr.dataset.uid)?.role;
      try {
        const rows = await act(null, () => team.setRole(tr.dataset.uid, sel.value), 'Role updated.');
        if (Array.isArray(rows) && !rows.length) throw new Error('not saved');
        const m = members.find((x) => x.user_id === tr.dataset.uid); if (m) m.role = sel.value;
      } catch { sel.value = prev; } // put the dropdown back so it shows what is really saved
    });
    $('[data-remove]', tr)?.addEventListener('click', async (e) => {
      if (!(await confirmDialog('Remove this person’s access? Their login stays, but they can no longer open the console.', { ok: 'Remove access' }))) return;
      await act(e.currentTarget, () => team.remove(tr.dataset.uid), 'Access removed.');
      render(main);
    });
  });
  const add = $('[data-add-member]', main);
  if (add) add.onsubmit = async (e) => {
    e.preventDefault();
    if (!add.email.checkValidity()) { toast('Enter a valid email.', 'error'); add.email.focus(); return; }
    const payload = { email: add.email.value.trim(), role: add.role.value };
    if (add.password.value) payload.password = add.password.value;
    if (payload.role === 'artist') {
      if (add.artist_id.value) payload.artist_id = add.artist_id.value;
      else if (!add.artist_name.value.trim()) { toast('Enter the artist’s name, or pick an existing artist.', 'error'); add.artist_name.focus(); return; }
      else payload.artist = { name: add.artist_name.value.trim(), phone: add.artist_phone.value.trim(), city: add.artist_city.value.trim() };
    }
    let res;
    try { res = await act(add.querySelector('[type=submit]'), () => team.invite(payload)); } catch { return; }
    toast(res.message, 'info');
    render(main);
  };
  // the artist fields only matter for the Artist role; the "new artist" boxes only when no existing artist is picked
  const syncAdd = () => {
    if (!add) return;
    $('[data-artist-fields]', add).hidden = add.role.value !== 'artist';
    $('[data-new-artist]', add).hidden = Boolean(add.artist_id.value);
  };
  if (add) { add.role.onchange = syncAdd; add.artist_id.onchange = syncAdd; syncAdd(); }
  const pw = $('[data-pw]', main);
  if (pw) pw.onsubmit = async (e) => {
    e.preventDefault();
    if (pw.pw.value.length < 10) { toast('Use at least 10 characters.', 'error'); pw.pw.focus(); return; }
    await act(pw.querySelector('[type=submit]'), () => auth.changePassword(pw.pw.value), 'Password changed.');
    pw.reset();
  };
  // full backup: every table in one JSON file. Website photo files stay in Supabase Storage; their links are included.
  const BACKUP_TABLES = ['leads', 'payments', 'expenses', 'artists', 'assignments', 'reviews', 'review_artist_ratings', 'testimonials', 'clients', 'gallery_photos', 'price_list', 'settings'];
  const lastEl = $('[data-last-backup]', main);
  if (lastEl) db.getSetting('backup.last').then((v) => { lastEl.textContent = v?.at ? `Last full backup: ${fmtDate(v.at)}.` : 'No full backup taken yet.'; }).catch(() => {});
  $('[data-full-backup]', main)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    try {
      const tables = {}, skipped = [];
      for (const t of BACKUP_TABLES) { try { tables[t] = await db.list(t); } catch { skipped.push(t); } }
      try { tables.admins = await team.list(); } catch { skipped.push('admins'); }
      const file = { app: 'funfolio-admin', version: 1, created_at: new Date().toISOString(), tables };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }));
      a.download = `funfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      await db.setSetting('backup.last', { at: file.created_at }).catch(() => {});
      if (lastEl) lastEl.textContent = `Last full backup: ${fmtDate(file.created_at)}.`;
      const rows = Object.values(tables).reduce((n, r) => n + r.length, 0);
      toast(skipped.length ? `Backup saved (${rows} rows). Your role could not read: ${skipped.join(', ')}.` : `Backup saved: ${rows} rows.`);
    } catch (ex) { toast(ex.message || 'Could not make the backup.', 'error'); }
    finally { btn.disabled = false; }
  });
  $$('[data-dump]', main).forEach((b) => (b.onclick = async () => downloadCSV(`funfolio-${b.dataset.dump}`, await db.list(b.dataset.dump))));
  $('[data-reset]', main)?.addEventListener('click', async () => {
    if (!(await confirmDialog('Reset all demo data to the original sample?', { ok: 'Reset' }))) return;
    clearDemo(); location.hash = '#/dashboard'; location.reload();
  });
}
