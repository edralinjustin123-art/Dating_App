create or replace function public.get_discover_profiles(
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
    and p.profile_photo is not null
    and length(btrim(p.profile_photo)) > 0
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
