create table if not exists public.site_analytics_views (
  id uuid primary key,
  visit_id uuid not null,
  path text not null check (length(path) <= 100 and path ~ '^/[a-z0-9/-]*$'),
  source text not null check (source in ('Facebook','Instagram','Google','TikTok','WhatsApp','Bing','YouTube','Egyéb weboldal','Közvetlen / ismeretlen')),
  country text not null check (country ~ '^[A-Z]{2}$'),
  device text not null check (device in ('mobile','tablet','desktop','unknown')),
  started_at timestamptz not null default now(),
  active_seconds integer not null default 0 check (active_seconds between 0 and 1800),
  whatsapp boolean not null default false
);
create index if not exists site_analytics_views_period on public.site_analytics_views(started_at);
create index if not exists site_analytics_views_visit on public.site_analytics_views(visit_id, started_at);
alter table public.site_analytics_views enable row level security;
revoke all on public.site_analytics_views from public, anon, authenticated;
grant select, insert, update, delete on public.site_analytics_views to service_role;

create or replace function public.site_analytics_record(p_id uuid, p_visit uuid, p_path text, p_source text, p_country text, p_device text, p_seconds integer, p_whatsapp boolean, p_open boolean)
returns void language plpgsql set search_path = '' as $$
begin
  -- Serialize first pageviews for one visit. Existing IDs can never change their dimensions.
  if p_open then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_visit::text, 7781));
    if (select count(*) from public.site_analytics_views where visit_id=p_visit and started_at > now()-interval '1 day') < 100 then
      insert into public.site_analytics_views(id,visit_id,path,source,country,device)
      values(p_id,p_visit,p_path,p_source,p_country,p_device) on conflict (id) do nothing;
    end if;
  end if;
  if p_seconds > 0 or p_whatsapp then
    update public.site_analytics_views
    set active_seconds=greatest(active_seconds, least(p_seconds, 1800, ceil(extract(epoch from (now()-started_at)))::integer+2)),
        whatsapp=whatsapp or p_whatsapp
    where id=p_id and visit_id=p_visit and path=p_path and started_at > now()-interval '12 hours'
      and (p_seconds>active_seconds or (p_whatsapp and not whatsapp));
  end if;
end;
$$;
revoke all on function public.site_analytics_record(uuid,uuid,text,text,text,text,integer,boolean,boolean) from public, anon, authenticated;
grant execute on function public.site_analytics_record(uuid,uuid,text,text,text,text,integer,boolean,boolean) to service_role;

create or replace function public.site_analytics_summary(p_days integer)
returns jsonb language sql stable set search_path = '' as $$
with params as (
  select (now() at time zone 'Europe/Budapest')::date as today, greatest(1,least(90,coalesce(p_days,30))) as days
), hits as materialized (
  select *, (started_at at time zone 'Europe/Budapest')::date as day
  from public.site_analytics_views,params
  where started_at >= ((today - days + 1)::timestamp at time zone 'Europe/Budapest')
    and started_at < now()
), visits as materialized (
  select visit_id, sum(active_seconds) as seconds, bool_or(whatsapp) as clicked from hits group by visit_id
), landing as materialized (
  select distinct on (visit_id) visit_id, country, source, device from hits order by visit_id,started_at,id
), ranked as (
  select 'sources' as dim,source as label,count(*) as total from landing group by source
  union all select 'countries',country,count(*) from landing group by country
  union all select 'devices',device,count(*) from landing group by device
  union all select 'pages',path,count(*) from hits group by path
), numbered as (
  select *,row_number() over(partition by dim order by total desc,label) as rank from ranked
), groups as (
  select dim,jsonb_agg(jsonb_build_object('label',label,'count',total) order by total desc,label) as rows from numbered where rank<=12 group by dim
), daily as (
  select day,count(*) as views,count(distinct visit_id) as visits from hits group by day
)
select jsonb_build_object(
  'views',(select count(*) from hits),
  'visits',(select count(*) from visits),
  'measuredVisits',(select count(*) from visits where seconds>0),
  'avgSeconds',(select round(avg(seconds)) from visits where seconds>0),
  'whatsappVisits',(select count(*) from visits where clicked),
  'firstRecorded',(select min(started_at) from public.site_analytics_views),
  'trend',(select jsonb_agg(jsonb_build_object('day',calendar.day::date,'views',coalesce(daily.views,0),'visits',coalesce(daily.visits,0)) order by calendar.day)
           from params cross join lateral generate_series((today-days+1)::timestamp,today::timestamp,interval '1 day') calendar(day)
           left join daily on daily.day=calendar.day::date),
  'breakdowns',coalesce((select jsonb_object_agg(dim,rows) from groups),'{}'::jsonb)
)
$$;
revoke all on function public.site_analytics_summary(integer) from public, anon, authenticated;
grant execute on function public.site_analytics_summary(integer) to service_role;

-- Invoked daily through the Vercel cron, using its existing authorization.
create or replace function public.site_analytics_prune()
returns void language sql set search_path = '' as $$
  delete from public.site_analytics_views where started_at < now()-interval '90 days';
$$;
revoke all on function public.site_analytics_prune() from public, anon, authenticated;
grant execute on function public.site_analytics_prune() to service_role;
