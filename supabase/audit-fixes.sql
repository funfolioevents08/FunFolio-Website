-- =====================================================================
-- audit-fixes.sql – database fixes from the December 2026 audit.
-- Run AFTER schema.sql, artist-portal.sql, chat.sql and reviews.sql
-- (Supabase → SQL Editor → paste → Run). Safe to run again.
-- =====================================================================

-- ---------------------------------------------------------------- 1. artist views are read-only
-- Supabase gives new views full rights for "authenticated" by default. my_profile is a simple view over
-- artists and runs with the owner's rights, so an artist could change or delete artist rows through it.
revoke insert, update, delete, truncate, references, trigger on public.my_jobs, public.my_profile, public.artist_reliability from authenticated, anon, public;
grant select on public.my_jobs, public.my_profile, public.artist_reliability to authenticated;

-- ---------------------------------------------------------------- 2. artist keeps seeing a job that was paid
-- Before: a job vanished from the artist's portal when its enquiry was marked Lost, even after it was paid.
-- Now: confirmed events, plus any job already marked paid (so the artist can still confirm the payment).
create or replace view public.my_jobs with (security_barrier = true) as
select a.id as assignment_id, l.event_date, l.timing, l.venue, l.state, a.service,
       a.fee, a.paid_marked_at, a.paid_on, a.artist_verified_at, a.artist_disputed_at, a.artist_dispute_note,
       a.paid_marked_at + interval '48 hours' as verify_deadline,
       case
         when a.artist_verified_at is not null then 'verified'
         when a.artist_disputed_at is not null then 'disputed'
         when a.paid_marked_at is null then 'due'
         when a.paid_marked_at + interval '48 hours' <= now() then 'auto_verified'
         else 'awaiting_verification'
       end as pay_status,
       coalesce(a.artist_verified_at > a.paid_marked_at + interval '48 hours', false) as verified_late,
       case when l.event_date < (now() at time zone 'Asia/Kolkata')::date then l.name  end as customer_name,
       case when l.event_date < (now() at time zone 'Asia/Kolkata')::date then l.phone end as customer_phone
from public.assignments a
join public.leads l on l.id = a.lead_id
where a.artist_id = public.my_artist_id() and (l.status = 'won' or a.paid_marked_at is not null);
alter view public.my_profile set (security_barrier = true);
revoke insert, update, delete, truncate, references, trigger on public.my_jobs from authenticated, anon, public;
grant select on public.my_jobs to authenticated;

-- ---------------------------------------------------------------- 3. chat: the server sets the time
-- Before: the sender could send created_at in the future, so a message outlived the 24-hour rule.
revoke insert on public.chat_messages from authenticated;
grant insert (sender_id, recipient_id, body) on public.chat_messages to authenticated;
-- 1000 characters in total, not only after trimming (a message of 200,000 spaces passed before).
alter table public.chat_messages drop constraint if exists chat_body_total_len;
alter table public.chat_messages add constraint chat_body_total_len check (char_length(body) <= 1000) not valid;

-- Removed artists (no team row any more) no longer appear as chat contacts.
create or replace function public.chat_contacts() returns table (user_id uuid, label text, role text)
language sql stable security definer set search_path = public as $$
  select a.user_id, coalesce(a.email, 'Funfolio team') as label, a.role
    from public.admins a
   where a.role in ('owner', 'manager') and a.user_id <> auth.uid() and public.is_artist()
  union all
  select ar.user_id, ar.name as label, 'artist' as role
    from public.artists ar
   where ar.user_id is not null and ar.active is not false and public.has_role(array['owner', 'manager'])
     and exists (select 1 from public.admins x where x.user_id = ar.user_id and x.role = 'artist')
   order by 2;
$$;
revoke all on function public.chat_contacts() from public, anon;
grant execute on function public.chat_contacts() to authenticated;

-- ---------------------------------------------------------------- 4. website enquiries: no junk, no flood
-- Helpers live in a "private" schema, which the API does not expose: nobody can call them directly.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

-- Throttle log: one row per website enquiry, keyed by a hash of the sender's IP (never the IP itself).
create table if not exists private.lead_throttle (ip_hash text not null, at timestamptz not null default now());
create index if not exists lead_throttle_idx on private.lead_throttle (ip_hash, at);
revoke all on private.lead_throttle from public, anon, authenticated;

-- Counts and records one enquiry. Limits: 5 an hour from one connection, 100 an hour in total.
create or replace function private.lead_throttle_hit() returns void
language plpgsql security definer set search_path = private, public as $$
declare ip text; h text;
begin
  begin ip := split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1);
  exception when others then ip := null; end;
  h := md5('funfolio:' || coalesce(nullif(btrim(ip), ''), 'unknown'));
  delete from private.lead_throttle where at < now() - interval '1 day';
  if (select count(*) from private.lead_throttle where ip_hash = h and at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many enquiries from this connection. Please message us on WhatsApp instead.';
  end if;
  if (select count(*) from private.lead_throttle where at > now() - interval '1 hour') >= 100 then
    raise exception 'We are getting a lot of enquiries right now. Please message us on WhatsApp instead.';
  end if;
  insert into private.lead_throttle (ip_hash) values (h);
end; $$;
revoke all on function private.lead_throttle_hit() from public;
grant execute on function private.lead_throttle_hit() to anon;

-- Acts only on enquiries sent from the website (the public "anon" role). Staff adding enquiries are not limited.
-- Known services = the six built-in ones plus the categories saved in the console (settings key "public.services").
create or replace function public.leads_public_guard() returns trigger
language plpgsql as $$
declare ok text[] := array['caricature', 'doodle', 'copperplate', 'calligraphy', 'glitter', 'painting'];
begin
  if current_user <> 'anon' then return new; end if;
  new.created_at := now();      -- the sender cannot back-date or future-date an enquiry
  new.updated_at := now();
  if btrim(coalesce(new.name, '')) = '' then raise exception 'Please add your name.'; end if;
  new.name := btrim(new.name);
  select ok || coalesce(array_agg(x ->> 'key'), '{}') into ok
    from public.settings st, jsonb_array_elements(case when jsonb_typeof(st.value) = 'array' then st.value else '[]'::jsonb end) x
   where st.key = 'public.services' and x ->> 'key' ~ '^[a-z0-9][a-z0-9-]{1,39}$';
  -- only known services, each once
  new.services := coalesce((select array_agg(distinct s order by s) from unnest(new.services) s where s = any (ok)), '{}');
  perform private.lead_throttle_hit();
  return new;
end; $$;
drop trigger if exists leads_public_guard on public.leads;
create trigger leads_public_guard before insert on public.leads for each row execute function public.leads_public_guard();

-- ---------------------------------------------------------------- 5. old statuses
-- The console now has New / Confirmed / Lost. Old "contacted" and "quoted" enquiries become New.
update public.leads set status = 'new' where status in ('contacted', 'quoted');

-- ---------------------------------------------------------------- 6. always keep one owner
create or replace function public.admins_keep_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner')
     and not exists (select 1 from public.admins where role = 'owner' and user_id <> old.user_id) then
    raise exception 'There must always be at least one owner. Make someone else an owner first.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end; $$;
revoke all on function public.admins_keep_owner() from public, anon, authenticated;
drop trigger if exists admins_keep_owner on public.admins;
create trigger admins_keep_owner before update or delete on public.admins for each row execute function public.admins_keep_owner();

-- ---------------------------------------------------------------- 7. photo storage
-- Delete and replace need the team to be able to "see" the files (no select policy = delete did nothing).
drop policy if exists "admins read gallery" on storage.objects;
create policy "admins read gallery" on storage.objects for select to authenticated
  using (bucket_id = 'gallery' and public.is_admin());
-- Only web images, at most 5 MB each (the console shrinks photos to WebP before upload).
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png']
 where id = 'gallery';
