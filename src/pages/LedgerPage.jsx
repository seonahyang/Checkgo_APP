import { RefreshCw, Wallet } from 'lucide-react';
import { PageTitle } from '../components/ui';
import LedgerCalendar from '../components/LedgerCalendar.jsx';
import { useEffect, useState } from 'react';
import { getConsumptionLedger, getPurchaseLedger } from '../services/ledgerService.js';
import { groupLedgerDays, koreaDate, summarizeLedger } from '../services/ledgerMath.js';

const money = (value, unit = false) => value == null ? '원가 미확인' :
  `${Number(value).toLocaleString('ko-KR', { maximumFractionDigits: unit ? 6 : 2 })}원`;

export default function LedgerPage({ refreshKey = 0, calendar = false, onChangeView }) {
  const [mode, setMode] = useState('consumption');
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

  return (
    <section className="space-y-3.5" aria-label={calendar ? '가계부 캘린더' : '가계부'}>
      <div className="flex items-center justify-between gap-3">
        <PageTitle icon={Wallet}>가계부</PageTitle>
        <button aria-label="새로고침" className="w-11 h-11 flex items-center justify-center text-gray-500" onClick={() => setReload(value => value + 1)} disabled={loading}><RefreshCw size={18} /></button>
      </div>
      <div className="flex border-b border-[#E3E8F4] dark:border-[#333]" role="group" aria-label="가계부 표시 방식">
        {[['ledger', '목록', !calendar], ['calendar', '캘린더', calendar]].map(([value, text, on]) => (
          <button key={value} aria-pressed={on} onClick={() => onChangeView?.(value)} className={`flex-1 h-11 text-sm border-b-[3px] -mb-px ${on ? 'border-brand text-brand dark:text-blue-300 font-extrabold' : 'border-transparent text-gray-500 font-bold'}`}>{text}</button>
        ))}
      </div>
      <div role="group" aria-label="가계부 모드" className="flex gap-1.5">
        {[['consumption', '소비'], ['purchase', '구매']].map(([value, text]) => (
          <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)} className={`h-11 px-5 rounded-full text-[13px] font-extrabold ${mode === value ? 'bg-brand text-white' : 'bg-[#F3F4F6] dark:bg-gray-800 text-gray-500'}`}>{text}</button>
        ))}
      </div>
      <div className="rounded-[20px] bg-brand text-white px-4 py-3">
        <div className="flex items-center justify-between">
          <button aria-label="이전 월" className="w-11 h-11 text-xl" onClick={() => moveMonth(-1)}>‹</button>
          <label className="relative text-sm font-bold text-[#93C5FD]">
            {Number(month.slice(0, 4))}년 {Number(month.slice(5))}월
            <input aria-label="조회 월" type="month" value={month} onChange={event => { if (event.target.value) changeMonth(event.target.value); }} className="absolute inset-0 w-full opacity-0" />
          </label>
          <button aria-label="다음 월" className="w-11 h-11 text-xl" onClick={() => moveMonth(1)}>›</button>
        </div>
        <p className="text-center text-2xl font-extrabold" data-testid="monthly-total">{loading || result.error ? '—' : money(summary.total)}</p>
        <p className="text-center text-xs text-white/70">전체 장소 총 {label}금액</p>
        {summary.unknownCount > 0 && <p className="text-center text-xs text-amber-200">금액 미확인 {summary.unknownCount}건 제외</p>}
      </div>
      {loading ? <p role="status" className="py-10">내역을 불러오는 중입니다.</p> : result.error ? (
        <div role="alert" className="p-5 rounded-2xl bg-red-50 text-red-700">{result.error}<p>새로고침을 눌러 다시 조회해주세요.</p></div>
      ) : (
        <>
          {calendar && <>
            <LedgerCalendar month={month} days={days} selectedDate={selectedDate} onSelect={setSelectedDate} label={label} money={money} today={koreaDate()} />
            <h2 className="text-lg font-bold">{selectedDate} 상세 내역</h2>
            {visibleDays.length === 0 && <p className="py-6 text-center text-gray-500">선택한 날짜의 {label} 내역이 없습니다.</p>}
          </>}
          {!calendar && days.length === 0 && <p className="py-12 text-center text-gray-500">이 달의 {label} 내역이 없습니다.</p>}
          {visibleDays.map(day => (
            <section key={day.date} className="border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden" aria-label={`${day.date} ${label} 내역`}>
              <div className="flex flex-wrap justify-between gap-2 bg-gray-50 dark:bg-gray-900 px-5 py-4">
                <h2 className="font-bold">{day.date}{day.date === koreaDate() ? ' · 오늘' : ''}</h2>
                <p className="font-bold">하루 총 {label} {money(day.total)}{day.unknownCount > 0 ? ` · 미확인 ${day.unknownCount}건 제외` : ''}</p>
              </div>
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {day.entries.map(entry => (
                  <li key={entry.id} className="p-5 space-y-2">
                    {consuming ? (
                      <>
                        <div className="flex justify-between gap-4"><h3 className="font-bold">{entry.name}</h3><span className="font-bold">{money(entry.amount)}</span></div>
                        <p className="text-sm text-gray-500">{entry.quantity}{entry.unit} 사용 · 당시 단가 {money(entry.unitCost, true)}/{entry.unit}</p>
                        <p className="text-xs text-gray-500">{entry.place} · {entry.category}</p>
                      </>
                    ) : (
                      <>
                        <div className="flex justify-between gap-4"><h3 className="font-bold">{entry.store}</h3><span className="font-bold">결제 {entry.amount == null ? '금액 미확인' : money(entry.amount)}</span></div>
                        <p className="text-xs text-gray-500">{entry.place} · 주문 #{entry.id}</p>
                        <ul className="space-y-2 pt-2">{entry.items.map(item => (
                          <li key={item.id} className="flex justify-between gap-4 text-sm"><span>{item.name} · {item.quantity}{item.unit}</span><span>{money(item.amount)}</span></li>
                        ))}</ul>
                        {entry.items.length === 0 && <p className="text-sm text-gray-500">품목 상세가 없습니다.</p>}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </section>
  );
}
