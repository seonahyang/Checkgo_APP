// All ledger dates use Korea time, independent of the device timezone.
export const koreaDate = (value = new Date()) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('올바른 날짜를 입력해주세요.');
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
};

export const monthBounds = (month) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('올바른 월을 선택해주세요.');
  const [year, number] = month.split('-').map(Number);
  const next = `${number === 12 ? year + 1 : year}-${String(number === 12 ? 1 : number + 1).padStart(2, '0')}`;
  return { start: `${month}-01T00:00:00+09:00`, end: `${next}-01T00:00:00+09:00` };
};

export const purchaseTimestamp = (day, now = new Date()) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) throw new Error('구매 날짜를 입력해주세요.');
  const date = new Date(`${day}T00:00:00+09:00`);
  if (!Number.isFinite(date.getTime()) || koreaDate(date) !== day || day > koreaDate(now)) {
    throw new Error('구매 날짜를 확인해주세요. 미래 날짜는 등록할 수 없습니다.');
  }
  // Today uses posting time so another purchase after an OUT is not backdated.
  return day === koreaDate(now) ? now.toISOString() : date.toISOString();
};

export const validateQuantity = (value) => {
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity >= 100000000 ||
      Math.abs(quantity * 100 - Math.round(quantity * 100)) > 0.000001) {
    throw new Error('수량은 0보다 큰 값으로 소수 둘째 자리까지 입력해주세요.');
  }
  return quantity;
};

// Sum fixed-point amounts in hundredths, preserving zero vs unknown.
export const moneyMinor = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value);
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error('금액은 0 이상, 소수 둘째 자리까지 입력해주세요.');
  const [whole, fraction = ''] = text.split('.');
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) throw new Error('지원하는 금액 범위를 초과했습니다.');
  return minor;
};

export const summarizeLedger = (rows) => {
  let minor = 0;
  let unknownCount = 0;
  for (const row of rows) {
    const value = moneyMinor(row.amount);
    if (value === null) unknownCount += 1;
    else minor += value;
  }
  if (!Number.isSafeInteger(minor)) throw new Error('합계가 지원하는 범위를 초과했습니다.');
  return { total: minor / 100, unknownCount, count: rows.length };
};

export const groupLedgerDays = (rows) => {
  const days = new Map();
  for (const row of rows) {
    if (!days.has(row.date)) days.set(row.date, []);
    days.get(row.date).push(row);
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a))
    .map(([date, entries]) => ({ date, entries, ...summarizeLedger(entries) }));
};
