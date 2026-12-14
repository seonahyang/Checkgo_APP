import { supabase } from '../supabaseClient';
import { koreaDate, monthBounds, summarizeLedger } from './ledgerMath.js';

// Page through all rows, rather than silently accepting the API row limit.
async function readPages(makeQuery) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await makeQuery().range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
}

async function ledgerUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('로그인이 필요합니다.');
  return data.user.id;
}

export async function getConsumptionLedger({ month }) {
  const userId = await ledgerUser();
  const { start, end } = monthBounds(month);
  const rows = await readPages(() => supabase.from('stock_movements')
    .select('id, item_id, moved_at, note, quantity, unit_cost, amount, product_id, place_id, products(name, categories(name)), unit_snapshot, places!movement_owned_place_fk(name)')
    .eq('user_id', userId).eq('movement_type', 'OUT')
    .gte('moved_at', start).lt('moved_at', end)
    .order('moved_at', { ascending: false }).order('id', { ascending: false }));
  return rows.map(row => ({
    id: row.id, occurredAt: row.moved_at, date: koreaDate(row.moved_at),
    productId: row.product_id, placeId: row.place_id,
    name: row.products?.name || '상품 정보 없음', unit: row.unit_snapshot || '단위 미확인',
    category: row.products?.categories?.name || '미분류', place: row.places?.name || '장소 정보 없음',
    itemId: row.item_id, note: row.note, quantity: row.quantity, unitCost: row.unit_cost, amount: row.amount,
  }));
}

export async function getPurchaseLedger({ month, placeId = null }) {
  const userId = await ledgerUser();
  const { start, end } = monthBounds(month);
  const orders = await readPages(() => {
    let query = supabase.from('purchase_orders')
    .select('id, purchased_at, total_amount, place_id, stores(name), places!order_owned_place_fk(name)')
    .eq('user_id', userId).gte('purchased_at', start).lt('purchased_at', end)
    .order('purchased_at', { ascending: false }).order('id', { ascending: false });
    if (placeId != null) query = query.eq('place_id', placeId);
    return query;
  });
  return hydrateOrders(userId, orders);
}

export async function getPreviousPurchases(entry) {
  if (entry.itemId == null || entry.placeId == null) return { rows: [], unit: null };
  const userId = await ledgerUser();
  const [item, lines] = await Promise.all([
    supabase.from('user_items').select('base_unit').eq('user_id', userId).eq('id', entry.itemId).single(),
    readPages(() => supabase.from('purchase_order_items')
      .select('id, purchase_order_id, brand, quantity, purchase_unit, line_total, normalized_quantity, purchase_orders!item_owned_order_fk!inner(purchased_at, place_id, stores(name))')
      .eq('user_id', userId).eq('item_id', entry.itemId)
      .eq('purchase_orders.place_id', entry.placeId).lte('purchase_orders.purchased_at', entry.occurredAt)
      .order('id', { ascending: false })),
  ]);
  if (item.error) throw item.error;
  return { rows: lines, unit: item.data.base_unit };
}

export async function getPreviousOrder(id, entry) {
  const userId = await ledgerUser();
  const { data, error } = await supabase.from('purchase_orders')
    .select('id, purchased_at, total_amount, place_id, stores(name), places!order_owned_place_fk(name)')
    .eq('user_id', userId).eq('id', id).eq('place_id', entry.placeId).lte('purchased_at', entry.occurredAt).single();
  if (error) throw error;
  const [order] = await hydrateOrders(userId, [data]);
  return order;
}

async function hydrateOrders(userId, orders) {
  const itemsByOrder = new Map();
  // Separate paginated detail reads avoid multiplying order totals and avoid a
  // nested relation response truncating large orders.
  for (let offset = 0; offset < orders.length; offset += 100) {
    const ids = orders.slice(offset, offset + 100).map(order => order.id);
    const items = await readPages(() => supabase.from('purchase_order_items')
      .select('id, purchase_order_id, product_id, quantity, unit_price, line_total, purchase_unit, brand, products(name)')
      .eq('user_id', userId).in('purchase_order_id', ids).order('id'));
    for (const item of items) {
      if (!itemsByOrder.has(item.purchase_order_id)) itemsByOrder.set(item.purchase_order_id, []);
      itemsByOrder.get(item.purchase_order_id).push({
        id: item.id, productId: item.product_id, name: item.products?.name || '상품 정보 없음',
        unit: item.purchase_unit || '단위 미확인', quantity: item.quantity,
        brand: item.brand, unitCost: item.unit_price, amount: item.line_total,
      });
    }
  }
  return orders.map(order => ({
    id: order.id, occurredAt: order.purchased_at, date: koreaDate(order.purchased_at),
    placeId: order.place_id, place: order.places?.name || '장소 정보 없음',
    store: order.stores?.name || '구매처 미입력', amount: order.total_amount,
    items: itemsByOrder.get(order.id) || [],
  }));
}

// Reuse already fetched entries so daily/monthly totals share the same snapshot.
export const getDailyConsumptionTotal = (rows, day) => summarizeLedger(rows.filter(row => row.date === day));
export const getMonthlyConsumptionTotal = (rows) => summarizeLedger(rows);
export const getDailyPurchaseTotal = (orders, day) => summarizeLedger(orders.filter(order => order.date === day));
export const getMonthlyPurchaseTotal = (orders) => summarizeLedger(orders);
