-- Funfolio admin – ARTIST PORTAL (database part). Run AFTER schema.sql, in Supabase → SQL Editor. Safe to re-run.
--
-- What an artist can ever see (enforced here, by the database, not by hidden screens):
--   • their own assignments: event date, time, venue, city, service, THEIR fee, payment status
--   • the customer's name and phone ONLY after the event date has passed
--   • their own profile (read-only; the owner fills it in)
-- An artist can never read: leads, client payments, quoted/final amounts, expenses, other artists, settings.
--
-- Artist payment rules
--   1. Staff mark an assignment "paid"  → paid_marked_at is stamped by the server.
--   2. The artist has 48 hours to press "I received it" (verified) or "Not received" (disputed).
--   3. No answer in 48 hours → it counts as verified automatically ("auto-verified"). A later verify only adds a stamp.
--   4. Once verified (or auto-verified) the payment is LOCKED: nobody can change amount, date or paid status, or delete it.
--   5. Every step is written to payment_events, which can never be edited or deleted.

-- ---------------------------------------------------------------- roles
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check check (role in ('owner', 'manager', 'editor', 'artist'));

-- is_admin() = staff who may edit website content. Artists are NOT staff.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role <> 'artist');
$$;
create or replace function public.is_artist() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role = 'artist');
$$;

-- Everyone can read their own team row (the console reads it at sign-in to learn the role).
drop policy if exists "read own admin row" on public.admins;
create policy "read own admin row" on public.admins for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- artist <-> login
alter table public.artists add column if not exists user_id uuid unique references auth.users (id) on delete set null;
alter table public.artists add column if not exists email text;

-- ---------------------------------------------------------------- payment columns on assignments
alter table public.assignments add column if not exists paid_marked_at     timestamptz;
alter table public.assignments add column if not exists artist_verified_at timestamptz;
alter table public.assignments add column if not exists artist_disputed_at timestamptz;
alter table public.assignments add column if not exists artist_dispute_note text check (artist_dispute_note is null or char_length(artist_dispute_note) <= 500);

-- Rows that were already marked paid before this feature: stamp them (they count as settled).
update public.assignments set paid_marked_at = coalesce(paid_on::timestamptz, created_at) where paid and paid_marked_at is null;

-- Settled = verified by the artist, or 48 hours passed after "paid" with no dispute.
create or replace function public.assignment_settled(a public.assignments) returns boolean
language sql stable as $$
  select a.artist_verified_at is not null
      or (a.paid_marked_at is not null and a.artist_disputed_at is null and a.paid_marked_at + interval '48 hours' <= now());
$$;

-- ---------------------------------------------------------------- audit log (append-only)
create table if not exists public.payment_events (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  assignment_id uuid not null,        -- no foreign key on purpose: the log outlives the row
  artist_id     uuid,
  event         text not null check (event in ('marked_paid', 'unmarked_paid', 'verified', 'verified_late', 'disputed')),
  actor         uuid,
  note          text
);
create index if not exists payment_events_artist_idx on public.payment_events (artist_id);
alter table public.payment_events enable row level security;
drop policy if exists "staff read payment events" on public.payment_events;
create policy "staff read payment events" on public.payment_events for select to authenticated
  using (public.has_role(array['owner', 'manager']));
revoke all on public.payment_events from anon, authenticated;
grant select on public.payment_events to authenticated; -- RLS limits this to owners and managers

create or replace function public.payment_events_readonly() returns trigger language plpgsql as $$
begin raise exception 'The payment log cannot be edited or deleted.'; end; $$;
drop trigger if exists payment_events_lock on public.payment_events;
create trigger payment_events_lock before update or delete on public.payment_events
  for each row execute function public.payment_events_readonly();

create or replace function public.log_payment_event(p_assignment uuid, p_artist uuid, p_event text, p_note text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.payment_events (assignment_id, artist_id, event, actor, note) values (p_assignment, p_artist, p_event, auth.uid(), p_note);
$$;
revoke all on function public.log_payment_event(uuid, uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- the lock
create or replace function public.assignments_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare artist_rpc boolean := coalesce(current_setting('app.artist_rpc', true), '') = '1';
begin
  if tg_op = 'INSERT' then
    new.artist_verified_at := null; new.artist_disputed_at := null; new.artist_dispute_note := null; new.paid_marked_at := null;
    if new.paid then
      new.paid_marked_at := now(); new.paid_on := coalesce(new.paid_on, current_date);
      perform public.log_payment_event(new.id, new.artist_id, 'marked_paid');
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.paid_marked_at is not null then
      raise exception 'This job was marked as paid. Undo "paid" first (not possible once the artist has verified it).';
    end if;
    return old;
  end if;

  -- UPDATE
  if artist_rpc then
    -- the artist RPCs may only touch the verify / dispute columns
    if new.fee is distinct from old.fee or new.paid is distinct from old.paid or new.paid_on is distinct from old.paid_on
       or new.paid_marked_at is distinct from old.paid_marked_at or new.lead_id is distinct from old.lead_id or new.artist_id is distinct from old.artist_id then
      raise exception 'Artists cannot change payment details.';
    end if;
    return new;
  end if;

  new.paid_marked_at := old.paid_marked_at; -- the server alone stamps this
  if new.artist_verified_at is distinct from old.artist_verified_at or new.artist_disputed_at is distinct from old.artist_disputed_at
     or new.artist_dispute_note is distinct from old.artist_dispute_note then
    raise exception 'Only the artist can verify or dispute a payment.';
  end if;

  if public.assignment_settled(old) then
    if new.fee is distinct from old.fee or new.paid is distinct from old.paid or new.paid_on is distinct from old.paid_on
       or new.lead_id is distinct from old.lead_id or new.artist_id is distinct from old.artist_id then
      raise exception 'This payment is verified and locked. It cannot be changed.';
    end if;
    return new;
  end if;

  if old.paid_marked_at is not null then
    -- marked paid, still inside the 48 h window (or disputed): fee cannot move; "paid" can be undone
    if new.fee is distinct from old.fee or new.lead_id is distinct from old.lead_id or new.artist_id is distinct from old.artist_id then
      raise exception 'This job is marked as paid. Undo "paid" before changing the fee.';
    end if;
    if not new.paid then
      new.paid_marked_at := null; new.paid_on := null;
      new.artist_disputed_at := null; new.artist_dispute_note := null;
      perform public.log_payment_event(new.id, new.artist_id, 'unmarked_paid');
    end if;
  elsif new.paid then
    new.paid_marked_at := now(); new.paid_on := coalesce(new.paid_on, current_date);
    perform public.log_payment_event(new.id, new.artist_id, 'marked_paid');
  end if;
  return new;
end; $$;
drop trigger if exists assignments_lock on public.assignments;
create trigger assignments_lock before insert or update or delete on public.assignments
  for each row execute function public.assignments_guard();

-- ---------------------------------------------------------------- artist actions
create or replace function public.my_artist_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.artists where user_id = auth.uid() and public.is_artist();
$$;

create or replace function public.artist_verify_payment(p_assignment uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_artist_id(); a public.assignments; late boolean;
begin
  if me is null then raise exception 'Not an artist account.'; end if;
  select * into a from public.assignments where id = p_assignment and artist_id = me for update;
  if not found then raise exception 'Job not found.'; end if;
  if a.paid_marked_at is null then raise exception 'This job has not been marked as paid yet.'; end if;
  if a.artist_verified_at is not null then return 'already verified'; end if;
  late := now() > a.paid_marked_at + interval '48 hours';
  perform set_config('app.artist_rpc', '1', true);
  update public.assignments set artist_verified_at = now() where id = a.id;
  perform set_config('app.artist_rpc', '', true);
  perform public.log_payment_event(a.id, me, case when late then 'verified_late' else 'verified' end);
  return 'verified';
end; $$;

create or replace function public.artist_report_not_received(p_assignment uuid, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_artist_id(); a public.assignments;
begin
  if me is null then raise exception 'Not an artist account.'; end if;
  select * into a from public.assignments where id = p_assignment and artist_id = me for update;
  if not found then raise exception 'Job not found.'; end if;
  if a.paid_marked_at is null then raise exception 'This job has not been marked as paid yet.'; end if;
  if public.assignment_settled(a) then raise exception 'This payment is already verified and locked.'; end if;
  perform set_config('app.artist_rpc', '1', true);
  update public.assignments set artist_disputed_at = now(), artist_dispute_note = left(coalesce(p_note, ''), 500) where id = a.id;
  perform set_config('app.artist_rpc', '', true);
  perform public.log_payment_event(a.id, me, 'disputed', left(p_note, 500));
  return 'reported';
end; $$;

revoke all on function public.artist_verify_payment(uuid) from public, anon;
revoke all on function public.artist_report_not_received(uuid, text) from public, anon;
grant execute on function public.artist_verify_payment(uuid) to authenticated;
grant execute on function public.artist_report_not_received(uuid, text) to authenticated;

-- ---------------------------------------------------------------- what the artist may read
-- Views run with the owner's rights and filter on auth.uid(). They contain no client money at all.
create or replace view public.my_jobs as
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
       case when l.event_date < current_date then l.name  end as customer_name,
       case when l.event_date < current_date then l.phone end as customer_phone
from public.assignments a
join public.leads l on l.id = a.lead_id
where a.artist_id = public.my_artist_id() and l.status = 'won';

create or replace view public.my_profile as
select id, name, phone, city, skills from public.artists where id = public.my_artist_id();

revoke all on public.my_jobs, public.my_profile from public, anon;
grant select on public.my_jobs, public.my_profile to authenticated;

-- ---------------------------------------------------------------- staff-only: reliability per artist
create or replace view public.artist_reliability with (security_invoker = true) as
select a.artist_id,
       count(*) filter (where a.paid_marked_at is not null) as paid_jobs,
       count(*) filter (where a.artist_verified_at is not null and a.artist_verified_at <= a.paid_marked_at + interval '48 hours') as verified_on_time,
       count(*) filter (where a.artist_verified_at > a.paid_marked_at + interval '48 hours') as verified_late,
       count(*) filter (where a.artist_verified_at is null and a.artist_disputed_at is null and a.paid_marked_at + interval '48 hours' <= now()) as never_verified,
       count(*) filter (where a.artist_disputed_at is not null and a.artist_verified_at is null) as open_disputes,
       (select count(*) from public.payment_events e where e.artist_id = a.artist_id and e.event = 'disputed') as disputes_ever
from public.assignments a
group by a.artist_id;
revoke all on public.artist_reliability from public, anon;
grant select on public.artist_reliability to authenticated;
