drop function public.get_my_profile();

create function public.get_my_profile()
returns table (
  id uuid,
  username text,
  display_name text,
  birthday date,
  gender text,
  bio text,
  intention text,
  interests text[],
  hobbies text[],
  location text,
  profile_photo text,
  photos text[],
  discoverable boolean,
  account_status text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.username,
    p.display_name,
    p.birthday,
    p.gender,
    p.bio,
    p.intention,
    p.interests,
    p.hobbies,
    p.location,
    p.profile_photo,
    p.photos,
    p.discoverable,
    p.account_status,
    p.created_at,
    p.updated_at
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.get_my_profile() from public, anon, authenticated;
grant execute on function public.get_my_profile() to authenticated;
