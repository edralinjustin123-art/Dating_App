alter table public.profiles
  add column if not exists profile_prompt_question text,
  add column if not exists profile_prompt_answer text;

grant select, update on public.profiles to authenticated;

notify pgrst, 'reload schema';
