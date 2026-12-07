create or replace function public.get_incoming_like_count()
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
    )
    and not exists (
      select 1
      from public.matches matched
      where (matched.user_one = auth.uid() and matched.user_two = sender_profile.id)
         or (matched.user_two = auth.uid() and matched.user_one = sender_profile.id)
    )
    and not exists (
      select 1
      from public.likes outgoing_like
      where outgoing_like.sender_id = auth.uid()
        and outgoing_like.receiver_id = sender_profile.id
    );
$$;

revoke all on function public.get_incoming_like_count() from public, anon, authenticated;
grant execute on function public.get_incoming_like_count() to authenticated;

notify pgrst, 'reload schema';
