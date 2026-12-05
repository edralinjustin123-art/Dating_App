create or replace function public.reset_discovery_stack()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  deleted_count integer;
begin
  if actor_id is null or not public.user_is_active(actor_id) then
    raise exception 'Sign in to continue';
  end if;

  delete from public.profile_decisions
  where sender_id = actor_id
    and action = 'pass';

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.reset_discovery_stack() from public, anon, authenticated;
grant execute on function public.reset_discovery_stack() to authenticated;
