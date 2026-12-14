-- Small UI integration supplement. Requires 202612110001..003. NOT applied to production.
begin;
create function public.checkgo_create_place(p_name text,p_place_type text,p_icon_key text default 'Home',p_color text default 'bg-blue-500')
returns public.places language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); pid bigint; result public.places%rowtype;
begin
 if p_place_type is null or length(btrim(p_place_type)) not between 1 and 40 then raise exception 'Place type required'; end if;
 insert into public.places(user_id,name,place_type) values(u,btrim(p_name),btrim(p_place_type)) returning id into pid;
 select * into result from public.checkgo_update_place(pid,p_name,p_icon_key,p_color,false);
 return result;
end $$;
create function public.checkgo_rename_item(p_item_id bigint,p_name text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); it public.user_items%rowtype;
begin
 select * into it from public.user_items where user_id=u and id=p_item_id and merged_into_id is null;
 if not found then raise exception 'Owned active item required' using errcode='42501'; end if;
 if p_name is null or length(btrim(p_name)) not between 1 and 200 then raise exception 'Valid name required'; end if;
 if exists(select 1 from public.user_items where user_id=u and id<>p_item_id and name=btrim(p_name) and category_id=it.category_id and merged_into_id is null) then raise exception '같은 이름의 품목이 있습니다. 중복 품목을 먼저 확인해주세요.'; end if;
 update public.user_items set name=btrim(p_name) where user_id=u and id=p_item_id;
end $$;
create function public.checkgo_delete_empty_inventory(p_ids bigint[]) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user();
begin
 if p_ids is null or cardinality(p_ids) not between 1 and 500 then raise exception 'Valid selection required'; end if;
 if exists(select 1 from unnest(p_ids) x where x is null or not exists(select 1 from public.inventories where id=x and user_id=u and current_quantity=0 and retired_at is null)) then raise exception '본인의 빈 재고만 삭제할 수 있습니다.'; end if;
 if exists(select 1 from public.stock_movements m join public.inventories i on i.id=m.inventory_id where i.id=any(p_ids) and (m.user_id<>u or m.place_id<>i.place_id)) then raise exception 'Cross-place reference; review required'; end if;
 -- Optional inventory link removed, accounting snapshots and all transactions preserved.
 update public.stock_movements set inventory_id=null where user_id=u and inventory_id=any(p_ids);
 delete from public.inventories where user_id=u and id=any(p_ids) and current_quantity=0;
end $$;
revoke insert on public.places from public,anon,authenticated;
do $$ declare f record; cols text; begin
 select string_agg(quote_ident(attname),',') into cols from pg_attribute where attrelid='public.places'::regclass and attnum>0 and not attisdropped;
 execute format('revoke insert(%s) on public.places from public,anon,authenticated',cols);
 for f in select oid::regprocedure as sig from pg_proc where pronamespace='public'::regnamespace and proname in('checkgo_create_place','checkgo_rename_item','checkgo_delete_empty_inventory') loop
 execute format('revoke all on function %s from public,anon,authenticated',f.sig);
 execute format('grant execute on function %s to authenticated',f.sig);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
