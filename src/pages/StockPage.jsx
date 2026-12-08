import { useEffect, useState } from 'react';
import { Apple, Minus, Package, ShoppingCart, Sparkles } from 'lucide-react';
import { getProductAnalysis } from '../services/productAnalysisService.js';
import { Confirm, Dialog, PageTitle } from '../components/ui';
import { card, softButton, grayButton, primaryButton, field } from '../components/styles.js';

const CHIPS = [['all', '전체'], ['식료품', '식료품'], ['생필품', '생필품'], ['화장품', '화장품']];
const ICONS = { 식료품: Apple, 생필품: Package, 화장품: Sparkles };
const won = value => value == null ? '미확인' : `${Math.round(value).toLocaleString('ko-KR')}원`;

export default function StockPage({ inventory, inventoryError, currentCategory, navigateTo, onRegister, onAddWishlist, onUpdateItem, onConsumeItem, onDeleteItems }) {
  const category = ICONS[currentCategory] ? currentCategory : 'all';
  const items = category === 'all' ? inventory : inventory.filter(item => item.category === category);
  const [action, setAction] = useState(null); // { type: 'detail' | 'use' | 'wish', item }
  const [amount, setAmount] = useState(1);
  const [busy, setBusy] = useState(false);
  const close = () => setAction(null);

  const run = async task => {
    setBusy(true);
    try { await task(); close(); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3.5">
      <PageTitle icon={Package}>재고</PageTitle>
      <div className={`${card} flex gap-1.5 p-1`} role="group" aria-label="품목 선택">
        {CHIPS.map(([value, label]) => (
          <button key={value} aria-pressed={category === value} onClick={() => navigateTo('list', value)} className={`flex-1 h-11 rounded-xl text-[13px] font-bold ${category === value ? 'bg-brand text-white' : 'text-gray-500'}`}>{label}</button>
        ))}
      </div>
      {inventoryError && <p role="alert" className="p-4 rounded-2xl bg-red-50 text-red-600 text-sm font-bold">{inventoryError}</p>}
      {items.length === 0 && !inventoryError && (
        <div className={`${card} px-5 py-14 text-center text-gray-500`}>
          아직 등록된 상품이 없어요
          <button onClick={onRegister} className="block mx-auto mt-3 text-sm font-extrabold text-brand dark:text-blue-300 underline">상품 등록하기</button>
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {items.map(item => {
          const Icon = ICONS[item.category] || Package;
          return (
            <li key={item.id} className={`${card} p-4 flex items-center gap-3`}>
              <span className="w-11 h-11 shrink-0 rounded-2xl bg-blue-50 dark:bg-[#252B3D] flex items-center justify-center"><Icon size={22} className="text-brand dark:text-blue-300" /></span>
              <button onClick={() => setAction({ type: 'detail', item })} aria-label={`${item.name} 상세 보기`} className="flex-1 min-w-0 text-left">
                <b className="block truncate">{item.name}</b>
                <span className="block text-xs text-gray-500 mt-1">{item.quantity}{item.unit}{item.latestUnitPrice ? ` · ${won(item.latestUnitPrice)}` : ''}</span>
              </button>
              <button disabled={item.quantity <= 0} onClick={() => { setAmount(1); setAction({ type: 'use', item }); }} className={`${softButton} h-11 px-3 text-[13px] flex items-center gap-1 whitespace-nowrap`}><Minus size={16} />사용</button>
              <button aria-label={`${item.name} 위시에 담기`} onClick={() => setAction({ type: 'wish', item })} className={`${softButton} w-11 h-11 flex items-center justify-center`}><ShoppingCart size={18} /></button>
            </li>
          );
        })}
      </ul>

      {action?.type === 'use' && (
        <Confirm title="사용하시겠습니까?" message={`${action.item.name} · 현재 ${action.item.quantity}${action.item.unit}`} busy={busy} onCancel={close}
          onConfirm={() => run(() => onConsumeItem(action.item, amount))}>
          <div className="flex items-center justify-center gap-6 mt-4">
            <button aria-label="사용 개수 줄이기" onClick={() => setAmount(v => Math.max(1, v - 1))} className={`${softButton} w-11 h-11 text-xl`}>−</button>
            <b className="text-2xl min-w-9 text-center">{amount}</b>
            <button aria-label="사용 개수 늘리기" onClick={() => setAmount(v => Math.max(1, Math.min(action.item.quantity, v + 1)))} className={`${softButton} w-11 h-11 text-xl`}>＋</button>
          </div>
        </Confirm>
      )}
      {action?.type === 'wish' && (
        <Confirm title="위시리스트에 담을까요?" message={action.item.name} busy={busy} onCancel={close} onConfirm={() => run(() => onAddWishlist(action.item))} />
      )}
      {action?.type === 'detail' && (
        <Detail key={action.item.id} item={action.item} onClose={close} onUpdateItem={onUpdateItem} onDeleteItems={onDeleteItems} />
      )}
    </div>
  );
}

function Detail({ item, onClose, onUpdateItem, onDeleteItems }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getProductAnalysis(item.productId).then(next => { if (active) setData(next); })
      .catch(failure => { if (active) setError(failure.message || '상세 정보를 불러오지 못했습니다.'); });
    return () => { active = false; };
  }, [item.productId]);

  const save = async () => {
    setBusy(true);
    try { await onUpdateItem({ item, updates: form }); onClose(); }
    catch { /* 오류 안내는 상위에서 처리 */ }
    finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await onDeleteItems([item]); onClose(); }
    catch (failure) { setError(failure.message || '삭제하지 못했습니다.'); setConfirmDelete(false); }
    finally { setBusy(false); }
  };

  if (confirmDelete) return <Confirm title="삭제할까요?" message={item.name} busy={busy} onCancel={() => setConfirmDelete(false)} onConfirm={remove} />;
  if (form) {
    return (
      <Dialog title="상품 정보 수정" onClose={() => setForm(null)}>
        <div className="space-y-3">
          {[['name', '상품 이름'], ['brand', '브랜드'], ['shop', '구매처']].map(([key, label]) => (
            <label key={key} className="block text-xs font-bold text-gray-500">{label}
              <input className={`${field} mt-1`} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />
            </label>
          ))}
          <button disabled={busy} onClick={save} className={`${primaryButton} w-full h-12`}>저장</button>
        </div>
      </Dialog>
    );
  }

  const cards = data && [
    ['현재 재고', `${item.quantity}${item.unit}`],
    ['최근 구매 단가', won(data.latest?.unitCost)],
    ['총 사용횟수', `${data.usageCount}회`],
    ['총 구매횟수', `${data.purchaseCount}회`],
    ['최저 구매가', won(data.cheapest?.unitCost)],
    ['평균 구매가', won(data.averagePurchasePrice)],
  ];
  const row = 'flex justify-between gap-3 text-[13px] py-2 border-b border-[#E3E8F4] dark:border-[#333]';
  const heading = 'text-xs font-extrabold text-gray-400 mt-4';

  return (
    <Dialog title={item.name} onClose={onClose}>
      {error && <p role="alert" className="text-sm text-red-600 mb-2">{error}</p>}
      {!data ? !error && <p role="status" className="text-sm text-gray-500">불러오는 중입니다.</p> : (
        <>
          <dl className="grid grid-cols-2 gap-2">
            {cards.map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-[#F6F7FB] dark:bg-[#222] px-3 py-2.5">
                <dt className="text-[11px] font-bold text-gray-500">{label}</dt>
                <dd className="font-extrabold mt-0.5">{value}</dd>
              </div>
            ))}
          </dl>
          <h3 className={heading}>장소별 재고</h3>
          {data.inventories.map(entry => <div key={entry.id} className={row}><span className="text-gray-500">{entry.places?.name || '장소 정보 없음'}</span><b>{Number(entry.current_quantity)}{item.unit}</b></div>)}
          <h3 className={heading}>구매 정보</h3>
          <div className={row}><span className="text-gray-500">브랜드</span><b>{item.brand || '—'}</b></div>
          <div className={row}><span className="text-gray-500">최근 구입처</span><b>{data.latest?.purchase_orders?.stores?.name || '—'}</b></div>
        </>
      )}
      <div className="flex gap-2 mt-4">
        <button onClick={() => setForm({ name: item.name, brand: item.brand || '', shop: item.shop || '', quantity: String(item.quantity) })} className={`${grayButton} flex-1 h-11 text-[13px]`}>정보 수정</button>
        {item.quantity === 0 && <button onClick={() => setConfirmDelete(true)} className={`${grayButton} flex-1 h-11 text-[13px]`}>삭제</button>}
      </div>
    </Dialog>
  );
}
