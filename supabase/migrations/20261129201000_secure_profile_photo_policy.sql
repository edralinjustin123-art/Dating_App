create or replace function public.can_read_profile_photo(p_profile_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id::text = p_profile_id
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
  );
$$;

revoke all on function public.can_read_profile_photo(text) from public, anon, authenticated;
grant execute on function public.can_read_profile_photo(text) to authenticated;

drop policy if exists "Eligible members can read discoverable profile photos" on storage.objects;
create policy "Eligible members can read discoverable profile photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-photos'
  and public.can_read_profile_photo((storage.foldername(name))[1])
);
