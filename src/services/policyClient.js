import { supabase } from '../supabaseClient';
import { createPolicyService } from './policyService.js';
export const policy = createPolicyService(supabase);
export const displayCategory = name => ({ 식품: '식료품', 생활용품: '생필품' }[name] || name);
export const databaseCategory = name => ({ 식료품: '식품', 생필품: '생활용품' }[name] || name);
export async function currentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('로그인이 필요합니다.');
  return data.user;
}
export async function readPages(makeQuery) {
  const rows=[];
  for (let offset=0;;offset+=500) {
    const { data,error }=await makeQuery().range(offset,offset+499);
    if(error) throw error;
    rows.push(...data);
    if(data.length<500) return rows;
  }
}
export function policyError(error) {
  if (['42703','42P01','PGRST202','PGRST204'].includes(error.code)) return new Error('서버 업데이트가 아직 준비되지 않았습니다. 관리자에게 DB 적용 상태를 확인해주세요.');
  if (error.message?.includes('Unit version')) return new Error('기본 단위가 변경되었습니다. 목록을 새로고침하고 다시 입력해주세요.');
  if (error.message?.includes('Opening cost')) return new Error('기존 재고 원가를 확인한 후 진행해주세요.');
  if (error.message?.includes('Backdated')) return new Error('더 늦은 입출고 내역이 있어 이 과거 날짜로 등록할 수 없습니다.');
  return error;
}
