import { analysisIntervals } from './productAnalysisMath.js';
import { supabase } from '../supabaseClient';
import { policy,currentUser,readPages } from './policyClient.js';
export async function getProductAnalysis(itemId){
  const user=await currentUser();
  const rows = (table, columns) => supabase.from(table).select(columns)
    .eq('user_id', user.id).eq('item_id', itemId).order('id');
  const [data, inventories, purchases, movements] = await Promise.all([
    policy.productAnalysis(itemId),
    readPages(() => rows('inventories', 'id,current_quantity,average_unit_cost,places!inventory_owned_place_fk(name)').is('retired_at', null)),
    readPages(() => rows('purchase_order_items', 'id,purchase_orders!item_owned_order_fk(purchased_at)')),
    readPages(() => rows('stock_movements', 'id,moved_at').eq('movement_type', 'OUT')),
  ]);
  const normalize=line=>line?{...line,unitCost:line.line_total==null?null:Number(line.line_total)/Number(line.normalized_quantity),purchase_orders:{purchased_at:line.purchased_at,stores:{name:line.store_name}}}:null;
  return {...data, ...analysisIntervals(purchases, movements),stock:Number(data.stock),averageCost:data.average_unit_cost,averagePurchasePrice:data.average_purchase_price,
    latest:normalize(data.latest),cheapest:normalize(data.cheapest),purchaseCount:data.purchase_count,usageCount:data.usage_count,
    unknownCost:inventories.some(i=>Number(i.current_quantity)>0&&i.average_unit_cost==null),inventories};
}
