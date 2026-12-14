import { Calendar } from 'lucide-react';
import { PageTitle } from '../components/ui';
import LedgerCalendar from '../components/LedgerCalendar.jsx';
import { useEffect, useState } from 'react';
import { getConsumptionLedger, getPurchaseLedger } from '../services/ledgerService.js';
import { groupLedgerDays, koreaDate, summarizeLedger } from '../services/ledgerMath.js';

const money = (value, unit = false) => value == null ? '원가 미확인' :
  `${Number(value).toLocaleString('ko-KR', { maximumFractionDigits: unit ? 6 : 2 })}원`;

export default function LedgerPage({ refreshKey = 0, calendar = false, onChangeView }) {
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
                {day.entries.flatMap(entry => consuming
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
    </section>
  );
}
