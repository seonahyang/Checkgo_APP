import { useState } from 'react';
import { AlertTriangle, ShoppingCart, X } from 'lucide-react';
import { addWishlistItem } from '../services/wishlistService.js';
import { isLowStock, minimumOf } from '../services/stockRules.js';
import { PageTitle } from '../components/ui';
import { card, grayButton, softButton, notReady } from '../components/styles.js';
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

  return (
    <div className="space-y-3 pt-2">
      <PageTitle icon={AlertTriangle}>재고 부족 확인</PageTitle>
      <p className="text-xs text-gray-500">{selectedPlace?.name} · 최소 수량 이하 품목</p>
      <div className="flex items-center gap-2 pt-2">
        <span className="flex-1 text-[13px] font-bold text-gray-500">총 {rows.length}개</span>
        <button aria-label="선택 품목 위시에 담기" disabled={busy || !selected.length} onClick={() => addToWish(selected)} className={`${grayButton} h-10 w-11 flex items-center justify-center`}><ShoppingCart size={17} /></button>
        <button onClick={() => setPicked(allSelected ? [] : rows.map(row => row.id))} className={`${grayButton} h-10 px-3 text-[13px]`}>{allSelected ? '선택 해제' : '전체선택'}</button>
        <button disabled={!selected.length} onClick={notReady} className={`${grayButton} h-10 px-3 text-[13px]`}>삭제</button>
      </div>
      {inventoryError && <p role="alert" className="text-sm text-red-600">{inventoryError}</p>}
      <ul className="space-y-2.5">
        {rows.map(item => (
          <li key={item.id} className={`${card} flex items-center gap-3 px-4 py-3`}>
            <input type="checkbox" aria-label={`${item.name} 선택`} checked={picked.includes(item.id)} onChange={() => setPicked(prev => prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev, item.id])} className="w-[18px] h-[18px] accent-blue-600" />
            <span className="flex-1 min-w-0">
              <b className="block truncate">{item.name}</b>
              <span className="block text-xs text-gray-500">{item.quantity}{item.unit} / 최소 {minimumOf(item)}{item.unit}</span>
            </span>
            <button disabled={busy} onClick={() => addToWish([item])} className={`${softButton} h-11 px-3 text-xs`}>위시에 담기</button>
            <button aria-label={`${item.name} 부족 목록에서 빼기`} onClick={notReady} className="w-9 h-11 flex items-center justify-center text-gray-400"><X size={18} /></button>
          </li>
        ))}
      </ul>
      {rows.length === 0 && !inventoryError && <p className="py-10 text-center text-sm text-gray-500">부족한 품목이 없어요</p>}
    </div>
  );
}
