-- =====================================================================
-- reviews.sql – client reviews after an event.
-- Run AFTER schema.sql and artist-portal.sql (Supabase → SQL Editor → paste → Run).
-- Safe to run again.
--
-- How it works
--   1. In the admin (Reviews), the owner/manager makes a private link for a confirmed event that is over.
--      The link holds a long random token. It works for that one client only, once, for 30 days.
--   2. The client opens /review/?t=<token>, rates Funfolio and each artist (1–5 blobs),
--      can write a few words, and ticks whether Funfolio may show them on the website.
--   3. The owner/manager sees it in Reviews and clicks "Show on website" (only possible with consent
--      and written words). That copies it into testimonials, which the website already shows.
--   Artist ratings are private: only owner/manager can read them. They are never shown on the website.
--
-- The public (anon key) can do exactly two things here, through the functions below:
--   review_form(token)  → read the few details the form needs (first name, date, services, artist first names)
--   submit_review(...)  → send the review once
-- It cannot read or list any table directly.
-- =====================================================================

-- ---------------------------------------------------------------- tables
create table if not exists public.reviews (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  lead_id        uuid unique references public.leads (id) on delete set null,  -- one review per event
  -- 2 random UUIDs = 244 random bits: cannot be guessed
  token          text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  expires_at     timestamptz not null default now() + interval '30 days',
  link_sent_at   timestamptz,
  -- snapshot of the event, so the form still works if the enquiry is edited later
  client_name    text,
  event_date     date,
  services       text[] not null default '{}',
  -- what the client sent
  submitted_at   timestamptz,
  overall        smallint check (overall between 1 and 5),
  comment        text check (char_length(comment) <= 1000),
  display_name   text check (char_length(display_name) <= 80),
  city           text check (char_length(city) <= 80),
  consent        boolean not null default false,
  -- waiting = link made, not answered · new = answered, not checked · approved = on the website · hidden = not shown
  status         text not null default 'waiting' check (status in ('waiting', 'new', 'approved', 'hidden')),
  testimonial_id uuid references public.testimonials (id) on delete set null
);
create index if not exists reviews_status_idx on public.reviews (status);

create table if not exists public.review_artist_ratings (
  review_id   uuid not null references public.reviews (id) on delete cascade,
  artist_id   uuid not null references public.artists (id) on delete cascade,
  rating      smallint not null check (rating between 1 and 5),
  primary key (review_id, artist_id)
);
create index if not exists review_artist_ratings_artist_idx on public.review_artist_ratings (artist_id);

-- Testimonials that came from a real review get a "Verified client" tag on the website.
alter table public.testimonials add column if not exists verified boolean not null default false;

-- ---------------------------------------------------------------- access
alter table public.reviews enable row level security;
alter table public.review_artist_ratings enable row level security;

drop policy if exists "owner and manager manage reviews" on public.reviews;
create policy "owner and manager manage reviews" on public.reviews for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));
drop policy if exists "owner and manager read artist ratings" on public.review_artist_ratings;
create policy "owner and manager read artist ratings" on public.review_artist_ratings for select to authenticated
  using (public.has_role(array['owner', 'manager']));

revoke all on public.reviews, public.review_artist_ratings from anon, authenticated;
-- Staff can read and delete. Creating and changing go through the functions below only, so nobody can
-- edit a client's words or rating, and nothing reaches the website without the client's consent.
grant select, delete on public.reviews to authenticated;
grant select on public.review_artist_ratings to authenticated;
grant all on public.reviews, public.review_artist_ratings to service_role;
grant select on public.testimonials to anon, authenticated;   -- the website reads published ones (RLS)

-- If a testimonial is deleted in Website → Testimonials, its review goes back to "new" (not shown).
create or replace function public.reviews_unlink() returns trigger language plpgsql as $$
begin
  if new.testimonial_id is null and old.testimonial_id is not null and new.status = 'approved' then new.status := 'new'; end if;
  return new;
end; $$;
drop trigger if exists reviews_unlink on public.reviews;
create trigger reviews_unlink before update on public.reviews for each row execute function public.reviews_unlink();

-- ---------------------------------------------------------------- owner / manager: make or re-send the link
-- Returns the token. Re-uses the same link if one exists; makes a fresh one if the old link expired.
create or replace function public.review_link(p_lead uuid) returns text
language plpgsql security definer set search_path = public as $$
declare l public.leads; r public.reviews;
begin
  if not public.has_role(array['owner', 'manager']) then raise exception 'Only an owner or manager can ask for reviews.'; end if;
  select * into l from public.leads where id = p_lead;
  if l.id is null then raise exception 'This enquiry no longer exists.'; end if;
  if l.status <> 'won' then raise exception 'Only confirmed events can be reviewed.'; end if;
  if l.event_date is null or l.event_date > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Ask for a review after the event has happened.';
  end if;

  select * into r from public.reviews where lead_id = p_lead for update;
  if r.id is null then
    insert into public.reviews (lead_id, client_name, event_date, services, link_sent_at)
    values (l.id, l.name, l.event_date, l.services, now()) returning * into r;
  elsif r.submitted_at is not null then
    raise exception 'This client has already sent their review.';
  else
    update public.reviews set
      token = case when expires_at < now() then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') else token end,
      expires_at = case when expires_at < now() then now() + interval '30 days' else expires_at end,
      client_name = l.name, event_date = l.event_date, services = l.services, link_sent_at = now()
    where id = r.id returning * into r;
  end if;
  return r.token;
end; $$;

-- ---------------------------------------------------------------- owner / manager: show on website, hide, undo
-- p_action: 'approve' (copy to testimonials), 'hide', or 'restore' (back to "new", off the website)
create or replace function public.review_moderate(p_id uuid, p_action text, p_event text default '') returns text
language plpgsql security definer set search_path = public as $$
declare r public.reviews; t_id uuid;
begin
  if not public.has_role(array['owner', 'manager']) then raise exception 'Only an owner or manager can do this.'; end if;
  select * into r from public.reviews where id = p_id for update;
  if r.id is null or r.submitted_at is null then raise exception 'This review has not been sent yet.'; end if;

  if p_action = 'approve' then
    if not r.consent then raise exception 'The client did not allow showing this on the website.'; end if;
    if coalesce(btrim(r.comment), '') = '' then raise exception 'There are no written words to show.'; end if;
    if r.testimonial_id is not null then return 'approved'; end if;
    insert into public.testimonials (quote, name, event, sort, published, verified)
    values (btrim(r.comment), coalesce(nullif(btrim(r.display_name), ''), split_part(btrim(r.client_name), ' ', 1), 'Client'),
            left(coalesce(btrim(p_event), ''), 120),
            coalesce((select min(sort) from public.testimonials), 0) - 1,   -- newest first
            true, true)
    returning id into t_id;
    update public.reviews set status = 'approved', testimonial_id = t_id where id = r.id;
    return 'approved';
  elsif p_action in ('hide', 'restore') then
    if r.testimonial_id is not null then delete from public.testimonials where id = r.testimonial_id; end if;
    update public.reviews set status = case when p_action = 'hide' then 'hidden' else 'new' end, testimonial_id = null where id = r.id;
    return case when p_action = 'hide' then 'hidden' else 'new' end;
  end if;
  raise exception 'Unknown action.';
end; $$;

-- ---------------------------------------------------------------- public: the review form
-- Same answer for a wrong token and a missing one, so tokens cannot be probed.
create or replace function public.review_form(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.reviews;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return jsonb_build_object('state', 'invalid'); end if;
  select * into r from public.reviews where token = p_token;
  if r.id is null then return jsonb_build_object('state', 'invalid'); end if;
  if r.submitted_at is not null then return jsonb_build_object('state', 'done'); end if;
  if r.expires_at < now() then return jsonb_build_object('state', 'expired'); end if;
  return jsonb_build_object(
    'state', 'open',
    'first_name', split_part(btrim(coalesce(r.client_name, '')), ' ', 1),
    'event_date', r.event_date,
    'services', r.services,
    -- first names only: the client knows who came, nothing else about the artist is shared
    'artists', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'name', split_part(btrim(a.name), ' ', 1)) order by a.name)
      from public.assignments j join public.artists a on a.id = j.artist_id
      where j.lead_id = r.lead_id), '[]'::jsonb)
  );
end; $$;

-- p_artists: {"<artist id>": 1..5, ...} – one rating for every artist on the event.
create or replace function public.submit_review(
  p_token text, p_overall int, p_artists jsonb, p_comment text, p_name text, p_city text, p_consent boolean
) returns text
language plpgsql security definer set search_path = public as $$
declare r public.reviews; a record; v int; c text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'This review link does not work.'; end if;
  select * into r from public.reviews where token = p_token for update;
  if r.id is null then raise exception 'This review link does not work.'; end if;
  if r.submitted_at is not null then raise exception 'Thank you, we already have your review.'; end if;
  if r.expires_at < now() then raise exception 'This review link has expired.'; end if;
  if p_overall is null or p_overall not between 1 and 5 then raise exception 'Pick how your experience with Funfolio was.'; end if;
  if char_length(c) > 1000 then raise exception 'Please keep the review under 1000 characters.'; end if;
  if char_length(btrim(coalesce(p_name, ''))) > 80 or char_length(btrim(coalesce(p_city, ''))) > 80 then raise exception 'Name and city: 80 characters at most.'; end if;

  for a in select j.artist_id, ar.name from public.assignments j join public.artists ar on ar.id = j.artist_id where j.lead_id = r.lead_id loop
    v := case when jsonb_typeof(p_artists -> a.artist_id::text) = 'number' then (p_artists ->> a.artist_id::text)::numeric::int end;
    if v is null or v not between 1 and 5 then raise exception 'Pick a rating for %.', split_part(btrim(a.name), ' ', 1); end if;
    insert into public.review_artist_ratings (review_id, artist_id, rating) values (r.id, a.artist_id, v)
      on conflict (review_id, artist_id) do update set rating = excluded.rating;
  end loop;

  update public.reviews set
    submitted_at = now(), status = 'new', overall = p_overall, comment = c,
    display_name = coalesce(nullif(btrim(coalesce(p_name, '')), ''), split_part(btrim(coalesce(client_name, '')), ' ', 1)),
    city = nullif(btrim(coalesce(p_city, '')), ''), consent = coalesce(p_consent, false)
  where id = r.id;
  return 'ok';
end; $$;

revoke all on function public.review_link(uuid), public.review_moderate(uuid, text, text),
  public.review_form(text), public.submit_review(text, int, jsonb, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.review_link(uuid), public.review_moderate(uuid, text, text) to authenticated;
grant execute on function public.review_form(text), public.submit_review(text, int, jsonb, text, text, text, boolean) to anon, authenticated;
revoke all on function public.reviews_unlink() from public, anon, authenticated;
