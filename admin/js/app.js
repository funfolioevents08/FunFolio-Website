// app.js – sign-in gate, navigation and hash router for the admin console.
import { MODE, auth, db, ROLE_ACCESS, ROLE_LABEL, myRole } from './api.js';
import { $, esc, icon, closeDrawer, toast, setServices } from './ui.js';
import { watchUnread } from './chat.js';

const ROUTES = {
  dashboard: { label: 'Dashboard', icon: 'home', load: () => import('./views/dashboard.js') },
  leads: { label: 'Enquiries', icon: 'inbox', load: () => import('./views/leads.js') },
  calendar: { label: 'Calendar', icon: 'calendar', load: () => import('./views/calendar.js') },
  artists: { label: 'Artists', icon: 'brush', load: () => import('./views/artists.js') },
  chat: { label: 'Chat', icon: 'wa', load: () => import('./views/chat.js') },
  reviews: { label: 'Reviews', icon: 'star', load: () => import('./views/reviews.js') },
  money: { label: 'Money', icon: 'wallet', load: () => import('./views/money.js') },
  website: { label: 'Website', icon: 'image', load: () => import('./views/website.js') },
  settings: { label: 'Settings', icon: 'cog', load: () => import('./views/settings.js') },
};

/* ---------------------------------------------------------------- sign-in */
function showLogin() {
  $('#app').hidden = true;
  const login = $('#login');
  login.hidden = false;
  const form = $('#login-form');
  $('#login-mode').innerHTML = MODE === 'live'
    ? 'Sign in with your admin account.'
    : '<b>Demo mode</b>: sample data in this browser only. Connect Supabase to go live (SETUP-ADMIN.md).';
  if (MODE === 'demo') { $('#email-field').hidden = true; form.email.required = false; }
  const toggle = form.querySelector('[data-pw-toggle]');
  const setEye = () => { const show = form.password.type === 'text'; toggle.innerHTML = icon(show ? 'eyeoff' : 'eye'); toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); };
  setEye();
  toggle.onclick = () => { form.password.type = form.password.type === 'password' ? 'text' : 'password'; setEye(); };
  (MODE === 'demo' ? form.password : form.email).focus();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#login-err');
    err.textContent = '';
    if (MODE === 'live' && !form.email.value.trim()) { err.textContent = 'Enter your email.'; form.email.focus(); return; }
    if (!form.password.value) { err.textContent = 'Enter your password.'; form.password.focus(); return; }
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      await auth.signIn(form.email.value.trim(), form.password.value);
      form.reset();
      start();
    } catch (ex) {
      err.textContent = ex.message || 'Sign-in failed.';
      form.password.select();
    } finally { btn.disabled = false; btn.textContent = 'Sign in'; }
  };
}

/* ---------------------------------------------------------------- shell + router */
let booted = false;
async function start() {
  if (myRole() === 'artist') { location.replace('../artist/'); return; } // artists have their own portal
  $('#setpw').hidden = true;
  $('#login').hidden = true;
  $('#app').hidden = false;
  if (!booted) {
    booted = true;
    const allowed = ROLE_ACCESS[myRole()] || [];
    $('#nav').innerHTML = Object.entries(ROUTES).filter(([k]) => allowed.includes(k)).map(([k, r]) =>
      `<li><a href="#/${k}" data-route="${k}">${icon(r.icon)}<span>${esc(r.label)}</span></a></li>`).join('');
    if (MODE === 'live' && allowed.includes('chat')) {
      watchUnread((n) => { const s = document.querySelector('[data-route="chat"] span'); if (s) s.textContent = n ? `Chat (${n})` : 'Chat'; });
    }
    if (MODE === 'live' && allowed.includes('reviews')) { // "Reviews (n)": answered reviews nobody has checked yet
      db.list('reviews', { eq: { status: 'new' } }).then((r) => { const s = document.querySelector('[data-route="reviews"] span'); if (s && r.length) s.textContent = `Reviews (${r.length})`; }).catch(() => {});
    }
    $('#mode-badge').textContent = MODE === 'live' ? `${auth.session()?.email || 'Signed in'} · ${ROLE_LABEL[myRole()] || ''}` : 'Demo mode';
    $('#mode-badge').classList.toggle('is-demo', MODE === 'demo');
    const out = $('#sign-out');
    out.innerHTML = `${icon('out')}<span>Sign out</span>`;
    out.onclick = async () => { await auth.signOut(); location.hash = ''; location.reload(); };
    window.addEventListener('hashchange', route);
    // category names edited in Website → Categories; the built-in names are used if this fails
    await db.getSetting('public.services').then(setServices).catch(() => {});
  }
  route();
}

let current = null;
async function route() {
  closeDrawer();
  const [name = 'dashboard', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  const allowed = ROLE_ACCESS[myRole()] || [];
  const key = ROUTES[name] && allowed.includes(name) ? name : allowed[0] || 'settings';
  document.querySelectorAll('[data-route]').forEach((a) => {
    const on = a.dataset.route === key;
    a.classList.toggle('is-active', on);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  document.title = `${ROUTES[key].label} · Funfolio admin`;
  const main = $('#main');
  const token = (current = Symbol(key));
  main.setAttribute('aria-busy', 'true');
  try {
    const mod = await ROUTES[key].load();
    if (token !== current) return;
    main.innerHTML = '';
    await mod.render(main, { params: rest });
    if (token === current) main.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="empty"><h2>Something went wrong</h2><p>${esc(e.message || e)}</p><button class="btn btn--primary" type="button" onclick="location.reload()">Reload</button></div>`;
  } finally { main.removeAttribute('aria-busy'); }
}

/** Views call this after a change that other screens show (e.g. a status change on the dashboard). */
export const refresh = () => route();

// Errors already shown by act() are marked `shown`; anything else still gets a visible message.
window.addEventListener('unhandledrejection', (e) => { if (e.reason?.message && !e.reason.shown) toast(e.reason.message, 'error'); });

/* ---------------------------------------------------------------- invite / reset link */
// Supabase sends people here as /admin/#access_token=…&type=invite (or recovery). Let them choose a password first.
function showSetPassword(accessToken) {
  $('#app').hidden = true; $('#login').hidden = true;
  const card = $('#setpw'); card.hidden = false;
  const form = $('#setpw-form'), err = $('#setpw-err');
  form.pw.focus();
  form.onsubmit = async (e) => {
    e.preventDefault(); err.textContent = '';
    if (form.pw.value.length < 10) { err.textContent = 'Use at least 10 characters.'; form.pw.focus(); return; }
    if (form.pw.value !== form.pw2.value) { err.textContent = 'The two passwords do not match.'; form.pw2.focus(); return; }
    const btn = form.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await auth.setPasswordWithToken(accessToken, form.pw.value);
      history.replaceState(null, '', location.pathname);
      form.reset(); start();
    } catch (ex) { err.textContent = ex.message || 'Could not save the password.'; }
    finally { btn.disabled = false; btn.textContent = 'Save and continue'; }
  };
}

const linkParams = new URLSearchParams(location.hash.replace(/^#/, ''));
if (MODE === 'live' && linkParams.get('access_token') && ['invite', 'recovery'].includes(linkParams.get('type'))) {
  showSetPassword(linkParams.get('access_token'));
} else if (MODE === 'live' && linkParams.get('error_description')) {
  history.replaceState(null, '', location.pathname);
  showLogin();
  $('#login-err').textContent = 'That link has expired or was already used. Ask the owner to send a new invite.';
} else {
  auth.session() ? start() : showLogin();
}
