// Receives already aggregated ledger days; never calculates money independently.
export default function LedgerCalendar({ month, days, selectedDate, onSelect, label, money, today }) {
  const [year, number] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const dayCount = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const summaries = new Map(days.map(day => [day.date, day]));
  const cells = Math.ceil((firstWeekday + dayCount) / 7) * 7;
  return (
    <div className="grid grid-cols-7 gap-0.5 text-center" aria-label={`${month} 월간 캘린더`}>
      {['일', '월', '화', '수', '목', '금', '토'].map(day => <span key={day} aria-hidden="true" className="py-1 text-sm font-bold text-gray-500">{day}</span>)}
      {Array.from({ length: cells }, (_, index) => {
        const number = index - firstWeekday + 1;
        if (number < 1 || number > dayCount) return <div key={index} aria-hidden="true" />;
        const date = `${month}-${String(number).padStart(2, '0')}`;
        const summary = summaries.get(date);
        const unknown = summary?.unknownCount || 0;
        const on = selectedDate === date;
        return (
          <button key={date} type="button" onClick={() => onSelect(date)} aria-pressed={on}
            aria-label={`${date}${date === today ? ' 오늘' : ''} ${label} ${summary ? money(summary.total) : '내역 없음'}${unknown ? `, 금액 미확인 ${unknown}건` : ''}`}
            className={`h-[54px] min-w-0 rounded-xl text-[17px] ${on ? 'bg-brand text-white' : date === today ? 'bg-blue-50 dark:bg-[#252B3D]' : ''}`}>
            <span className="block font-bold">{number}</span>
            <span className={`block min-h-4 mt-0.5 text-xs font-bold truncate ${on ? 'text-[#93C5FD]' : 'text-brand dark:text-blue-300'}`}>{summary ? Number(summary.total).toLocaleString('ko-KR') : unknown ? '?' : ''}</span>
          </button>
        );
      })}
    </div>
  );
}
