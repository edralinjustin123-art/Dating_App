create or replace function public.create_match_for_mutual_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_match_id uuid;
  created_conversation_id uuid;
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
      select np.matches_enabled from public.notification_preferences np
      where np.user_id = user_one_id
    ), true)
    union all
    select user_two_id, user_one_id, 'match', created_match_id
    where coalesce((
      select np.matches_enabled from public.notification_preferences np
      where np.user_id = user_two_id
    ), true);
  end if;
  return new;
end;
$$;
