\set ON_ERROR_STOP on
create function pg_temp.assert(ok boolean,msg text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'ASSERT: %',msg; end if; end $$;
-- Schema/backfill must preserve EVERY original field of EVERY legacy row.
do $$ declare row record; current_row jsonb; projected jsonb; begin
 for row in select * from public.test_original_rows loop
  execute format('select to_jsonb(t) from public.%I t where id=$1',row.relation) into current_row using row.id;
  select jsonb_object_agg(key,current_row->key) into projected from jsonb_object_keys(row.original) as key;
  perform pg_temp.assert(projected=row.original,'Original row modified by migration: '||row.relation||'/'||row.id);
 end loop;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
 u uuid:=auth.uid(); pl bigint; pl2 bigint; foreign_place bigint; cat bigint;
 it public.user_items%rowtype; other public.user_items%rowtype; legacy public.user_items%rowtype;
 items jsonb; oid bigint; again bigint; wid bigint[]; inv bigint; event_id bigint; before_n bigint;
 stamp timestamptz; req uuid; old_amount numeric; v numeric; preview jsonb; source_id bigint; dst_id bigint;
begin
 select id into pl from public.places where user_id=u and name='본가';
 select id into pl2 from public.places where user_id=u and name='기숙사';
 select id into cat from public.categories where name='테스트 식품';
 select * into legacy from public.user_items where user_id=u and name='기존 우유';
 perform pg_temp.assert((select desired_quantity=7 and brand_source='legacy_product_unverified' from public.wishlist_items where user_id=u and item_id=legacy.id),'legacy wishlist quantity/uncertainty preserved');
 perform pg_temp.assert((select count(*)=0 from public.inventories where user_id<>u),'RLS isolates inventory');
 select * into it from public.checkgo_resolve_item('쌀',cat,'g');
 select * into other from public.checkgo_resolve_item('쌀',cat,'팩');
 perform pg_temp.assert(other.id=it.id and other.base_unit='g','existing base unit reused');
 wid:=public.checkgo_save_wishlist(jsonb_build_array(jsonb_build_object('place_id',pl,'item_id',it.id,'brand','A'),jsonb_build_object('place_id',pl,'item_id',it.id,'brand','B')));
 perform public.checkgo_save_wishlist(jsonb_build_array(jsonb_build_object('place_id',pl,'item_id',it.id,'brand',' A ')));
 perform pg_temp.assert((select count(*)=2 from public.wishlist_items where user_id=u and item_id=it.id),'duplicate not inserted or quantity added');
 stamp:=clock_timestamp(); req:=gen_random_uuid();
 items:=jsonb_build_array(jsonb_build_object('item_id',it.id,'unit_version',1,'brand','A','purchase_unit','팩','conversion_ratio',500,'quantity',2,'line_total',6000));
 oid:=public.checkgo_record_purchase_v2(req,pl,stamp,6000,items);
 again:=public.checkgo_record_purchase_v2(req,pl,stamp,6000,items);
 perform pg_temp.assert(oid=again,'purchase idempotent');
 select id into inv from public.inventories where user_id=u and item_id=it.id and place_id=pl;
 perform pg_temp.assert((select current_quantity=1000 and average_unit_cost=6 from public.inventories where id=inv),'packs converted to grams and cost');
 perform pg_temp.assert((select count(*)=1 and min(brand)='B' from public.wishlist_items where user_id=u and item_id=it.id),'only matching PURCHASE brand removed');
 perform pg_temp.assert((select quantity=2 and purchase_unit='팩' and normalized_quantity=1000 and brand='A' from public.purchase_order_items where purchase_order_id=oid),'purchase snapshots');
 before_n:=(select count(*) from public.purchase_orders);
 begin
  perform public.checkgo_record_purchase_v2(gen_random_uuid(),pl,clock_timestamp(),6001,items);
  raise exception 'expected sum failure';
 exception when raise_exception then if sqlerrm='expected sum failure' then raise; end if; end;
 perform pg_temp.assert((select count(*)=before_n from public.purchase_orders),'failed purchase rolls back order');
 perform pg_temp.assert((select current_quantity=1000 from public.inventories where id=inv),'failed purchase rolls back stock');
 perform pg_temp.assert((select count(*)=1 from public.wishlist_items where user_id=u and item_id=it.id),'failed purchase preserves wishlist');
 begin
  perform public.checkgo_record_purchase_v2(req,pl,stamp,6001,items);
  raise exception 'expected request collision';
 exception when raise_exception then if sqlerrm='expected request collision' then raise; end if; end;
 -- Historical amount unchanged when grams become kilograms; threshold 1g -> .001kg.
 event_id:=public.checkgo_change_base_unit(gen_random_uuid(),it.id,1,'kg',0.001);
 perform pg_temp.assert((select current_quantity=1 and average_unit_cost=6000 from public.inventories where id=inv),'base unit quantity and cost inverse');
 perform pg_temp.assert((select low_stock_threshold=.001 from public.user_items where id=it.id),'threshold converted without clamping to 1');
 perform pg_temp.assert((select quantity=2 and purchase_unit='팩' and line_total=6000 and normalized_quantity=1 from public.purchase_order_items where purchase_order_id=oid),'historical payment/quantity unchanged');
 begin
  perform public.checkgo_consume_inventory_v2(gen_random_uuid(),inv,.1,1,clock_timestamp());
  raise exception 'expected stale unit';
 exception when raise_exception then if sqlerrm='expected stale unit' then raise; end if; end;
 perform public.checkgo_consume_inventory_v2(gen_random_uuid(),inv,.999,2,clock_timestamp());
 perform pg_temp.assert((select amount=5994 from public.stock_movements where inventory_id=inv and movement_type='OUT'),'consumption cost snapshot');
 perform pg_temp.assert((select count(*)=1 from public.checkgo_low_stock(pl) where inventory_id=inv),'fractional low stock visible');
 perform public.checkgo_set_low_stock_excluded(array[inv],true);
 perform pg_temp.assert((select count(*)=0 from public.checkgo_low_stock(pl) where inventory_id=inv),'excluded removed from home/list');
 perform pg_temp.assert((select count(*)=1 from public.checkgo_low_stock(pl,true) where inventory_id=inv and excluded),'excluded restoration view');
 perform public.checkgo_set_low_stock_excluded(array[inv],false);
 perform pg_temp.assert((select count(*)=1 from public.checkgo_low_stock(pl) where inventory_id=inv),'manual restore');
 perform public.checkgo_set_low_stock_excluded(array[inv],true);
 -- Restock above threshold but BELOW 1 base unit: exclusion resets, wishlist stays.
 items:=jsonb_build_array(jsonb_build_object('item_id',it.id,'unit_version',2,'brand','B','purchase_unit','kg','conversion_ratio',1,'quantity',.1,'line_total',600));
 perform public.checkgo_record_purchase_v2(gen_random_uuid(),pl,clock_timestamp(),600,items);
 perform pg_temp.assert((select not low_stock_excluded from public.inventories where id=inv),'restock resets exclusion');
 perform pg_temp.assert((select count(*)=1 from public.wishlist_items where user_id=u and item_id=it.id),'under 1 base unit wishlist retained');
 perform public.checkgo_consume_inventory_v2(gen_random_uuid(),inv,.1,2,clock_timestamp());
 perform pg_temp.assert((select count(*)=1 from public.checkgo_low_stock(pl) where inventory_id=inv),'low again automatically visible');
 -- New purchase must not overwrite the prior A brand.
 perform pg_temp.assert((select brand='A' from public.purchase_order_items where purchase_order_id=oid),'brand history immutable');
 perform pg_temp.assert(public.checkgo_product_analysis(it.id)->'latest'->>'brand'='B','latest purchase brand');
 perform pg_temp.assert((public.checkgo_product_analysis(it.id)->>'average_purchase_price')::numeric=6000,'weighted average normalized purchase price');
 -- A later invalid line must roll back even earlier writes and planned wishlist removal.
 before_n:=(select count(*) from public.purchase_orders);
 items:=jsonb_build_array(jsonb_build_object('item_id',it.id,'unit_version',2,'brand','B','purchase_unit','kg','conversion_ratio',1,'quantity',2,'line_total',12000),
 jsonb_build_object('item_id',it.id,'unit_version',2,'brand','B','purchase_unit','kg','conversion_ratio',2,'quantity',1,'line_total',6000));
 begin
  perform public.checkgo_record_purchase_v2(gen_random_uuid(),pl,clock_timestamp(),18000,items);
  raise exception 'expected ratio failure';
 exception when raise_exception then if sqlerrm='expected ratio failure' then raise; end if; end;
 perform pg_temp.assert((select count(*)=before_n from public.purchase_orders),'multi-line all-or-nothing');
 perform pg_temp.assert((select count(*)=1 from public.wishlist_items where user_id=u and item_id=it.id),'multi-line failure preserves wishlist');
 -- Other user's identifiers cannot be used even by SECURITY DEFINER RPC.
 begin
  perform public.checkgo_update_place(999999,'x','Home','bg-blue-500',false);
  raise exception 'expected missing place';
 exception when insufficient_privilege then null; end;
 -- Hide preserves all accounting, restore recovers operational access.
 before_n:=(select count(*) from public.stock_movements);
 perform public.checkgo_update_place(pl,'수정 본가','Star','bg-green-500',true);
 perform pg_temp.assert((select count(*)=0 from public.checkgo_low_stock(pl)),'hidden place omitted from widgets');
 perform pg_temp.assert((select count(*)=before_n from public.stock_movements),'hide preserves movements');
 perform public.checkgo_update_place(pl,'수정 본가','Star','bg-green-500',false);
 -- Merge: different units, original transaction IDs, amounts and quantities survive.
 select * into other from public.checkgo_resolve_item('쌀',cat,'g',true); source_id:=other.id; dst_id:=it.id;
 items:=jsonb_build_array(jsonb_build_object('item_id',other.id,'unit_version',1,'brand','C','purchase_unit','g','conversion_ratio',1,'quantity',500,'line_total',3000));
 perform public.checkgo_record_purchase_v2(gen_random_uuid(),pl,clock_timestamp(),3000,items);
 preview:=public.checkgo_preview_item_merge(source_id,dst_id,.001);
 perform pg_temp.assert(preview->'issues'='[]'::jsonb,'merge preview valid');
 old_amount:=(select sum(line_total) from public.purchase_order_items);
 before_n:=(select count(*) from public.purchase_order_items);
 perform public.checkgo_merge_items(gen_random_uuid(),source_id,dst_id,.001,preview->>'fingerprint');
 perform pg_temp.assert((select sum(line_total)=old_amount and count(*)=before_n from public.purchase_order_items),'merge preserves money and transaction count');
 perform pg_temp.assert((select retired_at is not null and current_quantity=0 from public.inventories where user_id=u and item_id=source_id),'source inventory archived not deleted');
 perform pg_temp.assert((select normalized_quantity=.5 and quantity=500 and purchase_unit='g' and brand='C' from public.purchase_order_items where user_id=u and item_id=dst_id and brand='C'),'merged history snapshots unchanged');
 -- Selected and all-selected deletion. No quantity change in CRUD.
 wid:=public.checkgo_save_wishlist(jsonb_build_array(jsonb_build_object('place_id',pl2,'item_id',it.id,'brand','X'),jsonb_build_object('place_id',pl2,'item_id',it.id,'brand','Y')));
 perform public.checkgo_edit_wishlist(wid[1],'Z','쌀',100,'예상 매장');
 perform pg_temp.assert(public.checkgo_delete_wishlist(array[wid[1]])=1,'single wishlist delete');
 perform pg_temp.assert(public.checkgo_delete_wishlist(array[wid[2]])=1,'selected wishlist delete');
 -- Table writes and old RPCs are blocked after cutover.
 begin update public.inventories set current_quantity=999 where id=inv; raise exception 'expected denied direct write'; exception when insufficient_privilege then null; end;
 begin perform public.checkgo_consume_inventory(inv,1); raise exception 'expected denied old RPC'; exception when insufficient_privilege then null; end;
 -- Owned photo upload/reference; cannot bind another user's folder.
 insert into storage.objects(bucket_id,name) values('profile-images',u::text||'/test.png');
 perform public.checkgo_set_profile_photo(u::text||'/test.png');
 begin perform public.checkgo_set_profile_photo('00000000-0000-0000-0000-000000000002/other.png'); raise exception 'expected photo denial'; exception when insufficient_privilege then null; end;
 -- Permanent deletion affects only the selected owned place. Shared product survives.
 perform public.checkgo_delete_place(pl,'수정 본가');
 perform pg_temp.assert((select count(*)=0 from public.inventories where place_id=pl),'place inventories deleted');
 perform pg_temp.assert((select count(*)=0 from public.purchase_orders where place_id=pl),'place purchases deleted');
 perform pg_temp.assert((select count(*)=0 from public.stock_movements where place_id=pl),'place movements deleted');
 perform pg_temp.assert((select count(*)=0 from public.wishlist_items where place_id=pl),'place wishlist deleted');
 perform pg_temp.assert((select count(*)=1 from public.places where id=pl2),'other place survives');
 perform pg_temp.assert((select count(*)>0 from public.products where id=it.product_id),'shared product survives');
 raise notice 'Policy contract assertions passed';
end $$;
reset role;
select pg_temp.assert((select count(*)=1 from public.inventories where user_id='00000000-0000-0000-0000-000000000002'),'other user inventory unaffected');
update auth.users set raw_user_meta_data='{"avatar_url":"https://example.invalid/social.png"}' where id='00000000-0000-0000-0000-000000000001';
select pg_temp.assert((select custom_avatar_path is not null and avatar_url='https://example.invalid/social.png' from public.profiles where id='00000000-0000-0000-0000-000000000001'),'social refresh preserves custom photo');
