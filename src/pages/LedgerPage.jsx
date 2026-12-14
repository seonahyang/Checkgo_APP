import { Calendar, ChevronRight } from 'lucide-react';
import { Dialog, PageTitle } from '../components/ui';
import LedgerCalendar from '../components/LedgerCalendar.jsx';
import { useEffect, useState } from 'react';
import { purchaseHistory } from '../services/previousPurchases.js';
import { getPreviousOrder, getPreviousPurchases, getConsumptionLedger, getPurchaseLedger } from '../services/ledgerService.js';
import { groupLedgerDays, koreaDate, summarizeLedger } from '../services/ledgerMath.js';

const money = (value, unit = false) => value == null ? '원가 미확인' :
  `${Number(value).toLocaleString('ko-KR', { maximumFractionDigits: unit ? 6 : 2 })}원`;

export default function LedgerPage({ refreshKey = 0, calendar = false, onChangeView }) {
  const [detailId, setDetailId] = useState(null);
  const [mode, setMode] = useState('purchase');
  const [month, setMonth] = useState(() => koreaDate().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(() => koreaDate());
  const changeMonth = (value) => {
    setMonth(value);
    setSelectedDate(value === koreaDate().slice(0, 7) ? koreaDate() : `${value}-01`);
  };
  const moveMonth = (offset) => {
    const [year, number] = month.split('-').map(Number);
    changeMonth(new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7));
  };
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState({ key: '', rows: [], error: '' });
  const key = `${mode}:${month}:${refreshKey}:${reload}`;
  const loading = result.key !== key;
  const consuming = mode === 'consumption';
  const label = consuming ? '소비' : '구매';

  useEffect(() => {
    let active = true;
    const read = mode === 'consumption' ? getConsumptionLedger : getPurchaseLedger;
    read({ month }).then(rows => {
      if (active) setResult({ key, rows, error: '' });
    }).catch(error => {
      if (active) setResult({ key, rows: [], error: error.message || '내역을 불러오지 못했습니다.' });
    });
    return () => { active = false; };
  }, [key, mode, month]);

  const rows = loading ? [] : result.rows;
  const summary = summarizeLedger(rows);
  const days = groupLedgerDays(rows);

  const visibleDays = calendar ? days.filter(day => day.date === selectedDate) : days;

  const detail = calendar && visibleDays[0]?.entries.find(entry => entry.id === detailId);

  return (
    <section className="space-y-3.5" aria-label={calendar ? '가계부 캘린더' : '가계부'}>
      <PageTitle icon={Calendar}>가계부</PageTitle>
      <div className="flex gap-[22px] border-b border-[#E3E8F4] dark:border-[#333]" role="group" aria-label="가계부 표시 방식">
        {[['ledger', '목록', !calendar], ['calendar', '캘린더', calendar]].map(([value, text, on]) => (
          <button key={value} aria-pressed={on} onClick={() => onChangeView?.(value)} className={`h-10 px-0.5 text-[15px] font-extrabold border-b-[3px] -mb-px ${on ? 'border-brand text-[#14213D] dark:text-white' : 'border-transparent text-gray-400'}`}>{text}</button>
        ))}
      </div>
      <div role="group" aria-label="가계부 모드" className="flex gap-1.5">
        {[['consumption', '소비'], ['purchase', '구매']].map(([value, text]) => (
          <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)} className={`h-[34px] px-[18px] rounded-full border text-[13px] font-bold ${mode === value ? 'border-blue-50 bg-blue-50 dark:bg-[#252B3D] dark:border-[#252B3D] text-brand dark:text-blue-300' : 'border-[#E3E8F4] dark:border-[#333] text-gray-500'}`}>{text}</button>
        ))}
      </div>
      <div className="rounded-2xl bg-brand text-white px-3 pt-2 pb-3">
        <div className="flex items-center justify-between">
          <button aria-label="이전 월" className="w-7 h-7 rounded-full bg-white/15 text-lg leading-none" onClick={() => moveMonth(-1)}>‹</button>
          <label className="relative text-sm font-bold">
            {Number(month.slice(0, 4))}년 {Number(month.slice(5))}월
            <input aria-label="조회 월" type="month" value={month} onChange={event => { if (event.target.value) changeMonth(event.target.value); }} className="absolute inset-0 w-full opacity-0" />
          </label>
          <button aria-label="다음 월" className="w-7 h-7 rounded-full bg-white/15 text-lg leading-none" onClick={() => moveMonth(1)}>›</button>
        </div>
        <div className="flex items-baseline justify-between mt-1.5 px-1">
          <span className="text-[13px] font-bold text-[#93C5FD]">총 {label}금액</span>
          <span className="text-[22px] font-extrabold" data-testid="monthly-total">{loading || result.error ? '—' : money(summary.total)}</span>
        </div>
        {summary.unknownCount > 0 && <p className="text-right px-1 text-xs text-amber-200">금액 미확인 {summary.unknownCount}건 제외</p>}
      </div>
      {loading ? <p role="status" className="py-10">내역을 불러오는 중입니다.</p> : result.error ? (
        <div role="alert" className="p-4 rounded-2xl bg-red-50 text-red-700 text-sm">{result.error}<button className="block underline mt-1" onClick={() => setReload(value => value + 1)}>다시 시도</button></div>
      ) : (
        <>
          {calendar && <>
            <LedgerCalendar month={month} days={days} selectedDate={selectedDate} onSelect={setSelectedDate} label={label} money={money} today={koreaDate()} />
            {visibleDays.length === 0 && <p className="py-5 text-center text-[13px] text-gray-500">선택한 날짜의 {label} 내역이 없습니다.</p>}
          </>}
          {!calendar && days.length === 0 && <p className="py-12 text-center text-gray-500">이 달의 {label} 내역이 없습니다.</p>}
          {visibleDays.map(day => (
            <section key={day.date} className="rounded-2xl border border-[#E3E8F4] dark:border-[#333] overflow-hidden text-[13px]" aria-label={`${day.date} ${label} 내역`}>
              <div className="flex justify-between gap-2 bg-[#F6F7FB] dark:bg-[#1E1E1E] px-3.5 py-2.5 font-bold text-gray-500">
                <h2>{Number(day.date.slice(5, 7))}월 {Number(day.date.slice(8))}일{day.date === koreaDate() ? ' · 오늘' : ''}</h2>
                <span>{money(day.total)}{day.unknownCount > 0 ? ` · 미확인 ${day.unknownCount}건` : ''}</span>
              </div>
              <ul>
                {calendar ? day.entries.map(entry => (
                  <li key={entry.id} className="border-b last:border-0 border-gray-100 dark:border-gray-800">
                    <button type="button" aria-haspopup="dialog" onClick={() => setDetailId(entry.id)}
                      className="flex w-full items-center gap-2 px-3.5 py-4 text-left hover:bg-blue-50 dark:hover:bg-gray-800">
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        <span className="block font-bold text-sm leading-6">
                          {consuming ? `${entry.name} · ${entry.quantity}${entry.unit} 사용`
                            : entry.items.map(item => `${item.name} ${item.quantity}${item.unit}`).join(' · ') || '품목 상세 없음'}
                        </span>
                        <span className="block mt-1 text-gray-500 dark:text-gray-400">{entry.place} · {consuming ? entry.category : entry.store}</span>
                      </span>
                      <span className="font-extrabold text-sm tabular-nums">{money(entry.amount)}</span>
                      <ChevronRight aria-hidden="true" size={16} className="shrink-0 text-gray-400" />
                    </button>
                  </li>
                )) : day.entries.flatMap(entry => consuming
                  ? [{ key: entry.id, name: `${entry.name} · ${entry.quantity}${entry.unit} 사용`, amount: entry.amount, info: `${entry.place} · ${entry.category}` }]
                  : entry.items.length
                    ? entry.items.map(item => ({ key: `${entry.id}-${item.id}`, name: `${item.name} · ${item.quantity}${item.unit}`, amount: item.amount, info: `${entry.place} · ${entry.store}` }))
                    : [{ key: entry.id, name: entry.store, amount: entry.amount, info: `${entry.place} · 품목 상세 없음` }]
                ).map(line => (
                  <li key={line.key} className="px-3.5 py-4 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-sm leading-6 font-extrabold"><h3 className="min-w-0 flex-1 basis-28 break-keep">{line.name}</h3><span className="ml-auto tabular-nums">{money(line.amount)}</span></div>
                    <p className="mt-1.5 text-[13px] leading-5 text-gray-500">{line.info}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
      {detail && <TransactionDetail entry={detail} consuming={consuming} onClose={() => setDetailId(null)} />}
    </section>
  );
}

function TransactionDetail({ entry, consuming, onClose, onBack }) {
  const [order, setOrder] = useState(null);
  const back = () => setOrder(null);
  const fields = [
    [consuming ? '사용일' : '구매일', entry.date],
    ['장소', entry.place],
    ...(consuming ? [
      ['상품명', entry.name],
      ['사용 수량', `${entry.quantity}${entry.unit}`],
      ['단위 원가', entry.unitCost == null ? '원가 미확인' : `${money(entry.unitCost, true)} / 1${entry.unit}`],
    ] : [['구매처', entry.store]]),
  ];
  return (
    <>
    <div hidden={!!order}>
    <Dialog title={consuming ? '소비 상세' : '구매 상세'} onClose={onClose}>
      <div className="text-sm [overflow-wrap:anywhere] tabular-nums">
        <div className="rounded-2xl bg-brand p-4 text-white">
          <p className="text-blue-100 font-bold">{consuming ? '사용한 재고의 원가' : '결제 총액'}</p>
          <p className="mt-1 text-2xl font-extrabold">{money(entry.amount)}</p>
        </div>
        <dl className="my-4 space-y-3">
          {fields.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="shrink-0 text-gray-500 dark:text-gray-400">{label}</dt>
              <dd className="text-right font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        {consuming ? entry.note?.trim() && (
          <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3">
            <h3 className="font-bold">메모</h3>
            <p className="mt-1 whitespace-pre-wrap">{entry.note}</p>
          </div>
        ) : <>
          <h3 className="border-t dark:border-gray-700 pt-4 font-extrabold">구매 상품 {entry.items.length}건</h3>
          {!entry.items.length && <p className="mt-2">품목 상세 없음</p>}
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {entry.items.map(item => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-bold">{item.name}</p>
                  <p className="mt-1 text-gray-500 dark:text-gray-400">{item.brand?.trim() || '브랜드 미입력'} · {item.quantity}{item.unit}</p>
                </div>
                <b>{money(item.amount)}</b>
              </li>
            ))}
          </ul>
        </>}
        {consuming && <PreviousPurchases entry={entry} onOpen={setOrder} />}
        {onBack && <button className="w-full rounded-xl bg-brand text-white font-bold py-3 mt-3" onClick={onBack}>소비 상세로 돌아가기</button>}
      </div>
    </Dialog>
    </div>
    {order && <TransactionDetail entry={order} consuming={false} onClose={back} onBack={back} />}
    </>
  );
}

const purchasedQuantity = row => Number(row.quantity).toLocaleString('ko-KR', { maximumFractionDigits: 6 }) + (row.purchase_unit || ' (단위 미확인)');

function PreviousPurchases({ entry, onOpen }) {
  const [data, setData] = useState(null);
  const [brand, setBrand] = useState('');
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [orderError, setOrderError] = useState(false);
  useEffect(() => {
    let active = true;
    getPreviousPurchases(entry).then(result => {
      if (active) setData(result);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [entry, retry]);

  const open = async id => {
    setPending(true);
    setOrderError(false);
    try { onOpen(await getPreviousOrder(id, entry)); }
    catch { setOrderError(true); }
    finally { setPending(false); }
  };
  const { brands, filtered, best, basis } = purchaseHistory(data || { rows: [] }, brand);
  const price = row => row.price == null ? '단가 미확인' : `${money(row.price)} / ${basis}`;
  return (
    <section className="border-t border-gray-200 dark:border-gray-700 pt-4 mt-4">
      <h3 className="font-extrabold text-base">이 상품의 이전 구매 내역</h3>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{entry.place} · 사용 시점까지 · 최신순</p>
      {failed ? <p role="alert">구매 이력을 불러오지 못했습니다.
        <button className="underline p-2" onClick={() => { setFailed(false); setRetry(retry + 1); }}>다시 시도</button>
      </p> : !data ? <p role="status">조회 중…</p> : !brands.length ? <p className="mt-3">이전 구매 내역이 없습니다.</p> : <>
        <select aria-label="구매 브랜드 필터" value={brand} onChange={event => setBrand(event.target.value)}
          className="w-full my-3 border rounded-xl p-3 bg-white dark:bg-gray-800 dark:border-gray-600">
          <option value="">전체 브랜드</option>
          {brands.map(name => <option key={name}>{name}</option>)}
        </select>
        {brand && <div className="rounded-xl p-4 bg-blue-50 dark:bg-blue-950 text-brand dark:text-blue-100">
          <h4 className="text-xs font-bold">이 브랜드의 내 구매 기록 중 최저 단가</h4>
          {best ? <>
            <p className="font-extrabold text-xl my-1">{price(best)}</p>
            <p className="text-xs leading-5">{best.date} · {best.store} · {purchasedQuantity(best)}</p>
          </> : <p>비교할 단가가 없습니다.</p>}
        </div>}
        {orderError && <p role="alert">주문을 불러오지 못했습니다. 다시 선택해 주세요.</p>}
        <ul className="divide-y divide-gray-100 dark:divide-gray-700">
          {filtered.map(row => (
            <li key={row.id}>
              <button disabled={pending} onClick={() => open(row.purchase_order_id)} aria-haspopup="dialog"
                className="w-full flex items-center gap-1 py-4 text-left">
                <span className="flex-1 min-w-0">
                  <span className="flex justify-between gap-2 font-bold"><span>{row.date} · {row.store}</span><span>{money(row.line_total)}</span></span>
                  <span className="flex flex-wrap justify-between gap-1 mt-1.5 text-[13px]"><span>{row.brand} · {purchasedQuantity(row)}</span><b className="text-brand dark:text-blue-300">{price(row)}</b></span>
                  {best && row.price === best.price && <span className="inline-block mt-2 rounded-md px-2 py-1 bg-blue-100 text-blue-900 text-xs font-bold">브랜드 최저 단가</span>}
                </span>
                <ChevronRight size={16} className="text-gray-400 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      </>}
    </section>
  );
}
