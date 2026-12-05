create function public.get_conversation_previews()
returns table (
  conversation_id uuid,
  match_id uuid,
  conversation_created_at timestamptz,
  matched_user_id uuid,
  display_name text,
  username text,
  profile_photo text,
  last_message_id uuid,
  last_message_content text,
  last_message_sender_id uuid,
  last_message_read_at timestamptz,
  last_message_created_at timestamptz,
  unread_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    conversation.id,
    conversation.match_id,
    conversation.created_at,
    other_member.user_id,
    other_profile.display_name,
    other_profile.username,
    other_profile.profile_photo,
    latest_message.id,
    latest_message.content,
    latest_message.sender_id,
    latest_message.read_at,
    latest_message.created_at,
    unread_messages.count
  from public.conversation_members current_member
  join public.conversations conversation
    on conversation.id = current_member.conversation_id
  join public.matches match
    on match.id = conversation.match_id
  join public.conversation_members other_member
    on other_member.conversation_id = conversation.id
   and (
     (match.user_one = auth.uid() and other_member.user_id = match.user_two)
     or (match.user_two = auth.uid() and other_member.user_id = match.user_one)
   )
  join public.profiles other_profile
    on other_profile.id = other_member.user_id
  left join lateral (
    select message.id, message.content, message.sender_id, message.read_at, message.created_at
    from public.messages message
    where message.conversation_id = conversation.id
    order by message.created_at desc, message.id desc
    limit 1
  ) latest_message on true
  cross join lateral (
    select count(*)::bigint as count
    from public.messages message
    where message.conversation_id = conversation.id
      and message.sender_id = other_member.user_id
      and message.read_at is null
  ) unread_messages
  where current_member.user_id = auth.uid()
    and auth.uid() is not null
    and public.user_is_active(auth.uid())
    and public.user_is_active(other_member.user_id)
    and other_profile.account_status = 'active'
    and (
      public.user_is_admin(auth.uid())
      or (
        other_profile.birthday is not null
        and other_profile.birthday <= (current_date - interval '18 years')::date
      )
    )
    and match.ended_at is null
    and not public.users_are_blocked(auth.uid(), other_member.user_id);
$$;

create function public.get_incoming_like_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::bigint
  from public.likes incoming_like
  join public.profiles sender_profile
    on sender_profile.id = incoming_like.sender_id
  where incoming_like.receiver_id = auth.uid()
    and auth.uid() is not null
    and public.user_is_active(auth.uid())
    and (sender_profile.account_status = 'active' or public.user_is_admin(auth.uid()))
    and not public.users_are_blocked(auth.uid(), sender_profile.id)
    and (
      public.user_is_admin(auth.uid())
      or (
        sender_profile.birthday is not null
        and sender_profile.birthday <= (current_date - interval '18 years')::date
      )
    );
$$;

revoke all on function public.get_conversation_previews() from public, anon, authenticated;
grant execute on function public.get_conversation_previews() to authenticated;
revoke all on function public.get_incoming_like_count() from public, anon, authenticated;
grant execute on function public.get_incoming_like_count() to authenticated;

notify pgrst, 'reload schema';
