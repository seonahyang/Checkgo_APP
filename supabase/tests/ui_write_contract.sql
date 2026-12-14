-- LOCAL synthetic database only; supplements the already validated policy suite.
create function pg_temp.assert(ok boolean,msg text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'ASSERT: %',msg; end if; end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare p public.places%rowtype; it public.user_items%rowtype; iid bigint; cat bigint; mid bigint; begin
 select * into p from public.checkgo_create_place('연동 테스트 장소','room','Star','bg-green-500');
 perform pg_temp.assert(p.icon_key='Star' and p.color='bg-green-500','place appearance persisted');
 select id into cat from public.categories where name='테스트 식품';
 select * into it from public.checkgo_resolve_item('연동 테스트 품목',cat,'개');
 perform public.checkgo_rename_item(it.id,'변경한 내 품목');
 perform pg_temp.assert((select name='변경한 내 품목' from public.user_items where id=it.id),'owned rename');
 perform pg_temp.assert((select name='연동 테스트 품목' from public.products where id=it.product_id),'shared product untouched');
 perform public.checkgo_record_purchase_v2(gen_random_uuid(),p.id,clock_timestamp(),100,jsonb_build_array(jsonb_build_object('item_id',it.id,'unit_version',1,'brand','A','purchase_unit','개','conversion_ratio',1,'quantity',1,'line_total',100)));
 select id into iid from public.inventories where item_id=it.id;
 begin perform public.checkgo_delete_empty_inventory(array[iid]);raise exception 'Expected nonempty rejection';exception when raise_exception then if sqlerrm='Expected nonempty rejection' then raise;end if;end;
 mid:=public.checkgo_consume_inventory_v2(gen_random_uuid(),iid,1,1,clock_timestamp());
 perform public.checkgo_delete_empty_inventory(array[iid]);
 perform pg_temp.assert((select amount=100 and inventory_id is null from public.stock_movements where id=mid),'empty inventory removal retains ledger snapshot');
 perform public.checkgo_record_purchase_v2(gen_random_uuid(),p.id,clock_timestamp(),100,jsonb_build_array(jsonb_build_object('item_id',it.id,'unit_version',1,'brand','A','purchase_unit','개','conversion_ratio',1,'quantity',1,'line_total',100)));
 perform pg_temp.assert((select current_quantity=1 from public.inventories where item_id=it.id),'purchase recreates deleted empty inventory');
 begin insert into public.places(user_id,name)values(auth.uid(),'bypass');raise exception 'Expected direct insert denial';exception when insufficient_privilege then null;end;
 raise notice 'UI supplement contract assertions passed';
end $$;
reset role;
