// api.js – one small interface over two backends:
//   live → Supabase (Auth + PostgREST + Storage + Edge Function) via plain fetch, no SDK
//   demo → localStorage sample data (no setup needed; never use for real customer data)
//
//   auth.signIn(email, pw) · auth.signOut() · auth.session() · auth.changePassword(pw)
//   db.list(table, { order, eq }) · db.insert(table, row) · db.update(table, id, patch) · db.remove(table, id)
//   db.getSetting(key) · db.setSetting(key, value)
//   storage.upload(path, blob) → public URL · storage.remove(paths)
//   calendar.sync(lead) → { ok, message, link? }

import { SUPABASE_URL, SUPABASE_ANON_KEY, DEMO_PASSWORD } from './config.js';
import { demoSeed } from './demo-seed.js';

export const MODE = SUPABASE_URL && SUPABASE_ANON_KEY ? 'live' : 'demo';
const SESSION_KEY = 'ff-admin-session';

/* =============================================================== live */
let session = null;
try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { session = null; }
const saveSession = (s) => { session = s; s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); };

async function authFetch(path, body) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error_description || data.msg || data.message || 'Sign-in failed.');
  return data;
}
const toSession = (d) => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + (d.expires_in - 60) * 1000, email: d.user?.email, user_id: d.user?.id, role: session?.role });

async function token() {
  if (!session) throw new Error('Signed out.');
  if (Date.now() > session.expires_at) {
    try { saveSession(toSession(await authFetch('token?grant_type=refresh_token', { refresh_token: session.refresh_token }))); }
    catch (e) { saveSession(null); location.reload(); throw e; }
  }
  return session.access_token;
}

async function rest(path, init = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  });
  if (r.status === 401) { saveSession(null); location.reload(); }
  if (!r.ok) { const t = await r.text(); throw new Error(friendlyDbError(r.status, t)); }
  return r.status === 204 ? null : r.json();
}
function friendlyDbError(status, text) {
  if (status === 401 || /JWT expired/i.test(text)) return 'Your sign-in has expired. Reload the page and sign in again.';
  if (/row-level security|permission denied/i.test(text)) return 'Your role cannot change this. Ask the owner.';
  if (status === 403) return 'This account is not an admin yet. Add it to the admins table (see SETUP-ADMIN.md).';
  try { return JSON.parse(text).message || text; } catch { return text || `Request failed (${status}).`; }
}
const PAGE = 1000; // Supabase's default "max rows" per request
const NO_ID = new Set(['settings', 'admins', 'review_artist_ratings', 'artist_reliability', 'my_jobs', 'my_profile']); // tables/views without an id column
const qs = ({ order, eq } = {}) => {
  const p = ['select=*'];
  if (order) p.push(`order=${order}`);
  Object.entries(eq || {}).forEach(([k, v]) => p.push(`${k}=eq.${encodeURIComponent(v)}`));
  return p.join('&');
};

const live = {
  auth: {
    async signIn(email, password) {
      const d = await authFetch('token?grant_type=password', { email, password });
      saveSession(toSession(d));
      // Prove team membership now (and learn the role), so a non-member gets a clear message at the door.
      const rows = await rest(`admins?select=role&user_id=eq.${session.user_id}`);
      if (!rows.length) { saveSession(null); throw new Error('Signed in, but this account is not on the team. An owner must add it (SETUP-ADMIN.md, step 4).'); }
      saveSession({ ...session, role: rows[0].role });
    },
    /** Invite / password-reset links land here with a one-time token: set the password, then sign in normally. */
    async setPasswordWithToken(accessToken, password) {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: 'PUT', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 || r.status === 403) throw new Error('This link has expired or was already used. Ask the owner to send a new invite.');
      if (!r.ok) throw new Error(d.msg || d.message || 'Could not save the password. Try again.');
      await live.auth.signIn(d.email, password);
    },
    async signOut() {
      try { await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token}` } }); } catch { /* ignore */ }
      saveSession(null);
    },
    session: () => session,
    async changePassword(password) {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: 'PUT', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).msg || 'Could not change the password.');
    },
  },
  db: {
    /** Every row, fetched in pages: Supabase returns at most 1000 rows per request, so one plain
     *  request would silently drop the rest once a table grows past that. */
    async list(t, o = {}) {
      const out = [];
      // offset paging needs a unique order, or rows can repeat or go missing between pages
      const order = NO_ID.has(t) ? o.order : [o.order, 'id.asc'].filter(Boolean).join(',');
      for (let from = 0; ; from += PAGE) {
        const rows = await rest(`${t}?${qs({ ...o, order })}&limit=${PAGE}&offset=${from}`);
        out.push(...rows);
        if (rows.length < PAGE) return out;
      }
    },
    insert: async (t, row) => (await rest(t, { method: 'POST', body: JSON.stringify(row) }))[0],
    update: async (t, id, patch) => (await rest(`${t}?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify(patch) }))[0],
    remove: (t, id) => rest(`${t}?id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }),
    rpc: (fn, args = {}) => rest(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }),
    async getSetting(key) { const r = await rest(`settings?select=value&key=eq.${encodeURIComponent(key)}`); return r[0]?.value ?? null; },
    setSetting: (key, value) => rest('settings', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, value }) }),
  },
  team: {
    list: () => rest('admins?select=user_id,email,role,created_at&order=created_at.asc'),
    add: (email, role) => rest('rpc/add_team_member', { method: 'POST', body: JSON.stringify({ member_email: email, member_role: role }) }),
    setRole: (user_id, role) => rest(`admins?user_id=eq.${user_id}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    remove: (user_id) => rest(`admins?user_id=eq.${user_id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }),
    /** Owner only. Creates the login (invite email or typed password), the role, and the artist link. Runs on the server. */
    async invite(payload) {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/clever-handler`, {
        method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, redirect_to: `${location.origin}/admin/` }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 404) throw new Error('The invite function is not deployed yet (Supabase → Edge Functions → clever-handler).');
      if (!r.ok || !d.ok) throw new Error(d.error || d.message || 'Could not add this person.');
      return d;
    },
  },
  storage: {
    async upload(path, blob) {
      const r = await fetch(`${SUPABASE_URL}/storage/v1/object/gallery/${path}`, {
        method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': blob.type, 'x-upsert': 'true' }, body: blob,
      });
      if (!r.ok) throw new Error(`Upload failed: ${await r.text()}`);
      return `${SUPABASE_URL}/storage/v1/object/public/gallery/${path}`;
    },
    async remove(paths) {
      await fetch(`${SUPABASE_URL}/storage/v1/object/gallery`, {
        method: 'DELETE', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: paths }),
      });
    },
  },
  calendar: {
    async sync(lead, { deleted = false } = {}) {
      // Calendar sync is optional. When the calendar-sync function is not deployed, Supabase answers 404
      // without CORS headers and the browser reports "Failed to fetch". Treat that (and missing secrets)
      // as "not set up": `quiet` tells the screen to say nothing, since the status itself was saved.
      let r;
      try {
        r = await fetch(`${SUPABASE_URL}/functions/v1/calendar-sync`, {
          method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(deleted ? { lead_id: null, event_id: lead.calendar_event_id } : { lead_id: lead.id }),
        });
      } catch { return { ok: false, quiet: true, message: 'Google Calendar sync is not set up (SETUP-ADMIN.md, step 6).' }; }
      const d = await r.json().catch(() => ({}));
      if (r.status === 404 || /not configured|missing secret/i.test(d.error || '')) return { ok: false, quiet: true, message: 'Google Calendar sync is not set up (SETUP-ADMIN.md, step 6).' };
      if (!r.ok || !d.ok) return { ok: false, message: d.error || 'Google Calendar sync failed.' };
      return { ok: true, message: d.action === 'synced' ? 'Added to Google Calendar.' : 'Removed from Google Calendar.', link: d.link };
    },
  },
};

/* =============================================================== demo */
const DEMO_KEY = 'ff-admin-demo';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
function demoData() {
  let d;
  try { d = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'); } catch { d = null; }
  if (!d) { d = demoSeed(uid); localStorage.setItem(DEMO_KEY, JSON.stringify(d)); }
  return d;
}
const demoSave = (d) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); } catch { throw new Error('Demo storage is full. Clear demo data in Settings.'); } };
const sortBy = (rows, order) => {
  if (!order) return rows;
  const [col, dir] = order.split('.');
  return [...rows].sort((a, b) => ((a[col] ?? '') > (b[col] ?? '') ? 1 : (a[col] ?? '') < (b[col] ?? '') ? -1 : 0) * (dir === 'desc' ? -1 : 1));
};
const tick = () => new Promise((r) => setTimeout(r, 120)); // feel like a network call
const DEMO_SESSION = 'ff-admin-demo-session';

const demo = {
  auth: {
    async signIn(_email, password) {
      await tick();
      if (password !== DEMO_PASSWORD) throw new Error('Wrong password.');
      sessionStorage.setItem(DEMO_SESSION, '1');
    },
    async signOut() { sessionStorage.removeItem(DEMO_SESSION); },
    session: () => (sessionStorage.getItem(DEMO_SESSION) ? { email: 'demo@funfolio', role: 'owner' } : null),
    async changePassword() { throw new Error('In demo mode the password lives in admin/js/config.js.'); },
    async setPasswordWithToken() { throw new Error('Not available in demo mode.'); },
  },
  db: {
    async list(t, { order, eq } = {}) { await tick(); let rows = demoData()[t] || []; Object.entries(eq || {}).forEach(([k, v]) => { rows = rows.filter((r) => String(r[k]) === String(v)); }); return sortBy(rows, order); },
    async insert(t, row) { await tick(); const d = demoData(); const r = { id: uid(), created_at: new Date().toISOString(), ...row }; (d[t] ||= []).push(r); demoSave(d); return r; },
    async update(t, id, patch) { await tick(); const d = demoData(); const r = (d[t] || []).find((x) => x.id === id); Object.assign(r, patch, t === 'leads' ? { updated_at: new Date().toISOString() } : {}); demoSave(d); return r; },
    async remove(t, id) {
      await tick(); const d = demoData(); d[t] = (d[t] || []).filter((x) => x.id !== id);
      if (t === 'leads') { d.payments = d.payments.filter((p) => p.lead_id !== id); d.assignments = (d.assignments || []).filter((j) => j.lead_id !== id); d.expenses.forEach((e) => { if (e.lead_id === id) e.lead_id = null; }); }
      demoSave(d);
    },
    async rpc() { throw new Error('Not available in demo mode.'); },
    async getSetting(key) { return demoData().settings?.[key] ?? null; },
    async setSetting(key, value) { const d = demoData(); (d.settings ||= {})[key] = value; demoSave(d); },
  },
  storage: {
    // Demo keeps photos as data URLs in localStorage (small thumbnails only, so it does not fill up).
    async upload(_path, blob) { return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); }); },
    async remove() {},
  },
  team: {
    async list() { return [{ user_id: 'demo', email: 'demo@funfolio', role: 'owner', created_at: new Date().toISOString() }]; },
    async add() { throw new Error('Team access needs live mode (Supabase). In demo mode there is one owner.'); },
    async invite() { throw new Error('Team access needs live mode (Supabase). In demo mode there is one owner.'); },
    async setRole() { throw new Error('Team access needs live mode.'); },
    async remove() { throw new Error('Team access needs live mode.'); },
  },
  calendar: { async sync() { return { ok: false, message: 'Demo mode: use “Add to Google Calendar” instead. Automatic sync works once Supabase is set up.' }; } },
};

export const clearDemo = () => { localStorage.removeItem(DEMO_KEY); };
export const { auth, db, storage, calendar, team } = MODE === 'live' ? live : demo;

/** What each role may open. Mirrors the database rules in supabase/schema.sql (the real gate). */
export const ROLE_ACCESS = {
  owner: ['dashboard', 'leads', 'calendar', 'artists', 'chat', 'reviews', 'money', 'website', 'settings'],
  manager: ['dashboard', 'leads', 'calendar', 'artists', 'chat', 'reviews', 'money', 'website', 'settings'],
  editor: ['website', 'settings'],
  artist: [], // artists use their own portal at /artist/
};
export const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', editor: 'Website editor', artist: 'Artist' };
export const myRole = () => auth.session()?.role || 'owner';
