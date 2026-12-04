-- CheckGo MVP / 2 of 2. REVIEW BEFORE APPLYING; no RPC is invoked by this file.
-- Requires migration 1 and the baseline tables, RLS and unique inventory key.
-- Existing frontend is NOT switched to these functions by this migration.
-- SECURITY INVOKER preserves caller RLS; no owner/role bypass or user_id input.
-- Existing direct table writes/grants are intentionally unchanged. Before
-- enabling cost accounting, switch ALL purchase/consume/quantity-edit writers
-- together. Legacy writes can otherwise invalidate averages and snapshots.
-- These calls are NOT idempotent: do not automatically retry ambiguous network
-- failures. Request-id deduplication is a separate rollout requirement.
--
-- purchase items JSON: [{"product_id": 1, "quantity": 10, "line_total": 20000}]
-- Product/store records must already exist. No OCR, ownership, or sharing change.
-- Line totals are final allocated acquisition amounts, including discounts.
-- MVP requires their sum = verified payment total; unallocated fees are rejected.
-- Quantity precision: <= 2 decimals (existing schema). Money: <= 2 decimals.
-- Average/unit snapshot: 6 decimals; OUT amount rounded to 2 (no JS float math).

begin;
set local lock_timeout = '5s';

create function public.checkgo_record_purchase(
  p_place_id bigint,
  p_purchased_at timestamptz,
  p_total_amount numeric,
  p_items jsonb,
  p_store_id bigint default null,
  p_note text default null,
  p_receipt_image_path text default null
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product_id bigint;
  v_quantity numeric;
  v_line_total numeric;
  v_sum numeric := 0;
  v_unit_cost numeric(20,6);
  v_average numeric(20,6);
  v_inventory public.inventories%rowtype;
  v_order_id bigint;
  v_order_item_id bigint;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_purchased_at is null or not pg_catalog.isfinite(p_purchased_at)
     or p_purchased_at > pg_catalog.clock_timestamp() then
    raise exception 'A finite, non-future purchase time is required';
  end if;
  if p_total_amount is null or p_total_amount < 0
     or p_total_amount >= 'Infinity'::numeric
     or p_total_amount <> pg_catalog.round(p_total_amount, 2) then
    raise exception 'Payment total must be a finite nonnegative amount with at most 2 decimals';
  end if;
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array' then
    raise exception 'Purchase items must be a JSON array';
  end if;
  if pg_catalog.jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase item is required';
  end if;

  -- Serializes RPCs for this owned place, including the first-ever inventory
  -- insert. Legacy non-RPC writes do NOT participate in this locking protocol.
  perform 1 from public.places
    where id = p_place_id and user_id = v_user_id for update;
  if not found then
    raise exception 'Place not found or not owned by caller' using errcode = '42501';
  end if;
  if p_store_id is not null then
    perform 1 from public.stores where id = p_store_id;
    if not found then raise exception 'Store not found'; end if;
  end if;
  if p_receipt_image_path is not null
     and pg_catalog.split_part(p_receipt_image_path, '/', 1) <> v_user_id::text then
    raise exception 'Receipt path must belong to caller' using errcode = '42501';
  end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or pg_catalog.jsonb_typeof(v_item->'product_id') is distinct from 'number'
       or pg_catalog.jsonb_typeof(v_item->'quantity') is distinct from 'number'
       or pg_catalog.jsonb_typeof(v_item->'line_total') is distinct from 'number' then
      raise exception 'Each item requires numeric product_id, quantity and line_total';
    end if;
    v_product_id := (v_item->>'product_id')::bigint;
    v_quantity := (v_item->>'quantity')::numeric;
    v_line_total := (v_item->>'line_total')::numeric;
    if v_product_id <= 0 or v_quantity <= 0 or v_quantity >= 'Infinity'::numeric
       or v_quantity <> pg_catalog.round(v_quantity, 2)
       or v_line_total < 0 or v_line_total >= 'Infinity'::numeric
       or v_line_total <> pg_catalog.round(v_line_total, 2) then
      raise exception 'Invalid product, quantity or line total';
    end if;
    perform 1 from public.products where id = v_product_id;
    if not found then raise exception 'Product % not found', v_product_id; end if;
    v_sum := v_sum + v_line_total;
  end loop;
  if v_sum <> p_total_amount then
    raise exception 'Item totals must equal payment total; allocate discounts/fees first';
  end if;

  insert into public.purchase_orders
    (user_id, place_id, store_id, purchased_at, total_amount, note, receipt_image_path)
  values
    (v_user_id, p_place_id, p_store_id, p_purchased_at, p_total_amount, p_note, p_receipt_image_path)
  returning id into v_order_id;

  for v_item in
    select value from pg_catalog.jsonb_array_elements(p_items)
    order by (value->>'product_id')::bigint
  loop
    v_product_id := (v_item->>'product_id')::bigint;
    v_quantity := (v_item->>'quantity')::numeric;
    v_line_total := (v_item->>'line_total')::numeric;
    v_unit_cost := pg_catalog.round(v_line_total / v_quantity, 6);

    insert into public.inventories
      (user_id, place_id, product_id, current_quantity)
    values (v_user_id, p_place_id, v_product_id, 0)
    on conflict (user_id, place_id, product_id) do nothing;

    select * into strict v_inventory from public.inventories
      where user_id = v_user_id and place_id = p_place_id and product_id = v_product_id
      for update;
    if v_inventory.current_quantity < 0
       or v_inventory.current_quantity >= 'Infinity'::numeric then
      raise exception 'Invalid existing stock for inventory %', v_inventory.id;
    end if;
    if v_inventory.current_quantity > 0 and v_inventory.average_unit_cost is null then
      raise exception 'Opening cost must be reviewed for inventory %', v_inventory.id;
    end if;
    -- Do not silently reprice later OUT snapshots after a backdated purchase.
    if exists (select 1 from public.stock_movements
      where user_id = v_user_id and place_id = p_place_id and product_id = v_product_id
      and moved_at > p_purchased_at) then
      raise exception 'Backdated purchase requires a separate chronological cost rebuild';
    end if;

    if v_inventory.current_quantity = 0 then
      v_average := v_unit_cost;
    else
      v_average := pg_catalog.round(
        (v_inventory.current_quantity * v_inventory.average_unit_cost + v_line_total)
        / (v_inventory.current_quantity + v_quantity), 6);
    end if;

    insert into public.purchase_order_items
      (user_id, purchase_order_id, product_id, quantity, unit_price, line_total)
    values
      (v_user_id, v_order_id, v_product_id, v_quantity,
       pg_catalog.round(v_line_total / v_quantity, 2), v_line_total)
    returning id into v_order_item_id;

    insert into public.stock_movements
      (user_id, product_id, place_id, inventory_id, movement_type, quantity,
       moved_at, purchase_order_item_id, note, unit_cost, amount)
    values
      (v_user_id, v_product_id, p_place_id, v_inventory.id, 'IN', v_quantity,
       p_purchased_at, v_order_item_id, p_note, v_unit_cost, v_line_total);

    update public.inventories set
      current_quantity = current_quantity + v_quantity,
      average_unit_cost = v_average,
      updated_at = pg_catalog.clock_timestamp()
    where id = v_inventory.id and user_id = v_user_id;
    if not found then raise exception 'Inventory update was denied'; end if;
  end loop;
  return v_order_id;
end;
$$;

create function public.checkgo_consume_inventory(
  p_inventory_id bigint,
  p_quantity numeric,
  p_moved_at timestamptz default now(),
  p_note text default null
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_place_id bigint;
  v_inventory public.inventories%rowtype;
  v_amount numeric(20,2);
  v_movement_id bigint;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity >= 'Infinity'::numeric
     or p_quantity <> pg_catalog.round(p_quantity, 2) then
    raise exception 'Quantity must be finite, positive and have at most 2 decimals';
  end if;
  if p_moved_at is null or not pg_catalog.isfinite(p_moved_at)
     or p_moved_at > pg_catalog.clock_timestamp() then
    raise exception 'A finite, non-future consumption time is required';
  end if;

  select place_id into v_place_id from public.inventories
    where id = p_inventory_id and user_id = v_user_id;
  if not found then
    raise exception 'Inventory not found or not owned by caller' using errcode = '42501';
  end if;
  -- Same place -> inventory lock order as purchase.
  perform 1 from public.places
    where id = v_place_id and user_id = v_user_id for update;
  if not found then raise exception 'Place not owned by caller' using errcode = '42501'; end if;
  select * into strict v_inventory from public.inventories
    where id = p_inventory_id and user_id = v_user_id and place_id = v_place_id for update;
  if v_inventory.current_quantity < p_quantity
     or v_inventory.current_quantity >= 'Infinity'::numeric then
    raise exception 'Insufficient or invalid stock';
  end if;
  if v_inventory.average_unit_cost is null then
    raise exception 'Opening cost must be reviewed for inventory %', p_inventory_id;
  end if;
  if exists (select 1 from public.stock_movements
    where user_id = v_user_id and place_id = v_place_id
    and product_id = v_inventory.product_id and moved_at > p_moved_at) then
    raise exception 'Backdated consumption requires a separate chronological cost rebuild';
  end if;

  v_amount := pg_catalog.round(p_quantity * v_inventory.average_unit_cost, 2);
  -- DIRECT only: snapshot the cost, NOT a link to the latest purchase's price.
  -- Record actual OUT for any product; food-ledger inclusion is a separate
  -- categories.is_food IS TRUE query. No duration allocation is implemented.
  insert into public.stock_movements
    (user_id, product_id, place_id, inventory_id, movement_type, quantity,
     moved_at, note, unit_cost, amount)
  values
    (v_user_id, v_inventory.product_id, v_place_id, p_inventory_id, 'OUT', p_quantity,
     p_moved_at, p_note, v_inventory.average_unit_cost, v_amount)
  returning id into v_movement_id;

  update public.inventories set
    current_quantity = current_quantity - p_quantity,
    average_unit_cost = case when current_quantity = p_quantity then null else average_unit_cost end,
    updated_at = pg_catalog.clock_timestamp()
  where id = p_inventory_id and user_id = v_user_id;
  if not found then raise exception 'Inventory update was denied'; end if;
  return v_movement_id;
end;
$$;

revoke all on function public.checkgo_record_purchase(bigint, timestamptz, numeric, jsonb, bigint, text, text) from public, anon;
revoke all on function public.checkgo_consume_inventory(bigint, numeric, timestamptz, text) from public, anon;
grant execute on function public.checkgo_record_purchase(bigint, timestamptz, numeric, jsonb, bigint, text, text) to authenticated;
grant execute on function public.checkgo_consume_inventory(bigint, numeric, timestamptz, text) to authenticated;

commit;

-- Rollback: stop RPC callers, export new accounting data, then drop these exact
-- function signatures WITHOUT CASCADE. That does not reverse recorded business
-- events. Only then consider removing migration 1 columns after dependency review.
