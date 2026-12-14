-- Synthetic only. No production rows or identifiers.
insert into auth.users(id,email) values('00000000-0000-0000-0000-000000000001','one@example.invalid'),('00000000-0000-0000-0000-000000000002','two@example.invalid');
insert into public.categories(name,is_food) values('테스트 식품',true);
insert into public.stores(name) values('테스트 매장');
insert into public.products(category_id,name,brand,unit,is_food)
 select id,'기존 우유','기존브랜드','개',true from public.categories;
insert into public.inventories(user_id,place_id,product_id,current_quantity,average_unit_cost)
 select p.user_id,p.id,pr.id,2,1000 from public.places p cross join public.products pr where p.name='본가';
insert into public.purchase_orders(user_id,place_id,total_amount,purchased_at)
 select user_id,id,2000,'2026-01-01T00:00:00Z' from public.places where name='본가';
insert into public.purchase_order_items(user_id,purchase_order_id,product_id,quantity,unit_price,line_total)
 select o.user_id,o.id,p.id,2,1000,2000 from public.purchase_orders o cross join public.products p;
insert into public.stock_movements(user_id,place_id,product_id,movement_type,quantity,moved_at,unit_cost,amount,inventory_id,purchase_order_item_id)
 select i.user_id,i.place_id,i.product_id,'IN',2,'2026-01-01T00:00:00Z',1000,2000,i.id,pi.id from public.inventories i join public.purchase_orders po on po.user_id=i.user_id and po.place_id=i.place_id join public.purchase_order_items pi on pi.purchase_order_id=po.id;
insert into public.wishlist_items(user_id,place_id,product_id,name,desired_quantity)
 select user_id,place_id,product_id,'기존 우유',7 from public.inventories;

create table public.test_original_rows(relation text,id bigint,original jsonb);
do $$ declare t text; begin
 foreach t in array array['inventories','purchase_orders','purchase_order_items','stock_movements','wishlist_items','products','stores','places'] loop
 execute format('insert into public.test_original_rows select %L,id,to_jsonb(t) from public.%I t',t,t);
 end loop;
end $$;
