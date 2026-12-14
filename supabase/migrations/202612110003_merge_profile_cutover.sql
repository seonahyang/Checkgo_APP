-- Maintenance-window CUTOVER. Old writers intentionally fail after this file.
-- Deploy v2 frontend adapters together; do not apply while old clients can write.
begin;
set local lock_timeout='5s';

create function public.checkgo_preview_item_merge(p_source_id bigint,p_target_id bigint,p_ratio numeric)
 returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare u uuid:=auth.uid(); src public.user_items%rowtype; dst public.user_items%rowtype; snapshot jsonb; issues text[]:='{}';
begin
 select * into src from public.user_items where id=p_source_id and user_id=u and merged_into_id is null;
 if not found then raise exception 'Owned active source required' using errcode='42501'; end if;
 select * into dst from public.user_items where id=p_target_id and user_id=u and merged_into_id is null;
 if not found or p_source_id=p_target_id then raise exception 'Different owned target required'; end if;
 if src.name<>dst.name or src.category_id<>dst.category_id then issues:=array_append(issues,'Name/category differ'); end if;
 if p_ratio is null or p_ratio<=0 or p_ratio>=1e18 or p_ratio<>round(p_ratio,12) then raise exception 'Positive finite ratio with <=12 decimals required'; end if;
 if src.base_unit=dst.base_unit and p_ratio<>1 then issues:=array_append(issues,'Same unit requires ratio 1'); end if;
 if exists(select 1 from public.inventories where user_id=u and item_id in(src.id,dst.id) and retired_at is null and current_quantity>0 and average_unit_cost is null) then issues:=array_append(issues,'Opening cost unknown'); end if;
 if exists(select 1 from public.inventories where user_id=u and item_id=src.id and retired_at is null and (current_quantity*p_ratio<>round(current_quantity*p_ratio,12) or current_quantity*p_ratio>=1e18))
 or exists(select 1 from public.purchase_order_items where user_id=u and item_id=src.id and (normalized_quantity*p_ratio<>round(normalized_quantity*p_ratio,12) or abs(normalized_quantity*p_ratio)>=1e18))
 or exists(select 1 from public.stock_movements where user_id=u and item_id=src.id and (normalized_quantity*p_ratio<>round(normalized_quantity*p_ratio,12) or abs(normalized_quantity*p_ratio)>=1e18))
 then issues:=array_append(issues,'Conversion would lose precision or overflow'); end if;
 snapshot:=jsonb_build_object('source',to_jsonb(src),'target',to_jsonb(dst),'ratio',p_ratio,
 'inventories',(select coalesce(jsonb_agg(to_jsonb(i) order by id),'[]') from public.inventories i where user_id=u and item_id in(src.id,dst.id)),
 'purchases',(select coalesce(jsonb_agg(to_jsonb(i) order by id),'[]') from public.purchase_order_items i where user_id=u and item_id in(src.id,dst.id)),
 'movements',(select coalesce(jsonb_agg(to_jsonb(i) order by id),'[]') from public.stock_movements i where user_id=u and item_id in(src.id,dst.id)),
 'wishlist',(select coalesce(jsonb_agg(to_jsonb(i) order by id),'[]') from public.wishlist_items i where user_id=u and item_id in(src.id,dst.id)));
 return jsonb_build_object('fingerprint',md5(snapshot::text),'issues',to_jsonb(issues),'source_unit',src.base_unit,'target_unit',dst.base_unit,
 'source_id',src.id,'target_id',dst.id,'ratio',p_ratio,'target_threshold',dst.low_stock_threshold,
 'places',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (
 select place_id,sum(case when item_id=src.id then current_quantity*p_ratio else current_quantity end) as projected_quantity,
 case when bool_or(current_quantity>0 and average_unit_cost is null) then null else sum(current_quantity*coalesce(average_unit_cost,0)) end as preserved_value,
 case when bool_or(current_quantity>0 and average_unit_cost is null) then null else sum(current_quantity*coalesce(average_unit_cost,0))/nullif(sum(case when item_id=src.id then current_quantity*p_ratio else current_quantity end),0) end as projected_average
 from public.inventories where user_id=u and item_id in(src.id,dst.id) and retired_at is null group by place_id) x));
end $$;

create function public.checkgo_merge_items(p_request_id uuid,p_source_id bigint,p_target_id bigint,p_ratio numeric,p_expected_fingerprint text)
 returns bigint language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); preview jsonb; prior bigint; src public.user_items%rowtype; dst public.user_items%rowtype;
 s public.inventories%rowtype; t public.inventories%rowtype; q numeric; val numeric; eid bigint;
begin
 prior:=checkgo_private.begin_request(u,p_request_id,'merge',jsonb_build_array(p_source_id,p_target_id,p_ratio,p_expected_fingerprint),null);
 if prior is not null then return prior; end if;
 preview:=public.checkgo_preview_item_merge(p_source_id,p_target_id,p_ratio);
 if preview->>'fingerprint' is distinct from p_expected_fingerprint then raise exception 'Merge preview stale; preview again'; end if;
 if jsonb_array_length(preview->'issues')>0 then raise exception 'Merge blocked: %',preview->'issues'; end if;
 select * into strict src from public.user_items where user_id=u and id=p_source_id;
 select * into strict dst from public.user_items where user_id=u and id=p_target_id;
 insert into public.item_policy_events(user_id,event_type,item_id,details)
 values(u,'merge',dst.id,preview || jsonb_build_object('inventories',(select coalesce(jsonb_agg(to_jsonb(i)),'[]') from public.inventories i where user_id=u and item_id in(src.id,dst.id) and retired_at is null))) returning id into eid;
 for s in select * from public.inventories where user_id=u and item_id=src.id and retired_at is null order by place_id loop
  insert into public.inventories(user_id,place_id,product_id,item_id,current_quantity) values(u,s.place_id,dst.product_id,dst.id,0) on conflict(user_id,place_id,product_id) do nothing;
  select * into strict t from public.inventories where user_id=u and place_id=s.place_id and item_id=dst.id and retired_at is null for update;
  q:=t.current_quantity+s.current_quantity*p_ratio;
  if q>0 then perform checkgo_private.quantity(q); end if;
  val:=t.current_quantity*coalesce(t.average_unit_cost,0)+s.current_quantity*coalesce(s.average_unit_cost,0);
  update public.inventories set current_quantity=q,average_unit_cost=case when q=0 then null else val/q end,
  low_stock_excluded=case when q>dst.low_stock_threshold then false else t.low_stock_excluded and s.low_stock_excluded end,updated_at=clock_timestamp() where id=t.id and user_id=u;
  -- Retain source ID for old movement foreign keys; original balances are in event.
  update public.inventories set current_quantity=0,average_unit_cost=null,retired_at=clock_timestamp(),low_stock_excluded=false where id=s.id and user_id=u;
 end loop;
 update public.purchase_order_items set item_id=dst.id,normalized_quantity=normalized_quantity*p_ratio where user_id=u and item_id=src.id;
 update public.stock_movements set item_id=dst.id,normalized_quantity=normalized_quantity*p_ratio where user_id=u and item_id=src.id;
 -- Preserve an explicitly confirmed brand when either duplicate was confirmed.
 update public.wishlist_items d set brand_source='explicit' from public.wishlist_items w
 where d.user_id=u and w.user_id=u and w.item_id=src.id and d.item_id=dst.id and w.place_id=d.place_id
 and coalesce(w.brand,'')=coalesce(d.brand,'') and w.brand_source='explicit'
 and w.status='active' and d.status='active' and w.duplicate_of is null and d.duplicate_of is null;
 -- Retain duplicate wishlist row and its legacy quantity, but hide it from active UI.
 -- Deleting the active entry later cascades to these aliases (never resurrects them).
 update public.wishlist_items w set duplicate_of=d.id from public.wishlist_items d
 where w.user_id=u and d.user_id=u and w.item_id=src.id and d.item_id=dst.id and w.place_id=d.place_id
 and coalesce(w.brand,'')=coalesce(d.brand,'') and w.status='active' and d.status='active' and w.duplicate_of is null and d.duplicate_of is null;
 update public.wishlist_items set item_id=dst.id where user_id=u and item_id=src.id;
 update public.user_items set merged_into_id=dst.id where user_id=u and id=src.id;
 update public.policy_requests set result_id=eid where user_id=u and request_id=p_request_id;
 return eid;
end $$;

-- Private per-user bucket; existing avatars and its legacy URLs are preserved.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('profile-images','profile-images',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy profile_image_read on storage.objects for select to authenticated
 using(bucket_id='profile-images' and (storage.foldername(name))[1]=auth.uid()::text);
create policy profile_image_insert on storage.objects for insert to authenticated
 with check(bucket_id='profile-images' and (storage.foldername(name))[1]=auth.uid()::text);
-- Existing public avatar URLs keep working, but old unrestricted write policies
-- must not allow other users to overwrite/delete legacy profile photos.
drop policy if exists "avatar_all_access 1oj01fe_1" on storage.objects;
drop policy if exists "avatar_all_access 1oj01fe_2" on storage.objects;
drop policy if exists "avatar_all_access 1oj01fe_3" on storage.objects;
-- Immutable unique uploads: no UPDATE policy (use a new UUID path).
create policy profile_image_delete on storage.objects for delete to authenticated
 using(bucket_id='profile-images' and (storage.foldername(name))[1]=auth.uid()::text
 and not exists(select 1 from public.profiles p where p.id=auth.uid() and p.custom_avatar_path=name));
create function public.checkgo_set_profile_photo(p_path text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user();
begin
 if p_path is not null and (split_part(p_path,'/',1)<>u::text or not exists(select 1 from storage.objects where bucket_id='profile-images' and name=p_path)) then
 raise exception 'Owned uploaded image required' using errcode='42501'; end if;
 update public.profiles set custom_avatar_path=p_path where id=u;
end $$;
create function public.checkgo_sync_social_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.profiles set avatar_url=coalesce(new.raw_user_meta_data->>'avatar_url',new.raw_user_meta_data->>'picture',avatar_url),
 full_name=coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name',full_name),updated_at=now() where id=new.id;
 -- Never touches custom_avatar_path, even on social login refresh.
 return new;
end $$;
create trigger checkgo_social_profile_updated after update of raw_user_meta_data on auth.users for each row execute function public.checkgo_sync_social_profile();

-- Revoke table writes, including column grants, to enforce the RPC lock protocol.
-- Existing invoker v1 RPCs are revoked; they would bypass unit/brand snapshots.
revoke insert,update,delete,truncate,references,trigger on public.inventories,public.purchase_orders,public.purchase_order_items,public.stock_movements,public.wishlist_items from public,anon,authenticated;
revoke update,delete on public.places from public,anon,authenticated;
revoke update on public.profiles from public,anon,authenticated;
-- REVOKE table privileges does not revoke separately granted column privileges.
do $$ declare t text; cols text; begin
 foreach t in array array['inventories','purchase_orders','purchase_order_items','stock_movements','wishlist_items','places','profiles'] loop
  select string_agg(quote_ident(attname),',') into cols from pg_attribute
   where attrelid=('public.'||t)::regclass and attnum>0 and not attisdropped;
  execute format('revoke update(%s) on public.%I from public,anon,authenticated',cols,t);
  if t not in ('places','profiles') then execute format('revoke insert(%s) on public.%I from public,anon,authenticated',cols,t); end if;
 end loop;
end $$;
grant update(full_name) on public.profiles to authenticated;
-- Legacy views use public product units and cannot represent the v2 semantics.
-- Existing app services query tables, not these views. Use the new RPCs instead.
revoke all on public.low_stock_items,public.product_insights,public.daily_food_expenses from public,anon,authenticated;
revoke all on function public.checkgo_record_purchase(bigint,timestamptz,numeric,jsonb,bigint,text,text) from public,anon,authenticated;
revoke all on function public.checkgo_consume_inventory(bigint,numeric,timestamptz,text) from public,anon,authenticated;
do $$ declare f record; begin
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and proname in
 ('checkgo_preview_item_merge','checkgo_merge_items','checkgo_set_profile_photo') loop
 execute format('revoke all on function %s from public, anon, authenticated',f.signature);
 execute format('grant execute on function %s to authenticated',f.signature);
 end loop;
end $$;
revoke all on function public.checkgo_sync_social_profile() from public,anon,authenticated;
commit;
