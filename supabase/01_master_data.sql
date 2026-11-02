-- =====================================================================
-- CheckGo 기본 데이터: 카테고리 / 매장 / 상품
-- 출처: 1학기 Supabase 프로젝트에서 2026-11-03 추출 (id 그대로 유지)
-- 사용법: 00_schema.sql 실행 후, SQL Editor에서 한 번 실행
-- OCR 테스트 중 생긴 잘못된 상품 9개는 주석 처리함 (필요하면 앞의 -- 를 지우면 됨)
-- =====================================================================


-- 카테고리
insert into public.categories overriding system value select * from json_populate_record(null::public.categories, '{"id":1,"name":"식품"}') on conflict do nothing;
insert into public.categories overriding system value select * from json_populate_record(null::public.categories, '{"id":2,"name":"생활용품"}') on conflict do nothing;
insert into public.categories overriding system value select * from json_populate_record(null::public.categories, '{"id":3,"name":"화장품"}') on conflict do nothing;
insert into public.categories overriding system value select * from json_populate_record(null::public.categories, '{"id":4,"name":"의약품"}') on conflict do nothing;

-- 매장
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":1,"name":"쿠팡"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":2,"name":"이마트"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":3,"name":"다이소"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":4,"name":"올리브영"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":5,"name":"동네마트"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":6,"name":"네이버쇼핑"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":7,"name":"농협"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":8,"name":"세계 1등 편의점"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":9,"name":"코사마트운하점"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":10,"name":"아이파크할인마트"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":11,"name":"럭키할인마트"}') on conflict do nothing;
insert into public.stores overriding system value select * from json_populate_record(null::public.stores, '{"id":12,"name":"emart"}') on conflict do nothing;

-- 상품
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":1,"category_id":1,"name":"닭가슴살","brand":"하림","unit":"개","is_food":true,"low_stock_threshold":2.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":2,"category_id":1,"name":"계란","brand":"풀무원","unit":"개","is_food":true,"low_stock_threshold":4.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":3,"category_id":1,"name":"쌀","brand":"농협","unit":"kg","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":4,"category_id":1,"name":"우유","brand":"서울우유","unit":"팩","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":5,"category_id":1,"name":"두부","brand":"풀무원","unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":6,"category_id":2,"name":"샴푸","brand":"려","unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":7,"category_id":2,"name":"세탁세제","brand":"퍼실","unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":8,"category_id":2,"name":"휴지","brand":"크리넥스","unit":"롤","is_food":false,"low_stock_threshold":3.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":9,"category_id":3,"name":"클렌징폼","brand":"이니스프리","unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":10,"category_id":3,"name":"토너","brand":"라운드랩","unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":11,"category_id":3,"name":"핸드크림","brand":"네이버쇼핑","unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":12,"category_id":1,"name":"단백질 쉐이크","brand":"테이크밀","unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":13,"category_id":2,"name":"코멧 순백 3겹 라벤더 바닐라 롤화장지","brand":"쿠팡","unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":14,"category_id":3,"name":"핸드크림","brand":"카밀","unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":15,"category_id":1,"name":"초콜릿","brand":"노브랜드","unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: 테스트 입력(ㅇㄹ)] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":16,"category_id":1,"name":"ㅇㄹ","brand":"ㅇㄹ","unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":17,"category_id":1,"name":"참치","brand":"동원","unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":18,"category_id":1,"name":"닭가슴살","brand":"이마트","unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":19,"category_id":1,"name":"굿모닝우유 900ML","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":20,"category_id":1,"name":"양파","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":21,"category_id":1,"name":"무","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":22,"category_id":1,"name":"깻잎","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":23,"category_id":1,"name":"하선정 바로먹기좋은장아찌","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":24,"category_id":1,"name":"브로커리","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":25,"category_id":1,"name":"라라스윗)바닐라파인트474","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":26,"category_id":1,"name":"라라스윗)초코파인트474ml","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: 상품 아님(봉투 보증금)] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":27,"category_id":2,"name":"비닐봉투 보증금 20원","brand":null,"unit":"개","is_food":false,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":28,"category_id":1,"name":"말보로라이트","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":29,"category_id":1,"name":"하이브리드1","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":30,"category_id":1,"name":"해표더고소한김16봉","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":31,"category_id":1,"name":"깊은산속맑은알30구","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":32,"category_id":1,"name":"대림/곤약250g","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":33,"category_id":1,"name":"연근채","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: OCR 조각] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":34,"category_id":1,"name":"단","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: OCR 조각] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":35,"category_id":1,"name":"가","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: OCR 조각] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":36,"category_id":1,"name":"금","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: OCR 조각] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":37,"category_id":1,"name":"액","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":38,"category_id":1,"name":"동원비피더스명장12입","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":39,"category_id":1,"name":"친환경복주머니양파","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":40,"category_id":1,"name":"송송어린대파","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":41,"category_id":1,"name":"79옻칠미니볶음스푼기","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: OCR 조각('강원 햇 당근 (중량' 줄이 쪼개짐)] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":42,"category_id":1,"name":"강원","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: OCR 조각] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":43,"category_id":1,"name":"햇","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":44,"category_id":1,"name":"당근","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
-- [제외: OCR 조각] insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":45,"category_id":1,"name":"(중량","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;
insert into public.products overriding system value select * from json_populate_record(null::public.products, '{"id":46,"category_id":1,"name":"라라스윗) 초코파인트474ml","brand":null,"unit":"개","is_food":true,"low_stock_threshold":1.00}') on conflict do nothing;

-- id 자동 증가 값을 기존 최대 id 다음으로 맞춤
select setval(pg_get_serial_sequence('public.categories', 'id'), coalesce((select max(id) from public.categories), 1));
select setval(pg_get_serial_sequence('public.stores', 'id'), coalesce((select max(id) from public.stores), 1));
select setval(pg_get_serial_sequence('public.products', 'id'), coalesce((select max(id) from public.products), 1));
