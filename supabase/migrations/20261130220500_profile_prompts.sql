alter table public.profiles
  add column if not exists profile_prompt_question text,
  add column if not exists profile_prompt_answer text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_prompt_question_length'
  ) then
    alter table public.profiles
      add constraint profiles_prompt_question_length
      check (profile_prompt_question is null or char_length(profile_prompt_question) <= 80);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_prompt_answer_length'
  ) then
    alter table public.profiles
      add constraint profiles_prompt_answer_length
      check (profile_prompt_answer is null or char_length(profile_prompt_answer) <= 250);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_prompt_pair'
  ) then
    alter table public.profiles
      add constraint profiles_prompt_pair
      check (
        (profile_prompt_question is null and profile_prompt_answer is null)
        or (
          profile_prompt_question is not null
          and profile_prompt_answer is not null
          and char_length(btrim(profile_prompt_answer)) > 0
        )
      );
  end if;
end;
$$;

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
  updated_at timestamptz,
  profile_prompt_question text,
  profile_prompt_answer text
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
    p.updated_at,
    p.profile_prompt_question,
    p.profile_prompt_answer
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.get_my_profile() from public, anon, authenticated;
grant execute on function public.get_my_profile() to authenticated;

drop function public.get_public_profile(uuid);

create function public.get_public_profile(p_profile_id uuid)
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
  updated_at timestamptz,
  profile_prompt_question text,
  profile_prompt_answer text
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
    p.profile_photo, p.photos, p.discoverable, p.created_at, p.updated_at,
    p.profile_prompt_question, p.profile_prompt_answer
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

revoke all on function public.get_public_profile(uuid) from public, anon, authenticated;
grant execute on function public.get_public_profile(uuid) to authenticated;

notify pgrst, 'reload schema';
