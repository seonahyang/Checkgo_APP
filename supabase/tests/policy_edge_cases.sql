-- Run after policy_contract.sql, against the local synthetic fixture only.
create function pg_temp.assert(ok boolean,msg text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'ASSERT: %',msg; end if; end $$;
select set_config('test.foreign_place',(select id::text from public.places where user_id='00000000-0000-0000-0000-000000000002' and name='본가'),false);
-- Inject a failure at final place delete to prove earlier cascaded work rolls back.
create function public.test_block_place_delete() returns trigger language plpgsql as $$ begin raise exception 'synthetic final-step failure'; end $$;
create trigger test_block_place_delete before delete on public.places for each row execute function public.test_block_place_delete();
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare u uuid:=auth.uid(); pl bigint; cat bigint; a public.user_items%rowtype; b public.user_items%rowtype; legacy public.user_items%rowtype;
 q jsonb; arr bigint[]; inv bigint; preview jsonb; n bigint; stamp timestamptz; request uuid; oid bigint;
begin
 select id into pl from public.places where user_id=u and name='기숙사';
 select id into cat from public.categories where name='테스트 식품';
 select * into a from public.checkgo_resolve_item('경계 테스트',cat,'개');
 select * into b from public.checkgo_resolve_item('다른 품목',cat,'개');
 arr:=public.checkgo_save_wishlist(jsonb_build_array(jsonb_build_object('place_id',pl,'item_id',a.id,'brand',null),jsonb_build_object('place_id',pl,'item_id',a.id,'brand','B')));
 q:=jsonb_build_array(jsonb_build_object('item_id',a.id,'unit_version',1,'brand',null,'purchase_unit','개','conversion_ratio',1,'quantity',1,'line_total',0),jsonb_build_object('item_id',b.id,'unit_version',1,'brand','Y','purchase_unit','개','conversion_ratio',1,'quantity',2,'line_total',10));
 stamp:=clock_timestamp(); request:=gen_random_uuid();
 oid:=public.checkgo_record_purchase_v2(request,pl,stamp,10,q);
 perform pg_temp.assert((select count(*)=2 from public.purchase_order_items where purchase_order_id=oid),'multiple distinct purchase lines');
 perform pg_temp.assert((select count(*)=1 and min(brand)='B' from public.wishlist_items where item_id=a.id and user_id=u),'unbranded matches only unbranded, exact 1 removes');
 select id into inv from public.inventories where item_id=a.id and user_id=u and place_id=pl;
 perform pg_temp.assert((select average_unit_cost=0 from public.inventories where id=inv),'verified zero cost preserved');
 begin perform public.checkgo_change_base_unit(gen_random_uuid(),a.id,1,'kg',.0000000000001); raise exception 'expected precision failure';
 exception when raise_exception then if sqlerrm='expected precision failure' then raise; end if; end;
 perform pg_temp.assert((select base_unit='개' from public.user_items where id=a.id),'precision failure preserves unit');
 begin perform public.checkgo_delete_place(current_setting('test.foreign_place')::bigint,'본가'); raise exception 'expected foreign denial'; exception when insufficient_privilege then null; end;
 begin perform public.checkgo_record_purchase_v2(gen_random_uuid(),current_setting('test.foreign_place')::bigint,clock_timestamp(),10,q); raise exception 'expected foreign denial'; exception when insufficient_privilege then null; end;
 n:=(select count(*) from public.stock_movements where place_id=pl);
 begin perform public.checkgo_delete_place(pl,'기숙사'); raise exception 'expected final-step failure'; exception when raise_exception then if sqlerrm='expected final-step failure' then raise; end if; end;
 perform pg_temp.assert((select count(*)=n from public.stock_movements where place_id=pl),'delete failure restores movements');
 perform pg_temp.assert((select count(*)=1 from public.purchase_orders where id=oid),'delete failure restores purchase');
 perform pg_temp.assert((select count(*)=1 from public.wishlist_items where user_id=u and item_id=a.id),'delete failure restores wishlist');
 perform pg_temp.assert((select count(*)=1 from public.places where id=pl),'delete failure restores place');
 -- A source/target with different names never merges, irrespective of ratio.
 preview:=public.checkgo_preview_item_merge(a.id,b.id,1);
 perform pg_temp.assert(jsonb_array_length(preview->'issues')>0,'different item merge blocked');
 -- A changed fingerprint prevents merging stale balances.
 select * into b from public.checkgo_resolve_item('경계 테스트',cat,'개',true);
 preview:=public.checkgo_preview_item_merge(b.id,a.id,1);
 perform public.checkgo_set_low_stock_excluded(array[inv],true);
 begin perform public.checkgo_merge_items(gen_random_uuid(),b.id,a.id,1,preview->>'fingerprint'); raise exception 'expected stale merge';
 exception when raise_exception then if sqlerrm='expected stale merge' then raise; end if; end;
 perform pg_temp.assert((select merged_into_id is null from public.user_items where id=b.id),'stale merge leaves item active');
 begin perform public.checkgo_save_wishlist(jsonb_build_array(jsonb_build_object('place_id',pl,'item_id',a.id,'brand','new'),jsonb_build_object('place_id',999999,'item_id',a.id,'brand','bad'))); raise exception 'expected batch rollback'; exception when insufficient_privilege then null; end;
 perform pg_temp.assert((select count(*)=0 from public.wishlist_items where user_id=u and item_id=a.id and brand='new'),'batch wishlist rollback');
 begin perform public.checkgo_delete_wishlist(array[arr[2],999999]); raise exception 'expected selection denial'; exception when insufficient_privilege then null; end;
 perform pg_temp.assert((select count(*)=1 from public.wishlist_items where id=arr[2]),'invalid selection rolls back all deletions');
 -- Merge duplicate wishlist entries, then purchase: archived alias must not revive.
 perform public.checkgo_save_wishlist(jsonb_build_array(jsonb_build_object('place_id',pl,'item_id',b.id,'brand','B')));
 preview:=public.checkgo_preview_item_merge(b.id,a.id,1);
 perform public.checkgo_merge_items(gen_random_uuid(),b.id,a.id,1,preview->>'fingerprint');
 perform pg_temp.assert((select count(*)=1 from public.wishlist_items where user_id=u and item_id=a.id and duplicate_of is not null),'merge retains duplicate wishlist for recovery');
 q:=jsonb_build_array(jsonb_build_object('item_id',a.id,'unit_version',1,'brand','B','purchase_unit','개','conversion_ratio',1,'quantity',1,'line_total',100));
 perform public.checkgo_record_purchase_v2(gen_random_uuid(),pl,clock_timestamp(),100,q);
 perform pg_temp.assert((select count(*)=0 from public.wishlist_items where user_id=u and item_id=a.id),'purchase removes wishlist and alias without resurrection');
 raise notice 'Policy edge-case assertions passed';
end $$;
reset role;
drop trigger test_block_place_delete on public.places;
drop function public.test_block_place_delete();
-- No place-specific audit balances remain for a permanently deleted place.
select pg_temp.assert(not exists(select 1 from public.item_policy_events e cross join lateral jsonb_array_elements(coalesce(details->'inventories','[]')) i where not exists(select 1 from public.places p where p.id=(i->>'place_id')::bigint)),'deleted place audit balances removed');
