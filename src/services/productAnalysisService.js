import { supabase } from '../supabaseClient';
import { analyzeProduct } from './productAnalysisMath.js';

async function readAll(query) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await query().range(offset, offset + 499);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

export async function getProductAnalysis(productId) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('로그인이 필요합니다.');
  if (!productId) throw new Error('상품 정보가 없습니다.');
  const [inventories, purchases, movements] = await Promise.all([
    readAll(() => supabase.from('inventories')
      .select('id,current_quantity,average_unit_cost,places(name)')
      .eq('user_id', user.id).eq('product_id', productId).order('id')),
    readAll(() => supabase.from('purchase_order_items')
      .select('id,purchase_order_id,quantity,line_total,purchase_orders(purchased_at,stores(name))')
      .eq('user_id', user.id).eq('product_id', productId).order('id')),
    readAll(() => supabase.from('stock_movements').select('id,moved_at')
      .eq('user_id', user.id).eq('product_id', productId).eq('movement_type', 'OUT').order('id')),
  ]);
  return analyzeProduct({ inventories, purchases, movements });
}
