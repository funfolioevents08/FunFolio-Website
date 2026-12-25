-- =====================================================================
-- site-content.sql – lets the console add NEW website categories.
-- Run AFTER schema.sql, artist-portal.sql, chat.sql, reviews.sql and audit-fixes.sql
-- (Supabase → SQL Editor → paste → Run). Safe to run again. It deletes nothing.
--
-- Editing text, FAQ, pages, the founder photo and the six built-in categories works without this file: those
-- are saved in public.settings, which visitors may read (keys "public.…") and only the website team may change.
-- New categories need two older rules relaxed, because both allowed only the six built-in names.
-- =====================================================================

-- ---------------------------------------------------------------- 1. photos for any category
alter table public.gallery_photos drop constraint if exists gallery_photos_service_check;
alter table public.gallery_photos add constraint gallery_photos_service_check check (service ~ '^[a-z0-9][a-z0-9-]{1,39}$');

-- ---------------------------------------------------------------- 2. website enquiries for any category
-- (same function as in audit-fixes.sql)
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

-- ---------------------------------------------------------------- 3. tell the console this file was run
insert into public.settings (key, value) values ('setup.site_content', '{"v": 1}') on conflict (key) do update set value = excluded.value;
