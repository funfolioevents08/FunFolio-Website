// settings.js – account, team access (roles), Google Calendar status, exports, demo reset.
import { MODE, auth, db, team, clearDemo, myRole, ROLE_LABEL } from '../api.js';
import { $, $$, esc, icon, act, toast, confirmDialog, downloadCSV, fmtDate } from '../ui.js';

const ROLE_HELP = {
  owner: 'Everything, including money and who has access.',
  manager: 'Enquiries, calendar, artists, money and website. Cannot change team access.',
  editor: 'Website content only: photos, clients, testimonials and contact links.',
};

export async function render(main) {
  const role = myRole();
  const isOwner = role === 'owner';
  const members = await team.list().catch(() => []);
  main.innerHTML = `
    <header class="page-head"><div><h1>Settings</h1><p class="muted">Signed in as ${esc(auth.session()?.email || '')} · ${esc(ROLE_LABEL[role] || role)}</p></div></header>

    <section class="panel">
      <header class="panel__head"><h2>Team and access</h2></header>
      <p class="muted">Give each person only what they need. The database enforces these roles, not just this screen.</p>
      <ul class="role-help">${Object.entries(ROLE_HELP).map(([k, v]) => `<li><b>${ROLE_LABEL[k]}</b> ${v}</li>`).join('')}</ul>
      <table class="table table--compact"><thead><tr><th scope="col">Person</th><th scope="col">Role</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead><tbody>
        ${members.map((m) => `<tr data-uid="${esc(m.user_id)}"><td>${esc(m.email || m.user_id)}<span class="sub">Added ${fmtDate(m.created_at)}</span></td>
          <td>${isOwner && m.email !== auth.session()?.email ? `<label class="visually-hidden" for="r-${esc(m.user_id)}">Role for ${esc(m.email)}</label><select id="r-${esc(m.user_id)}" data-role>${Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}"${k === m.role ? ' selected' : ''}>${v}</option>`).join('')}</select>` : esc(ROLE_LABEL[m.role] || m.role)}</td>
          <td>${isOwner && m.email !== auth.session()?.email ? `<button class="icon-btn" type="button" data-remove aria-label="Remove ${esc(m.email)}">${icon('trash')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table>
      ${isOwner ? `<form class="grid4 add-member" data-add-member novalidate>
        <label class="field field--wide"><span>Email of the person</span><input name="email" type="email" required placeholder="artist@example.com"></label>
        <label class="field"><span>Role</span><select name="role">${Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}"${k === 'editor' ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <button class="btn btn--primary btn--sm" type="submit">${icon('plus')}<span>Give access</span></button>
      </form>
      <p class="small muted">First create their login in Supabase → Authentication → Users → Add user (they set or receive a password), then add their email here.</p>` : ''}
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
      <p class="muted">Download everything as spreadsheets (CSV opens in Excel or Google Sheets).</p>
      <div class="btn-row">${['leads', 'payments', 'expenses', 'artists', 'assignments'].map((t) => `<button class="btn btn--ghost btn--sm" type="button" data-dump="${t}">${icon('download')}<span>${t[0].toUpperCase() + t.slice(1)}</span></button>`).join('')}</div>
    </section>` : ''}

    ${MODE === 'demo' ? `<section class="panel">
      <header class="panel__head"><h2>Demo data</h2></header>
      <p class="muted">Everything here is sample data stored only in this browser.</p>
      <div class="btn-row"><button class="btn btn--ghost btn--sm" type="button" data-reset>Reset demo data</button></div>
    </section>` : ''}`;

  $$('[data-uid]', main).forEach((tr) => {
    $('[data-role]', tr)?.addEventListener('change', (e) => act(null, () => team.setRole(tr.dataset.uid, e.target.value), 'Role updated.'));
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
    await act(add.querySelector('[type=submit]'), () => team.add(add.email.value.trim(), add.role.value), 'Access given.');
    render(main);
  };
  const pw = $('[data-pw]', main);
  if (pw) pw.onsubmit = async (e) => {
    e.preventDefault();
    if (pw.pw.value.length < 10) { toast('Use at least 10 characters.', 'error'); pw.pw.focus(); return; }
    await act(pw.querySelector('[type=submit]'), () => auth.changePassword(pw.pw.value), 'Password changed.');
    pw.reset();
  };
  $$('[data-dump]', main).forEach((b) => (b.onclick = async () => downloadCSV(`funfolio-${b.dataset.dump}`, await db.list(b.dataset.dump))));
  $('[data-reset]', main)?.addEventListener('click', async () => {
    if (!(await confirmDialog('Reset all demo data to the original sample?', { ok: 'Reset' }))) return;
    clearDemo(); location.hash = '#/dashboard'; location.reload();
  });
}
