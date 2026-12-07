create table public.booking_late_reminders (
  order_id uuid not null references public.booking_orders(id),
  target_day date not null,
  programs jsonb not null check (jsonb_typeof(programs)='array' and jsonb_array_length(programs)>0),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_id text,
  primary key (order_id,target_day)
);
alter table public.booking_late_reminders enable row level security;
revoke all on public.booking_late_reminders from public, anon, authenticated;
grant select,insert,update on public.booking_late_reminders to service_role;

create function public.booking_get_late_reminders(p_now timestamptz default now())
returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare
  wall timestamp := p_now at time zone 'Africa/Cairo';
  target date;
  result jsonb;
begin
  -- Catch payments confirmed just before midnight on the first ticks of the
  -- departure day; never include a program whose given start already passed.
  if wall::time < time '01:00' then
    target := wall::date;
  elsif wall::time >= time '08:00' then
    target := wall::date + 1;
    if wall::time < time '09:00' and not exists (
      select 1 from public.booking_reminder_digests d where d.target_day=target and d.sent_at is not null
    ) then return '[]'::jsonb; end if;
  else
    return '[]'::jsonb;
  end if;

  with eligible as (
    select o.id, o.booking_code, o.provider_paid_at,
      i.n, i.v, case when jsonb_array_length(o.basket_items)<=1 then o.starts_at
        else (i.v->>'startsAt')::timestamptz end as departure
    from public.booking_orders o
    cross join lateral jsonb_array_elements(
      case when jsonb_array_length(o.basket_items)>0 then o.basket_items
        else jsonb_build_array(jsonb_build_object('programName',o.program_name,
          'adults',o.adults,'children',o.children,'infants',o.infants)) end
    ) with ordinality i(v,n)
    where o.booking_status='confirmed' and o.payment_status='paid'
      and o.fulfillment_completed_at is null and not ((i.n-1)::int=any(o.fulfillment_checked_items))
      and o.provider_paid_at >= greatest(
        (target-1+time '08:00') at time zone 'Africa/Cairo',
        timestamptz '2026-12-07 14:05:00+00' -- initial rollout: no historical re-sends
      )
      and o.provider_paid_at < (target::timestamp at time zone 'Africa/Cairo')
      and o.provider_paid_at <= p_now
      and not exists (select 1 from public.booking_late_reminders x where x.order_id=o.id and x.target_day=target)
      and not exists (
        select 1 from public.booking_reminder_digests d
        cross join lateral jsonb_array_elements(d.programs) s(v)
        where d.target_day=target and d.sent_at is not null and s.v->>'booking'=o.booking_code
      )
  )
  insert into public.booking_late_reminders(order_id,target_day,programs,created_at)
  select id,target,jsonb_agg(jsonb_build_object('booking',booking_code,'program',v->>'programName',
    'time',to_char(departure at time zone 'Africa/Cairo','HH24:MI'),
    'people',(v->>'adults')::int+(v->>'children')::int+(v->>'infants')::int
  ) order by departure,n),p_now
  from eligible
  where (departure at time zone 'Africa/Cairo')::date=target
    and (departure>p_now or (departure at time zone 'Africa/Cairo')::time=time '00:00')
  group by id,provider_paid_at order by provider_paid_at,id limit 30
  on conflict (order_id,target_day) do nothing;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at,q.order_id),'[]'::jsonb) into result
  from (
    select d.order_id,d.target_day,d.programs,d.created_at,
      d.target_day=(d.created_at at time zone 'Africa/Cairo')::date as same_day
    from public.booking_late_reminders d
    join public.booking_orders o on o.id=d.order_id
    where d.target_day=target and d.sent_at is null and o.booking_status='confirmed'
      and o.payment_status='paid' and o.fulfillment_completed_at is null
    order by d.created_at,d.order_id limit 6
  ) q;
  return result;
end;
$$;
revoke all on function public.booking_get_late_reminders(timestamptz) from public,anon,authenticated;
grant execute on function public.booking_get_late_reminders(timestamptz) to service_role;
