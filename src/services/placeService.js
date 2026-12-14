import { supabase } from '../supabaseClient';
import { policy, currentUser, policyError } from './policyClient.js';
export async function fetchPlaces() {
  try { return await policy.fetchPlaces({ includeHidden:true }); } catch(error) { throw policyError(error); }
}
export async function createPlace({name,placeType,iconKey='Home',color='bg-blue-500'}) {
  const {data,error}=await supabase.rpc('checkgo_create_place',{p_name:name,p_place_type:placeType,p_icon_key:iconKey,p_color:color});
  if(error) throw policyError(error);return data;
}
export async function getOwnedPlace(id) {
  if(!id) return null;
  const user=await currentUser();
  const {data,error}=await supabase.from('places').select('id,name,place_type,hidden_at').eq('user_id',user.id).eq('id',id).single();
  if(error) throw policyError(error);
  if(data.hidden_at) throw new Error('숨긴 장소는 복원 후 사용해주세요.');
  return data;
}
export const updatePlace=place=>policy.updatePlace(place);
export const deletePlace=place=>policy.deletePlace(place);
