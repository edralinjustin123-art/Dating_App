-- Supabase/RLS compatibility: allow the authenticated role to request all
-- profile columns. Row visibility remains controlled by the profiles policies.
revoke all on public.profiles from anon, authenticated;

grant select, insert, update, delete on public.profiles to authenticated;
