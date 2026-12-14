-- REVIEWED PREPARATION ONLY. Apply in a maintenance window after 00_preflight.sql.
-- Requires 202611050001/2. Existing files are NOT replaced. No legacy rows deleted.
begin;
set local lock_timeout='5s';

-- PostgreSQL cannot widen numeric columns while dependent views exist.
-- Snapshot the three known views + grants, drop WITHOUT CASCADE, then restore in
-- this transaction. Unknown downstream dependencies stop migration safely.
create temporary table checkgo_saved_views on commit drop as
 select c.relname,pg_get_viewdef(c.oid,true) as definition
 from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='v'
 and c.relname in ('low_stock_items','product_insights','daily_food_expenses');
create temporary table checkgo_saved_view_grants on commit drop as
 select table_name,grantee,privilege_type,is_grantable from information_schema.role_table_grants
 where table_schema='public' and table_name in ('low_stock_items','product_insights','daily_food_expenses');
drop view public.low_stock_items;
drop view public.product_insights;
drop view public.daily_food_expenses;

-- Fail closed on broken ownership BEFORE adding FKs or copying metadata.
do $$ begin
 if exists(select 1 from public.inventories i left join public.places p on p.id=i.place_id where p.id is null or i.user_id<>p.user_id)
 or exists(select 1 from public.purchase_orders i left join public.places p on p.id=i.place_id where p.id is null or i.user_id<>p.user_id)
 or exists(select 1 from public.stock_movements i left join public.places p on p.id=i.place_id where p.id is null or i.user_id<>p.user_id)
 or exists(select 1 from public.wishlist_items i left join public.places p on p.id=i.place_id where p.id is null or i.user_id<>p.user_id)
 or exists(select 1 from public.purchase_order_items i join public.purchase_orders p on p.id=i.purchase_order_id where i.user_id<>p.user_id)
 then raise exception 'Ownership mismatch: inspect preflight; do not delete or auto-repair'; end if;
end $$;

alter table public.places add column hidden_at timestamptz,
 add column icon_key text not null default 'Home', add column color text not null default 'bg-blue-500',
 add constraint places_owner_id_key unique(user_id,id);
alter table public.purchase_orders add constraint purchase_orders_owner_id_key unique(user_id,id);
alter table public.inventories add constraint inventories_owner_id_key unique(user_id,id);
alter table public.purchase_order_items add constraint purchase_items_owner_id_key unique(user_id,id);
alter table public.inventories add constraint inventory_owned_place_fk foreign key(user_id,place_id) references public.places(user_id,id);
alter table public.purchase_orders add constraint order_owned_place_fk foreign key(user_id,place_id) references public.places(user_id,id);
alter table public.stock_movements add constraint movement_owned_place_fk foreign key(user_id,place_id) references public.places(user_id,id);
alter table public.wishlist_items add constraint wishlist_owned_place_fk foreign key(user_id,place_id) references public.places(user_id,id);
alter table public.purchase_order_items add constraint item_owned_order_fk foreign key(user_id,purchase_order_id) references public.purchase_orders(user_id,id);
alter table public.stock_movements add constraint movement_owned_inventory_fk foreign key(user_id,inventory_id) references public.inventories(user_id,id);
alter table public.stock_movements add constraint movement_owned_purchase_fk foreign key(user_id,purchase_order_item_id) references public.purchase_order_items(user_id,id);

-- The only new domain entity: an owned item. Public products stay untouched.
-- No name-only UNIQUE: existing ambiguous / nonconvertible items remain separate.
create table public.user_items(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 product_id bigint not null references public.products(id) on delete restrict,
 name text not null check(length(btrim(name)) between 1 and 200),
 category_id bigint not null references public.categories(id),
 base_unit text not null check(length(btrim(base_unit)) between 1 and 40),
 unit_version integer not null default 1 check(unit_version>0),
 low_stock_threshold numeric not null default 1 check(low_stock_threshold>=0 and low_stock_threshold<'Infinity'::numeric),
 merged_into_id bigint,
 created_at timestamptz not null default now(),
 unique(user_id,id), unique(user_id,product_id),
 foreign key(user_id,merged_into_id) references public.user_items(user_id,id)
);
create index user_items_suggest_idx on public.user_items(user_id,category_id,name) where merged_into_id is null;

insert into public.user_items(user_id,product_id,name,category_id,base_unit,low_stock_threshold)
 select r.user_id,r.product_id,p.name,p.category_id,p.unit,1
 from (select user_id,product_id from public.inventories union select user_id,product_id from public.purchase_order_items
 union select user_id,product_id from public.stock_movements union select user_id,product_id from public.wishlist_items where product_id is not null) r
 join public.products p on p.id=r.product_id;

alter table public.inventories alter column current_quantity type numeric,
 alter column average_unit_cost type numeric,
 add column item_id bigint,
 add column low_stock_excluded boolean not null default false,
 add column retired_at timestamptz,
 add constraint inventory_owned_item_fk foreign key(user_id,item_id) references public.user_items(user_id,id),
 add constraint inventory_quantity_valid check(current_quantity>=0 and current_quantity<'Infinity'::numeric);
update public.inventories i set item_id=u.id from public.user_items u where u.user_id=i.user_id and u.product_id=i.product_id;
create unique index inventory_active_item_key on public.inventories(user_id,place_id,item_id) where retired_at is null;

-- quantity/unit_price remain the original PURCHASE-unit values. normalized_quantity
-- is a rebuildable projection in CURRENT base units, never a historical amount.
alter table public.purchase_order_items alter column quantity type numeric,
 alter column unit_price type numeric,
 add column item_id bigint,
 add column brand text,
 add column brand_source text not null default 'purchase' check(brand_source in ('purchase','legacy_product_unverified')),
 add column purchase_unit text,
 add column base_unit_snapshot text,
 add column conversion_ratio numeric,
 add column normalized_quantity numeric,
 add constraint purchase_owned_item_fk foreign key(user_id,item_id) references public.user_items(user_id,id);
update public.purchase_order_items i set item_id=u.id,brand=nullif(btrim(p.brand),''),
 brand_source='legacy_product_unverified',purchase_unit=p.unit,base_unit_snapshot=p.unit,conversion_ratio=1,normalized_quantity=i.quantity
 from public.user_items u join public.products p on p.id=u.product_id where i.user_id=u.user_id and i.product_id=u.product_id;

alter table public.stock_movements alter column quantity type numeric, alter column unit_cost type numeric,
 add column item_id bigint, add column unit_snapshot text, add column normalized_quantity numeric,
 add constraint movement_owned_item_fk foreign key(user_id,item_id) references public.user_items(user_id,id);
update public.stock_movements m set item_id=u.id,unit_snapshot=u.base_unit,normalized_quantity=m.quantity
 from public.user_items u where m.user_id=u.user_id and m.product_id=u.product_id;

-- Keep desired_quantity and status for recovery; new API never reads quantity.
alter table public.wishlist_items add column item_id bigint,
 add column brand text,
 add column brand_source text not null default 'explicit' check(brand_source in ('explicit','legacy_product_unverified')),
 add column duplicate_of bigint references public.wishlist_items(id) on delete cascade,
 add constraint wishlist_owned_item_fk foreign key(user_id,item_id) references public.user_items(user_id,id);
update public.wishlist_items w set item_id=u.id,brand=nullif(btrim(p.brand),''),brand_source='legacy_product_unverified'
 from public.user_items u join public.products p on p.id=u.product_id where w.user_id=u.user_id and w.product_id=u.product_id;
-- Retain legacy purchased/archived rows; only active entries participate in v2.
alter table public.wishlist_items drop constraint wishlist_items_user_id_place_id_product_id_status_key;
create unique index wishlist_active_identity on public.wishlist_items(user_id,place_id,item_id,(coalesce(brand,'')))
 where status='active' and duplicate_of is null and item_id is not null;

alter table public.profiles add column custom_avatar_path text;
-- avatar_url remains the social/legacy URL. Custom path takes display priority.
create table public.item_policy_events(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 event_type text not null check(event_type in ('unit_change','merge')),
 item_id bigint not null, details jsonb not null, created_at timestamptz not null default now(),
 foreign key(user_id,item_id) references public.user_items(user_id,id)
);
-- Request rows deliberately contain no transaction bodies/brands/amounts.
create table public.policy_requests(
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, operation text not null, payload_hash text not null,
 result_id bigint, place_id bigint, primary key(user_id,request_id)
);
create table public.storage_cleanup_jobs(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 bucket_id text not null, object_path text not null, created_at timestamptz not null default now(),
 unique(bucket_id,object_path)
);

alter table public.user_items enable row level security;
alter table public.item_policy_events enable row level security;
alter table public.policy_requests enable row level security;
alter table public.storage_cleanup_jobs enable row level security;
create policy owned_user_items_read on public.user_items for select to authenticated using(user_id=auth.uid());
create policy owned_item_events_read on public.item_policy_events for select to authenticated using(user_id=auth.uid());
create policy owned_policy_requests_read on public.policy_requests for select to authenticated using(user_id=auth.uid());
-- No client policy on cleanup jobs. Worker/admin only.
revoke all on public.user_items,public.item_policy_events,public.policy_requests,public.storage_cleanup_jobs from public,anon,authenticated;
grant select on public.user_items,public.item_policy_events,public.policy_requests to authenticated;

create index purchase_items_item_idx on public.purchase_order_items(user_id,item_id);
create index movements_item_idx on public.stock_movements(user_id,item_id,moved_at);
comment on column public.wishlist_items.desired_quantity is 'Legacy only. V2 wishlist has no quantity input, sum, or decrement.';
comment on column public.purchase_order_items.normalized_quantity is 'Current-base-unit projection; purchase quantity/unit/ratio and all amounts remain historical snapshots.';
do $$ declare v record; begin
 for v in select * from checkgo_saved_views loop
  execute format('create view public.%I with (security_invoker=true) as %s',v.relname,v.definition);
 end loop;
 for v in select * from checkgo_saved_view_grants loop
  execute format('grant %s on public.%I to %s %s',v.privilege_type,v.table_name,
   case when v.grantee='PUBLIC' then 'PUBLIC' else quote_ident(v.grantee) end,
   case when v.is_grantable='YES' then 'with grant option' else '' end);
 end loop;
end $$;
commit;
