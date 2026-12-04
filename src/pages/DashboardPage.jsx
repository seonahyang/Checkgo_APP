import React, { useState, useEffect } from 'react';
import { Sparkles, Users } from 'lucide-react';
import StatCard from '../components/StatCard';
import { supabase } from '../supabaseClient';
import { getPurchaseLedger, getMonthlyPurchaseTotal } from '../services/ledgerService';
import { koreaDate } from '../services/ledgerMath';

export default function DashboardPage({ selectedPlace, refreshKey = 0, setView }) {
  const placeId = selectedPlace?.id;
  const [month, setMonth] = useState(() => koreaDate().slice(0, 7));
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);
  const scope = `${placeId}:${month}:${refreshKey}:${reload}`;
  const current = result?.scope === scope ? result : null;

  useEffect(() => {
    const refresh = () => {
      setMonth(koreaDate().slice(0, 7));
      setReload(value => value + 1);
    };
    const onVisible = () => { if (!document.hidden) refresh(); };
    const timer = setInterval(() => setMonth(koreaDate().slice(0, 7)), 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (placeId == null) return;
    let active = true;
    Promise.all([
      getPurchaseLedger({ month, placeId }),
      supabase.from('inventories').select('id', { count: 'exact', head: true })
        .eq('place_id', placeId).lte('current_quantity', 1),
    ]).then(([orders, stock]) => {
      if (stock.error) throw stock.error;
      const purchases = getMonthlyPurchaseTotal(orders);
      if (active) setResult({ scope, purchases, lowStockCount: stock.count ?? 0 });
    }).catch(error => {
      if (active) setResult({ scope, error: error.message || '홈 데이터를 불러오지 못했습니다.' });
    });
    return () => { active = false; };
  }, [placeId, month, scope]);

  const ready = current && !current.error;
  const missing = current?.purchases?.unknownCount || 0;
  const expense = ready
    ? `${missing ? '확인된 ' : ''}₩${current.purchases.total.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}`
    : '—';

  return (
    <div className="space-y-10">
      <div className="space-y-1">
        <p className="text-xs text-blue-500 font-black uppercase tracking-widest">Home</p>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{selectedPlace?.name || '선택한 장소'}에 어떤 게 필요하신가요?</h1>
      </div>
      {placeId == null ? <p role="status">먼저 장소를 선택해주세요.</p> : !current ? (
        <p role="status" className="text-sm text-gray-500">홈 데이터를 불러오는 중입니다.</p>
      ) : current.error ? (
        <div role="alert" className="text-sm text-red-600">
          <p>홈 데이터를 불러오지 못했습니다. {current.error}</p>
          <button onClick={() => setReload(value => value + 1)} className="mt-2 min-h-11 underline">다시 시도</button>
        </div>
      ) : null}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <StatCard title="재고 부족" value={ready ? `${current.lowStockCount}개` : '—'} color="text-red-500"
          description={ready && current.lowStockCount === 0 ? '부족한 품목이 없습니다' : '선택 장소 · 재고 1개 이하 품목'} />
        <StatCard title="유통기한 임박" value="정보 없음" color="text-amber-500"
          description="유통기한 정보가 없어 확인할 수 없습니다" />
        <StatCard title="월 지출액" value={expense} color="text-blue-500"
          description={`${month} · 선택 장소 구매액만 집계${missing ? ` · 금액 미확인 ${missing}건 제외` : ''}`} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-gray-50/50 dark:bg-[#1E1E1E] p-8 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm">
          <h3 className="font-black text-lg mb-5 flex items-center gap-2"><Sparkles size={20} className="text-purple-500" />첵고 지능형 가이드</h3>
          <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">현재 제공할 추천 정보가 없습니다. 구매 및 사용 내역은 가계부에서 확인해주세요.</p>
          <button onClick={() => setView('ledger')} className="mt-4 min-h-11 px-4 rounded-xl bg-blue-600 text-white text-sm font-bold">가계부 보기</button>
        </div>
        {selectedPlace?.isShared && (
          <div className="p-8 rounded-3xl border border-blue-100 dark:border-blue-900">
            <h3 className="font-black text-lg mb-5 flex items-center gap-2"><Users size={20} />공유 공간 활동</h3>
            <p className="text-sm text-gray-500">표시할 공유 활동 정보가 없습니다.</p>
          </div>
        )}
      </div>
    </div>
  );
}
