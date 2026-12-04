-- CheckGo MVP / 1 of 2. REVIEW BEFORE APPLYING. Not a seed/reset script.
-- Baseline: supabase/00_schema.sql. Apply once, in filename order.
-- No historical quantity, price, movement, or classification is inferred here.
-- NULL means unknown/unclassified; zero means a VERIFIED zero cost.
-- This migration intentionally fails if these columns already exist: inspect
-- schema drift instead of silently accepting incompatible definitions.
--
-- Preflight (read-only; run separately against the intended project):
-- select table_name, column_name, data_type, is_nullable
-- from information_schema.columns where table_schema = 'public'
-- and table_name in ('inventories', 'stock_movements', 'categories');
-- select user_id, place_id, product_id, count(*) from public.inventories
-- group by 1, 2, 3 having count(*) > 1;
-- select i.id from public.inventories i join public.places p on p.id = i.place_id
-- where i.user_id <> p.user_id or i.current_quantity < 0;
-- select c.id, c.name, bool_and(p.is_food), bool_or(p.is_food)
-- from public.categories c left join public.products p on p.category_id = c.id
-- group by c.id, c.name; -- Review classifications; do not blindly backfill.
-- Also inspect live RLS, grants, triggers, FK/unique constraints and sequences.

begin;
set local lock_timeout = '5s';

alter table public.inventories
  add column average_unit_cost numeric(20,6),
  add constraint inventories_average_unit_cost_valid check (
    average_unit_cost is null or
    (average_unit_cost >= 0 and average_unit_cost < 'Infinity'::numeric)
  );

alter table public.stock_movements
  add column unit_cost numeric(20,6),
  add column amount numeric(20,2),
  add column inventory_id bigint,
  add constraint stock_movements_unit_cost_valid check (
    unit_cost is null or (unit_cost >= 0 and unit_cost < 'Infinity'::numeric)
  ),
  add constraint stock_movements_amount_valid check (
    amount is null or (amount >= 0 and amount < 'Infinity'::numeric)
  ),
  add constraint stock_movements_cost_pair check (
    (unit_cost is null) = (amount is null)
  ),
  add constraint stock_movements_inventory_id_fkey
    foreign key (inventory_id) references public.inventories(id) on delete set null;

alter table public.categories add column is_food boolean;

create index stock_movements_inventory_id_idx
  on public.stock_movements (inventory_id) where inventory_id is not null;

comment on column public.inventories.average_unit_cost is
  'Moving average per inventory/base unit; NULL = unknown. Six decimal places; never infer from inventories.price.';
comment on column public.stock_movements.unit_cost is
  'Cost snapshot: IN uses receipt line cost/quantity; DIRECT OUT uses average cost at posting. NULL = legacy unknown.';
comment on column public.stock_movements.amount is
  'IN acquisition cost or DIRECT OUT cost (quantity * snapshot, rounded to 2 decimals). Not payment-ledger revenue/expense. Never sum with purchase total_amount.';
comment on column public.stock_movements.inventory_id is
  'Optional inventory link. Historical rows remain NULL. ON DELETE SET NULL preserves existing movement snapshots.';
comment on column public.categories.is_food is
  'NULL = classification not reviewed, true = food, false = non-food. No automatic inference from category names.';

-- Extension boundary (design only, NOT implemented): a future product-level
-- DIRECT/DURATION/PURCHASE_ONLY policy must be independent of is_food.
-- DURATION needs usage periods and a separate daily allocation source; it must
-- NOT rewrite DIRECT OUT.amount or count the same item in both sources.
-- MVP consumption ledger: OUT + categories.is_food IS TRUE; sum amount only.
-- NULL legacy amounts must be reported as unpriced, never COALESCE'd to zero.
-- UI decision: consumption default, purchase second; no combined total.
-- Existing daily_food_expenses still uses legacy purchase prices. Do not use
-- that view as the new DIRECT ledger until its query is explicitly migrated.

commit;

-- Rollback notes (deliberately NOT executable here):
-- Stop new writers and restore the previous frontend first. Remove RPCs from
-- migration 2 before removing these columns. Export all new snapshots and
-- reviewed classifications: DROP COLUMN loses them permanently. Dropping
-- columns does NOT undo purchases/OUTs already recorded. Do not CASCADE and
-- do not replay original seed/schema SQL. Prefer a forward fix after use.
