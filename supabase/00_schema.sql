-- =====================================================================
-- CheckGo 기준 스키마 (2026-2학기 시작 시점)
-- 출처: 1학기 Supabase 프로젝트(beiiwykdmvqoovbetjnl)에서 2026-11-03 추출
-- 사용법: 새 Supabase 프로젝트의 SQL Editor에 전체를 붙여 넣고 한 번 실행
--         (빈 프로젝트 기준. 이미 테이블이 있으면 오류가 납니다)
-- 1학기의 00~07번 SQL을 모두 반영한 최종 상태이며, 맨 아래
-- "수정 사항" 섹션만 1학기 DB와 다릅니다.
-- =====================================================================

set check_function_bodies = off;


-- ---------------------------------------------------------------------
-- 1. 테이블
-- ---------------------------------------------------------------------

create table public.profiles (
  id uuid not null,
  email text,
  full_name text,
  avatar_url text,
  provider text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.categories (
  id bigint generated always as identity not null,
  name text not null
);

create table public.stores (
  id bigint generated always as identity not null,
  name text not null
);

create table public.products (
  id bigint generated always as identity not null,
  category_id bigint not null,
  name text not null,
  brand text,
  unit text not null,
  is_food boolean default false not null,
  low_stock_threshold numeric(10,2) default 1 not null
);

create table public.places (
  id bigint generated always as identity not null,
  user_id uuid not null,
  name text not null,
  place_type text,
  created_at timestamp with time zone default now() not null
);

create table public.inventories (
  id bigint generated always as identity not null,
  user_id uuid not null,
  place_id bigint not null,
  product_id bigint not null,
  current_quantity numeric(10,2) default 0 not null,
  updated_at timestamp with time zone default now() not null,
  price numeric
);

create table public.purchase_orders (
  id bigint generated always as identity not null,
  user_id uuid not null,
  place_id bigint not null,
  store_id bigint,
  purchased_at timestamp with time zone default now() not null,
  total_amount numeric(12,2),
  note text,
  receipt_image_path text
);

create table public.purchase_order_items (
  id bigint generated always as identity not null,
  user_id uuid not null,
  purchase_order_id bigint not null,
  product_id bigint not null,
  quantity numeric(10,2) not null,
  unit_price numeric(12,2) not null,
  line_total numeric(12,2)
);

create table public.stock_movements (
  id bigint generated always as identity not null,
  user_id uuid not null,
  product_id bigint not null,
  place_id bigint not null,
  movement_type text not null,
  quantity numeric(10,2) not null,
  moved_at timestamp with time zone default now() not null,
  purchase_order_item_id bigint,
  note text
);

create table public.wishlist_items (
  id bigint generated always as identity not null,
  user_id uuid not null,
  place_id bigint not null,
  product_id bigint,
  desired_quantity numeric(10,2) default 1 not null,
  status text default 'active'::text not null,
  created_at timestamp with time zone default now() not null,
  place bigint,
  name text,
  price numeric,
  shop text
);


-- ---------------------------------------------------------------------
-- 2. 제약조건 (PK / UNIQUE / CHECK / FK)
-- ---------------------------------------------------------------------

alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);

alter table public.categories add constraint categories_pkey PRIMARY KEY (id);

alter table public.categories add constraint categories_name_key UNIQUE (name);

alter table public.stores add constraint stores_pkey PRIMARY KEY (id);

alter table public.stores add constraint stores_name_key UNIQUE (name);

alter table public.products add constraint products_pkey PRIMARY KEY (id);

alter table public.places add constraint places_pkey PRIMARY KEY (id);

alter table public.places add constraint places_user_id_name_key UNIQUE (user_id, name);

alter table public.inventories add constraint inventories_pkey PRIMARY KEY (id);

alter table public.inventories add constraint inventories_user_id_place_id_product_id_key UNIQUE (user_id, place_id, product_id);

alter table public.purchase_orders add constraint purchase_orders_pkey PRIMARY KEY (id);

alter table public.purchase_order_items add constraint purchase_order_items_pkey PRIMARY KEY (id);

alter table public.stock_movements add constraint stock_movements_movement_type_check CHECK ((movement_type = ANY (ARRAY['IN'::text, 'OUT'::text, 'ADJUST'::text])));

alter table public.stock_movements add constraint stock_movements_pkey PRIMARY KEY (id);

alter table public.wishlist_items add constraint wishlist_items_status_check CHECK ((status = ANY (ARRAY['active'::text, 'purchased'::text, 'archived'::text])));

alter table public.wishlist_items add constraint wishlist_items_pkey PRIMARY KEY (id);

alter table public.wishlist_items add constraint wishlist_items_user_id_place_id_product_id_status_key UNIQUE (user_id, place_id, product_id, status);

alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.products add constraint products_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT;

alter table public.places add constraint places_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.inventories add constraint inventories_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.inventories add constraint inventories_place_id_fkey FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE;

alter table public.inventories add constraint inventories_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;

alter table public.purchase_orders add constraint purchase_orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.purchase_orders add constraint purchase_orders_place_id_fkey FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE RESTRICT;

alter table public.purchase_orders add constraint purchase_orders_store_id_fkey FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL;

alter table public.purchase_order_items add constraint purchase_order_items_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.purchase_order_items add constraint purchase_order_items_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE;

alter table public.purchase_order_items add constraint purchase_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;

alter table public.stock_movements add constraint stock_movements_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.stock_movements add constraint stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;

alter table public.stock_movements add constraint stock_movements_place_id_fkey FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE;

alter table public.stock_movements add constraint stock_movements_purchase_order_item_id_fkey FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items(id) ON DELETE SET NULL;

alter table public.wishlist_items add constraint wishlist_items_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.wishlist_items add constraint wishlist_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;


-- ---------------------------------------------------------------------
-- 3. 함수
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    insert into public.profiles (
      id,
      email,
      full_name,
      avatar_url,
      provider
    )
    values (
      new.id,
      new.email,
      coalesce(
        new.raw_user_meta_data->>'full_name',
        new.raw_user_meta_data->>'name'
      ),
      new.raw_user_meta_data->>'avatar_url',
      new.raw_app_meta_data->>'provider'
    )
    on conflict (id) do update
    set
      email = excluded.email,
      full_name = coalesce(excluded.full_name, public.profiles.full_name),
      avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
      provider = coalesce(excluded.provider, public.profiles.provider),
      updated_at = now();
  exception
    when others then
      raise warning 'handle_new_user profile sync failed for user %: %', new.id, sqlerrm;
  end;

  begin
    insert into public.places (user_id, name, place_type)
    select new.id, place_name, place_type
    from (
      values
        ('기숙사', 'dorm'),
        ('본가', 'home'),
        ('학교 사물함', 'school'),
        ('자취방', 'room')
    ) as default_places(place_name, place_type)
    where not exists (
      select 1
      from public.places p
      where p.user_id = new.id
        and p.name = default_places.place_name
    );
  exception
    when others then
      raise warning 'handle_new_user place sync failed for user %: %', new.id, sqlerrm;
  end;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;


-- ---------------------------------------------------------------------
-- 4. 뷰
-- ---------------------------------------------------------------------

create or replace view public.low_stock_items as
 SELECT i.id AS inventory_id,
    i.user_id,
    i.place_id,
    pl.name AS place_name,
    pl.place_type,
    i.product_id,
    pr.name AS product_name,
    pr.brand,
    pr.unit,
    c.name AS category,
    i.current_quantity,
    pr.low_stock_threshold,
    i.updated_at
   FROM (((inventories i
     JOIN places pl ON ((pl.id = i.place_id)))
     JOIN products pr ON ((pr.id = i.product_id)))
     JOIN categories c ON ((c.id = pr.category_id)))
  WHERE (i.current_quantity <= pr.low_stock_threshold);

create or replace view public.product_insights as
 WITH out_movements AS (
         SELECT stock_movements.user_id,
            stock_movements.product_id,
            stock_movements.moved_at,
            lag(stock_movements.moved_at) OVER (PARTITION BY stock_movements.user_id, stock_movements.product_id ORDER BY stock_movements.moved_at) AS previous_moved_at
           FROM stock_movements
          WHERE (stock_movements.movement_type = 'OUT'::text)
        )
 SELECT p.id AS product_id,
    p.name AS product_name,
    p.brand,
    p.unit,
    c.name AS category,
    poi.user_id,
    min(poi.unit_price) AS lowest_unit_price,
    avg((EXTRACT(epoch FROM (om.moved_at - om.previous_moved_at)) / 86400.0)) AS average_usage_interval_days
   FROM (((products p
     JOIN categories c ON ((c.id = p.category_id)))
     LEFT JOIN purchase_order_items poi ON ((poi.product_id = p.id)))
     LEFT JOIN out_movements om ON (((om.product_id = p.id) AND (om.user_id = poi.user_id) AND (om.previous_moved_at IS NOT NULL))))
  GROUP BY p.id, p.name, p.brand, p.unit, c.name, poi.user_id;

create or replace view public.daily_food_expenses as
 SELECT sm.user_id,
    sm.place_id,
    pl.name AS place_name,
    (sm.moved_at)::date AS spent_on,
    sm.product_id,
    pr.name AS product_name,
    pr.brand,
    abs(sm.quantity) AS consumed_quantity,
    pr.unit,
    COALESCE(poi.unit_price, (0)::numeric) AS unit_price,
    (abs(sm.quantity) * COALESCE(poi.unit_price, (0)::numeric)) AS consumed_amount,
    sm.note
   FROM ((((stock_movements sm
     JOIN products pr ON ((pr.id = sm.product_id)))
     JOIN categories c ON ((c.id = pr.category_id)))
     JOIN places pl ON ((pl.id = sm.place_id)))
     LEFT JOIN purchase_order_items poi ON ((poi.id = sm.purchase_order_item_id)))
  WHERE ((sm.movement_type = 'OUT'::text) AND (pr.is_food = true));


-- ---------------------------------------------------------------------
-- 5. 트리거
-- ---------------------------------------------------------------------

CREATE TRIGGER on_profile_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();


-- ---------------------------------------------------------------------
-- 6. RLS 켜기
-- ---------------------------------------------------------------------

alter table public.profiles enable row level security;

alter table public.categories enable row level security;

alter table public.stores enable row level security;

alter table public.products enable row level security;

alter table public.places enable row level security;

alter table public.inventories enable row level security;

alter table public.purchase_orders enable row level security;

alter table public.purchase_order_items enable row level security;

alter table public.stock_movements enable row level security;


-- ---------------------------------------------------------------------
-- 7. RLS 정책 (public 테이블 + Storage)
-- ---------------------------------------------------------------------

create policy "Anyone can read categories" on public.categories as permissive for select to public
  using (true);

create policy "Users can manage own inventories" on public.inventories as permissive for all to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Users can manage own places" on public.places as permissive for all to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Anyone can read products" on public.products as permissive for select to public
  using (true);

create policy "Authenticated users can create products" on public.products as permissive for insert to authenticated
  with check (true);

create policy "Users can update own profile" on public.profiles as permissive for update to public
  using ((auth.uid() = id));

create policy "Users can view own profile" on public.profiles as permissive for select to public
  using ((auth.uid() = id));

create policy "Users can manage own purchase order items" on public.purchase_order_items as permissive for all to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Users can manage own purchase orders" on public.purchase_orders as permissive for all to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Users can manage own stock movements" on public.stock_movements as permissive for all to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Anyone can read stores" on public.stores as permissive for select to public
  using (true);

create policy "Authenticated users can create stores" on public.stores as permissive for insert to authenticated
  with check (true);

create policy "Users can manage own wishlist items" on public.wishlist_items as permissive for all to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Users can delete own receipt images" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'receipt-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "Users can read own receipt images" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'receipt-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "Users can update own receipt images" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'receipt-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)))
  with check (((bucket_id = 'receipt-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "Users can upload own receipt images" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'receipt-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "avatar_all_access 1oj01fe_0" on storage.objects as permissive for select to public
  using ((bucket_id = 'avatars'::text));

create policy "avatar_all_access 1oj01fe_1" on storage.objects as permissive for insert to public
  with check ((bucket_id = 'avatars'::text));

create policy "avatar_all_access 1oj01fe_2" on storage.objects as permissive for update to public
  using ((bucket_id = 'avatars'::text));

create policy "avatar_all_access 1oj01fe_3" on storage.objects as permissive for delete to public
  using ((bucket_id = 'avatars'::text));


-- ---------------------------------------------------------------------
-- 8. Storage 버킷
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('avatars', 'avatars', true, null, null) on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('receipt-images', 'receipt-images', false, 10485760, '{image/jpeg,image/png,image/webp,image/heic,image/heif}'::text[]) on conflict (id) do nothing;


-- ---------------------------------------------------------------------
-- 9. 수정 사항 (1학기 DB와 다른 부분)
--   9-0. handle_new_user(): new.app_metadata → new.raw_app_meta_data
--        auth.users에는 app_metadata 컬럼이 없어서 프로필 생성이 매번 조용히
--        실패했음 (1학기 DB의 profiles가 0행이었던 원인). 위 3번 함수에 반영함.
-- ---------------------------------------------------------------------

-- 9-1. wishlist_items는 정책만 있고 RLS가 꺼져 있어서,
--      anon 키만으로 모든 사용자의 위시리스트를 읽고 쓸 수 있었음.
alter table public.wishlist_items enable row level security;

-- 9-2. 뷰가 기본값(소유자 권한)으로 실행되면 RLS를 우회해
--      다른 사용자의 재고/구매 데이터가 보임. 조회하는 사용자 권한으로 실행하도록 변경.
alter view public.low_stock_items set (security_invoker = true);
alter view public.product_insights set (security_invoker = true);
alter view public.daily_food_expenses set (security_invoker = true);
