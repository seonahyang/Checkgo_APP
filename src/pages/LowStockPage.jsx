import { useEffect, useState } from 'react';
import { AlertTriangle, ShoppingCart } from 'lucide-react';
import { stockForRegistration } from '../services/stockRules.js';
import { policy } from '../services/policyClient.js';
import { Confirm, PageTitle } from '../components/ui';
import { showToast } from '../components/toast.js';

export default function LowStockPage({ inventory, onRegisterItems, selectedPlace, places=[], refreshKey, onChanged, onWishlistCreated }) {
  const [scopePlace,setScopePlace]=useState(String(selectedPlace?.id||''));
  const [showExcluded,setShowExcluded]=useState(false);
  const [reload,setReload]=useState(0);
  const [result,setResult]=useState(null);
  const [picked,setPicked]=useState([]);
  const [busy,setBusy]=useState(false);
  const [wish,setWish]=useState(null);
  const [brands,setBrands]=useState({});
  const scope=`${scopePlace}:${showExcluded}:${refreshKey}:${reload}`;
  const current=result?.scope===scope?result:null;
  useEffect(()=>{
    let active=true;
    policy.lowStock({placeId:scopePlace||null,showExcluded}).then(data=>{if(active)setResult({scope,rows:data.filter(it=>!showExcluded||it.excluded)});})
      .catch(error=>{if(active)setResult({scope,error:error.message});});
    return()=>{active=false;};
  },[scope,scopePlace,showExcluded]);
  const rows=current?.rows||[];
  const selected=rows.filter(it=>picked.includes(it.inventory_id));
  const drafts = selected.map(row => stockForRegistration(row, inventory));
  const canRegister = drafts.length > 0 && drafts.every(item =>
    item.placeId === selectedPlace?.id && item.unitVersion != null);
  const bulk='h-9 px-2.5 rounded-lg bg-[#F3F4F6] dark:bg-[#252525] text-xs font-bold text-gray-600 dark:text-gray-300 disabled:opacity-50';
  const change=async ids=>{setBusy(true);try{await policy.setLowStockExcluded(ids,!showExcluded);setPicked([]);setReload(v=>v+1);await onChanged?.();}catch(e){showToast(e.message);}finally{setBusy(false);}};
  const openWish=items=>{setWish(items);setBrands({});};
  return <div className="pt-4 space-y-3">
    <PageTitle icon={AlertTriangle}>재고 부족 확인</PageTitle>
    <div className="flex gap-2 flex-wrap">
      <select aria-label="부족재고 조회 장소" value={scopePlace} onChange={e=>{setScopePlace(e.target.value);setPicked([]);}} className="border rounded-xl p-2 text-sm dark:bg-gray-900">
        <option value="">전체 장소</option>{places.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className={bulk} aria-pressed={showExcluded} onClick={()=>{setShowExcluded(v=>!v);setPicked([]);}}>{showExcluded?'부족 목록 보기':'제외한 품목 · 복원'}</button>
    </div>
    <div className="flex flex-wrap items-center gap-1.5 mt-5">
      <span className="flex-1 text-[13px] text-gray-500">{current?`총 ${rows.length}개`:'불러오는 중'}</span>
      {!showExcluded&&<button aria-label="선택 품목 위시에 담기" disabled={busy||!selected.length} onClick={()=>openWish(selected)} className={bulk}><ShoppingCart size={14}/></button>}
      <button className={bulk} onClick={()=>setPicked(selected.length===rows.length?[]:rows.map(it=>it.inventory_id))}>전체선택</button>
      <button className={bulk} disabled={busy||!selected.length} onClick={()=>change(selected.map(it=>it.inventory_id))}>{showExcluded?'복원':'목록에서 제외'}</button>
    </div>
    {!showExcluded && selected.length > 0 && (
      <button className={bulk} disabled={busy || !canRegister}
        onClick={() => onRegisterItems(drafts)}>
        {canRegister ? '선택 상품 구매 등록' : '현재 장소의 재고만 선택해주세요'}
      </button>
    )}
    {current?.error&&<p role="alert" className="text-red-600 text-sm">{current.error}<button onClick={()=>setReload(v=>v+1)} className="underline ml-2">다시 시도</button></p>}
    {rows.map(it=><div key={it.inventory_id} className="flex items-center gap-2.5 rounded-2xl border border-[#E3E8F4] dark:border-[#333] py-4 pl-3 pr-1.5">
      <input type="checkbox" aria-label={`${it.name} 선택`} checked={picked.includes(it.inventory_id)} onChange={()=>setPicked(old=>old.includes(it.inventory_id)?old.filter(id=>id!==it.inventory_id):[...old,it.inventory_id])} className="w-[18px] h-[18px] accent-blue-600" />
      <div className="flex-1 min-w-0"><b className="block break-keep [overflow-wrap:anywhere] text-[15px] leading-snug">{it.name}</b><p className="text-[13px] text-gray-600 dark:text-gray-300 leading-5 mt-1.5 break-keep [overflow-wrap:anywhere]">{it.place_name} · 남은 {it.current_quantity}{it.base_unit} / 기준 {it.threshold}{it.base_unit}</p></div>
      {!showExcluded&&<button disabled={busy} onClick={()=>openWish([it])} className="min-h-11 shrink-0 px-2 rounded-xl bg-brand text-white text-xs">위시에 담기</button>}
      <button aria-label={`${it.name} ${showExcluded?'복원':'제외'}`} disabled={busy} onClick={()=>change([it.inventory_id])} className="min-h-11 px-2 text-sm">{showExcluded?'복원':'×'}</button>
    </div>)}
    {current&&!current.error&&!rows.length&&<p className="py-10 text-center text-sm text-gray-500">{showExcluded?'제외한 품목이 없어요':'부족한 품목이 없어요'}</p>}
    {wish&&<Confirm title="위시리스트에 담기" message="구매할 브랜드를 입력하세요. 비워두면 브랜드 미지정으로 등록됩니다." busy={busy} onCancel={()=>{if(!busy)setWish(null);}} onConfirm={async()=>{
      setBusy(true);try{await policy.saveWishlist(wish.map(it=>({placeId:it.place_id,itemId:it.item_id,name:it.name,brand:brands[it.inventory_id]||null})));setWish(null);onWishlistCreated?.();showToast('위시에 담겼습니다');}catch(e){showToast(e.message);}finally{setBusy(false);}
    }}>{wish.map(it=><label key={it.inventory_id} className="block text-sm mt-3">{it.name} · {it.place_name}<input aria-label={`${it.name} 구매 브랜드`} value={brands[it.inventory_id]||''} onChange={e=>setBrands({...brands,[it.inventory_id]:e.target.value})} className="w-full border rounded-xl p-3 mt-1" /></label>)}</Confirm>}
  </div>;
}
