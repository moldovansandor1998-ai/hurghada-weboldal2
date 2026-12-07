alter table public.booking_orders
  add column fulfillment_checked_items integer[] not null default '{}',
  add column fulfillment_completed_at timestamptz;

create index booking_orders_fulfillment_archive_idx
  on public.booking_orders (fulfillment_completed_at desc, id desc)
  where fulfillment_completed_at is not null;

create function public.booking_set_item_completion(p_order_id uuid, p_index integer, p_completed boolean)
returns table (fulfillment_checked_items integer[], fulfillment_completed_at timestamptz)
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  o public.booking_orders%rowtype;
  item_count integer;
  checked_items integer[];
begin
  select * into o from public.booking_orders where id = p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.booking_status <> 'confirmed' or o.payment_status <> 'paid' then
    raise exception 'CHANGE_NOT_ALLOWED';
  end if;
  -- The order snapshot preserves basket position, including identical programs
  -- on separate lines, and has one displayed line for legacy empty baskets.
  item_count := greatest(1, jsonb_array_length(o.basket_items));
  if p_index is null or p_index < 0 or p_index >= item_count or p_completed is null then
    raise exception 'CHANGE_NOT_ALLOWED';
  end if;
  checked_items := array_remove(o.fulfillment_checked_items, p_index);
  if p_completed then
    select coalesce(array_agg(n order by n), '{}') into checked_items
    from unnest(array_append(checked_items, p_index)) as t(n);
  end if;
  return query
    update public.booking_orders as b
    set fulfillment_checked_items = checked_items,
        fulfillment_completed_at = case when cardinality(checked_items) = item_count
          then coalesce(o.fulfillment_completed_at, now()) else null end
    where b.id = o.id
    returning b.fulfillment_checked_items, b.fulfillment_completed_at;
end;
$$;
revoke all on function public.booking_set_item_completion(uuid, integer, boolean) from public, anon, authenticated;
grant execute on function public.booking_set_item_completion(uuid, integer, boolean) to service_role;
