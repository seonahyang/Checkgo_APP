import { supabase } from '../supabaseClient';
import { policy,currentUser,readPages } from './policyClient.js';
export async function getProductAnalysis(itemId){
  const user=await currentUser();
  const [data,inventories]=await Promise.all([policy.productAnalysis(itemId),readPages(()=>supabase.from('inventories')
    .select('id,current_quantity,average_unit_cost,places!inventory_owned_place_fk(name)')
    .eq('user_id',user.id).eq('item_id',itemId).is('retired_at',null).order('id'))]);
  const normalize=line=>line?{...line,unitCost:line.line_total==null?null:Number(line.line_total)/Number(line.normalized_quantity),purchase_orders:{purchased_at:line.purchased_at,stores:{name:line.store_name}}}:null;
  return {...data,stock:Number(data.stock),averageCost:data.average_unit_cost,averagePurchasePrice:data.average_purchase_price,
    latest:normalize(data.latest),cheapest:normalize(data.cheapest),purchaseCount:data.purchase_count,usageCount:data.usage_count,
    unknownCost:inventories.some(i=>Number(i.current_quantity)>0&&i.average_unit_cost==null),inventories};
}
