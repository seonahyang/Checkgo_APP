import { createElement, useEffect, useState } from 'react';
import { Apple, Package, Sparkles } from 'lucide-react';
import { getPurchaseLedger, getMonthlyPurchaseTotal } from '../services/ledgerService';
import { koreaDate } from '../services/ledgerMath';
import { minimumOf, stockForRegistration } from '../services/stockRules';
import { card, grayButton, primaryButton } from '../components/styles.js';

import { policy } from '../services/policyClient.js';
const CATEGORIES = [['식료품', Apple], ['생필품', Package], ['화장품', Sparkles]];

export default function DashboardPage({ selectedPlace, inventory, inventoryError, refreshKey = 0, setView, navigateTo, onRegisterItems }) {
  const placeId = selectedPlace?.id;
  const [month, setMonth] = useState(() => koreaDate().slice(0, 7));
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);
  const [checked, setChecked] = useState({});
  const scope = `${placeId}:${month}:${refreshKey}:${reload}`;
  const current = result?.scope === scope ? result : null;

  useEffect(() => {
    const refresh = () => {
      setMonth(koreaDate().slice(0, 7));
      setReload(value => value + 1);
    };
    const onVisible = () => { if (!document.hidden) refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (placeId == null) return;
    let active = true;
    Promise.all([getPurchaseLedger({ month, placeId }),policy.lowStock({placeId})]).then(([orders,low]) => {
      if (active) setResult({ scope, purchases: getMonthlyPurchaseTotal(orders),low });
    }).catch(error => {
      if (active) setResult({ scope, error: error.message || '지출을 불러오지 못했습니다.' });
    });
    return () => { active = false; };
  }, [placeId, month, scope]);

  const low = (current?.low || []).map(row => stockForRegistration(row, inventory));
  const selected = low.filter(item => checked[item.id]);
  const missing = current?.purchases?.unknownCount || 0;
  const expense = current && !current.error
    ? `${current.purchases.total.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`
    : '—';

  return (
    <div className="-mx-5 -mt-5 md:mx-0 md:mt-0">
      <div className="bg-brand text-white px-6 pt-3 pb-[42px] md:rounded-t-3xl md:pt-8">
        <h1 className="text-[30px] leading-tight font-extrabold tracking-tight">What do you<br /><span className="text-[#93C5FD]">need today?</span></h1>
      </div>
      <div className="relative -mt-[22px] rounded-t-[28px] bg-white dark:bg-[#121212] px-5 pt-[22px] space-y-4">
        <button onClick={() => setView('ledger')} aria-label="가계부 보기" className="block w-full text-left rounded-[20px] bg-brand text-white p-5">
          <span className="block text-xs font-bold text-[#93C5FD]">{Number(month.slice(5))}월 지출</span>
          <span className="block text-[32px] font-extrabold mt-1">{expense}</span>
          {missing > 0 && <span className="block text-xs text-white/70">금액 미확인 {missing}건 제외</span>}
        </button>
        {current?.error && <p role="alert" className="text-sm text-red-600">{current.error} <button className="underline" onClick={() => setReload(v => v + 1)}>다시 시도</button></p>}

        {inventoryError&&<p role="alert" className="text-sm text-red-600">{inventoryError}</p>}
        <div className="flex">
          {CATEGORIES.map(([name, icon]) => (
            <button key={name} onClick={() => navigateTo('list', name)} className="flex-1 flex flex-col items-center gap-2">
              <span className="w-16 h-16 rounded-full bg-[#F2F4F8] dark:bg-[#222] flex items-center justify-center">{createElement(icon, { size: 26, className: 'text-brand dark:text-blue-300' })}</span>
              <b className="text-[13px]">{name}</b>
              <span className="text-xs text-gray-500">{inventory.filter(item => item.category === name).length}개</span>
            </button>
          ))}
        </div>

        <section className={`${card} px-4 py-4`}>
          <button onClick={() => setView('low-stock')} className="flex w-full items-center justify-between pb-3">
            <b className="text-[15px] leading-6">재고 부족 <span className="text-brand dark:text-blue-300">{low.length}개</span></b>
            <span className="text-xs text-gray-500">전체 보기 ›</span>
          </button>
          {!current ? <p role="status" className="py-3 text-sm text-gray-500">불러오는 중입니다.</p> : current.error ? <p className="py-3 text-sm text-gray-500">부족재고를 확인하지 못했습니다.</p> : low.length === 0 ? <p className="py-3 text-sm text-gray-500">부족한 품목이 없어요</p> : (
            <>
              {low.slice(0, 5).map(item => (
                <label key={item.id} className="flex items-center gap-2.5 py-4 border-t border-[#E3E8F4] dark:border-[#333] cursor-pointer">
                  <input type="checkbox" checked={!!checked[item.id]} onChange={() => setChecked(prev => ({ ...prev, [item.id]: !prev[item.id] }))} className="w-[18px] h-[18px] shrink-0 accent-blue-600" />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 [overflow-wrap:anywhere]">
                    <b className="min-w-0 flex-1 basis-20 break-keep text-[15px] leading-6">{item.name}</b>
                    <span className="ml-auto min-w-0 text-right break-keep text-[13px] sm:text-sm font-medium leading-5 tabular-nums text-gray-600 dark:text-gray-300">
                      {item.quantity}{item.unit} / 최소 {minimumOf(item)}{item.unit}
                    </span>
                  </span>
                </label>
              ))}
              <button disabled={!selected.length} onClick={() => onRegisterItems(selected)} className={`${selected.length ? primaryButton : grayButton} w-full min-h-11 py-2 text-sm mt-3`}>
                {selected.length ? `${selected.length}개 상품 등록하기` : '구매한 품목을 체크하세요'}
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
