import { useEffect, useRef, useState } from 'react';
import { getProductAnalysis } from '../services/productAnalysisService.js';
import { koreaDate } from '../services/ledgerMath.js';

const number = value => Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 6 });
const cost = value => value == null ? '원가 미확인' : `${number(value)}원`;

export default function ProductAnalysisDialog({ item, onClose }) {
  const dialog = useRef(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    getProductAnalysis(item.itemId).then(data => { if (active) setResult(data); })
      .catch(failure => { if (active) setError(failure.message || '분석을 불러오지 못했습니다.'); });
    return () => { active = false; };
  }, [item.itemId, retry]);
  const cards = result ? [
    ['현재 재고', `${number(result.stock)}${item.unit}`],
    ['현재 평균원가', result.stock === 0 ? '재고 없음' : `${cost(result.averageCost)}${result.averageCost == null ? '' : `/${item.unit}`}`],
    ['평균 사용 주기', result.averageUsageDays == null ? '데이터 부족' : `${Number(result.averageUsageDays.toFixed(1))}일`],
    ['평균 구매 주기', result.averagePurchaseDays == null ? '데이터 부족' : `${Number(result.averagePurchaseDays.toFixed(1))}일`],
    ['총 구매 횟수', `${result.purchaseCount}회`],
    ['총 사용 횟수', `${result.usageCount}회`],
    ['최근 구매 단가', result.latest ? cost(result.latest.unitCost) : '구매 기록 없음'],
    ['최저 구매 단가', result.cheapest ? cost(result.cheapest.unitCost) : '확인된 가격 없음'],
    ['최저가 구매처', result.cheapest?.purchase_orders?.stores?.name || '구매처 미입력'],
    ['최저가 구매일', result.cheapest?.purchase_orders?.purchased_at ? koreaDate(result.cheapest.purchase_orders.purchased_at) : '날짜 정보 없음'],
  ] : [];
  return <dialog ref={dialog} onCancel={onClose} aria-labelledby="product-analysis-title"
    className="m-auto w-[calc(100%_-_2rem)] max-w-2xl max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:p-8 bg-white dark:bg-gray-900 text-gray-900 dark:text-white backdrop:bg-black/50">
    <div className="flex items-start justify-between gap-4 mb-5">
      <div><h2 id="product-analysis-title" className="text-xl font-bold break-words">{item.name} 상품 분석</h2><p className="text-sm text-gray-500 mt-2">내 계정 전체 장소 · 단가 기준: 1{item.unit}</p></div>
      <button onClick={onClose} aria-label="상품 분석 닫기" className="min-h-11 min-w-11 rounded-xl border">닫기</button>
    </div>
    {error ? <div role="alert">{error}<button className="block min-h-11 underline" onClick={() => { setError(''); setRetry(value => value + 1); }}>다시 시도</button></div> : !result ? <p role="status">분석을 불러오는 중입니다.</p> : <>
      <dl className="grid grid-cols-2 gap-3">{cards.map(([label, value]) => <div key={label} className="min-w-0 p-4 rounded-2xl bg-gray-50 dark:bg-gray-800"><dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt><dd className="font-bold mt-2 break-words">{value}</dd></div>)}</dl>
      <h3 className="font-bold mt-6 mb-3">장소별 재고</h3>
      <ul className="space-y-2 text-sm">{result.inventories.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 dark:border-gray-700 py-2"><span>{row.places?.name || '장소 정보 없음'}</span><span>{number(row.current_quantity)}{item.unit} · {cost(row.average_unit_cost)}/{item.unit}</span></li>)}</ul>
      <p className="text-xs text-gray-500 mt-5">평균원가는 남은 재고 수량으로 가중평균합니다. 구매 횟수는 주문 수, 사용 횟수는 OUT 기록 수입니다. 구매 주기는 한국 날짜 기준으로 같은 날 구매를 한 번으로 묶습니다. 사용 주기는 한국 날짜 기준이며 같은 날의 사용 간격은 0일입니다.</p>
      {result.unknownPriceCount > 0 && <p className="text-sm text-amber-700 mt-3">단가 미확인 {result.unknownPriceCount}건은 최저가 비교에서 제외했습니다.</p>}
      {result.unknownCost && <p className="text-sm text-amber-700 mt-3">원가 미확인 재고가 있어 전체 평균원가를 계산할 수 없습니다.</p>}
    </>}
  </dialog>;
}
