// Receives already aggregated ledger days; never calculates money independently.
export default function LedgerCalendar({ month, days, selectedDate, onSelect, label, money, today }) {
  const [year, number] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const dayCount = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const summaries = new Map(days.map(day => [day.date, day]));
  const cells = Math.ceil((firstWeekday + dayCount) / 7) * 7;
  return (
    <div className="rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden" aria-label={`${month} 월간 캘린더`}>
      <div className="grid grid-cols-7 bg-gray-50 dark:bg-gray-900 text-center text-sm font-bold py-2.5" aria-hidden="true">
        {['일', '월', '화', '수', '목', '금', '토'].map(day => <span key={day}>{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-px bg-gray-200 dark:bg-gray-700">
        {Array.from({ length: cells }, (_, index) => {
          const number = index - firstWeekday + 1;
          if (number < 1 || number > dayCount) return <div key={index} className="bg-gray-50 dark:bg-gray-900" aria-hidden="true" />;
          const date = `${month}-${String(number).padStart(2, '0')}`;
          const summary = summaries.get(date);
          const unknown = summary?.unknownCount || 0;
          return (
            <button key={date} type="button" onClick={() => onSelect(date)} aria-pressed={selectedDate === date}
              aria-label={`${date}${date === today ? ' 오늘' : ''} ${label} ${summary ? money(summary.total) : '내역 없음'}${unknown ? `, 금액 미확인 ${unknown}건` : ''}`}
              className={`min-w-0 min-h-16 sm:min-h-24 !min-w-0 p-0.5 flex flex-col items-center gap-1 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:-outline-offset-2 ${selectedDate === date ? 'bg-blue-100 dark:bg-blue-950 ring-2 ring-inset ring-blue-500' : 'bg-white dark:bg-gray-900 hover:bg-blue-50 dark:hover:bg-gray-800'}`}>
              <span className={`text-[17px] font-bold ${date === today ? 'rounded-full bg-blue-600 text-white px-2 font-bold' : ''}`}>{number}</span>
              {summary && <span className="w-full text-center text-xs sm:text-sm font-bold break-all text-brand dark:text-blue-300">{money(summary.total).replace('원', '')}</span>}
              {unknown > 0 && <span className="text-[10px] sm:text-xs text-amber-700 dark:text-amber-300">미확인 {unknown}건</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
