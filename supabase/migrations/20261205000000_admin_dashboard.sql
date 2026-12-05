create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  profile_photo_path text,
  selfie_path text,
  method text not null default 'selfie' check (method in ('selfie', 'manual')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  check (
    (method = 'selfie' and selfie_path is not null)
    or (method = 'manual' and selfie_path is null)
  ),
  check (
    (status = 'pending' and reviewed_at is null)
    or (status <> 'pending' and reviewed_at is not null)
  )
);

create index verifications_status_submitted_idx on public.verifications(status, submitted_at desc);
create index verifications_user_status_idx on public.verifications(user_id, status);
create unique index verifications_one_pending_per_user_idx on public.verifications(user_id) where status = 'pending';

create table public.admin_member_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  moderator_id uuid not null references auth.users(id) on delete restrict,
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index admin_member_notes_user_created_idx on public.admin_member_notes(user_id, created_at desc);

alter table public.verifications enable row level security;
alter table public.admin_member_notes enable row level security;

create policy "Members can view their verification requests and admins can review"
on public.verifications for select to authenticated
using (user_id = auth.uid() or public.user_is_admin(auth.uid()));

create policy "Members can submit their own selfie verification"
on public.verifications for insert to authenticated
with check (
  user_id = auth.uid()
  and method = 'selfie'
  and status = 'pending'
  and reviewed_at is null
  and reviewed_by is null
  and (storage.foldername(selfie_path))[1] = auth.uid()::text
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.account_status = 'active'
      and p.profile_photo is not null
      and p.profile_photo = profile_photo_path
      and (profile_photo_path is null or (storage.foldername(profile_photo_path))[1] = auth.uid()::text)
  )
);

create policy "Admins can read verification selfies"
on storage.objects for select to authenticated
using (
  bucket_id = 'verification-selfies'
  and public.user_is_admin(auth.uid())
);

create policy "Members can upload their own verification selfies"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'verification-selfies'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.user_is_active(auth.uid())
);

create policy "Admins can read profile photos for member review"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-photos'
  and public.user_is_admin(auth.uid())
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification-selfies',
  'verification-selfies',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

grant select, insert on public.verifications to authenticated;

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  active_members bigint;
  daily_matches bigint;
  pending_reports bigint;
  selfie_queue bigint;
  total_members bigint;
  matches_by_day jsonb;
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;

  select count(*) into active_members
  from public.profiles where account_status = 'active';

  select count(*) into total_members from public.profiles;

  select count(*) into daily_matches
  from public.matches
  where created_at >= current_date;

  select count(*) into pending_reports
  from public.reports where status in ('open', 'reviewing');

  select count(*) into selfie_queue
  from public.verifications where status = 'pending' and method = 'selfie';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'date', days.match_day::date,
      'day', to_char(days.match_day, 'Dy'),
      'count', coalesce(daily.count, 0)
    ) order by days.match_day
  ), '[]'::jsonb)
  into matches_by_day
  from generate_series(current_date - 6, current_date, interval '1 day') as days(match_day)
  left join (
    select created_at::date as match_day, count(*) as count
    from public.matches
    where created_at >= current_date - 6
    group by created_at::date
  ) daily on daily.match_day = days.match_day::date;

  return jsonb_build_object(
    'active_members', active_members,
    'daily_matches', daily_matches,
    'pending_reports', pending_reports,
    'selfie_queue', selfie_queue,
    'total_members', total_members,
    'matches_by_day', matches_by_day
  );
end;
$$;

create or replace function public.admin_get_members(
  p_search text default '',
  p_status text default 'all',
  p_limit integer default 40
)
returns table (
  user_id uuid,
  display_name text,
  username text,
  profile_photo_path text,
  account_status text,
  is_verified boolean,
  is_flagged boolean,
  report_count bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  if p_status is null or p_status not in ('all', 'verified', 'flagged', 'suspended') then
    raise exception 'Invalid member filter';
  end if;

  return query
  with member_flags as (
    select p.id,
      exists (
        select 1 from public.verifications v
        where v.user_id = p.id and v.status = 'approved'
      ) as verified,
      count(r.id) filter (where r.status in ('open', 'reviewing')) as open_report_count
    from public.profiles p
    left join public.reports r on r.reported_user_id = p.id
    group by p.id
  )
  select p.id,
    coalesce(p.display_name, p.username, 'DateMate member'),
    p.username,
    p.profile_photo,
    p.account_status,
    flags.verified,
    flags.open_report_count > 0,
    flags.open_report_count,
    p.created_at
  from public.profiles p
  join member_flags flags on flags.id = p.id
  where (
      coalesce(p_search, '') = ''
      or p.display_name ilike '%' || p_search || '%'
      or p.username ilike '%' || p_search || '%'
    )
    and case p_status
      when 'verified' then flags.verified
      when 'flagged' then flags.open_report_count > 0
      when 'suspended' then p.account_status = 'suspended'
      else true
    end
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 40), 100));
end;
$$;

create or replace function public.admin_get_verifications()
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  username text,
  profile_photo_path text,
  selfie_path text,
  submitted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  return query
  select v.id, v.user_id,
    coalesce(p.display_name, p.username, 'DateMate member'),
    p.username,
    v.profile_photo_path,
    v.selfie_path,
    v.submitted_at
  from public.verifications v
  join public.profiles p on p.id = v.user_id
  where v.status = 'pending' and v.method = 'selfie'
  order by v.submitted_at asc
  limit 100;
end;
$$;

create or replace function public.admin_get_activity(p_limit integer default 8)
returns table (
  event_type text,
  summary text,
  occurred_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  return query
  select activity.event_type, activity.summary, activity.occurred_at
  from (
    select 'report'::text as event_type,
      'A member was reported'::text as summary,
      r.created_at as occurred_at
    from public.reports r
    union all
    select 'verification'::text,
      'A selfie verification was submitted'::text,
      v.submitted_at
    from public.verifications v
    where v.method = 'selfie'
    union all
    select 'member'::text,
      coalesce(p.display_name, p.username, 'A member') || ' joined DateMate',
      p.created_at
    from public.profiles p
  ) activity
  order by activity.occurred_at desc
  limit greatest(1, least(coalesce(p_limit, 8), 30));
end;
$$;

create or replace function public.admin_get_member_notes(p_user_id uuid)
returns table (
  id uuid,
  note text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  return query
  select n.id, n.note, n.created_at
  from public.admin_member_notes n
  where n.user_id = p_user_id
  order by n.created_at desc
  limit 50;
end;
$$;

create or replace function public.admin_add_member_note(p_user_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_id uuid;
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) not between 1 and 2000 then
    raise exception 'Notes must contain between 1 and 2000 characters';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Member not found';
  end if;
  insert into public.admin_member_notes(user_id, moderator_id, note)
  values (p_user_id, auth.uid(), btrim(p_note))
  returning id into inserted_id;
  return inserted_id;
end;
$$;

create or replace function public.admin_set_member_verified(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_photo text;
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Administrators cannot verify their own account';
  end if;
  select profile_photo into member_photo from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Member not found';
  end if;
  if not exists (
    select 1 from public.verifications
    where user_id = p_user_id and status = 'approved'
  ) then
    insert into public.verifications(
      user_id, profile_photo_path, method, status, reviewed_at, reviewed_by
    ) values (
      p_user_id, member_photo, 'manual', 'approved', now(), auth.uid()
    );
  end if;
end;
$$;

create or replace function public.admin_review_verification(p_verification_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid verification decision';
  end if;
  update public.verifications
  set status = p_decision, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_verification_id and status = 'pending' and method = 'selfie' and user_id <> auth.uid();
  if not found then
    raise exception 'Pending verification not found';
  end if;
end;
$$;

create or replace function public.admin_review_report(p_report_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  reported_user uuid;
begin
  if not public.user_is_admin(auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  if p_action is null or p_action not in ('dismiss', 'ban') then
    raise exception 'Invalid report action';
  end if;
  select reported_user_id into reported_user
  from public.reports
  where id = p_report_id and status in ('open', 'reviewing');
  if not found then
    raise exception 'Open report not found';
  end if;
  if p_action = 'ban' and reported_user = auth.uid() then
    raise exception 'Administrators cannot ban their own account';
  end if;

  update public.reports
  set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end
  where id = p_report_id;

  if p_action = 'ban' then
    update public.profiles set account_status = 'suspended' where id = reported_user;
    update public.matches
    set ended_at = coalesce(ended_at, now())
    where ended_at is null and (user_one = reported_user or user_two = reported_user);
  end if;
end;
$$;

revoke all on function public.admin_dashboard_stats() from public, anon, authenticated;
grant execute on function public.admin_dashboard_stats() to authenticated;
revoke all on function public.admin_get_members(text, text, integer) from public, anon, authenticated;
grant execute on function public.admin_get_members(text, text, integer) to authenticated;
revoke all on function public.admin_get_verifications() from public, anon, authenticated;
grant execute on function public.admin_get_verifications() to authenticated;
revoke all on function public.admin_get_activity(integer) from public, anon, authenticated;
grant execute on function public.admin_get_activity(integer) to authenticated;
revoke all on function public.admin_get_member_notes(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_member_notes(uuid) to authenticated;
revoke all on function public.admin_add_member_note(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_add_member_note(uuid, text) to authenticated;
revoke all on function public.admin_set_member_verified(uuid) from public, anon, authenticated;
grant execute on function public.admin_set_member_verified(uuid) to authenticated;
revoke all on function public.admin_review_verification(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_review_verification(uuid, text) to authenticated;
revoke all on function public.admin_review_report(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_review_report(uuid, text) to authenticated;

revoke all on public.verifications from public, anon, authenticated;
grant select, insert on public.verifications to authenticated;
revoke all on public.admin_member_notes from public, anon, authenticated;

notify pgrst, 'reload schema';
