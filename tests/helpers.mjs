// helpers.mjs – shared set-up for the tests.
// freshDb() builds an in-memory Postgres (PGlite) that imitates a Supabase project closely enough
// for the access rules: the anon / authenticated roles, auth.uid(), Supabase's default grants, and a
// storage schema. Then it runs every SQL file in supabase/ in the order SETUP-ADMIN.md gives.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

// PGlite has gen_random_uuid() built in but no pgcrypto extension to install
const sql = (name) => fs.readFileSync(new URL(`../supabase/${name}`, import.meta.url), 'utf8').replace('create extension if not exists pgcrypto;', '');

export const U = {
  owner: '00000000-0000-0000-0000-000000000001',
  mgr: '00000000-0000-0000-0000-000000000002',
  ed: '00000000-0000-0000-0000-000000000003',
  o2: '00000000-0000-0000-0000-000000000004',
  a1: '00000000-0000-0000-0000-0000000000a1',
};
export const A1 = '10000000-0000-0000-0000-000000000001';
export const A2 = '10000000-0000-0000-0000-000000000002';
export const L = (n) => `20000000-0000-0000-0000-00000000000${n}`;

export async function freshDb() {
  const db = new PGlite();
  const run = (s) => db.exec(s);
  await run(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text); alter table storage.objects enable row level security;
    grant usage on schema public, auth to anon, authenticated;
    -- Supabase gives these roles full rights on new tables by default; the SQL files must take them back
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  await run(sql('schema.sql'));
  for (const f of ['artist-portal.sql', 'chat.sql', 'reviews.sql', 'audit-fixes.sql', 'site-content.sql']) await run(sql(f));

  await run(`insert into auth.users values ('${U.owner}','o'),('${U.mgr}','m'),('${U.ed}','e'),('${U.o2}','o2'),('${U.a1}','a');
    insert into admins (user_id,email,role) values ('${U.owner}','o','owner'),('${U.mgr}','m','manager'),('${U.ed}','e','editor'),('${U.a1}','a','artist');
    insert into artists (id,name,user_id) values ('${A1}','Ravi Kumar','${U.a1}'),('${A2}','Sita Rao',null);
    insert into leads (id,name,status,event_date,services,phone) values
      ('${L(1)}','Priya Sharma','won',current_date - 2,'{caricature,doodle}','9810000000'),
      ('${L(2)}','Future Guy','won',current_date + 5,'{caricature}',null),
      ('${L(3)}','Lost Lady','lost',current_date - 5,'{}',null),
      ('${L(4)}','No Artist','won',current_date - 1,'{glitter}',null);
    insert into assignments (id,lead_id,artist_id,fee) values
      ('30000000-0000-0000-0000-000000000001','${L(1)}','${A1}',3000),
      ('30000000-0000-0000-0000-000000000002','${L(1)}','${A2}',2000);`);

  /** Run one query as a role (and signed-in user). Returns rows, or 'ERR: …' when Postgres refuses. */
  const as = async (role, uid, query, setup = '') => {
    await run(`set role ${role}; select set_config('request.jwt.sub','${uid || ''}',false); ${setup}`);
    try { return (await db.query(query)).rows; } catch (e) { return `ERR: ${e.message}`; } finally { await run('reset role'); }
  };
  return { db, run, as, reload: (f) => run(sql(f)) };
}

export const refused = (r) => typeof r === 'string' && r.startsWith('ERR');
