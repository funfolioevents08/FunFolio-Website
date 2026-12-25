// database.test.mjs – the access rules in supabase/*.sql: who can read and change what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, refused, U, A1, A2, L } from './helpers.mjs';

const { db, run, as, reload } = await freshDb();
const q = async (s) => (await db.query(s)).rows;

test('SQL files can be run twice', async () => {
  for (const f of ['schema.sql', 'artist-portal.sql', 'chat.sql', 'reviews.sql', 'audit-fixes.sql', 'site-content.sql']) {
    await reload(f).catch((e) => assert.fail(`${f}: ${e.message}`));
  }
});

test('anon cannot read private tables', async () => {
  for (const t of ['leads', 'payments', 'expenses', 'artists', 'assignments', 'reviews', 'review_artist_ratings', 'admins']) {
    const r = await as('anon', '', `select * from ${t}`);
    assert.ok(refused(r) || r.length === 0, `anon read ${t}`);
  }
});

test('artists: read-only portal views, only their own jobs', async () => {
  assert.ok(refused(await as('authenticated', U.a1, `update my_profile set name='HACK'`)));
  assert.ok(refused(await as('authenticated', U.a1, `delete from my_profile`)));
  assert.ok(refused(await as('authenticated', U.a1, `update my_jobs set fee=1`)));
  assert.deepEqual(await as('authenticated', U.a1, 'select name from my_profile'), [{ name: 'Ravi Kumar' }]);
  assert.equal((await as('authenticated', U.a1, 'select fee from my_jobs')).length, 1);
  const leads = await as('authenticated', U.a1, 'select * from leads');
  assert.ok(refused(leads) || leads.length === 0, 'artist reads leads');
});

test('a lost job stays visible to the artist once it is marked paid', async () => {
  await run(`update leads set status='lost' where id='${L(1)}'`);
  assert.equal((await as('authenticated', U.a1, 'select fee from my_jobs')).length, 0);
  await run(`update assignments set paid=true, paid_marked_at=now() where artist_id='${A1}'`);
  assert.equal((await as('authenticated', U.a1, 'select fee from my_jobs')).length, 1);
  await run(`update leads set status='won' where id='${L(1)}'; update assignments set paid=false, paid_marked_at=null`);
});

test('chat: server sets the time, long bodies refused', async () => {
  assert.ok(!refused(await as('authenticated', U.a1, `insert into chat_messages (sender_id,recipient_id,body) values ('${U.a1}','${U.owner}','hi') returning id`)));
  assert.ok(refused(await as('authenticated', U.a1, `insert into chat_messages (sender_id,recipient_id,body,created_at) values ('${U.a1}','${U.owner}','x', now()+interval '9 days')`)));
  assert.ok(refused(await as('authenticated', U.a1, `insert into chat_messages (sender_id,recipient_id,body) values ('${U.a1}','${U.owner}', repeat(' ',2000)||'x')`)));
});

test('website enquiries: checked, cleaned and rate limited', async () => {
  const ip = `select set_config('request.headers','{"x-forwarded-for":"9.9.9.9"}',false);`;
  const send = (name, svc, created = '') => as('anon', '',
    `insert into leads (source,status,name,services${created ? ',created_at' : ''}) values ('website','new','${name}','${svc}'${created ? `,'${created}'` : ''})`, ip);
  assert.ok(refused(await send('   ', '{caricature}')), 'blank name');
  assert.ok(!refused(await send(' Asha ', '{caricature,constructor,caricature,xx}', '2001-01-01')));
  const [asha] = await q(`select name, services, created_at::date = current_date as today from leads where name='Asha'`);
  assert.deepEqual(asha, { name: 'Asha', services: ['caricature'], today: true });
  for (let i = 0; i < 4; i++) assert.ok(!refused(await send(`Guest${i}`, '{}')), `enquiry ${i + 2}`);
  assert.match(String(await send('Six', '{}')), /Too many enquiries/);
  assert.ok(refused(await as('anon', '', 'select * from private.lead_throttle')));
  assert.ok(!refused(await as('authenticated', U.owner, `insert into leads (source,status,name) values ('manual','new','By hand') returning name`)), 'staff not limited');
});

test('there is always at least one owner', async () => {
  assert.ok(refused(await as('authenticated', U.owner, `delete from admins where user_id='${U.owner}'`)));
  assert.ok(refused(await as('authenticated', U.owner, `update admins set role='manager' where user_id='${U.owner}'`)));
  await run(`insert into admins (user_id,email,role) values ('${U.o2}','o2','owner')`);
  assert.deepEqual(await as('authenticated', U.owner, `update admins set role='manager' where user_id='${U.o2}' returning role`), [{ role: 'manager' }]);
});

test('photo bucket has size and type limits', async () => {
  const [b] = await q(`select file_size_limit, allowed_mime_types from storage.buckets where id='gallery'`);
  assert.equal(Number(b.file_size_limit), 5242880);
  assert.deepEqual(b.allowed_mime_types, ['image/webp', 'image/jpeg', 'image/png']);
});

test('reviews: link, one-time answer, approval', async () => {
  assert.ok(refused(await as('authenticated', U.ed, `select review_link('${L(1)}')`)), 'editor');
  assert.ok(refused(await as('authenticated', U.a1, `select review_link('${L(1)}')`)), 'artist');
  assert.ok(refused(await as('anon', '', `select review_link('${L(1)}')`)), 'anon');
  assert.ok(refused(await as('authenticated', U.owner, `select review_link('${L(2)}')`)), 'future event');
  assert.ok(refused(await as('authenticated', U.owner, `select review_link('${L(3)}')`)), 'lost event');
  const [{ t }] = await as('authenticated', U.owner, `select review_link('${L(1)}') t`);
  assert.match(t, /^[0-9a-f]{64}$/);
  assert.equal((await as('authenticated', U.mgr, `select review_link('${L(1)}') t`))[0].t, t, 'same link when asked again');

  const sub = (overall, arts, extra = `'Loved it!','Priya','Jaipur',true`) =>
    as('anon', '', `select submit_review('${t}', ${overall}, '${JSON.stringify(arts)}'::jsonb, ${extra}) s`);
  assert.ok(refused(await sub(6, { [A1]: 5, [A2]: 4 })), 'overall 6');
  assert.ok(refused(await sub(5, { [A1]: 5 })), 'missing artist');
  assert.ok(refused(await sub(5, { [A1]: 5, [A2]: 4 }, `'${'x'.repeat(1001)}','P','J',true`)), 'too long');
  assert.ok(!refused(await sub(5, { [A1]: 5, [A2]: 4 })));
  assert.ok(refused(await sub(1, { [A1]: 1, [A2]: 1 })), 'second answer');
  assert.equal((await as('anon', '', `select review_form('${t}') f`))[0].f.state, 'done');

  assert.ok(refused(await as('authenticated', U.owner, `update reviews set comment='edited'`)), 'nobody edits a client review');
  const ratings = await as('authenticated', U.a1, 'select * from review_artist_ratings');
  assert.ok(refused(ratings) || ratings.length === 0, 'artists do not see ratings');

  const [{ id }] = await q(`select id from reviews where lead_id='${L(1)}'`);
  assert.ok(refused(await as('authenticated', U.ed, `select review_moderate('${id}','approve','x')`)), 'editor approves');
  assert.ok(!refused(await as('authenticated', U.owner, `select review_moderate('${id}','approve','Live Caricature · Jaipur')`)));
  assert.deepEqual(await as('anon', '', 'select quote, verified from testimonials where published'), [{ quote: 'Loved it!', verified: true }]);
});

test('a review without consent cannot go on the website', async () => {
  const [{ t }] = await as('authenticated', U.owner, `select review_link('${L(4)}') t`);
  assert.ok(!refused(await as('anon', '', `select submit_review('${t}', 3, '{}'::jsonb, null, '', '', false)`)));
  const [{ id }] = await q(`select id from reviews where lead_id='${L(4)}'`);
  assert.ok(refused(await as('authenticated', U.owner, `select review_moderate('${id}','approve','x')`)));
});

test('website content: only the website team saves it, visitors can read it', async () => {
  const put = (role, uid, key) => as(role, uid, `insert into settings (key, value) values ('${key}', '{"text":{}}') on conflict (key) do update set value = excluded.value returning key`);
  assert.deepEqual(await put('authenticated', U.ed, 'public.content'), [{ key: 'public.content' }]);
  assert.ok(refused(await put('authenticated', U.a1, 'public.content')), 'artist');
  assert.ok(refused(await put('anon', '', 'public.content')), 'visitor');
  assert.equal((await as('anon', '', `select key from settings where key = 'public.content'`)).length, 1);
  assert.equal((await as('anon', '', `select key from settings where key = 'setup.site_content'`)).length, 0, 'private keys stay private');
});

test('new categories: photos and website enquiries keep them, unknown ones are dropped', async () => {
  const photo = (s) => as('authenticated', U.ed, `insert into gallery_photos (service, src, thumb, path, w, h) values ('${s}', 'a', 'b', 'c', 1, 1) returning service`);
  assert.deepEqual(await photo('tattoo-art'), [{ service: 'tattoo-art' }]);
  assert.ok(refused(await photo('Bad Key')));
  const enquire = async (name) => { // visitors cannot read enquiries back, so look with full rights
    await run('delete from private.lead_throttle');
    const r = await as('anon', '', `insert into leads (name, services) values ('${name}', '{tattoo-art,doodle,hack}')`);
    assert.ok(!refused(r), String(r));
    return (await q(`select services from leads where name = '${name}'`))[0].services;
  };
  assert.deepEqual(await enquire('Before'), ['doodle']);
  await run(`insert into settings values ('public.services', '[{"key":"tattoo-art","name":"T"},{"key":"BAD KEY"},7]') on conflict (key) do update set value = excluded.value`);
  assert.deepEqual(await enquire('After'), ['doodle', 'tattoo-art']);
  await reload('audit-fixes.sql'); // running the older file again must not undo this
  assert.deepEqual(await enquire('Again'), ['doodle', 'tattoo-art']);
  await run(`update settings set value = '{"not":"a list"}' where key = 'public.services'`);
  assert.deepEqual(await enquire('Damaged'), ['doodle']);
});
