import { supabase } from '../supabaseClient';
import { policy, currentUser, readPages, displayCategory, databaseCategory, policyError } from './policyClient.js';
import { getOwnedPlace } from './placeService.js';
import { purchaseTimestamp, koreaDate } from './ledgerMath.js';
import { decimal, sumMoney } from './decimalMath.js';
import { durableWrite } from './pendingWrites.js';

export async function ownedItems() {
  const user=await currentUser();
  return readPages(()=>supabase.from('user_items').select('id,product_id,name,category_id,base_unit,unit_version,low_stock_threshold,categories(name)')
    .eq('user_id',user.id).is('merged_into_id',null).order('name').order('id'));
}
export async function resolveItem(item) {
  if(item.itemId) {
    const user=await currentUser();
    const {data,error}=await supabase.from('user_items').select('id,product_id,name,base_unit,unit_version')
      .eq('id',item.itemId).eq('user_id',user.id).is('merged_into_id',null).single();
    if(error) throw error;
    if(item.unitVersion && Number(item.unitVersion)!==data.unit_version) throw new Error('기본 단위가 바뀌었습니다. 품목을 다시 선택해주세요.');
    return data;
  }
  const {data:category,error}=await supabase.from('categories').select('id').eq('name',databaseCategory(item.category)).single();
  if(error) throw error;
  return policy.resolveItem({name:item.name,categoryId:category.id,baseUnit:item.baseUnit||item.unit||'개',separate:!!item.separate});
}
export async function getOrCreateStore(name) {
  if(!name?.trim()) return null;
  const {data:found,error}=await supabase.from('stores').select('id').eq('name',name.trim()).maybeSingle();
  if(error) throw error;if(found) return found;
  const result=await supabase.from('stores').insert({name:name.trim()}).select('id').single();
  if(result.error?.code==='23505') return getOrCreateStore(name);
  if(result.error) throw result.error;return result.data;
}
export async function fetchInventory(selectedPlace) {
  const place=await getOwnedPlace(typeof selectedPlace==='object'?selectedPlace?.id:selectedPlace);
  if(!place) return [];
  const user=await currentUser();
  const [rows,items]=await Promise.all([policy.fetchInventory(place.id),ownedItems()]);
  const byId=new Map(items.map(it=>[it.id,it]));
  const purchases=rows.length?await readPages(()=>supabase.from('purchase_order_items')
    .select('id,item_id,brand,brand_source,line_total,normalized_quantity,purchase_order_id,purchase_orders!item_owned_order_fk(purchased_at,stores(name))')
    .eq('user_id',user.id).in('item_id',rows.map(r=>r.item_id)).order('id')):[];
  purchases.sort((a,b)=>(b.purchase_orders?.purchased_at||'').localeCompare(a.purchase_orders?.purchased_at||'')||b.id-a.id);
  return rows.map(row=>{
    const it=byId.get(row.item_id)||row.user_items;
    const latest=purchases.find(p=>p.item_id===it.id);
    const cost=latest?.line_total==null||Number(latest.normalized_quantity)<=0?null:Number(latest.line_total)/Number(latest.normalized_quantity);
    const quantity=Number(row.current_quantity),avg=row.average_unit_cost==null?null:Number(row.average_unit_cost);
    return {id:row.id,itemId:it.id,productId:row.product_id,placeId:row.place_id,name:it.name,
      category:displayCategory(it.categories?.name),unit:it.base_unit,unitVersion:it.unit_version,quantity,
      averageUnitCost:avg,threshold:Number(it.low_stock_threshold),lowStockExcluded:row.low_stock_excluded,
      brand:latest?.brand||'',brandSource:latest?.brand_source,shop:latest?.purchase_orders?.stores?.name||'',
      date:koreaDate(latest?.purchase_orders?.purchased_at||row.updated_at),latestUnitPrice:cost,
      price:avg==null?null:avg*quantity,unitPrice:cost==null?'미확인':`${cost.toLocaleString('ko-KR',{maximumFractionDigits:6})}원/${it.base_unit}`};
  });
}
export async function createInventoryItems({items,commonData,selectedPlace}) {
  const user=await currentUser();
  if(!items.length) throw new Error('구매 품목을 입력해주세요.');
  purchaseTimestamp(commonData.purchasedAt);
  // Validate all monetary/quantity inputs before any product/store writes.
  items.forEach(item=>{if(!item.name?.trim())throw new Error('상품명을 입력해주세요.');decimal(item.quantity);decimal(item.lineTotal,2,false);});
  try {
    return await durableWrite({userId:user.id,operation:'purchase',intent:{items:items.map(({id,payTyped,...rest})=>{void id;void payTyped;return rest;}),commonData,placeId:selectedPlace?.id},
      prepare:async()=>{
        const place=await getOwnedPlace(selectedPlace?.id);
        if(!place) throw new Error('장소를 선택해주세요.');
        const lines=[];
        for(const item of items) {
          const owned=await resolveItem(item);
          const purchaseUnit=item.unit||owned.base_unit;
          const ratio=purchaseUnit===owned.base_unit?'1':decimal(item.conversionRatio);
          lines.push({itemId:owned.id,unitVersion:owned.unit_version,brand:item.brand||null,
            purchaseUnit,conversionRatio:ratio,quantity:decimal(item.quantity),lineTotal:decimal(item.lineTotal,2,false)});
        }
        const store=await getOrCreateStore(commonData.shop);
        return {placeId:place.id,occurredAt:purchaseTimestamp(commonData.purchasedAt),totalAmount:sumMoney(lines.map(i=>i.lineTotal)),items:lines,storeId:store?.id||null};
      },send:policy.recordPurchase});
  }catch(error){throw policyError(error);}
}
export async function consumeInventoryItem({item,amount=1}) {
  const user=await currentUser();const quantity=decimal(amount);
  try{return await durableWrite({userId:user.id,operation:`consume:${item.id}`,intent:{inventoryId:item.id,quantity,unitVersion:item.unitVersion},
    prepare:async()=>({inventoryId:item.id,quantity,unitVersion:item.unitVersion,occurredAt:new Date().toISOString(),note:'사용 처리'}),send:policy.consume});}
  catch(error){throw policyError(error);}
}
export async function updateInventoryItem({item,updates,selectedPlace}) {
  const {error}=await supabase.rpc('checkgo_rename_item',{p_item_id:item.itemId,p_name:updates.name});
  if(error) throw policyError(error);return fetchInventory(selectedPlace);
}
export async function deleteInventoryItems({itemIds,selectedPlace}) {
  const {error}=await supabase.rpc('checkgo_delete_empty_inventory',{p_ids:itemIds});
  if(error) throw policyError(error);return fetchInventory(selectedPlace);
}
export async function changeBaseUnit({item,newUnit,ratio}) {
  const user=await currentUser();
  return durableWrite({userId:user.id,operation:`unit:${item.itemId}`,intent:{itemId:item.itemId,version:item.unitVersion,newUnit,ratio:decimal(ratio)},
    prepare:async()=>({itemId:item.itemId,expectedVersion:item.unitVersion,newUnit,ratio:decimal(ratio)}),send:policy.changeBaseUnit});
}

export async function pendingPurchase(){const user=await currentUser();const raw=localStorage.getItem(`checkgo:pending:${user.id}:purchase`);return raw?JSON.parse(JSON.parse(raw).signature):null;}
