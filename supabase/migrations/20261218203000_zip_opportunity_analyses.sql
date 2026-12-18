create table public.zip_opportunity_analyses (
 id uuid primary key default gen_random_uuid(),
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 path text not null check (length(path) between 1 and 1000 and left(path,1)='/'),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<150000)
);
create index zip_analysis_history on public.zip_opportunity_analyses(created_by,path,created_at desc);
alter table public.zip_opportunity_analyses enable row level security;
revoke all on public.zip_opportunity_analyses from public,anon,authenticated;
grant select,insert(path,payload) on public.zip_opportunity_analyses to authenticated;
create policy own_zip_history on public.zip_opportunity_analyses for select to authenticated
 using (created_by=(select auth.uid()) and created_by='c8dad8c8-d33d-4b50-839f-f5d4021440dd' and (select public.dashboard_access()) and (select public.growth_access()) in ('admin','analyst','viewer'));
create policy own_zip_new on public.zip_opportunity_analyses for insert to authenticated
 with check (created_by=(select auth.uid()) and created_by='c8dad8c8-d33d-4b50-839f-f5d4021440dd' and (select public.dashboard_access()) and (select public.growth_access()) in ('admin','analyst'));
