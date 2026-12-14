-- V2 contract. Reuses the original purchase/consume accounting algorithm, with
-- owned items, explicit unit conversion and purchase-brand snapshots.
-- Run after 001, then 003 cutover in the SAME maintenance window.
begin;
set local lock_timeout='5s';
create schema if not exists checkgo_private;
revoke all on schema checkgo_private from public,anon,authenticated;

-- One owned profile lock serializes ALL v2 writes for a user (small MVP workload).
-- This also protects multi-place unit changes and first-ever item creation.
create function checkgo_private.lock_user() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where id=u for update;
 if not found then raise exception 'Profile missing' using errcode='42501'; end if;
 return u;
end $$;
create function checkgo_private.quantity(q numeric) returns numeric language plpgsql immutable set search_path='' as $$
begin
 if q is null or q<=0 or q>=1000000000000000000 or q<>round(q,12) then
 raise exception 'Quantity/ratio must be positive, finite, below 1e18, <=12 decimals'; end if;
 return q;
end $$;
create function checkgo_private.begin_request(u uuid,r uuid,op text,payload jsonb,pl bigint) returns bigint
 language plpgsql set search_path='' as $$
declare old public.policy_requests%rowtype;
begin
 if r is null then raise exception 'request_id required'; end if;
 select * into old from public.policy_requests where user_id=u and request_id=r;
 if found then
  if old.operation<>op or old.payload_hash<>md5(payload::text) then raise exception 'request_id reused with different payload'; end if;
  if old.result_id is null then raise exception 'Incomplete request'; end if;
  return old.result_id;
 end if;
 insert into public.policy_requests(user_id,request_id,operation,payload_hash,place_id) values(u,r,op,md5(payload::text),pl);
 return null;
end $$;

create function public.checkgo_resolve_item(p_name text,p_category_id bigint,p_base_unit text,p_separate boolean default false)
 returns public.user_items language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); item public.user_items%rowtype; n integer; pid bigint;
begin
 if length(btrim(p_name)) not between 1 and 200 or p_name is null
 or length(btrim(p_base_unit)) not between 1 and 40 or p_base_unit is null then raise exception 'Name and base unit required'; end if;
 select count(*) into n from public.user_items where user_id=u and name=btrim(p_name) and category_id=p_category_id and merged_into_id is null;
 if not p_separate and n>1 then raise exception 'Ambiguous item: select an existing item_id; do not guess conversion'; end if;
 if not p_separate and n=1 then
  select * into item from public.user_items where user_id=u and name=btrim(p_name) and category_id=p_category_id and merged_into_id is null;
  return item; -- UI applies existing base_unit; never adopts a different incoming unit.
 end if;
 insert into public.products(category_id,name,brand,unit,is_food)
 select id,btrim(p_name),null,btrim(p_base_unit),coalesce(is_food,false) from public.categories where id=p_category_id returning id into pid;
 if pid is null then raise exception 'Category not found'; end if;
 insert into public.user_items(user_id,product_id,name,category_id,base_unit)
 values(u,pid,btrim(p_name),p_category_id,btrim(p_base_unit)) returning * into item;
 return item;
end $$;

-- items: [{item_id, unit_version, brand:null|text, purchase_unit, conversion_ratio,
--          quantity, line_total}]. conversion_ratio: 1 purchase unit = r base units.
create function public.checkgo_record_purchase_v2(
 p_request_id uuid,p_place_id bigint,p_purchased_at timestamptz,p_total_amount numeric,p_items jsonb,
 p_store_id bigint default null,p_note text default null,p_receipt_image_path text default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare
 u uuid:=checkgo_private.lock_user(); prior bigint; line jsonb; item public.user_items%rowtype;
 inv public.inventories%rowtype; q numeric; ratio numeric; bq numeric; cost numeric; total numeric:=0;
 amount numeric; avg_cost numeric; oid bigint; iid bigint; brand_value text; unit_value text;
begin
 prior:=checkgo_private.begin_request(u,p_request_id,'purchase',jsonb_build_array(p_place_id,p_purchased_at,p_total_amount,p_items,p_store_id,p_note,p_receipt_image_path),p_place_id);
 if prior is not null then return prior; end if;
 perform 1 from public.places where id=p_place_id and user_id=u and hidden_at is null for update;
 if not found then raise exception 'Active owned place required' using errcode='42501'; end if;
 if p_purchased_at is null or not isfinite(p_purchased_at) or p_purchased_at>clock_timestamp() then raise exception 'Finite nonfuture purchase time required'; end if;
 if p_total_amount is null or p_total_amount<0 or p_total_amount>='Infinity'::numeric or p_total_amount<>round(p_total_amount,2) then raise exception 'Invalid payment total'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Items array required'; end if;
 if jsonb_array_length(p_items) not between 1 and 200 then raise exception '1..200 items required'; end if;
 if p_store_id is not null and not exists(select 1 from public.stores where id=p_store_id) then raise exception 'Store not found'; end if;
 if p_receipt_image_path is not null and split_part(p_receipt_image_path,'/',1)<>u::text then raise exception 'Receipt must belong to caller'; end if;
 insert into public.purchase_orders(user_id,place_id,store_id,purchased_at,total_amount,note,receipt_image_path)
 values(u,p_place_id,p_store_id,p_purchased_at,p_total_amount,p_note,p_receipt_image_path) returning id into oid;
 for line in select value from jsonb_array_elements(p_items) order by (value->>'item_id')::bigint loop
  select * into item from public.user_items where user_id=u and id=(line->>'item_id')::bigint and merged_into_id is null for update;
  if not found then raise exception 'Owned active item required' using errcode='42501'; end if;
  if (line->>'unit_version')::integer is distinct from item.unit_version then raise exception 'Unit version changed; reload'; end if;
  if not (line ? 'brand') or jsonb_typeof(line->'brand') not in ('null','string') then raise exception 'Purchase brand key required (null means unbranded)'; end if;
  brand_value:=nullif(btrim(line->>'brand'),'');
  unit_value:=btrim(line->>'purchase_unit');
  if unit_value is null or length(unit_value) not between 1 and 40 then raise exception 'Purchase unit required'; end if;
  q:=checkgo_private.quantity((line->>'quantity')::numeric);
  ratio:=checkgo_private.quantity((line->>'conversion_ratio')::numeric);
  if unit_value=item.base_unit and ratio<>1 then raise exception 'Same unit requires ratio 1'; end if;
  bq:=checkgo_private.quantity(q*ratio);
  amount:=(line->>'line_total')::numeric;
  if amount is null or amount<0 or amount>='Infinity'::numeric or amount<>round(amount,2) then raise exception 'Invalid line total'; end if;
  total:=total+amount;
  insert into public.inventories(user_id,place_id,product_id,item_id,current_quantity)
  values(u,p_place_id,item.product_id,item.id,0) on conflict(user_id,place_id,product_id) do nothing;
  select * into strict inv from public.inventories where user_id=u and place_id=p_place_id and item_id=item.id and retired_at is null for update;
  if inv.current_quantity>0 and inv.average_unit_cost is null then raise exception 'Opening cost must be reviewed'; end if;
  if exists(select 1 from public.stock_movements where user_id=u and item_id=item.id and place_id=p_place_id and moved_at>p_purchased_at) then raise exception 'Backdated purchase requires chronological rebuild'; end if;
  cost:=amount/bq;
  avg_cost:=case when inv.current_quantity=0 then cost else (inv.current_quantity*inv.average_unit_cost+amount)/(inv.current_quantity+bq) end;
  perform checkgo_private.quantity(inv.current_quantity+bq);
  insert into public.purchase_order_items(user_id,purchase_order_id,product_id,item_id,quantity,unit_price,line_total,
   brand,brand_source,purchase_unit,base_unit_snapshot,conversion_ratio,normalized_quantity)
  values(u,oid,item.product_id,item.id,q,amount/q,amount,brand_value,'purchase',unit_value,item.base_unit,ratio,bq) returning id into iid;
  insert into public.stock_movements(user_id,product_id,item_id,place_id,inventory_id,movement_type,quantity,moved_at,purchase_order_item_id,note,unit_cost,amount,unit_snapshot,normalized_quantity)
  values(u,item.product_id,item.id,p_place_id,inv.id,'IN',bq,p_purchased_at,iid,p_note,cost,amount,item.base_unit,bq);
  update public.inventories set current_quantity=current_quantity+bq,average_unit_cost=avg_cost,
   low_stock_excluded=case when current_quantity+bq>item.low_stock_threshold then false else low_stock_excluded end,updated_at=clock_timestamp()
  where id=inv.id and user_id=u;
 end loop;
 if total<>p_total_amount then raise exception 'Item totals must equal payment total'; end if;
 -- Evaluate final inventory AFTER all lines. Exact purchase-line brand, never products.brand.
 -- Legacy inferred brands are not trusted: confirm in wishlist UI before automatic removal.
 delete from public.wishlist_items w using public.purchase_order_items pi,public.inventories i
 where pi.purchase_order_id=oid and pi.user_id=u and w.user_id=u and i.user_id=u
 and w.place_id=p_place_id and i.place_id=p_place_id and w.item_id=pi.item_id and i.item_id=pi.item_id
 and i.retired_at is null and i.current_quantity>=1 and w.status='active' and w.duplicate_of is null
 and w.brand_source='explicit' and coalesce(w.brand,'')=coalesce(pi.brand,'');
 update public.policy_requests set result_id=oid where user_id=u and request_id=p_request_id;
 return oid;
end $$;

create function public.checkgo_consume_inventory_v2(p_request_id uuid,p_inventory_id bigint,p_quantity numeric,
 p_unit_version integer,p_moved_at timestamptz default now(),p_note text default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); inv public.inventories%rowtype; item public.user_items%rowtype; prior bigint; mid bigint; amount numeric;
begin
 prior:=checkgo_private.begin_request(u,p_request_id,'consume',jsonb_build_array(p_inventory_id,p_quantity,p_unit_version,p_moved_at,p_note),null);
 if prior is not null then return prior; end if;
 select * into inv from public.inventories where id=p_inventory_id and user_id=u and retired_at is null for update;
 if not found then raise exception 'Owned inventory required' using errcode='42501'; end if;
 select * into strict item from public.user_items where id=inv.item_id and user_id=u and merged_into_id is null;
 if p_unit_version is distinct from item.unit_version then raise exception 'Unit version changed; reload'; end if;
 perform 1 from public.places where id=inv.place_id and user_id=u and hidden_at is null;
 if not found then raise exception 'Active owned place required'; end if;
 perform checkgo_private.quantity(p_quantity);
 if p_quantity>inv.current_quantity then raise exception 'Insufficient stock'; end if;
 if inv.average_unit_cost is null then raise exception 'Opening cost must be reviewed'; end if;
 if p_moved_at is null or not isfinite(p_moved_at) or p_moved_at>clock_timestamp() then raise exception 'Finite nonfuture time required'; end if;
 if exists(select 1 from public.stock_movements where user_id=u and item_id=item.id and place_id=inv.place_id and moved_at>p_moved_at) then raise exception 'Backdated consumption requires chronological rebuild'; end if;
 amount:=round(p_quantity*inv.average_unit_cost,2);
 insert into public.stock_movements(user_id,product_id,item_id,place_id,inventory_id,movement_type,quantity,moved_at,note,unit_cost,amount,unit_snapshot,normalized_quantity)
 values(u,inv.product_id,item.id,inv.place_id,inv.id,'OUT',p_quantity,p_moved_at,p_note,inv.average_unit_cost,amount,item.base_unit,p_quantity) returning id into mid;
 update public.inventories set current_quantity=current_quantity-p_quantity,
 average_unit_cost=case when current_quantity=p_quantity then null else average_unit_cost end,updated_at=clock_timestamp() where id=inv.id and user_id=u;
 update public.policy_requests set result_id=mid,place_id=inv.place_id where user_id=u and request_id=p_request_id;
 return mid;
end $$;

-- CRUD and batch registration: [{place_id,item_id,brand,name?,price?,shop?}].
-- Duplicate registration is a no-op, NEVER quantity addition.
create function public.checkgo_save_wishlist(p_entries jsonb) returns bigint[] language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); e jsonb; item public.user_items%rowtype; wid bigint; ids bigint[]:='{}'; b text; pl bigint; price_value numeric;
begin
 if jsonb_typeof(p_entries) is distinct from 'array' then raise exception 'Entries array required'; end if;
 if jsonb_array_length(p_entries) not between 1 and 200 then raise exception '1..200 entries required'; end if;
 for e in select value from jsonb_array_elements(p_entries) loop
  pl:=(e->>'place_id')::bigint;
  perform 1 from public.places where user_id=u and id=pl and hidden_at is null;
  if not found then raise exception 'Active owned place required' using errcode='42501'; end if;
  select * into item from public.user_items where id=(e->>'item_id')::bigint and user_id=u and merged_into_id is null;
  if not found then raise exception 'Owned active item required' using errcode='42501'; end if;
  if not(e ? 'brand') or jsonb_typeof(e->'brand') not in ('null','string') then raise exception 'Explicit brand key required'; end if;
  b:=nullif(btrim(e->>'brand'),''); price_value:=(e->>'price')::numeric;
  if price_value is not null and (price_value<0 or price_value>='Infinity'::numeric or price_value<>round(price_value,2)) then raise exception 'Invalid expected price'; end if;
  select id into wid from public.wishlist_items where user_id=u and place_id=pl and item_id=item.id and coalesce(brand,'')=coalesce(b,'') and status='active' and duplicate_of is null;
  if wid is null then
   insert into public.wishlist_items(user_id,place_id,product_id,item_id,brand,brand_source,name,price,shop)
   values(u,pl,item.product_id,item.id,b,'explicit',coalesce(nullif(btrim(e->>'name'),''),item.name),price_value,nullif(btrim(e->>'shop'),'')) returning id into wid;
  end if;
  ids:=array_append(ids,wid);
 end loop;
 return ids;
end $$;

create function public.checkgo_edit_wishlist(p_id bigint,p_brand text,p_name text,p_price numeric default null,p_shop text default null)
 returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user();
begin
 if p_name is null or length(btrim(p_name)) not between 1 and 200 then raise exception 'Name required'; end if;
 if p_price is not null and (p_price<0 or p_price>='Infinity'::numeric or p_price<>round(p_price,2)) then raise exception 'Invalid expected price'; end if;
 update public.wishlist_items set brand=nullif(btrim(p_brand),''),brand_source='explicit',name=btrim(p_name),price=p_price,shop=nullif(btrim(p_shop),'')
 where id=p_id and user_id=u and status='active' and duplicate_of is null;
 if not found then raise exception 'Owned active wishlist entry required' using errcode='42501'; end if;
 -- Identity collision fails the UNIQUE index and rolls back; never silently loses an entry.
end $$;
create function public.checkgo_delete_wishlist(p_ids bigint[]) returns integer language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); n integer;
begin
 if p_ids is null or cardinality(p_ids)>500 then raise exception 'At most 500 selected IDs required'; end if;
 if exists(select 1 from unnest(p_ids) x where x is null or not exists(select 1 from public.wishlist_items where id=x and user_id=u)) then raise exception 'Selection contains unavailable entries' using errcode='42501'; end if;
 delete from public.wishlist_items where user_id=u and id=any(p_ids); get diagnostics n=row_count; return n;
end $$;

create function public.checkgo_update_place(p_id bigint,p_name text,p_icon_key text,p_color text,p_hidden boolean)
 returns public.places language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); result public.places%rowtype;
begin
 if p_name is null or length(btrim(p_name)) not between 1 and 80 or p_hidden is null then raise exception 'Valid name and hidden state required'; end if;
 if p_icon_key is null or not(p_icon_key=any(array['Home','School','Briefcase','Building2','TreePine','Car','Heart','Star','Coffee'])) then raise exception 'Invalid icon'; end if;
 if p_color is null or not(p_color=any(array['bg-blue-600','bg-blue-500','bg-green-500','bg-violet-500','bg-red-500','bg-orange-500','bg-pink-500','bg-yellow-500','bg-teal-500'])) then raise exception 'Invalid color'; end if;
 update public.places set name=btrim(p_name),icon_key=p_icon_key,color=p_color,hidden_at=case when p_hidden then coalesce(hidden_at,now()) else null end
 where id=p_id and user_id=u returning * into result;
 if not found then raise exception 'Owned place required' using errcode='42501'; end if;
 return result;
end $$;
create function public.checkgo_delete_place(p_id bigint,p_expected_name text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); pl public.places%rowtype;
begin
 select * into pl from public.places where id=p_id and user_id=u for update;
 if not found or p_expected_name is distinct from pl.name then raise exception 'Place confirmation mismatch' using errcode='42501'; end if;
 -- Reject cross-place movement/order or inventory references instead of SET NULL-ing another place.
 if exists(select 1 from public.stock_movements m left join public.purchase_order_items pi on pi.id=m.purchase_order_item_id
 left join public.purchase_orders o on o.id=pi.purchase_order_id left join public.inventories i on i.id=m.inventory_id
 where ((m.place_id=p_id or o.place_id=p_id or i.place_id=p_id) and
 (m.user_id<>u or (o.id is not null and (o.user_id<>u or o.place_id<>m.place_id)) or (i.id is not null and (i.user_id<>u or i.place_id<>m.place_id))))) then raise exception 'Cross-place reference; manual review required'; end if;
 insert into public.storage_cleanup_jobs(user_id,bucket_id,object_path)
 select u,'receipt-images',receipt_image_path from public.purchase_orders o where o.user_id=u and o.place_id=p_id and receipt_image_path is not null
 and split_part(receipt_image_path,'/',1)=u::text
 and not exists(select 1 from public.purchase_orders other where other.receipt_image_path=o.receipt_image_path and other.place_id<>p_id)
 on conflict(bucket_id,object_path) do nothing;
 delete from public.stock_movements where user_id=u and place_id=p_id;
 delete from public.purchase_order_items where user_id=u and purchase_order_id in(select id from public.purchase_orders where user_id=u and place_id=p_id);
 delete from public.purchase_orders where user_id=u and place_id=p_id;
 delete from public.wishlist_items where user_id=u and place_id=p_id;
 delete from public.inventories where user_id=u and place_id=p_id;
 -- Remove place-specific balance snapshots from item audit events too.
 update public.item_policy_events e set details=jsonb_set(details,'{inventories}',
  (select coalesce(jsonb_agg(x),'[]') from jsonb_array_elements(coalesce(e.details->'inventories','[]')) x where (x->>'place_id')::bigint is distinct from p_id))
 where e.user_id=u and e.details ? 'inventories';
 update public.item_policy_events e set details=jsonb_set(details,'{places}',
  (select coalesce(jsonb_agg(x),'[]') from jsonb_array_elements(coalesce(e.details->'places','[]')) x where (x->>'place_id')::bigint is distinct from p_id))
 where e.user_id=u and e.details ? 'places';
 -- Keep idempotency tombstones: retries must never recreate a deleted purchase.
 update public.policy_requests set place_id=null where user_id=u and place_id=p_id;
 delete from public.places where id=p_id and user_id=u;
end $$;

create function public.checkgo_set_low_stock_excluded(p_inventory_ids bigint[],p_excluded boolean)
 returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user();
begin
 if p_excluded is null or p_inventory_ids is null or cardinality(p_inventory_ids)>500 then raise exception 'Valid selection required'; end if;
 if exists(select 1 from unnest(p_inventory_ids) x where x is null or not exists(select 1 from public.inventories i where i.id=x and i.user_id=u and i.retired_at is null)) then raise exception 'Owned inventories required'; end if;
 update public.inventories i set low_stock_excluded=p_excluded from public.user_items it
 where i.user_id=u and i.id=any(p_inventory_ids) and it.id=i.item_id and it.user_id=u
 and (not p_excluded or i.current_quantity<=it.low_stock_threshold);
end $$;
create function public.checkgo_low_stock(p_place_id bigint default null,p_show_excluded boolean default false)
 returns table(inventory_id bigint,item_id bigint,place_id bigint,place_name text,name text,base_unit text,current_quantity numeric,threshold numeric,excluded boolean)
 language sql stable security invoker set search_path='' as $$
 select i.id,it.id,p.id,p.name,it.name,it.base_unit,i.current_quantity,it.low_stock_threshold,i.low_stock_excluded
 from public.inventories i join public.user_items it on it.user_id=i.user_id and it.id=i.item_id
 join public.places p on p.user_id=i.user_id and p.id=i.place_id
 where i.user_id=auth.uid() and i.retired_at is null and it.merged_into_id is null and p.hidden_at is null
 and (p_place_id is null or i.place_id=p_place_id) and i.current_quantity<=it.low_stock_threshold
 and (p_show_excluded or not i.low_stock_excluded) order by p.id,it.name,i.id;
$$;

create function public.checkgo_change_base_unit(p_request_id uuid,p_item_id bigint,p_expected_version integer,p_new_unit text,p_ratio numeric)
 returns bigint language plpgsql security definer set search_path='' as $$
declare u uuid:=checkgo_private.lock_user(); it public.user_items%rowtype; prior bigint; eid bigint;
begin
 prior:=checkgo_private.begin_request(u,p_request_id,'unit_change',jsonb_build_array(p_item_id,p_expected_version,p_new_unit,p_ratio),null);
 if prior is not null then return prior; end if;
 select * into it from public.user_items where id=p_item_id and user_id=u and merged_into_id is null for update;
 if not found then raise exception 'Owned active item required'; end if;
 if it.unit_version is distinct from p_expected_version then raise exception 'Unit version changed; reload'; end if;
 perform checkgo_private.quantity(p_ratio);
 if p_new_unit is null or length(btrim(p_new_unit)) not between 1 and 40 or btrim(p_new_unit)=it.base_unit then raise exception 'Different valid new unit required'; end if;
 -- Reject precision loss instead of rounding quantities. Preserve monetary snapshots.
 if exists(select 1 from public.inventories where user_id=u and item_id=it.id and retired_at is null and (current_quantity*p_ratio<>round(current_quantity*p_ratio,12) or current_quantity*p_ratio>=1e18))
 or exists(select 1 from public.purchase_order_items where user_id=u and item_id=it.id and (normalized_quantity*p_ratio<>round(normalized_quantity*p_ratio,12) or abs(normalized_quantity*p_ratio)>=1e18))
 or exists(select 1 from public.stock_movements where user_id=u and item_id=it.id and (normalized_quantity*p_ratio<>round(normalized_quantity*p_ratio,12) or abs(normalized_quantity*p_ratio)>=1e18))
 or it.low_stock_threshold*p_ratio<>round(it.low_stock_threshold*p_ratio,12) or it.low_stock_threshold*p_ratio>=1e18
 then raise exception 'Conversion would lose precision or overflow'; end if;
 insert into public.item_policy_events(user_id,event_type,item_id,details)
 values(u,'unit_change',it.id,jsonb_build_object('old_unit',it.base_unit,'new_unit',btrim(p_new_unit),'ratio',p_ratio,'old_version',it.unit_version,
 'inventories',(select coalesce(jsonb_agg(to_jsonb(i)),'[]') from public.inventories i where user_id=u and item_id=it.id and retired_at is null))) returning id into eid;
 update public.inventories set current_quantity=current_quantity*p_ratio,average_unit_cost=average_unit_cost/p_ratio,updated_at=clock_timestamp() where user_id=u and item_id=it.id and retired_at is null;
 update public.purchase_order_items set normalized_quantity=normalized_quantity*p_ratio where user_id=u and item_id=it.id;
 update public.stock_movements set normalized_quantity=normalized_quantity*p_ratio where user_id=u and item_id=it.id;
 update public.user_items set base_unit=btrim(p_new_unit),unit_version=unit_version+1,low_stock_threshold=low_stock_threshold*p_ratio where user_id=u and id=it.id;
 update public.policy_requests set result_id=eid where user_id=u and request_id=p_request_id;
 return eid;
end $$;

-- Historical line totals divided by normalized quantities, weighted by quantity.
-- Brand and store always come from THE SAME latest purchase line.
create function public.checkgo_product_analysis(p_item_id bigint) returns jsonb language sql stable security invoker set search_path='' as $$
 with bought as (select pi.*,po.purchased_at,po.store_id,s.name as store_name from public.purchase_order_items pi
 join public.purchase_orders po on po.id=pi.purchase_order_id and po.user_id=pi.user_id
 left join public.stores s on s.id=po.store_id where pi.user_id=auth.uid() and pi.item_id=p_item_id),
 held as(select * from public.inventories where user_id=auth.uid() and item_id=p_item_id and retired_at is null)
 select jsonb_build_object(
 'item',(select to_jsonb(it) from public.user_items it where user_id=auth.uid() and id=p_item_id),
 'stock',(select coalesce(sum(current_quantity),0) from held),
 'average_unit_cost',(select case when bool_or(current_quantity>0 and average_unit_cost is null) then null else sum(current_quantity*average_unit_cost)/nullif(sum(current_quantity),0) end from held),
 'average_purchase_price',(select sum(line_total)/nullif(sum(normalized_quantity),0) from bought where line_total is not null and normalized_quantity>0),
 'latest',(select to_jsonb(b) from bought b order by purchased_at desc,id desc limit 1),
 'cheapest',(select to_jsonb(b) from bought b where line_total is not null and normalized_quantity>0 order by line_total/normalized_quantity,purchased_at desc,id desc limit 1),
 'purchase_count',(select count(distinct purchase_order_id) from bought),
 'usage_count',(select count(*) from public.stock_movements where user_id=auth.uid() and item_id=p_item_id and movement_type='OUT')
 );
$$;

-- All helper functions remain private; explicitly grant ONLY reviewed public RPCs.
revoke all on all functions in schema checkgo_private from public,anon,authenticated;
do $$ declare f record; begin
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and proname in
 ('checkgo_resolve_item','checkgo_record_purchase_v2','checkgo_consume_inventory_v2','checkgo_save_wishlist','checkgo_edit_wishlist','checkgo_delete_wishlist',
 'checkgo_update_place','checkgo_delete_place','checkgo_set_low_stock_excluded','checkgo_low_stock','checkgo_change_base_unit','checkgo_product_analysis') loop
 execute format('revoke all on function %s from public, anon, authenticated',f.signature);
 execute format('grant execute on function %s to authenticated',f.signature);
 end loop;
end $$;
commit;
