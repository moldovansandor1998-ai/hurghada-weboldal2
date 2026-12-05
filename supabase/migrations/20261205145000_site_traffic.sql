-- Count only aggregated public document loads, with no per-visitor information.
create table if not exists public.site_traffic_daily (
  day date not null,
  path text not null check (length(path)<=100 and path ~ '^/[a-z0-9/-]*$'),
  source text not null check (source in ('Facebook','Instagram','Google','TikTok','WhatsApp','Bing','YouTube','Egyéb weboldal','Közvetlen / ismeretlen','Belső oldal')),
  country text not null check (country ~ '^[A-Z]{2}$'),
  device text not null check (device in ('mobile','tablet','desktop','unknown')),
  views bigint not null default 1 check (views>0),
  primary key(day,path,source,country,device)
);
alter table public.site_traffic_daily enable row level security;
revoke all on public.site_traffic_daily from public, anon, authenticated;
grant select,insert,update,delete on public.site_traffic_daily to service_role;

create or replace function public.site_traffic_count(p_path text,p_source text,p_country text,p_device text)
returns void language sql set search_path='' as $$
  insert into public.site_traffic_daily(day,path,source,country,device)
    values ((now() at time zone 'Europe/Budapest')::date,p_path,p_source,p_country,p_device)
  on conflict(day,path,source,country,device) do update set views=site_traffic_daily.views+1
$$;
revoke all on function public.site_traffic_count(text,text,text,text) from public, anon, authenticated;
grant execute on function public.site_traffic_count(text,text,text,text) to service_role;

create or replace function public.site_traffic_summary(p_days integer)
returns jsonb language sql stable set search_path='' as $$
with params as (
  select (now() at time zone 'Europe/Budapest')::date today,greatest(1,least(90,coalesce(p_days,30))) days
), hits as materialized (
  select t.* from public.site_traffic_daily t,params where day between today-days+1 and today
), daily as (
  select day, sum(views) views from hits group by day
), ranked as (
  select 'sources' dim, source label, sum(views) total from hits group by source
  union all select 'countries',country,sum(views) from hits group by country
  union all select 'devices',device,sum(views) from hits group by device
  union all select 'pages',path,sum(views) from hits group by path
), numbered as (
  select *,row_number() over(partition by dim order by total desc,label) rank from ranked
), groups as (
  select dim,jsonb_agg(jsonb_build_object('label',label,'count',total) order by total desc,label) rows
  from numbered where rank<=12 group by dim
)
select jsonb_build_object(
  'views',coalesce((select sum(views) from daily),0),
  'firstRecorded',(select min(day) from public.site_traffic_daily),
  'trend',(select jsonb_agg(jsonb_build_object('day',calendar.day::date,'views',coalesce(daily.views,0)) order by calendar.day)
           from params cross join lateral generate_series((today-days+1)::timestamp,today::timestamp,interval '1 day') calendar(day)
           left join daily on daily.day=calendar.day::date),
  'breakdowns',coalesce((select jsonb_object_agg(dim,rows) from groups),'{}'::jsonb)
)
$$;
revoke all on function public.site_traffic_summary(integer) from public, anon, authenticated;
grant execute on function public.site_traffic_summary(integer) to service_role;

create or replace function public.site_traffic_prune()
returns void language sql set search_path='' as $$
  delete from public.site_traffic_daily where day < (now() at time zone 'Europe/Budapest')::date - 89;
  select public.site_analytics_prune();
$$;
revoke all on function public.site_traffic_prune() from public, anon, authenticated;
grant execute on function public.site_traffic_prune() to service_role;
