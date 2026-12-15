import { useEffect, useState } from 'react';
import { Apple, Minus, Package, ShoppingCart, Sparkles } from 'lucide-react';
import { getProductAnalysis } from '../services/productAnalysisService.js';
import { Confirm, Dialog, PageTitle } from '../components/ui';
import { card, softButton, grayButton, primaryButton, field } from '../components/styles.js';

const CHIPS = [['all', '전체'], ['식료품', '식료품'], ['생필품', '생필품'], ['화장품', '화장품']];
const ICONS = { 식료품: Apple, 생필품: Package, 화장품: Sparkles };
const won = value => value == null ? '미확인' : `${Math.round(value).toLocaleString('ko-KR')}원`;

export default function StockPage({ inventory, inventoryError, currentCategory, navigateTo, onRegister, onAddWishlist, onUpdateItem, onConsumeItem, onDeleteItems, onChangeUnit }) {
  const category = ICONS[currentCategory] ? currentCategory : 'all';
  const items = category === 'all' ? inventory : inventory.filter(item => item.category === category);
  const [action, setAction] = useState(null); // { type: 'detail' | 'use' | 'wish', item }
  const [brand,setBrand]=useState('');
  const [actionError,setActionError]=useState('');
  const [amount, setAmount] = useState(1);
  const [busy, setBusy] = useState(false);
  const close = () => setAction(null);

  const run = async task => {
    setBusy(true);
    try { setActionError('');await task(); close(); } catch(e){setActionError(e.message);} finally { setBusy(false); }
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
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {items.map(item => {
          const Icon = ICONS[item.category] || Package;
          return (
            <li key={item.id} className={`${card} min-w-0 p-3 sm:p-4 flex max-[380px]:flex-wrap items-center gap-2 sm:gap-3`}>
              <span className="w-11 h-11 shrink-0 rounded-2xl bg-blue-50 dark:bg-[#252B3D] flex items-center justify-center"><Icon size={22} className="text-brand dark:text-blue-300" /></span>
              <button onClick={() => setAction({ type: 'detail', item })} aria-label={`${item.name} 상세 보기`} className="flex-1 max-[380px]:basis-[calc(100%-3.5rem)] min-w-0 text-left">
                <b className="block break-keep [overflow-wrap:anywhere] leading-snug">{item.name}</b>
                <span className="block text-[13px] leading-5 [overflow-wrap:anywhere] text-gray-500 dark:text-gray-300 mt-1.5">{item.quantity}{item.unit}{item.latestUnitPrice ? ` · ${won(item.latestUnitPrice)}` : ''}</span>
              </button>
              <button disabled={item.quantity <= 0} onClick={() => { setAmount(String(Math.min(1,item.quantity))); setAction({ type: 'use', item }); }} className={`${softButton} h-11 px-3 max-[380px]:ml-auto text-[13px] flex items-center gap-1 whitespace-nowrap`}><Minus size={16} />사용</button>
              <button aria-label={`${item.name} 위시에 담기`} onClick={() => {setBrand('');setAction({ type: 'wish', item });}} className={`${softButton} w-11 h-11 shrink-0 flex items-center justify-center`}><ShoppingCart size={18} /></button>
            </li>
          );
        })}
      </ul>

      {action?.type === 'use' && (
        <Confirm title="사용하시겠습니까?" message={`${action.item.name} · 현재 ${action.item.quantity}${action.item.unit}`} busy={busy} onCancel={close}
          onConfirm={() => run(() => onConsumeItem(action.item, amount))}>
          <div className="flex items-end gap-2 mt-3">
            <button aria-label="사용 개수 줄이기" className={`${softButton} w-11 h-11 shrink-0`}
              disabled={busy || Number(amount) <= 1}
              onClick={() => setAmount(String(Math.max(1, Number(amount) - 1)))}>−</button>
            <label className="min-w-0 text-sm">사용 수량 ({action.item.unit})
              <input aria-label="사용 수량" type="number" step="any" value={amount}
                onChange={e => setAmount(e.target.value)} className={`${field} mt-1`} />
            </label>
            <button aria-label="사용 개수 늘리기" className={`${softButton} w-11 h-11 shrink-0`}
              disabled={busy || Number(amount) >= action.item.quantity}
              onClick={() => setAmount(String(Math.min(action.item.quantity, Number(amount) + 1)))}>+</button>
          </div>
          {actionError&&<p role="alert" className="text-red-600 text-sm">{actionError}</p>}
        </Confirm>
      )}
      {action?.type === 'wish' && (
        <Confirm title="위시리스트에 담을까요?" message={action.item.name} busy={busy} onCancel={close} onConfirm={() => run(() => onAddWishlist({...action.item,brand}))}>
          <label className="block text-sm mt-3">구매할 브랜드 (선택)<input aria-label="구매할 브랜드" value={brand} onChange={e=>setBrand(e.target.value)} className={`${field} mt-1`} /></label>
          {actionError&&<p role="alert" className="text-red-600 text-sm">{actionError}</p>}
        </Confirm>
      )}
      {action?.type === 'detail' && (
        <Detail key={action.item.id} item={action.item} onClose={close} onUpdateItem={onUpdateItem} onDeleteItems={onDeleteItems} onChangeUnit={onChangeUnit} />
      )}
    </div>
  );
}

function Detail({ item, onClose, onUpdateItem, onDeleteItems, onChangeUnit }) {
  const [unitForm,setUnitForm]=useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getProductAnalysis(item.itemId).then(next => { if (active) setData(next); })
      .catch(failure => { if (active) setError(failure.message || '상세 정보를 불러오지 못했습니다.'); });
    return () => { active = false; };
  }, [item.itemId]);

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

  if(unitForm) return <Dialog title="기본 재고 단위 변경" onClose={()=>{if(!busy)setUnitForm(null);}}>
    <p className="text-sm text-gray-500">이 품목의 모든 장소 재고와 부족 기준을 환산합니다. 과거 구매·소비 금액은 유지됩니다.</p>
    <label className="block text-sm mt-3">새 기본 단위<input aria-label="새 기본 단위" value={unitForm.unit} onChange={e=>setUnitForm({...unitForm,unit:e.target.value})} className={`${field} mt-1`} /></label>
    <label className="block text-sm mt-3">1{item.unit} = 몇 {unitForm.unit||'새 단위'}?<input aria-label="단위 변경 환산 비율" type="number" step="any" value={unitForm.ratio} onChange={e=>setUnitForm({...unitForm,ratio:e.target.value})} className={`${field} mt-1`} /></label>
    {error&&<p role="alert" className="text-red-600 text-sm mt-2">{error}</p>}
    <button disabled={busy} className={`${primaryButton} w-full min-h-11 mt-4`} onClick={async()=>{setBusy(true);try{await onChangeUnit({item,newUnit:unitForm.unit,ratio:unitForm.ratio});onClose();}catch(e){setError(e.message);}finally{setBusy(false);}}}>환산하여 변경</button>
  </Dialog>;
  if (confirmDelete) return <Confirm title="삭제할까요?" message={item.name} busy={busy} onCancel={() => setConfirmDelete(false)} onConfirm={remove} />;
  if (form) {
    return (
      <Dialog title="상품 정보 수정" onClose={() => setForm(null)}>
        <div className="space-y-3">
          {[['name', '상품 이름']].map(([key, label]) => (
            <label key={key} className="block text-xs font-bold text-gray-500">{label}
              <input className={`${field} mt-1`} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />
            </label>
          ))}
          <button disabled={busy} onClick={save} className={`${primaryButton} w-full h-12`}>저장</button>
        </div>
      </Dialog>
    );
  }

  const period = days => days == null ? '데이터 부족' : `${Number(days.toFixed(1))}일`;
  const cards = data && [
    ['현재 재고', `${item.quantity}${item.unit}`],
    ['현재 평균원가', won(item.averageUnitCost)],
    ['평균 사용 주기', period(data.averageUsageDays)],
    ['평균 구매 주기', period(data.averagePurchaseDays)],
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
          <p className="mt-3 text-xs leading-5 text-gray-500 dark:text-gray-400">주기는 전체 장소의 한국 날짜 기준입니다. 같은 날 구매는 한 번으로 묶고, 소비는 건별로 계산합니다.</p>
          <h3 className={heading}>장소별 재고</h3>
          {data.inventories.map(entry => <div key={entry.id} className={row}><span className="text-gray-500">{entry.places?.name || '장소 정보 없음'}</span><b>{Number(entry.current_quantity)}{item.unit}</b></div>)}
          <h3 className={heading}>구매 정보</h3>
          <div className={row}><span className="text-gray-500">최근 구매 브랜드</span><b>{data.latest?.brand || '브랜드 미지정'}</b></div>
          <div className={row}><span className="text-gray-500">최근 구입처</span><b>{data.latest?.purchase_orders?.stores?.name || '—'}</b></div>
        </>
      )}
      <div className="flex flex-wrap gap-2 mt-4"><button className={`${grayButton} flex-1 min-h-11 text-[13px]`} onClick={()=>{setError('');setUnitForm({unit:'',ratio:''});}}>기본 단위 변경</button>
        <button onClick={() => setForm({ name: item.name, brand: item.brand || '', shop: item.shop || '', quantity: String(item.quantity) })} className={`${grayButton} flex-1 h-11 text-[13px]`}>정보 수정</button>
        {item.quantity === 0 && <button onClick={() => setConfirmDelete(true)} className={`${grayButton} flex-1 h-11 text-[13px]`}>삭제</button>}
      </div>
    </Dialog>
  );
}
