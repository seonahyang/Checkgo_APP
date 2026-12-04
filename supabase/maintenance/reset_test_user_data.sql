-- CheckGo: ONE TEST ACCOUNT ONLY. Not a migration; never auto-run on deploy.
-- Target project: drjalorhkxtjukhxrryw (verify in Dashboard URL).
-- Supabase SQL Editor uses the admin DB role, NOT the app's current login.
-- 1. Authentication > Users: copy the UID for the intended test account.
-- 2. Fill v_target_uid_text below. Run with v_execute=false to inspect counts.
-- 3. Only after checking counts, set v_execute=true and v_confirmation to
--    'RESET <the same UID>'. Run the WHOLE file once.
-- Deletes ALL historical/test rows for this account in the five named tables,
-- not just rows created during this session. Back up any records to retain.
-- Stop purchase/consume/edit actions while running this maintenance script.
-- No TRUNCATE, no explicit CASCADE, no identity/sequence reset, no Auth deletion.
-- Shared products/stores/categories, places, profiles and Storage are preserved.
-- Receipt files remain in Storage. Export purchase_orders.receipt_image_path
-- before deletion if you later want to remove those objects via the Storage API.
-- Do not DELETE directly from storage.objects.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = public, pg_catalog;
-- Fail rather than silently check/delete a subset hidden by RLS.
set local row_security = off;

do $$
declare
  v_target_uid_text text := ''; -- REQUIRED: UID copied from Authentication > Users
  v_expected_email constant text := ''; -- REQUIRED: test account email
  v_execute boolean := false; -- DEFAULT: count-only preview
  v_confirmation text := ''; -- Execution requires exactly: RESET <target UID>
  v_uid uuid;
  v_count bigint;
  v_before jsonb;
  v_after jsonb;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this admin maintenance script as postgres in Supabase SQL Editor';
  end if;
  if nullif(btrim(v_target_uid_text), '') is null then
    raise exception 'Enter the test account UID first. No data was deleted.';
  end if;
  if nullif(btrim(v_expected_email), '') is null then
    raise exception 'Enter the test account email first. No data was deleted.';
  end if;
  v_uid := btrim(v_target_uid_text)::uuid;

  -- A live app identity, if present, must agree; NULL in SQL Editor is normal.
  if auth.uid() is not null and auth.uid() <> v_uid then
    raise exception 'JWT user and target UID differ. No data was deleted.';
  end if;
  select count(*) into v_count from auth.users
    where lower(email) = lower(v_expected_email);
  if v_count <> 1 then
    raise exception 'Expected email must identify exactly one Auth account';
  end if;
  perform 1 from auth.users
    where id = v_uid and lower(email) = lower(v_expected_email) for share;
  if not found then
    raise exception 'UID/email mismatch. No data was deleted.';
  end if;

  -- Block concurrent row writes until checks/deletion finish. This briefly
  -- blocks writes for ALL users of these tables; it does not modify their rows.
  -- If busy, timeout aborts the transaction instead of forcing deletion.
  lock table public.wishlist_items, public.stock_movements,
    public.purchase_order_items, public.purchase_orders, public.inventories
    in share row exclusive mode;

  -- Fail closed if schema changed. Known incoming FKs are the ONLY relationships
  -- that can cascade/set-null as a consequence of deleting our parent rows.
  if exists (
    select 1 from pg_constraint c
    where c.contype = 'f'
      and c.confrelid in ('public.wishlist_items'::regclass,
        'public.stock_movements'::regclass, 'public.purchase_order_items'::regclass,
        'public.purchase_orders'::regclass, 'public.inventories'::regclass)
      and not (
        (c.conrelid = 'public.stock_movements'::regclass
          and c.confrelid = 'public.purchase_order_items'::regclass
          and pg_get_constraintdef(c.oid) = 'FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items(id) ON DELETE SET NULL')
        or (c.conrelid = 'public.stock_movements'::regclass
          and c.confrelid = 'public.inventories'::regclass
          and pg_get_constraintdef(c.oid) = 'FOREIGN KEY (inventory_id) REFERENCES inventories(id) ON DELETE SET NULL')
        or (c.conrelid = 'public.purchase_order_items'::regclass
          and c.confrelid = 'public.purchase_orders'::regclass
          and pg_get_constraintdef(c.oid) = 'FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE')
      )
  ) then
    raise exception 'Unexpected incoming FK. Review schema before resetting.';
  end if;
  if exists (
    select 1 from pg_trigger
    where tgrelid in ('public.wishlist_items'::regclass, 'public.stock_movements'::regclass,
      'public.purchase_order_items'::regclass, 'public.purchase_orders'::regclass,
      'public.inventories'::regclass)
      and not tgisinternal and tgenabled <> 'D'
  ) or exists (
    select 1 from pg_rewrite where ev_class in (
      'public.wishlist_items'::regclass, 'public.stock_movements'::regclass,
      'public.purchase_order_items'::regclass, 'public.purchase_orders'::regclass,
      'public.inventories'::regclass) and rulename <> '_RETURN'
  ) then
    raise exception 'Custom trigger/rule found. Review side effects before resetting.';
  end if;

  -- A malformed cross-account FK could otherwise cascade-delete another user's
  -- item or set-null another user's movement, despite DELETE's user_id filter.
  if exists (
    select 1 from public.purchase_order_items i
    join public.purchase_orders o on o.id = i.purchase_order_id
    where o.user_id = v_uid and i.user_id is distinct from v_uid
  ) or exists (
    select 1 from public.stock_movements m
    join public.purchase_order_items i on i.id = m.purchase_order_item_id
    where i.user_id = v_uid and m.user_id is distinct from v_uid
  ) or exists (
    select 1 from public.stock_movements m
    join public.inventories i on i.id = m.inventory_id
    where i.user_id = v_uid and m.user_id is distinct from v_uid
  ) then
    raise exception 'Cross-account reference found. Reset aborted to protect other users.';
  end if;

  select jsonb_build_object(
    'wishlist_items', (select count(*) from public.wishlist_items where user_id = v_uid),
    'stock_movements', (select count(*) from public.stock_movements where user_id = v_uid),
    'purchase_order_items', (select count(*) from public.purchase_order_items where user_id = v_uid),
    'purchase_orders', (select count(*) from public.purchase_orders where user_id = v_uid),
    'inventories', (select count(*) from public.inventories where user_id = v_uid)
  ) into v_before;
  raise notice 'Target UID: %, email: %, row counts: %', v_uid, v_expected_email, v_before;

  if not v_execute then
    raise notice 'PREVIEW ONLY. Nothing deleted. Counts are shown in SQL Editor Messages/Notices.';
    return;
  end if;
  if v_confirmation is distinct from ('RESET ' || v_uid::text) then
    raise exception 'Confirmation mismatch. No data was deleted.';
  end if;

  delete from public.wishlist_items where user_id = v_uid;
  delete from public.stock_movements where user_id = v_uid;
  delete from public.purchase_order_items where user_id = v_uid;
  delete from public.purchase_orders where user_id = v_uid;
  delete from public.inventories where user_id = v_uid;

  select jsonb_build_object(
    'wishlist_items', (select count(*) from public.wishlist_items where user_id = v_uid),
    'stock_movements', (select count(*) from public.stock_movements where user_id = v_uid),
    'purchase_order_items', (select count(*) from public.purchase_order_items where user_id = v_uid),
    'purchase_orders', (select count(*) from public.purchase_orders where user_id = v_uid),
    'inventories', (select count(*) from public.inventories where user_id = v_uid)
  ) into v_after;
  if v_after <> '{"wishlist_items":0,"stock_movements":0,"purchase_order_items":0,"purchase_orders":0,"inventories":0}'::jsonb then
    raise exception 'Unexpected remaining rows; entire reset is rolled back';
  end if;
  raise notice 'RESET complete. Deleted: %. Remaining: %', v_before, v_after;
end;
$$;

commit;

-- If any statement fails, do NOT continue with selected DELETE statements.
-- Roll back the failed transaction (ROLLBACK) and inspect the error first.
-- A successful COMMIT cannot be undone by issuing ROLLBACK later.
