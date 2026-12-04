import { supabase } from '../supabaseClient';

async function currentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('로그인 후 장소를 추가하거나 조회해주세요.');
  return data.user;
}

// Shared by place selection and wishlist registration.
export async function fetchPlaces() {
  const user = await currentUser();
  const { data, error } = await supabase.from('places')
    .select('id, user_id, name, place_type').eq('user_id', user.id).order('id');
  if (error) throw error;
  return data || [];
}

export async function createPlace({ name, placeType }) {
  const user = await currentUser();
  const cleanName = name?.trim();
  const cleanType = placeType?.trim();
  if (!cleanName || cleanName.length > 80) throw new Error('장소명은 1~80자로 입력해주세요.');
  if (!cleanType || cleanType.length > 40) throw new Error('장소 유형은 1~40자로 입력해주세요.');
  const { data: existing, error: readError } = await supabase.from('places')
    .select('id').eq('user_id', user.id).eq('name', cleanName).maybeSingle();
  if (readError) throw readError;
  if (existing) throw new Error('이미 같은 이름의 장소가 있습니다. 다른 이름을 입력해주세요.');
  // RLS WITH CHECK (auth.uid() = user_id) validates this server-side as well.
  const { data, error } = await supabase.from('places')
    .insert({ user_id: user.id, name: cleanName, place_type: cleanType })
    .select('id, user_id, name, place_type').single();
  if (error?.code === '23505') throw new Error('이미 같은 이름의 장소가 있습니다. 목록을 새로고침해주세요.');
  if (error) throw new Error(error.code ? error.message : '저장 결과를 확인하지 못했습니다. 재시도 전에 장소 목록을 새로고침해주세요.');
  return data;
}

// No implicit creation during an inventory read. DB id is the identity, not type.
export async function getOwnedPlace(id) {
  if (!/^\d+$/.test(String(id || ''))) return null;
  const user = await currentUser();
  const { data, error } = await supabase.from('places').select('id, name, place_type')
    .eq('user_id', user.id).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('선택한 장소를 찾을 수 없습니다. 장소 목록에서 다시 선택해주세요.');
  return data;
}
