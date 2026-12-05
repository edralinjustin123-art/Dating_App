create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when lower(btrim(coalesce(p_username, ''))) !~ '^[a-z0-9._]{3,24}$' then false
    else not exists (
      select 1
      from public.profiles p
      where lower(p.username) = lower(btrim(p_username))
    )
  end;
$$;

revoke all on function public.is_username_available(text) from public, anon, authenticated;
grant execute on function public.is_username_available(text) to anon, authenticated;

notify pgrst, 'reload schema';
