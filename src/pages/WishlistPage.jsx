import { useEffect, useState } from 'react';
import { Plus, ShoppingCart, X } from 'lucide-react';
import { fetchWishlistItems, removeWishlistItems, setWishlistQuantity } from '../services/wishlistService.js';
import { Confirm, PageTitle } from '../components/ui';
import { softButton } from '../components/styles.js';
import { showToast } from '../components/toast.js';

const columns = 'grid grid-cols-[30px_minmax(0,1fr)_62px_88px_28px] items-center gap-x-1.5 px-2.5';
const bulk = 'h-7 px-2.5 rounded-lg bg-[#F3F4F6] dark:bg-[#252525] text-xs font-bold text-[#6B7280] dark:text-gray-300 active:text-brand disabled:opacity-50';
const step = 'w-7 h-7 rounded-lg bg-blue-50 dark:bg-[#252B3D] text-sm text-brand dark:text-blue-300 disabled:opacity-40';

export default function WishlistPage({ PLACES, wishlistRefreshKey, onAdd }) {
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

  const chip = on => `h-11 px-3 rounded-full text-xs font-bold whitespace-nowrap border ${on ? 'bg-brand border-brand text-white' : 'border-[#E3E8F4] dark:border-[#333] text-gray-500'}`;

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
      <div className="flex items-center gap-1.5 !my-1.5">
        <span className="flex-1 text-[13px] font-bold text-gray-500">총 {rows.length}개</span>
        <button onClick={() => setPicked(allSelected ? [] : rows.map(row => row.id))} className={bulk}>{allSelected ? '선택 해제' : '전체선택'}</button>
        <button disabled={!selected.length} onClick={() => setRemoving(selected)} className={bulk}>삭제</button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600">{error} <button className="underline" onClick={() => setReload(v => v + 1)}>다시 시도</button></p>
      ) : !items ? <p role="status" className="text-sm text-gray-500">불러오는 중입니다.</p> : (
        <div className="rounded-2xl border border-[#E3E8F4] dark:border-[#333] overflow-hidden">
          <div className={`${columns} h-6 text-[10px] font-bold text-gray-500 bg-[#F6F7FB] dark:bg-[#1E1E1E]`}><span>선택</span><span>상품</span><span>장소</span><span className="text-center">수량</span><span /></div>
          {rows.map(item => (
            <div key={item.id} className={`${columns} min-h-11 border-t border-[#E3E8F4] dark:border-[#333]`}>
              <input type="checkbox" aria-label={`${item.name} 선택`} checked={picked.includes(item.id)} onChange={() => setPicked(toggle(picked, item.id))} className="w-[18px] h-[18px] accent-blue-600" />
              <span className="min-w-0 leading-tight"><b className="block truncate text-[13px]">{item.name}</b><span className="block text-[11px] text-gray-500">{item.category}</span></span>
              <span className="text-[11px] font-bold leading-snug break-keep text-brand dark:text-blue-300">{item.placeName}</span>
              <span className="flex items-center justify-between">
                <button disabled={busy || item.desiredQuantity <= 1} aria-label="수량 줄이기" onClick={() => attempt(() => setWishlistQuantity(item.id, item.desiredQuantity - 1))} className={step}>−</button>
                <b className="text-[13px]">{item.desiredQuantity}</b>
                <button disabled={busy} aria-label="수량 늘리기" onClick={() => attempt(() => setWishlistQuantity(item.id, item.desiredQuantity + 1))} className={step}>＋</button>
              </span>
              <button aria-label={`${item.name} 삭제`} onClick={() => setRemoving([item.id])} className="w-7 h-8 flex items-center justify-center text-gray-500"><X size={14} /></button>
            </div>
          ))}
          {rows.length === 0 && <p className="py-10 text-center text-sm text-gray-500">담은 상품이 없어요</p>}
        </div>
      )}
      {removing && <Confirm title="삭제할까요?" message={`${removing.length}개 상품을 위시리스트에서 뺍니다.`} busy={busy} onCancel={() => setRemoving(null)} onConfirm={() => attempt(async () => { await removeWishlistItems(removing); setPicked([]); })} />}
    </div>
  );
}
