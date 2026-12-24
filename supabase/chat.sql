-- Funfolio – CHAT between an artist and the team. Run AFTER schema.sql and artist-portal.sql. Safe to re-run.
--
-- Rules (enforced by the database):
--   • A message is private to its sender and its recipient. Nobody else can read it, not even another owner or manager.
--   • Chats are between an artist and an owner/manager only. Artists cannot message each other. Editors have no chat.
--   • Messages cannot be edited or deleted by anyone through the app.
--   • Messages older than 24 hours are never shown, and are deleted for good by an hourly job (pg_cron).

create table if not exists public.chat_messages (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  sender_id    uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  body         text not null check (char_length(btrim(body)) between 1 and 1000)
);
create index if not exists chat_sender_idx    on public.chat_messages (sender_id, created_at);
create index if not exists chat_recipient_idx on public.chat_messages (recipient_id, created_at);
alter table public.chat_messages enable row level security;

-- Who may talk to whom: an artist with an owner/manager, in either direction.
create or replace function public.can_chat(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins x, public.admins y
    where x.user_id = a and y.user_id = b
      and ((x.role = 'artist' and y.role in ('owner', 'manager')) or (x.role in ('owner', 'manager') and y.role = 'artist'))
  );
$$;

drop policy if exists "read my chats" on public.chat_messages;
create policy "read my chats" on public.chat_messages for select to authenticated
  using ((sender_id = auth.uid() or recipient_id = auth.uid()) and created_at > now() - interval '24 hours');

drop policy if exists "send chat" on public.chat_messages;
create policy "send chat" on public.chat_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_chat(sender_id, recipient_id));

revoke all on public.chat_messages from anon, authenticated;
grant select, insert on public.chat_messages to authenticated;   -- no update, no delete

-- The people you may message. An artist gets the owner and managers; staff get artists who have a login.
create or replace function public.chat_contacts() returns table (user_id uuid, label text, role text)
language sql stable security definer set search_path = public as $$
  select a.user_id, coalesce(a.email, 'Funfolio team') as label, a.role
    from public.admins a
   where a.role in ('owner', 'manager') and a.user_id <> auth.uid() and public.is_artist()
  union all
  select ar.user_id, ar.name as label, 'artist' as role
    from public.artists ar
   where ar.user_id is not null and ar.active is not false and public.has_role(array['owner', 'manager'])
   order by 2;
$$;
revoke all on function public.chat_contacts() from public, anon;
grant execute on function public.chat_contacts() to authenticated;

-- Hourly clean-up. Needs the pg_cron extension (Supabase → Database → Extensions → pg_cron → enable).
-- If it is not enabled yet this prints a notice and the 24-hour rule still hides old messages; enable it, then run this file again.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('purge-chat-messages', '15 * * * *', $job$delete from public.chat_messages where created_at < now() - interval '24 hours'$job$);
  else
    raise notice 'pg_cron is not enabled: old chat messages are hidden but not yet deleted. Enable pg_cron, then re-run this file.';
  end if;
end $$;
