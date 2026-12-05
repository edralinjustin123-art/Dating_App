-- Keep profile birthdays private while preserving RLS-protected profile reads.
revoke select on public.profiles from anon, authenticated;

grant select (id, username, display_name, gender, bio, intention, interests, hobbies,
  location, profile_photo, photos, discoverable, account_status, created_at, updated_at)
  on public.profiles to authenticated;
