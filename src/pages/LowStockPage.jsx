import { useState } from 'react';
import { AlertTriangle, ShoppingCart, X } from 'lucide-react';
import { addWishlistItem } from '../services/wishlistService.js';
import { isLowStock, minimumOf } from '../services/stockRules.js';
import { PageTitle } from '../components/ui';
import { notReady } from '../components/styles.js';
import { showToast } from '../components/toast.js';

export default function LowStockPage({ inventory, inventoryError, selectedPlace, onWishlistCreated }) {
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const rows = inventory.filter(isLowStock);
  const selected = rows.filter(item => picked.includes(item.id));
  const allSelected = rows.length > 0 && selected.length === rows.length;

  const addToWish = async items => {
    setBusy(true);
    try {
      for (const item of items) await addWishlistItem({ placeId: item.placeId, productId: item.productId, desiredQuantity: 1 });
      showToast('위시에 담겼습니다');
      setPicked([]);
      onWishlistCreated?.();
    } catch (error) {
      showToast(error.message || '위시에 담지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const bulk = 'h-7 rounded-lg bg-[#F3F4F6] dark:bg-[#252525] text-xs font-bold text-[#6B7280] dark:text-gray-300 active:text-brand disabled:opacity-50';

  return (
    <div className="pt-4 space-y-3">
      <div>
        <PageTitle icon={AlertTriangle}>재고 부족 확인</PageTitle>
        <div className="flex items-center gap-1.5 mt-5">
          <span className="flex-1 text-[13px] text-gray-500">{selectedPlace?.name} · 총 {rows.length}개</span>
          <button aria-label="선택 품목 위시에 담기" disabled={busy || !selected.length} onClick={() => addToWish(selected)} className={`${bulk} w-[34px] flex items-center justify-center`}><ShoppingCart size={14} /></button>
          <button onClick={() => setPicked(allSelected ? [] : rows.map(row => row.id))} className={`${bulk} px-2.5`}>{allSelected ? '선택 해제' : '전체선택'}</button>
          <button disabled={!selected.length} onClick={notReady} className={`${bulk} px-2.5`}>삭제</button>
        </div>
      </div>
      {inventoryError && <p role="alert" className="text-sm text-red-600">{inventoryError}</p>}
      {rows.map(item => (
        <div key={item.id} className="flex items-center gap-2.5 rounded-2xl border border-[#E3E8F4] dark:border-[#333] py-2.5 pl-3 pr-1.5">
          <input type="checkbox" aria-label={`${item.name} 선택`} checked={picked.includes(item.id)} onChange={() => setPicked(prev => prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev, item.id])} className="w-[18px] h-[18px] shrink-0 accent-blue-600" />
          <div className="flex-1 min-w-0">
            <b className="block truncate text-sm">{item.name}</b>
            <div className="mt-[3px] text-[11px] text-gray-500">{item.category} · 남은 {item.quantity}{item.unit} / 최소 {minimumOf(item)}{item.unit}</div>
          </div>
          <button disabled={busy} onClick={() => addToWish([item])} className="h-8 px-2.5 rounded-[10px] bg-brand text-white text-xs font-extrabold whitespace-nowrap disabled:opacity-50">위시에 담기</button>
          <button aria-label={`${item.name} 부족 목록에서 빼기`} onClick={notReady} className="w-7 h-8 text-lg text-gray-500">×</button>
        </div>
      ))}
      {rows.length === 0 && !inventoryError && <p className="py-10 text-center text-sm text-gray-500">부족한 품목이 없어요</p>}
    </div>
  );
}
