create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate_username text;
  fallback_suffix text := '';
  compact_user_id text := replace(new.id::text, '-', '');
  created_profile_id uuid;
  attempt integer := 0;
  new_display_name text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60), '');
begin
  candidate_username := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if char_length(candidate_username) not between 3 and 24
    or candidate_username !~ '^[a-z0-9._]+$' then
    candidate_username := null;
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, candidate_username, new_display_name)
  on conflict do nothing
  returning id into created_profile_id;

  if created_profile_id is not null
    or exists (select 1 from public.profiles p where p.id = new.id) then
    return new;
  end if;

  loop
    fallback_suffix := case when attempt = 0 then '' else '_' || attempt::text end;
    candidate_username := 'member_' || left(compact_user_id, 16 - char_length(fallback_suffix)) || fallback_suffix;
    insert into public.profiles (id, username, display_name)
    values (new.id, candidate_username, new_display_name)
    on conflict do nothing
    returning id into created_profile_id;
    exit when created_profile_id is not null
      or exists (select 1 from public.profiles p where p.id = new.id);
    attempt := attempt + 1;
  end loop;

  return new;
end;
$$;

do $$
declare
  missing_user record;
  candidate_username text;
  fallback_suffix text;
  compact_user_id text;
  created_profile_id uuid;
  attempt integer;
begin
  for missing_user in
    select u.id, u.raw_user_meta_data
    from auth.users u
    left join public.profiles p on p.id = u.id
    where p.id is null
    order by u.created_at, u.id
  loop
    candidate_username := lower(btrim(coalesce(missing_user.raw_user_meta_data ->> 'username', '')));
    if char_length(candidate_username) not between 3 and 24
      or candidate_username !~ '^[a-z0-9._]+$'
      or exists (select 1 from public.profiles p where lower(p.username) = candidate_username) then
      candidate_username := null;
    end if;

    insert into public.profiles (id, username, display_name)
    values (
      missing_user.id,
      candidate_username,
      nullif(left(btrim(coalesce(missing_user.raw_user_meta_data ->> 'display_name', '')), 60), '')
    )
    on conflict do nothing
    returning id into created_profile_id;

    if created_profile_id is not null
      or exists (select 1 from public.profiles p where p.id = missing_user.id) then
      continue;
    end if;

    compact_user_id := replace(missing_user.id::text, '-', '');
    attempt := 0;
    loop
      fallback_suffix := case when attempt = 0 then '' else '_' || attempt::text end;
      candidate_username := 'member_' || left(compact_user_id, 16 - char_length(fallback_suffix)) || fallback_suffix;
      insert into public.profiles (id, username, display_name)
      values (
        missing_user.id,
        candidate_username,
        nullif(left(btrim(coalesce(missing_user.raw_user_meta_data ->> 'display_name', '')), 60), '')
      )
      on conflict do nothing
      returning id into created_profile_id;
      exit when created_profile_id is not null
        or exists (select 1 from public.profiles p where p.id = missing_user.id);
      attempt := attempt + 1;
    end loop;
  end loop;
end;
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
      or (p.birthday is not null and p.birthday <= (current_date - interval '18 years')::date)
    )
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

drop function if exists public.get_discover_profiles(integer, integer, text, text, integer);

create function public.get_discover_profiles(
  p_min_age integer default null,
  p_max_age integer default null,
  p_location text default null,
  p_intention text default null,
  p_limit integer default 20,
  p_offset integer default 0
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
    and p.birthday is not null
    and p.birthday <= (current_date - interval '18 years')::date
    and not public.users_are_blocked(auth.uid(), p.id)
    and not exists (
      select 1 from public.profile_decisions d
      where d.sender_id = auth.uid() and d.receiver_id = p.id
    )
    and (p_min_age is null or extract(year from age(current_date, p.birthday)) >= p_min_age)
    and (p_max_age is null or extract(year from age(current_date, p.birthday)) <= p_max_age)
    and (nullif(btrim(p_location), '') is null or p.location ilike '%' || btrim(p_location) || '%')
    and (nullif(btrim(p_intention), '') is null or p.intention = btrim(p_intention))
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end;
$$;

revoke all on function public.get_discover_profiles(integer, integer, text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.get_discover_profiles(integer, integer, text, text, integer, integer)
  to authenticated;

drop policy if exists "Profiles are visible to their owner, admins, and eligible members" on public.profiles;
create policy "Profiles are visible to their owner, admins, and eligible members"
on public.profiles for select to authenticated
using (
  id = auth.uid()
  or public.user_is_admin(auth.uid())
  or (
    public.user_is_active(auth.uid())
    and discoverable
    and account_status = 'active'
    and birthday is not null
    and birthday <= (current_date - interval '18 years')::date
    and not public.users_are_blocked(auth.uid(), id)
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Eligible members can read discoverable profile photos" on storage.objects;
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
        or (
          p.discoverable
          and p.birthday is not null
          and p.birthday <= (current_date - interval '18 years')::date
          and not public.users_are_blocked(auth.uid(), p.id)
        )
      )
  )
);

drop policy if exists "Users can update photos in their own profile folder" on storage.objects;
create policy "Users can update photos in their own profile folder"
on storage.objects for update to authenticated
using (
  bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.user_is_active(auth.uid())
)
with check (
  bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.user_is_active(auth.uid())
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
    ) then
    execute 'alter publication supabase_realtime add table public.profiles';
  end if;
end;
$$;
