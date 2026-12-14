import { useEffect, useState } from 'react';
import { Plus, ShoppingCart, X } from 'lucide-react';
import { fetchWishlistItems, removeWishlistItems, updateWishlistItem } from '../services/wishlistService.js';
import { Confirm, Dialog, PageTitle } from '../components/ui';
import { softButton } from '../components/styles.js';
import { showToast } from '../components/toast.js';

const columns = 'grid grid-cols-[28px_minmax(0,1fr)_52px_36px] sm:grid-cols-[36px_minmax(0,1fr)_80px_40px] items-center gap-x-2 px-2 sm:px-3';
const bulk = 'min-h-9 px-3 rounded-lg bg-[#F3F4F6] dark:bg-[#252525] text-xs font-bold text-[#6B7280] dark:text-gray-300 active:text-brand disabled:opacity-50';


export default function WishlistPage({ PLACES, wishlistRefreshKey, onAdd }) {
  const [editing,setEditing]=useState(null);
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [places, setPlaces] = useState([]);
  const [picked, setPicked] = useState([]);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWishlistItems().then(rows => {
      if (!active) return;
      setItems(rows.filter(row => row.status === 'active'));
      setError('');
    }).catch(failure => { if (active) setError(failure.message || '위시리스트를 불러오지 못했습니다.'); });
    return () => { active = false; };
  }, [wishlistRefreshKey, reload]);

  const rows = (items || []).filter(item => !places.length || places.includes(item.placeId));
  const selected = rows.filter(item => picked.includes(item.id)).map(item => item.id);
  const allSelected = rows.length > 0 && selected.length === rows.length;
  const toggle = (list, value) => list.includes(value) ? list.filter(v => v !== value) : [...list, value];

  const attempt = async task => {
    setBusy(true);
    try { await task(); setReload(v => v + 1); }
    catch (failure) { showToast(failure.message || '처리하지 못했습니다.'); }
    finally { setBusy(false); setRemoving(null); }
  };

  const chip = on => `min-h-11 max-w-full px-3 py-2 rounded-full text-xs font-bold [overflow-wrap:anywhere] border ${on ? 'bg-brand border-brand text-white' : 'border-[#E3E8F4] dark:border-[#333] text-gray-500'}`;

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <PageTitle icon={ShoppingCart}>위시리스트</PageTitle>
        <button aria-label="상품 추가" onClick={onAdd} className={`${softButton} w-11 h-11 !rounded-[14px] flex items-center justify-center`}><Plus size={20} /></button>
      </div>
      <div className="flex flex-wrap gap-[5px]" role="group" aria-label="장소 선택">
        <button aria-pressed={!places.length} onClick={() => setPlaces([])} className={chip(!places.length)}>전체</button>
        {PLACES.map(place => <button key={place.id} aria-pressed={places.includes(place.id)} onClick={() => setPlaces(toggle(places, place.id))} className={chip(places.includes(place.id))}>{place.name}</button>)}
      </div>
      <div className="flex items-center gap-2 !my-3">
        <span className="flex-1 text-[13px] font-bold text-gray-500">총 {rows.length}개</span>
        <button onClick={() => setPicked(allSelected ? [] : rows.map(row => row.id))} className={bulk}>{allSelected ? '선택 해제' : '전체선택'}</button>
        <button disabled={!selected.length} onClick={() => setRemoving(selected)} className={bulk}>삭제</button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600">{error} <button className="underline" onClick={() => setReload(v => v + 1)}>다시 시도</button></p>
      ) : !items ? <p role="status" className="text-sm text-gray-500">불러오는 중입니다.</p> : (
        <div className="rounded-2xl border border-[#E3E8F4] dark:border-[#333] overflow-hidden">
          <div className={`${columns} py-2.5 text-center text-xs font-bold text-gray-500 bg-[#F6F7FB] dark:bg-[#1E1E1E]`}><span>선택</span><span className="text-left">상품</span><span>장소</span><span /></div>
          {rows.map(item => (
            <div key={item.id} className={`${columns} py-4 border-t border-[#E3E8F4] dark:border-[#333]`}>
              <input type="checkbox" aria-label={`${item.name} 선택`} checked={picked.includes(item.id)} onChange={() => setPicked(toggle(picked, item.id))} className="justify-self-center w-[18px] h-[18px] accent-blue-600" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <button aria-label={`${item.name} 브랜드 수정`} onClick={()=>setEditing({...item})} className="block max-w-full text-[15px] leading-[1.45] font-extrabold text-left break-keep">{item.name}</button>
                <span className="mt-1 block text-[13px] leading-5 text-gray-600 dark:text-gray-300">{item.brand||'브랜드 미지정'}{item.brandSource==='legacy_product_unverified'?' · 확인 필요':''}<br />{item.price!=null?`예상 ${Number(item.price).toLocaleString()}원 · `:''}{item.shop||item.category}</span>
              </span>
              <span className="text-center text-[13px] font-bold leading-5 break-keep [overflow-wrap:anywhere] text-brand dark:text-blue-300">{item.placeName}{item.hiddenPlace?' (숨김)':''}</span>
              <button aria-label={`${item.name} 삭제`} onClick={() => setRemoving([item.id])} className="w-full h-11 flex items-center justify-center text-gray-500"><X size={16} /></button>
            </div>
          ))}
          {rows.length === 0 && <p className="py-10 text-center text-sm text-gray-500">담은 상품이 없어요</p>}
        </div>
      )}
      {editing && <Dialog title="위시리스트 정보" onClose={()=>{if(!busy)setEditing(null);}}>
        <div className="space-y-3">{[['name','상품 이름'],['brand','브랜드'],['price','예상 단가'],['shop','구매처']].map(([key,label])=><label key={key} className="block text-sm">{label}<input className="w-full border rounded-xl p-3 mt-1" value={editing[key]??''} onChange={e=>setEditing({...editing,[key]:e.target.value})} /></label>)}</div>
        {editing.brandSource==='legacy_product_unverified'&&<p className="text-xs text-amber-700 mt-2">기존 브랜드를 확인하고 저장하면 구매 후 자동 제거 대상이 됩니다.</p>}
        <button disabled={busy} className={`${softButton} w-full min-h-11 mt-3`} onClick={()=>attempt(async()=>{await updateWishlistItem(editing);setEditing(null);})}>저장</button>
      </Dialog>}
      {removing && <Confirm title="삭제할까요?" message={`${removing.length}개 상품을 위시리스트에서 뺍니다.`} busy={busy} onCancel={() => setRemoving(null)} onConfirm={() => attempt(async () => { await removeWishlistItems(removing); setPicked([]); })} />}
    </div>
  );
}
