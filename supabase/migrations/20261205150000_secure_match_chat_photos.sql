-- Add an explicit swipe ledger while mirroring into the existing
-- profile_decisions/likes tables used by discovery and the app.
create table if not exists public.swipes (
  id uuid primary key default gen_random_uuid(),
  swiper_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('like', 'pass')),
  created_at timestamptz not null default now(),
  constraint swipes_not_self check (swiper_id <> target_id),
  constraint swipes_swiper_target_unique unique (swiper_id, target_id)
);

create index if not exists swipes_target_created_idx
  on public.swipes (target_id, created_at desc);

insert into public.swipes (swiper_id, target_id, action, created_at)
select sender_id, receiver_id, action, created_at
from public.profile_decisions
on conflict (swiper_id, target_id) do update
set action = excluded.action, created_at = excluded.created_at;

alter table public.swipes enable row level security;
drop policy if exists "Users can view their own swipes" on public.swipes;
create policy "Users can view their own swipes"
on public.swipes for select to authenticated
using (swiper_id = auth.uid() and public.user_is_active(auth.uid()));

revoke all on public.swipes from anon, authenticated;
grant select on public.swipes to authenticated;

create or replace function public.notify_profile_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((
    select preferences.likes_enabled
    from public.notification_preferences preferences
    where preferences.user_id = new.receiver_id
  ), true) then
    insert into public.notifications (recipient_id, sender_id, type, reference_id)
    values (new.receiver_id, new.sender_id, 'like', new.sender_id);
  end if;
  return new;
end;
$$;

drop trigger if exists likes_create_mutual_match on public.likes;
drop trigger if exists likes_create_notification on public.likes;
create trigger likes_create_notification after insert on public.likes
for each row execute function public.notify_profile_like();

create or replace function public.sync_swipe_and_create_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_one_id uuid;
  user_two_id uuid;
  created_match_id uuid;
  created_conversation_id uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.profile_decisions
    where sender_id = old.swiper_id and receiver_id = old.target_id;
    delete from public.likes
    where sender_id = old.swiper_id and receiver_id = old.target_id;
    return old;
  end if;

  if new.swiper_id is distinct from auth.uid()
    or not public.user_is_active(new.swiper_id)
    or not exists (
      select 1
      from public.profiles profile
      where profile.id = new.target_id
        and profile.discoverable
        and profile.account_status = 'active'
    ) then
    raise exception 'This profile is not available';
  end if;

  if public.users_are_blocked(new.swiper_id, new.target_id) then
    raise exception 'This profile is not available';
  end if;

  insert into public.profile_decisions (sender_id, receiver_id, action, created_at)
  values (new.swiper_id, new.target_id, new.action, new.created_at)
  on conflict (sender_id, receiver_id) do update
  set action = excluded.action, created_at = excluded.created_at;

  if new.action = 'like' then
    insert into public.likes (sender_id, receiver_id, created_at)
    values (new.swiper_id, new.target_id, new.created_at)
    on conflict (sender_id, receiver_id) do nothing;

    if exists (
      select 1
      from public.swipes reciprocal
      where reciprocal.swiper_id = new.target_id
        and reciprocal.target_id = new.swiper_id
        and reciprocal.action = 'like'
    ) then
      user_one_id := least(new.swiper_id, new.target_id);
      user_two_id := greatest(new.swiper_id, new.target_id);

      insert into public.matches (user_one, user_two)
      values (user_one_id, user_two_id)
      on conflict (user_one, user_two) do update set ended_at = null
      returning id into created_match_id;

      insert into public.conversations (match_id)
      values (created_match_id)
      on conflict (match_id) do update set match_id = excluded.match_id
      returning id into created_conversation_id;

      insert into public.conversation_members (conversation_id, user_id)
      values (created_conversation_id, user_one_id), (created_conversation_id, user_two_id)
      on conflict do nothing;

      insert into public.notifications (recipient_id, sender_id, type, reference_id)
      select user_one_id, user_two_id, 'match', created_match_id
      where coalesce((
        select preferences.matches_enabled
        from public.notification_preferences preferences
        where preferences.user_id = user_one_id
      ), true)
      union all
      select user_two_id, user_one_id, 'match', created_match_id
      where coalesce((
        select preferences.matches_enabled
        from public.notification_preferences preferences
        where preferences.user_id = user_two_id
      ), true);
    end if;
  else
    delete from public.likes
    where sender_id = new.swiper_id and receiver_id = new.target_id;
  end if;

  return new;
end;
$$;

drop trigger if exists swipes_sync_and_match on public.swipes;
create trigger swipes_sync_and_match
after insert or update or delete on public.swipes
for each row execute function public.sync_swipe_and_create_match();

create or replace function public.record_profile_decision(p_receiver_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  found_match_id uuid;
  found_conversation_id uuid;
begin
  if actor_id is null or not public.user_is_active(actor_id) then
    raise exception 'Sign in to continue';
  end if;
  if p_action is null or p_action not in ('like', 'pass') then
    raise exception 'Invalid profile decision';
  end if;
  if p_receiver_id = actor_id then
    raise exception 'You cannot react to your own profile';
  end if;
  if public.users_are_blocked(actor_id, p_receiver_id) then
    raise exception 'This profile is not available';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_receiver_id and discoverable and account_status = 'active'
  ) then
    raise exception 'This profile is not available';
  end if;

  insert into public.swipes (swiper_id, target_id, action)
  values (actor_id, p_receiver_id, p_action)
  on conflict (swiper_id, target_id) do update
  set action = excluded.action, created_at = now();

  if p_action = 'like' then
    select id into found_match_id
    from public.matches
    where user_one = least(actor_id, p_receiver_id)
      and user_two = greatest(actor_id, p_receiver_id)
      and ended_at is null;
    if found_match_id is not null then
      select conversation.id into found_conversation_id
      from public.conversations conversation
      where conversation.match_id = found_match_id;
    end if;
  end if;

  return jsonb_build_object('match_id', found_match_id, 'conversation_id', found_conversation_id);
end;
$$;

create or replace function public.undo_last_profile_decision()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  decision public.swipes%rowtype;
begin
  if actor_id is null or not public.user_is_active(actor_id) then
    raise exception 'Sign in to continue';
  end if;
  select * into decision
  from public.swipes
  where swiper_id = actor_id
  order by created_at desc limit 1;
  if decision.id is null then
    return jsonb_build_object('undone', false);
  end if;
  if exists (
    select 1 from public.matches
    where user_one = least(actor_id, decision.target_id)
      and user_two = greatest(actor_id, decision.target_id)
      and ended_at is null
  ) then
    return jsonb_build_object('undone', false);
  end if;
  delete from public.swipes where id = decision.id;
  return jsonb_build_object('undone', true, 'receiver_id', decision.target_id);
end;
$$;

alter table public.messages
  add column if not exists match_id uuid;

update public.messages message
set match_id = conversation.match_id
from public.conversations conversation
where conversation.id = message.conversation_id
  and message.match_id is distinct from conversation.match_id;

do $$
begin
  if exists (
    select 1 from public.messages where match_id is null
  ) then
    raise exception 'Could not associate every existing message with a match';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.messages'::regclass
      and conname = 'messages_match_id_fkey'
  ) then
    alter table public.messages
      add constraint messages_match_id_fkey
      foreign key (match_id) references public.matches (id) on delete cascade;
  end if;
end;
$$;

alter table public.messages
  alter column match_id set not null;

create index if not exists messages_match_created_idx
  on public.messages (match_id, created_at asc);

create or replace function public.assign_active_message_match()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  resolved_match_id uuid;
begin
  select conversation.match_id
  into resolved_match_id
  from public.conversations conversation
  join public.matches match on match.id = conversation.match_id
  where conversation.id = new.conversation_id
    and match.ended_at is null
    and (match.user_one = auth.uid() or match.user_two = auth.uid())
    and public.user_is_active(auth.uid())
    and public.is_conversation_member(conversation.id)
    and not public.users_are_blocked(match.user_one, match.user_two);

  if resolved_match_id is null then
    raise exception 'An active match is required to send a message';
  end if;

  new.match_id := resolved_match_id;
  return new;
end;
$$;

drop trigger if exists messages_assign_active_match on public.messages;
create trigger messages_assign_active_match
before insert on public.messages
for each row execute function public.assign_active_message_match();

drop policy if exists "Conversation participants can view messages" on public.messages;
create policy "Active match members can view messages"
on public.messages for select to authenticated
using (
  public.user_is_active(auth.uid())
  and exists (
    select 1
    from public.matches match
    where match.id = messages.match_id
      and match.ended_at is null
      and (match.user_one = auth.uid() or match.user_two = auth.uid())
      and not public.users_are_blocked(match.user_one, match.user_two)
  )
  and public.is_conversation_member(messages.conversation_id)
  and exists (
    select 1
    from public.conversations conversation
    where conversation.id = messages.conversation_id
      and conversation.match_id = messages.match_id
  )
  and not exists (
    select 1
    from public.conversation_members other
    where other.conversation_id = messages.conversation_id
      and other.user_id <> auth.uid()
      and (
        not public.user_is_active(other.user_id)
        or public.users_are_blocked(auth.uid(), other.user_id)
      )
  )
);

drop policy if exists "Conversation participants can send messages as themselves" on public.messages;
create policy "Active match members can send messages as themselves"
on public.messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and public.user_is_active(auth.uid())
  and public.is_conversation_member(conversation_id)
  and exists (
    select 1
    from public.matches match
    join public.conversations conversation on conversation.match_id = match.id
    where match.id = messages.match_id
      and conversation.id = messages.conversation_id
      and match.ended_at is null
      and (match.user_one = auth.uid() or match.user_two = auth.uid())
      and not public.users_are_blocked(match.user_one, match.user_two)
  )
  and exists (
    select 1
    from public.conversation_members other
    where other.conversation_id = messages.conversation_id
      and other.user_id <> auth.uid()
      and public.user_is_active(other.user_id)
      and not public.users_are_blocked(auth.uid(), other.user_id)
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-photos',
  'chat-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Active match members can read chat photos" on storage.objects;
create policy "Active match members can read chat photos"
on storage.objects for select to authenticated
using (
  (
    bucket_id = 'chat-photos'
    and array_length(storage.foldername(name), 1) = 2
    and exists (
      select 1
      from public.matches match
      where match.id::text = (storage.foldername(name))[1]
        and match.ended_at is null
        and (match.user_one = auth.uid() or match.user_two = auth.uid())
        and public.user_is_active(auth.uid())
        and not public.users_are_blocked(match.user_one, match.user_two)
    )
    and exists (
      select 1
      from public.conversation_members member
      join public.conversations conversation on conversation.id = member.conversation_id
      where conversation.match_id::text = (storage.foldername(name))[1]
        and member.user_id = auth.uid()
    )
  )
  or (
    bucket_id = 'chat-photos'
    and array_length(storage.foldername(name), 1) = 2
    and public.user_is_admin(auth.uid())
    and exists (
      select 1
      from public.reports report
      join public.messages message on message.id = report.message_id
      where message.image_url = storage.objects.name
        and message.match_id::text = (storage.foldername(name))[1]
    )
  )
);

drop policy if exists "Active match members can upload chat photos" on storage.objects;
create policy "Active match members can upload chat photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-photos'
  and array_length(storage.foldername(name), 1) = 2
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1
    from public.matches match
    where match.id::text = (storage.foldername(name))[1]
      and match.ended_at is null
      and (match.user_one = auth.uid() or match.user_two = auth.uid())
      and public.user_is_active(auth.uid())
      and not public.users_are_blocked(match.user_one, match.user_two)
  )
  and exists (
    select 1
    from public.conversation_members member
    join public.conversations conversation on conversation.id = member.conversation_id
    where conversation.match_id::text = (storage.foldername(name))[1]
      and member.user_id = auth.uid()
  )
);

drop policy if exists "Users can delete their own chat photos" on storage.objects;
create policy "Users can delete their own chat photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'chat-photos'
  and array_length(storage.foldername(name), 1) = 2
  and (storage.foldername(name))[2] = auth.uid()::text
);
