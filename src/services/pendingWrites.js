// Keep an uncertain write's exact body and timestamp across retry/reload.
// Different input is blocked until the original request is resolved, never silently replayed.
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value==='object' ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])) : value;
export async function durableWrite({ userId, operation, intent, prepare, send }) {
  const key=`checkgo:pending:${userId}:${operation}`;
  const signature=JSON.stringify(stable(intent));
  let pending;
  try { pending=JSON.parse(localStorage.getItem(key)); } catch { throw new Error('저장된 요청을 확인할 수 없습니다. 브라우저 저장소를 확인해주세요.'); }
  if(pending && pending.signature!==signature) throw new Error('이전에 저장 결과를 확인하지 못한 요청이 있습니다. 원래 입력으로 다시 시도해 결과를 확인해주세요.');
  if(!pending) {
    const payload=await prepare();
    pending={ signature,payload:{ ...payload,requestId:crypto.randomUUID() } };
    // Must persist before sending, so failed persistence never submits a write.
    localStorage.setItem(key,JSON.stringify(pending));
  }
  try {
    const result=await send(pending.payload);
    localStorage.removeItem(key);
    return result;
  } catch(error) {
    // A PostgreSQL/PostgREST rejection is definite; transport failures are not.
    if (/^[0-9A-Z]{5}$/.test(error.code||'') || /^PGRST\d+$/.test(error.code||'')) localStorage.removeItem(key);
    else throw new Error(`저장 결과를 확인하지 못했습니다. 입력을 바꾸지 말고 다시 시도해주세요. ${error.message||''}`);
    throw error;
  }
}
