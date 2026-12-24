-- Funfolio admin – database schema for Supabase (Postgres).
-- Run this once in Supabase → SQL Editor → New query → paste → Run. Safe to re-run (uses IF NOT EXISTS / OR REPLACE).
--
-- Security model
--   • Visitors (the public website, "anon" key): may INSERT a new enquiry, and READ published gallery photos,
--     clients, testimonials and the public contact settings. Nothing else.
--   • Team: a signed-in user listed in public.admins, with a role:
--       owner    – everything, including money and team access
--       manager  – enquiries, calendar, artists, money, website (not team access)
--       editor   – website content only (photos, clients, testimonials, contact links)
--     Signing up is NOT enough: an owner must add the person (see SETUP-ADMIN.md).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- admins
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  email      text,
  role       text not null default 'owner' check (role in ('owner', 'manager', 'editor'))
);
alter table public.admins add column if not exists email text;
alter table public.admins add column if not exists role text not null default 'owner';
alter table public.admins enable row level security;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.admins where user_id = auth.uid();
$$;
-- any team member
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
create or replace function public.has_role(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = any (roles) from public.admins where user_id = auth.uid()), false);
$$;

drop policy if exists "admins read own row" on public.admins;
drop policy if exists "team reads team" on public.admins;
create policy "team reads team" on public.admins for select using (public.is_admin());
drop policy if exists "owners manage team" on public.admins;
create policy "owners manage team" on public.admins for all to authenticated
  using (public.has_role(array['owner'])) with check (public.has_role(array['owner']));

-- Owners add a teammate by email (the person must first exist under Authentication → Users).
create or replace function public.add_team_member(member_email text, member_role text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid;
begin
  if not public.has_role(array['owner']) then raise exception 'Only an owner can add team members.'; end if;
  if member_role not in ('owner', 'manager', 'editor') then raise exception 'Unknown role.'; end if;
  select id into uid from auth.users where lower(email) = lower(member_email);
  if uid is null then raise exception 'No account with that email yet. Create it first: Supabase → Authentication → Users → Add user.'; end if;
  insert into public.admins (user_id, email, role) values (uid, lower(member_email), member_role)
    on conflict (user_id) do update set role = excluded.role, email = excluded.email;
  return 'ok';
end; $$;
revoke all on function public.add_team_member(text, text) from public, anon;
grant execute on function public.add_team_member(text, text) to authenticated;

-- ---------------------------------------------------------------- leads (enquiries → deals)
create table if not exists public.leads (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  source          text not null default 'website' check (source in ('website', 'manual', 'whatsapp', 'instagram', 'referral', 'other')),
  status          text not null default 'new' check (status in ('new', 'contacted', 'quoted', 'won', 'lost')),
  name            text not null check (char_length(name) between 1 and 120),
  phone           text check (char_length(phone) <= 30),
  services        text[] not null default '{}',
  event_date      date,
  timing          text check (char_length(timing) <= 80),
  venue           text check (char_length(venue) <= 400),
  state           text check (char_length(state) <= 80),
  guests          integer check (guests is null or guests between 1 and 100000),
  notes           text check (char_length(notes) <= 1000),
  -- admin-only fields
  quoted_amount   numeric(12, 2) check (quoted_amount is null or quoted_amount >= 0),
  final_amount    numeric(12, 2) check (final_amount is null or final_amount >= 0),
  lost_reason     text,
  internal_notes  text,
  calendar_event_id text
);
create index if not exists leads_status_idx on public.leads (status);
create index if not exists leads_event_date_idx on public.leads (event_date);
alter table public.leads enable row level security;

drop policy if exists "public can submit enquiry" on public.leads;
create policy "public can submit enquiry" on public.leads for insert to anon
  with check (
    source = 'website' and status = 'new'
    and quoted_amount is null and final_amount is null and lost_reason is null
    and internal_notes is null and calendar_event_id is null
  );
drop policy if exists "admins manage leads" on public.leads;
create policy "admins manage leads" on public.leads for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists leads_touch on public.leads;
create trigger leads_touch before update on public.leads for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- money
create table if not exists public.payments (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id    uuid references public.leads (id) on delete cascade,
  amount     numeric(12, 2) not null check (amount > 0),
  paid_on    date not null default current_date,
  method     text not null default 'upi' check (method in ('upi', 'cash', 'bank', 'card', 'other')),
  note       text
);
create index if not exists payments_lead_idx on public.payments (lead_id);
alter table public.payments enable row level security;
drop policy if exists "admins manage payments" on public.payments;
create policy "admins manage payments" on public.payments for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));

create table if not exists public.expenses (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id    uuid references public.leads (id) on delete set null,
  amount     numeric(12, 2) not null check (amount > 0),
  spent_on   date not null default current_date,
  category   text not null default 'other' check (category in ('artist', 'travel', 'materials', 'marketing', 'other')),
  note       text
);
alter table public.expenses enable row level security;
drop policy if exists "admins manage expenses" on public.expenses;
create policy "admins manage expenses" on public.expenses for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));

-- ---------------------------------------------------------------- artists (the team who go to events)
create table if not exists public.artists (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null,
  phone       text,
  city        text,
  skills      text[] not null default '{}',     -- service keys, e.g. {caricature,doodle}
  default_fee numeric(12, 2) check (default_fee is null or default_fee >= 0),
  active      boolean not null default true,
  notes       text
);
alter table public.artists enable row level security;
drop policy if exists "admins manage artists" on public.artists;
create policy "admins manage artists" on public.artists for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));

-- Which artist went to which event, for what fee, and whether they have been paid.
create table if not exists public.assignments (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id    uuid not null references public.leads (id) on delete cascade,
  artist_id  uuid not null references public.artists (id) on delete restrict,
  service    text,
  fee        numeric(12, 2) not null default 0 check (fee >= 0),
  paid       boolean not null default false,
  paid_on    date,
  note       text,
  unique (lead_id, artist_id)
);
create index if not exists assignments_artist_idx on public.assignments (artist_id);
alter table public.assignments enable row level security;
drop policy if exists "admins manage assignments" on public.assignments;
create policy "admins manage assignments" on public.assignments for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));

-- Internal price list (never shown on the public site)
create table if not exists public.price_list (
  id         uuid primary key default gen_random_uuid(),
  service    text not null,
  label      text not null,
  price      numeric(12, 2) not null check (price >= 0),
  unit       text not null default 'per event',
  note       text,
  sort       integer not null default 0
);
alter table public.price_list enable row level security;
drop policy if exists "admins manage price list" on public.price_list;
create policy "admins manage price list" on public.price_list for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));

-- ---------------------------------------------------------------- website content
create table if not exists public.gallery_photos (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  service    text not null check (service in ('caricature', 'doodle', 'copperplate', 'calligraphy', 'glitter', 'painting')),
  src        text not null,
  thumb      text not null,
  path       text not null,           -- storage path prefix, used to delete the files
  alt        text not null default '',
  w          integer not null,
  h          integer not null,
  sort       integer not null default 0,
  published  boolean not null default true
);
alter table public.gallery_photos enable row level security;
drop policy if exists "public reads published photos" on public.gallery_photos;
create policy "public reads published photos" on public.gallery_photos for select using (published);
drop policy if exists "admins manage photos" on public.gallery_photos;
create policy "admins manage photos" on public.gallery_photos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table if not exists public.clients (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  logo       text,
  sort       integer not null default 0,
  published  boolean not null default true
);
alter table public.clients enable row level security;
drop policy if exists "public reads published clients" on public.clients;
create policy "public reads published clients" on public.clients for select using (published);
drop policy if exists "admins manage clients" on public.clients;
create policy "admins manage clients" on public.clients for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table if not exists public.testimonials (
  id         uuid primary key default gen_random_uuid(),
  quote      text not null,
  name       text not null,
  event      text not null default '',
  sort       integer not null default 0,
  published  boolean not null default true
);
alter table public.testimonials enable row level security;
drop policy if exists "public reads published testimonials" on public.testimonials;
create policy "public reads published testimonials" on public.testimonials for select using (published);
drop policy if exists "admins manage testimonials" on public.testimonials;
create policy "admins manage testimonials" on public.testimonials for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- key/value settings. Keys starting with "public." are readable by the website (e.g. public.socials).
create table if not exists public.settings (
  key   text primary key,
  value jsonb not null default '{}'::jsonb
);
alter table public.settings enable row level security;
drop policy if exists "public reads public settings" on public.settings;
create policy "public reads public settings" on public.settings for select using (key like 'public.%');
drop policy if exists "admins manage settings" on public.settings;
create policy "admins manage settings" on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- photo storage
insert into storage.buckets (id, name, public) values ('gallery', 'gallery', true)
  on conflict (id) do nothing;

drop policy if exists "admins upload gallery" on storage.objects;
create policy "admins upload gallery" on storage.objects for insert to authenticated
  with check (bucket_id = 'gallery' and public.is_admin());
drop policy if exists "admins update gallery" on storage.objects;
create policy "admins update gallery" on storage.objects for update to authenticated
  using (bucket_id = 'gallery' and public.is_admin());
drop policy if exists "admins delete gallery" on storage.objects;
create policy "admins delete gallery" on storage.objects for delete to authenticated
  using (bucket_id = 'gallery' and public.is_admin());
