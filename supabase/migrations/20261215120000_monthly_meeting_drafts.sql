-- Personal meeting notes only. Monthly source reports are never updated here.
create table public.monthly_meeting_drafts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  draft jsonb not null check (jsonb_typeof(draft) = 'object' and octet_length(draft::text) <= 524288),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id,month)
);

alter table public.monthly_meeting_drafts enable row level security;
revoke all on public.monthly_meeting_drafts from public,anon,authenticated;
grant select,insert(month,draft),update(draft) on public.monthly_meeting_drafts to authenticated;

create policy read_own_meeting on public.monthly_meeting_drafts for select to authenticated
  using (user_id=(select auth.uid()) and (select public.growth_access()) in ('analyst','admin'));
create policy add_own_meeting on public.monthly_meeting_drafts for insert to authenticated
  with check (user_id=(select auth.uid()) and (select public.growth_access()) in ('analyst','admin'));
create policy edit_own_meeting on public.monthly_meeting_drafts for update to authenticated
  using (user_id=(select auth.uid()) and (select public.growth_access()) in ('analyst','admin'))
  with check (user_id=(select auth.uid()) and (select public.growth_access()) in ('analyst','admin'));

create function public.bump_monthly_draft_version() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.version := old.version+1;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.bump_monthly_draft_version() from public,anon,authenticated;
create trigger bump_monthly_draft before update on public.monthly_meeting_drafts
  for each row execute function public.bump_monthly_draft_version();
