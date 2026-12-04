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
    <section className="space-y-6" aria-label={calendar ? '가계부 캘린더' : '가계부'}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black">{calendar ? '가계부 캘린더' : '가계부'}</h1>
          <p className="text-sm text-gray-500 mt-2">전체 장소 · 모든 카테고리</p>
        </div>
        <button className="px-4 py-2 rounded-xl border text-sm" onClick={() => setReload(value => value + 1)} disabled={loading}>새로고침</button>
      </div>
      {onChangeView && <div className="flex gap-2" role="group" aria-label="가계부 표시 방식">
        <button className="px-4 py-2 rounded-xl border min-h-11" aria-pressed={!calendar} onClick={() => onChangeView('ledger')}>목록</button>
        <button className="px-4 py-2 rounded-xl border min-h-11" aria-pressed={calendar} onClick={() => onChangeView('calendar')}>캘린더</button>
      </div>}
      <div role="group" aria-label="가계부 모드" className="flex gap-2">
        {[['consumption', '소비'], ['purchase', '구매']].map(([value, text]) => (
          <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}
            className={`px-7 py-3 rounded-2xl font-bold ${mode === value ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-800'}`}>
            {text}
          </button>
        ))}
      </div>
      <p className="text-sm text-gray-500">
        {consuming ? '사용한 날짜에 기록된 수량과 당시 원가입니다. 생활용품·화장품도 사용 시 집계합니다.' : '구매한 날짜의 실제 결제금액입니다. 주문마다 한 번만 합산합니다.'}
        {' '}구매액과 소비액은 별도로 표시합니다.
      </p>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
      {calendar && <button aria-label="이전 월" className="min-h-11 px-3 rounded-xl border" onClick={() => moveMonth(-1)}>‹</button>}
      <label className="flex items-center gap-2 text-sm font-bold">
        조회 월
        <input aria-label="조회 월" type="month" value={month}
          onChange={event => { if (event.target.value) changeMonth(event.target.value); }}
          className="p-3 rounded-xl border bg-white dark:bg-gray-900" />
      </label>
      {calendar && <button aria-label="다음 월" className="min-h-11 px-3 rounded-xl border" onClick={() => moveMonth(1)}>›</button>}
      </div>
      {loading ? <p role="status" className="py-10">내역을 불러오는 중입니다.</p> : result.error ? (
        <div role="alert" className="p-5 rounded-2xl bg-red-50 text-red-700">{result.error}<p>새로고침을 눌러 다시 조회해주세요.</p></div>
      ) : (
        <>
          <div className="p-6 rounded-3xl bg-blue-50 dark:bg-blue-950 border border-blue-100 dark:border-blue-900">
            <p className="text-sm">{month} 월 총 {label}금액{summary.unknownCount > 0 ? ' (확인된 금액)' : ''}</p>
            <p className="text-3xl font-black mt-2" data-testid="monthly-total">{money(summary.total)}</p>
            {summary.unknownCount > 0 && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">금액 미확인 {summary.unknownCount}건은 합계에서 제외했습니다.</p>}
          </div>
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
