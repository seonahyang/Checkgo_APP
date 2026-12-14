import { policy, displayCategory } from './policyClient.js';
import { ownedItems, resolveItem } from './inventoryService.js';
export async function fetchWishlistPlaces(){return policy.fetchPlaces();}
export async function fetchWishlistProducts(){return (await ownedItems()).map(it=>({id:it.id,itemId:it.id,name:it.name,unit:it.base_unit,category:displayCategory(it.categories?.name)}));}
export async function fetchWishlistItems(){
  const [rows,items]=await Promise.all([policy.fetchWishlist(),ownedItems()]);
  const byId=new Map(items.map(it=>[it.id,it]));
  return rows.map(row=>({...row,itemId:row.item_id,placeId:row.place_id,placeName:row.places?.name||'장소 정보 없음',hiddenPlace:!!row.places?.hidden_at,
    brand:row.brand||'',brandSource:row.brand_source,unit:byId.get(row.item_id)?.base_unit||'',
    category:displayCategory(byId.get(row.item_id)?.categories?.name),status:'active'}));
}
export async function addWishlistItem({placeId,itemId,brand,name,price,shop}){
  if(!itemId) throw new Error('품목을 다시 선택해주세요.');
  return policy.saveWishlist([{placeId,itemId,brand,name,price:price===''||price==null?null:typeof price==='number'?price.toFixed(2):price,shop}]);
}
export async function addNewProductWishlistItem(form){
  const item=await resolveItem(form);
  return addWishlistItem({...form,itemId:item.id});
}
export const updateWishlistItem=entry=>policy.editWishlist({...entry,price:entry.price===''||entry.price==null?null:entry.price});
export const deleteWishlistItem=id=>policy.deleteWishlist([id]);
export const removeWishlistItems=ids=>policy.deleteWishlist(ids);
