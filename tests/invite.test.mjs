// invite.test.mjs – the invite-user edge function, run in Node against an in-memory fake of Supabase.
// The function is Deno code, so the test copies it with the two Deno-only lines swapped out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const src = fs.readFileSync(new URL('../supabase/functions/invite-user/index.ts', import.meta.url), 'utf8')
  .replace("Deno.env.get('SUPABASE_URL')!", "'http://sb'")
  .replace("Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!", "'SVC'")
  .replace('Deno.serve(async', '(globalThis as any).__invite = (async');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ff-invite-')), 'invite.mts');
fs.writeFileSync(tmp, src);

const st = {
  users: [{ id: 'own', email: 'owner@x.com', last_sign_in_at: '2026-01-01' }, { id: 'mg', email: 'mgr@x.com', last_sign_in_at: '2026-01-01' }],
  admins: [{ user_id: 'own', role: 'owner' }, { user_id: 'mg', role: 'manager' }],
  artists: [{ id: 'A1', user_id: null, name: 'One' }, { id: 'A2', user_id: 'uX', name: 'Two' }],
  sent: [],
};
const tokens = { owner: 'own', mgr: 'mg' };
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const j = (b, s = 200) => ({ ok: s < 300, status: s, text: async () => JSON.stringify(b), json: async () => b });
  const body = init.body ? JSON.parse(init.body) : null, m = init.method || 'GET';
  if (url.endsWith('/auth/v1/user')) { const t = (init.headers.Authorization || '').replace('Bearer ', ''); return tokens[t] ? j({ id: tokens[t] }) : j({}, 401); }
  if (url.includes('/auth/v1/admin/users?')) return j({ users: st.users });
  if (url.includes('/auth/v1/admin/users') && m === 'POST') { const u = { id: `u${st.users.length}`, email: body.email }; st.users.push(u); return j(u); }
  if (url.includes('/auth/v1/recover')) { st.sent.push(`again:${body.email}`); return j({}); }
  if (url.includes('/auth/v1/invite')) { const u = { id: `u${st.users.length}`, email: body.email }; st.users.push(u); st.sent.push(body.email); return j(u); }
  const q = new URL(url), p = q.pathname.replace('/rest/v1/', ''), eq = (k) => (q.searchParams.get(k) || '').replace('eq.', '');
  if (p === 'admins' && m === 'GET') return j(st.admins.filter((a) => (!eq('user_id') || a.user_id === eq('user_id')) && (!eq('role') || a.role === eq('role'))));
  if (p === 'admins' && m === 'POST') { st.admins = st.admins.filter((a) => a.user_id !== body.user_id); st.admins.push(body); return { ok: true, status: 201, text: async () => '' }; }
  if (p === 'artists' && m === 'GET') return j(st.artists.filter((a) => (!eq('id') || a.id === eq('id')) && (!eq('user_id') || a.user_id === eq('user_id'))));
  if (p === 'artists' && m === 'PATCH') { Object.assign(st.artists.find((a) => a.id === eq('id')), body); return j([body]); }
  if (p === 'artists' && m === 'POST') { st.artists.push({ id: `N${st.artists.length}`, ...body }); return j([body]); }
  return j({}, 404);
};
await import(`file://${tmp.replace(/\\/g, '/')}`);
const call = async (tok, body) => {
  const r = await globalThis.__invite(new Request('http://f', { method: 'POST', headers: tok ? { Authorization: `Bearer ${tok}` } : {}, body: JSON.stringify(body) }));
  return [r.status, await r.json()];
};

test('only an owner can add people', async () => {
  assert.equal((await call(null, { email: 'a@x.com', role: 'editor' }))[0], 403);
  assert.equal((await call('mgr', { email: 'a@x.com', role: 'editor' }))[0], 403);
});

test('bad input is refused', async () => {
  assert.equal((await call('owner', { email: 'nope', role: 'editor' }))[0], 400);
  assert.equal((await call('owner', { email: `${'a'.repeat(300)}@x.com`, role: 'editor' }))[0], 400);
  assert.equal((await call('owner', { email: 'a@x.com', role: 'god' }))[0], 400);
  assert.equal((await call('owner', { email: 'a@x.com', role: 'editor', password: 'short' }))[0], 400);
});

test('new artist: invite email, artist record, role', async () => {
  const [s, d] = await call('owner', { email: 'New@X.com', role: 'artist', artist: { name: 'Neo' } });
  assert.equal(s, 200); assert.equal(d.status, 'invited');
  assert.deepEqual(st.sent, ['new@x.com']);
  assert.equal(st.artists.filter((a) => a.name === 'Neo').length, 1);
  assert.equal(st.admins.at(-1).role, 'artist');
});

test('adding someone who never signed in sends a fresh link, no duplicate artist', async () => {
  const [s, d] = await call('owner', { email: 'new@x.com', role: 'artist', artist: { name: 'Neo' } });
  assert.equal(s, 200); assert.equal(d.status, 'resent');
  assert.equal(st.artists.filter((a) => a.name === 'Neo').length, 1);
});

test('refusals leave no half-made login behind', async () => {
  const [s] = await call('owner', { email: 'fresh@x.com', role: 'artist', artist_id: 'A2' });
  assert.equal(s, 409);
  assert.ok(!st.users.some((u) => u.email === 'fresh@x.com'));
  assert.ok(!st.sent.includes('fresh@x.com'));
});

test('a login already linked to one artist cannot take another', async () => {
  const [s, d] = await call('owner', { email: 'new@x.com', role: 'artist', artist_id: 'A1' });
  assert.equal(s, 409); assert.match(d.error, /already linked/);
});

test('the owner cannot demote themselves', async () => {
  assert.equal((await call('owner', { email: 'owner@x.com', role: 'manager' }))[0], 409);
});
