create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique,
  display_name text,
  birthday date,
  gender text,
  bio text,
  intention text,
  interests text[] not null default '{}',
  hobbies text[] not null default '{}',
  location text,
  profile_photo text,
  photos text[] not null default '{}',
  discoverable boolean not null default true,
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (username is null or char_length(username) between 3 and 24),
  constraint profiles_username_format check (username is null or username ~ '^[a-z0-9._]+$'),
  constraint profiles_display_name_length check (display_name is null or char_length(display_name) <= 60),
  constraint profiles_bio_length check (bio is null or char_length(bio) <= 500)
);

create unique index profiles_username_lower_idx on public.profiles (lower(username)) where username is not null;
create index profiles_discoverable_created_idx on public.profiles (created_at desc) where discoverable;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'moderator')),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint blocks_not_self check (blocker_id <> blocked_id),
  unique (blocker_id, blocked_id)
);

create index blocks_blocked_idx on public.blocks (blocked_id, blocker_id);

create table public.profile_decisions (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  receiver_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('like', 'pass')),
  created_at timestamptz not null default now(),
  constraint profile_decisions_not_self check (sender_id <> receiver_id),
  unique (sender_id, receiver_id)
);

create index profile_decisions_sender_created_idx on public.profile_decisions (sender_id, created_at desc);

create table public.likes (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  receiver_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint likes_not_self check (sender_id <> receiver_id),
  unique (sender_id, receiver_id)
);

create index likes_receiver_created_idx on public.likes (receiver_id, created_at desc);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_one uuid not null references auth.users (id) on delete cascade,
  user_two uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint matches_users_sorted check (user_one < user_two),
  unique (user_one, user_two)
);

create index matches_user_one_idx on public.matches (user_one, created_at desc);
create index matches_user_two_idx on public.matches (user_two, created_at desc);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index conversation_members_user_idx on public.conversation_members (user_id, conversation_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  content text,
  image_url text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint messages_content_or_image check (
    (content is not null and char_length(btrim(content)) between 1 and 2000)
    or image_url is not null
  )
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_unread_idx on public.messages (conversation_id, sender_id) where read_at is null;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  sender_id uuid references auth.users (id) on delete set null,
  type text not null check (type in ('like', 'match', 'message', 'profile')),
  reference_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_recipient_created_idx on public.notifications (recipient_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reported_user_id uuid not null references auth.users (id) on delete cascade,
  message_id uuid references public.messages (id) on delete set null,
  reason text not null check (reason in ('fake_profile', 'harassment', 'spam', 'underage', 'inappropriate_content', 'other')),
  details text,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  constraint reports_not_self check (reporter_id <> reported_user_id),
  constraint reports_details_length check (details is null or char_length(details) <= 2000)
);

create index reports_status_created_idx on public.reports (status, created_at desc);

create table public.discovery_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  min_age smallint not null default 18 check (min_age >= 18),
  max_age smallint not null default 99 check (max_age >= min_age and max_age <= 99),
  max_distance integer not null default 100 check (max_distance between 1 and 1000),
  location text,
  intentions text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  likes_enabled boolean not null default true,
  matches_enabled boolean not null default true,
  messages_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('welcome_message', '"Find. Match. Connect."'::jsonb),
  ('announcement_text', '""'::jsonb)
on conflict (key) do nothing;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();

create trigger notification_preferences_touch_updated_at before update on public.notification_preferences
for each row execute function public.touch_updated_at();

create trigger app_settings_touch_updated_at before update on public.app_settings
for each row execute function public.touch_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  generated_username text;
begin
  generated_username := coalesce(
    nullif(lower(btrim(new.raw_user_meta_data ->> 'username')), ''),
    'member_' || left(replace(new.id::text, '-', ''), 12)
  );
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    generated_username,
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_auth_user();

do $$
declare
  existing_user record;
  candidate_username text;
  compact_user_id text;
  suffix integer;
begin
  for existing_user in
    select u.id, u.raw_user_meta_data, u.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    where p.id is null
    order by u.created_at, u.id
  loop
    candidate_username := nullif(lower(btrim(existing_user.raw_user_meta_data ->> 'username')), '');
    if candidate_username is null
      or char_length(candidate_username) not between 3 and 24
      or candidate_username !~ '^[a-z0-9._]+$'
      or exists (select 1 from public.profiles p where lower(p.username) = candidate_username)
    then
      compact_user_id := replace(existing_user.id::text, '-', '');
      candidate_username := 'member_' || left(compact_user_id, 12);
      suffix := 0;
      while exists (select 1 from public.profiles p where lower(p.username) = candidate_username) loop
        suffix := suffix + 1;
        candidate_username := 'member_' || left(compact_user_id, 15 - char_length(suffix::text)) || '_' || suffix::text;
      end loop;
    end if;

    insert into public.profiles (id, username, display_name)
    values (
      existing_user.id,
      candidate_username,
      nullif(left(btrim(coalesce(existing_user.raw_user_meta_data ->> 'display_name', '')), 60), '')
    )
    on conflict (id) do nothing;
  end loop;
end;
$$;

create or replace function public.user_is_admin(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = p_user_id and role in ('admin', 'moderator')
  );
$$;

create or replace function public.user_is_active(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user_id and account_status = 'active'
  );
$$;

create or replace function public.users_are_blocked(p_one uuid, p_two uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_one and blocked_id = p_two)
       or (blocker_id = p_two and blocked_id = p_one)
  );
$$;

create or replace function public.get_my_profile()
returns setof public.profiles
language sql
stable
security definer
set search_path = ''
as $$
  select p.* from public.profiles p where p.id = auth.uid();
$$;

create or replace function public.get_public_profile(p_profile_id uuid)
returns table (
  id uuid,
  username text,
  display_name text,
  age integer,
  gender text,
  bio text,
  intention text,
  interests text[],
  hobbies text[],
  location text,
  profile_photo text,
  photos text[],
  discoverable boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.user_is_active(auth.uid()) then
    raise exception 'Sign in to continue';
  end if;
  return query
  select p.id, p.username, p.display_name,
    extract(year from age(current_date, p.birthday))::integer,
    p.gender, p.bio, p.intention, p.interests, p.hobbies, p.location,
    p.profile_photo, p.photos, p.discoverable, p.created_at, p.updated_at
  from public.profiles p
  where p.id = p_profile_id
    and (p.account_status = 'active' or public.user_is_admin(auth.uid()))
    and not public.users_are_blocked(auth.uid(), p.id)
    and (
      p.id = auth.uid()
      or public.user_is_admin(auth.uid())
      or (p.account_status = 'active' and p.discoverable)
      or exists (
        select 1 from public.likes l
        where (l.sender_id = auth.uid() and l.receiver_id = p.id)
           or (l.receiver_id = auth.uid() and l.sender_id = p.id)
      )
      or exists (
        select 1 from public.matches m
        where m.user_one = least(auth.uid(), p.id)
          and m.user_two = greatest(auth.uid(), p.id)
          and m.ended_at is null
      )
    );
end;
$$;

create or replace function public.get_discover_profiles(
  p_min_age integer default null,
  p_max_age integer default null,
  p_location text default null,
  p_intention text default null,
  p_limit integer default 20
)
returns table (
  id uuid,
  username text,
  display_name text,
  age integer,
  gender text,
  bio text,
  intention text,
  interests text[],
  hobbies text[],
  location text,
  profile_photo text,
  photos text[],
  discoverable boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.user_is_active(auth.uid()) then
    raise exception 'Sign in to continue';
  end if;
  if (p_min_age is not null and (p_min_age < 18 or p_min_age > 99))
    or (p_max_age is not null and (p_max_age > 99 or p_max_age < coalesce(p_min_age, 18))) then
    raise exception 'Invalid age range';
  end if;
  return query
  select p.id, p.username, p.display_name,
    extract(year from age(current_date, p.birthday))::integer,
    p.gender, p.bio, p.intention, p.interests, p.hobbies, p.location,
    p.profile_photo, p.photos, p.discoverable, p.created_at, p.updated_at
  from public.profiles p
  where p.id <> auth.uid()
    and p.account_status = 'active'
    and p.discoverable
    and p.display_name is not null
    and p.birthday is not null
    and cardinality(p.interests) >= 3
    and not public.users_are_blocked(auth.uid(), p.id)
    and not exists (
      select 1 from public.profile_decisions d
      where d.sender_id = auth.uid() and d.receiver_id = p.id
    )
    and (p_min_age is null or extract(year from age(current_date, p.birthday)) >= p_min_age)
    and (p_max_age is null or extract(year from age(current_date, p.birthday)) <= p_max_age)
    and (nullif(btrim(p_location), '') is null or p.location ilike '%' || btrim(p_location) || '%')
    and (nullif(btrim(p_intention), '') is null or p.intention = btrim(p_intention))
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

create or replace function public.is_conversation_member(p_conversation_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = p_conversation_id and user_id = p_user_id
  );
$$;

create or replace function public.enforce_adult_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.birthday is not null and new.birthday > (current_date - interval '18 years')::date then
    raise exception 'DateMate is only available to adults aged 18 or older';
  end if;
  return new;
end;
$$;

create trigger profiles_require_adult before insert or update of birthday on public.profiles
for each row execute function public.enforce_adult_profile();

create or replace function public.create_match_for_mutual_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  match_id uuid;
  conversation_id uuid;
  user_one_id uuid;
  user_two_id uuid;
begin
  if public.users_are_blocked(new.sender_id, new.receiver_id) then
    raise exception 'This profile is not available';
  end if;

  if coalesce((
    select np.likes_enabled from public.notification_preferences np
    where np.user_id = new.receiver_id
  ), true) then
    insert into public.notifications (recipient_id, sender_id, type, reference_id)
    values (new.receiver_id, new.sender_id, 'like', new.sender_id);
  end if;

  if exists (
    select 1 from public.likes
    where sender_id = new.receiver_id and receiver_id = new.sender_id
  ) then
    user_one_id := least(new.sender_id, new.receiver_id);
    user_two_id := greatest(new.sender_id, new.receiver_id);

    insert into public.matches (user_one, user_two)
    values (user_one_id, user_two_id)
    on conflict (user_one, user_two) do update set ended_at = null
    returning id into match_id;

    insert into public.conversations (match_id)
    values (match_id)
    on conflict (match_id) do update set match_id = excluded.match_id
    returning id into conversation_id;

    insert into public.conversation_members (conversation_id, user_id)
    values (conversation_id, user_one_id), (conversation_id, user_two_id)
    on conflict do nothing;

    insert into public.notifications (recipient_id, sender_id, type, reference_id)
    select user_one_id, user_two_id, 'match', match_id
    where coalesce((
      select np.matches_enabled from public.notification_preferences np
      where np.user_id = user_one_id
    ), true)
    union all
    select user_two_id, user_one_id, 'match', match_id
    where coalesce((
      select np.matches_enabled from public.notification_preferences np
      where np.user_id = user_two_id
    ), true);
  end if;
  return new;
end;
$$;

create trigger likes_create_mutual_match after insert on public.likes
for each row execute function public.create_match_for_mutual_like();

create or replace function public.end_matches_when_blocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.matches set ended_at = coalesce(ended_at, now())
  where user_one = least(new.blocker_id, new.blocked_id)
    and user_two = greatest(new.blocker_id, new.blocked_id);
  return new;
end;
$$;

create trigger blocks_end_matches after insert on public.blocks
for each row execute function public.end_matches_when_blocked();

create or replace function public.notify_conversation_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient uuid;
begin
  select cm.user_id into recipient
  from public.conversation_members cm
  where cm.conversation_id = new.conversation_id
    and cm.user_id <> new.sender_id
  limit 1;
  if recipient is not null
    and not public.users_are_blocked(new.sender_id, recipient)
    and coalesce((
      select np.messages_enabled from public.notification_preferences np
      where np.user_id = recipient
    ), true)
  then
    insert into public.notifications (recipient_id, sender_id, type, reference_id)
    values (recipient, new.sender_id, 'message', new.conversation_id);
  end if;
  return new;
end;
$$;

create trigger messages_create_notification after insert on public.messages
for each row execute function public.notify_conversation_message();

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
  if p_action not in ('like', 'pass') then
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

  insert into public.profile_decisions (sender_id, receiver_id, action)
  values (actor_id, p_receiver_id, p_action)
  on conflict (sender_id, receiver_id)
  do update set action = excluded.action, created_at = now();

  if p_action = 'like' then
    insert into public.likes (sender_id, receiver_id)
    values (actor_id, p_receiver_id)
    on conflict (sender_id, receiver_id) do nothing;
    select id into found_match_id from public.matches
    where user_one = least(actor_id, p_receiver_id)
      and user_two = greatest(actor_id, p_receiver_id)
      and ended_at is null;
    if found_match_id is not null then
      select c.id into found_conversation_id from public.conversations c
      where c.match_id = found_match_id;
    end if;
  else
    delete from public.likes where sender_id = actor_id and receiver_id = p_receiver_id;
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
  decision public.profile_decisions%rowtype;
begin
  if actor_id is null or not public.user_is_active(actor_id) then
    raise exception 'Sign in to continue';
  end if;
  select * into decision from public.profile_decisions
  where sender_id = actor_id
  order by created_at desc limit 1;
  if decision.id is null then
    return jsonb_build_object('undone', false);
  end if;
  if exists (
    select 1 from public.matches
    where user_one = least(actor_id, decision.receiver_id)
      and user_two = greatest(actor_id, decision.receiver_id)
      and ended_at is null
  ) then
    return jsonb_build_object('undone', false);
  end if;
  delete from public.profile_decisions where id = decision.id;
  delete from public.likes where sender_id = actor_id and receiver_id = decision.receiver_id;
  return jsonb_build_object('undone', true, 'receiver_id', decision.receiver_id);
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_conversation_member(p_conversation_id) then
    raise exception 'Conversation is not available';
  end if;
  update public.messages set read_at = now()
  where conversation_id = p_conversation_id
    and sender_id <> auth.uid()
    and read_at is null;
end;
$$;

create or replace function public.mark_notifications_read(p_notification_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to continue';
  end if;
  update public.notifications set is_read = true
  where recipient_id = auth.uid()
    and (p_notification_id is null or id = p_notification_id);
end;
$$;

create or replace function public.end_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.matches set ended_at = now()
  where id = p_match_id
    and (user_one = auth.uid() or user_two = auth.uid());
  if not found then
    raise exception 'Match is not available';
  end if;
end;
$$;

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  total_users bigint;
  active_users bigint;
  new_users bigint;
  total_matches bigint;
  total_messages bigint;
  open_reports bigint;
  reported_accounts bigint;
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  select count(*) into total_users from public.profiles;
  select count(*) into active_users from public.profiles where account_status = 'active';
  select count(*) into new_users from public.profiles where created_at >= now() - interval '30 days';
  select count(*) into total_matches from public.matches where ended_at is null;
  select count(*) into total_messages from public.messages;
  select count(*) into open_reports from public.reports where status in ('open', 'reviewing');
  select count(distinct reported_user_id) into reported_accounts from public.reports where status in ('open', 'reviewing');
  return jsonb_build_object(
    'total_users', total_users,
    'active_users', active_users,
    'new_users_30_days', new_users,
    'active_matches', total_matches,
    'total_messages', total_messages,
    'open_reports', open_reports,
    'reported_accounts', reported_accounts
  );
end;
$$;

create or replace function public.admin_get_reports()
returns table (
  id uuid,
  reporter_id uuid,
  reporter_name text,
  reported_user_id uuid,
  reported_name text,
  message_id uuid,
  message_content text,
  message_image_path text,
  reason text,
  details text,
  status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  return query
  select r.id, r.reporter_id,
    coalesce(reporter.display_name, reporter.username, 'DateMate member'),
    r.reported_user_id,
    coalesce(reported.display_name, reported.username, 'DateMate member'),
    r.message_id, m.content, m.image_url, r.reason, r.details, r.status, r.created_at
  from public.reports r
  left join public.profiles reporter on reporter.id = r.reporter_id
  left join public.profiles reported on reported.id = r.reported_user_id
  left join public.messages m on m.id = r.message_id
  order by r.created_at desc
  limit 100;
end;
$$;

create or replace function public.admin_set_account_status(p_user_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  if p_status not in ('active', 'suspended') or p_user_id = auth.uid() then
    raise exception 'Invalid account status';
  end if;
  update public.profiles set account_status = p_status where id = p_user_id;
  if not found then
    raise exception 'User not found';
  end if;
  if p_status = 'suspended' then
    update public.matches set ended_at = coalesce(ended_at, now())
    where ended_at is null and (user_one = p_user_id or user_two = p_user_id);
  end if;
end;
$$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.blocks enable row level security;
alter table public.profile_decisions enable row level security;
alter table public.likes enable row level security;
alter table public.matches enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.discovery_preferences enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.app_settings enable row level security;

create policy "Profiles are visible to their owner, admins, and eligible members"
on public.profiles for select to authenticated
using (
  id = auth.uid()
  or public.user_is_admin(auth.uid())
  or (
    public.user_is_active(auth.uid())
    and
      discoverable
      and account_status = 'active'
      and not public.users_are_blocked(auth.uid(), id)
  )
);

create policy "Users can create their own profile"
on public.profiles for insert to authenticated
with check (id = auth.uid() and account_status = 'active');

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using (id = auth.uid() and public.user_is_active(auth.uid()))
with check (id = auth.uid() and account_status = 'active');

create policy "Users can delete their own profile"
on public.profiles for delete to authenticated
using (id = auth.uid());

create policy "Users can read their own role"
on public.user_roles for select to authenticated
using (user_id = auth.uid() or public.user_is_admin(auth.uid()));

create policy "Users can view their own blocks"
on public.blocks for select to authenticated
using (blocker_id = auth.uid());

create policy "Users can create their own blocks"
on public.blocks for insert to authenticated
with check (blocker_id = auth.uid() and public.user_is_active(auth.uid()));

create policy "Users can remove their own blocks"
on public.blocks for delete to authenticated
using (blocker_id = auth.uid());

create policy "Users can view their own profile decisions"
on public.profile_decisions for select to authenticated
using (sender_id = auth.uid());

create policy "Users can view likes they sent or received"
on public.likes for select to authenticated
using (
  public.user_is_active(auth.uid())
  and (sender_id = auth.uid() or receiver_id = auth.uid())
  and not public.users_are_blocked(sender_id, receiver_id)
);

create policy "Matched users can view their matches"
on public.matches for select to authenticated
using (
  public.user_is_active(auth.uid())
  and (user_one = auth.uid() or user_two = auth.uid())
  and not public.users_are_blocked(user_one, user_two)
);

create policy "Conversation participants can view conversations"
on public.conversations for select to authenticated
using (
  public.user_is_active(auth.uid())
  and public.is_conversation_member(id)
  and exists (
    select 1 from public.matches m
    where m.id = conversations.match_id
      and m.ended_at is null
      and not public.users_are_blocked(m.user_one, m.user_two)
  )
);

create policy "Conversation participants can view members"
on public.conversation_members for select to authenticated
using (
  public.user_is_active(auth.uid())
  and public.is_conversation_member(conversation_id)
  and exists (
    select 1 from public.conversations c
    join public.matches m on m.id = c.match_id
    where c.id = conversation_members.conversation_id
      and m.ended_at is null
      and not public.users_are_blocked(m.user_one, m.user_two)
  )
);

create policy "Conversation participants can view messages"
on public.messages for select to authenticated
using (
  public.user_is_active(auth.uid())
  and public.is_conversation_member(conversation_id)
  and exists (
    select 1 from public.conversations c
    join public.matches m on m.id = c.match_id
    where c.id = messages.conversation_id
      and m.ended_at is null
      and not public.users_are_blocked(m.user_one, m.user_two)
  )
  and not exists (
    select 1 from public.conversation_members other
    where other.conversation_id = messages.conversation_id
      and other.user_id <> auth.uid()
      and (
        not public.user_is_active(other.user_id)
        or public.users_are_blocked(auth.uid(), other.user_id)
      )
  )
);

create policy "Conversation participants can send messages as themselves"
on public.messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and public.user_is_active(auth.uid())
  and public.is_conversation_member(conversation_id)
  and exists (
    select 1 from public.conversations c
    join public.matches m on m.id = c.match_id
    where c.id = messages.conversation_id and m.ended_at is null
  )
  and exists (
    select 1 from public.conversation_members other
    where other.conversation_id = messages.conversation_id
      and other.user_id <> auth.uid()
      and public.user_is_active(other.user_id)
      and not public.users_are_blocked(auth.uid(), other.user_id)
  )
);

create policy "Users can view their notifications"
on public.notifications for select to authenticated
using (recipient_id = auth.uid() and public.user_is_active(auth.uid()));

create policy "Users can view their reports and admins can view all reports"
on public.reports for select to authenticated
using (reporter_id = auth.uid() or public.user_is_admin(auth.uid()));

create policy "Users can file reports as themselves"
on public.reports for insert to authenticated
with check (reporter_id = auth.uid() and public.user_is_active(auth.uid()));

create policy "Admins can review reports"
on public.reports for update to authenticated
using (public.user_is_admin(auth.uid()))
with check (public.user_is_admin(auth.uid()));

create policy "Users can read their discovery preferences"
on public.discovery_preferences for select to authenticated
using (user_id = auth.uid());

create policy "Users can create their discovery preferences"
on public.discovery_preferences for insert to authenticated
with check (user_id = auth.uid() and public.user_is_active(auth.uid()));

create policy "Users can update their discovery preferences"
on public.discovery_preferences for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Users can read their notification preferences"
on public.notification_preferences for select to authenticated
using (user_id = auth.uid());

create policy "Users can create their notification preferences"
on public.notification_preferences for insert to authenticated
with check (user_id = auth.uid());

create policy "Users can update their notification preferences"
on public.notification_preferences for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Signed in users can read application settings"
on public.app_settings for select to authenticated
using (true);

create policy "Admins can manage application settings"
on public.app_settings for all to authenticated
using (public.user_is_admin(auth.uid()))
with check (public.user_is_admin(auth.uid()));

revoke all on public.user_roles from anon, authenticated;
grant select on public.user_roles to authenticated;
revoke all on public.profiles from anon, authenticated;
grant select (id, username, display_name, gender, bio, intention, interests, hobbies,
  location, profile_photo, photos, discoverable, account_status, created_at, updated_at)
  on public.profiles to authenticated;
grant insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select on public.profile_decisions, public.likes, public.matches, public.conversations,
  public.conversation_members, public.messages, public.notifications, public.reports,
  public.discovery_preferences to authenticated;
grant insert on public.messages, public.reports, public.discovery_preferences to authenticated;
grant update on public.reports, public.discovery_preferences to authenticated;
grant select, insert, update on public.notification_preferences to authenticated;
grant select, insert, update, delete on public.app_settings to authenticated;

grant execute on function public.record_profile_decision(uuid, text) to authenticated;
revoke all on function public.get_my_profile() from public, anon, authenticated;
grant execute on function public.get_my_profile() to authenticated;
revoke all on function public.get_public_profile(uuid) from public, anon, authenticated;
grant execute on function public.get_public_profile(uuid) to authenticated;
revoke all on function public.get_discover_profiles(integer, integer, text, text, integer) from public, anon, authenticated;
grant execute on function public.get_discover_profiles(integer, integer, text, text, integer) to authenticated;
grant execute on function public.undo_last_profile_decision() to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.mark_notifications_read(uuid) to authenticated;
grant execute on function public.end_match(uuid) to authenticated;
grant execute on function public.admin_dashboard_stats() to authenticated;
revoke all on function public.admin_get_reports() from public, anon, authenticated;
grant execute on function public.admin_get_reports() to authenticated;
grant execute on function public.admin_set_account_status(uuid, text) to authenticated;
grant execute on function public.user_is_admin(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-photos', 'profile-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat-images', 'chat-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
    ) then
      execute 'alter publication supabase_realtime add table public.messages';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'
    ) then
      execute 'alter publication supabase_realtime add table public.matches';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
    ) then
      execute 'alter publication supabase_realtime add table public.notifications';
    end if;
  end if;
end;
$$;

create policy "Eligible members can read discoverable profile photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-photos'
  and exists (
    select 1 from public.profiles p
    where p.id::text = (storage.foldername(name))[1]
      and p.account_status = 'active'
      and (
        p.id = auth.uid()
        or public.user_is_admin(auth.uid())
        or (p.discoverable and not public.users_are_blocked(auth.uid(), p.id))
      )
  )
);

create policy "Users can upload photos to their own profile folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.user_is_active(auth.uid())
);

create policy "Users can delete photos from their own profile folder"
on storage.objects for delete to authenticated
using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Conversation members can read chat images"
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-images'
  and public.user_is_active(auth.uid())
  and public.is_conversation_member((storage.foldername(name))[1]::uuid)
  and exists (
    select 1 from public.conversations c
    join public.matches m on m.id = c.match_id
    where c.id = (storage.foldername(name))[1]::uuid
      and m.ended_at is null
      and not public.users_are_blocked(m.user_one, m.user_two)
  )
  and exists (
    select 1 from public.conversation_members other
    where other.conversation_id = (storage.foldername(name))[1]::uuid
      and other.user_id <> auth.uid()
      and public.user_is_active(other.user_id)
      and not public.users_are_blocked(auth.uid(), other.user_id)
  )
  or (
    bucket_id = 'chat-images'
    and public.user_is_admin(auth.uid())
    and exists (
      select 1 from public.reports r
      join public.messages m on m.id = r.message_id
      where m.image_url = storage.objects.name
    )
  )
);

create policy "Conversation members can upload chat images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-images'
  and (storage.foldername(name))[2] = auth.uid()::text
  and public.user_is_active(auth.uid())
  and public.is_conversation_member((storage.foldername(name))[1]::uuid)
  and exists (
    select 1 from public.conversations c
    join public.matches m on m.id = c.match_id
    where c.id = (storage.foldername(name))[1]::uuid
      and m.ended_at is null
      and not public.users_are_blocked(m.user_one, m.user_two)
  )
  and exists (
    select 1 from public.conversation_members other
    where other.conversation_id = (storage.foldername(name))[1]::uuid
      and other.user_id <> auth.uid()
      and public.user_is_active(other.user_id)
      and not public.users_are_blocked(auth.uid(), other.user_id)
  )
);

create policy "Users can delete their own chat images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'chat-images'
  and (storage.foldername(name))[2] = auth.uid()::text
  and public.is_conversation_member((storage.foldername(name))[1]::uuid)
);
