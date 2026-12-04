import test from 'node:test';
import assert from 'node:assert/strict';
import { koreaDate, monthBounds, purchaseTimestamp, summarizeLedger, groupLedgerDays, validateQuantity, moneyMinor } from './ledgerMath.js';

test('한국 자정과 월 경계를 UTC와 구분한다', () => {
  assert.equal(koreaDate('2026-10-31T15:00:00Z'), '2026-11-01');
  assert.deepEqual(monthBounds('2026-12'), {
    start: '2026-12-01T00:00:00+09:00', end: '2027-01-01T00:00:00+09:00',
  });
  assert.throws(() => monthBounds('2026-13'));
});

test('오늘 구매는 자정으로 소급하지 않고 현재 시각을 사용한다', () => {
  const now = new Date('2026-11-05T10:00:00Z');
  assert.equal(purchaseTimestamp('2026-11-05', now), now.toISOString());
  assert.equal(purchaseTimestamp('2026-11-04', now), '2026-11-03T15:00:00.000Z');
  assert.throws(() => purchaseTimestamp('2026-11-06', now));
  assert.throws(() => purchaseTimestamp('2026-02-30', now));
});

test('식품·비식품 소비를 함께 집계하고 구매액은 별도 집계한다', () => {
  const consumption = [{ amount: '2000.00', category: '식품' }, { amount: '12000.00', category: '생활용품' }];
  const orders = [{ amount: '20000.00', items: [{ amount: 10000 }, { amount: 10000 }] }];
  assert.equal(summarizeLedger(consumption).total, 14000);
  assert.equal(summarizeLedger(orders).total, 20000);
});

test('원가 미확인과 무료 소비를 구분하며 소수 금액을 정확히 합산한다', () => {
  assert.deepEqual(summarizeLedger([{ amount: null }, { amount: 0 }, { amount: '0.10' }, { amount: '0.20' }]), {
    total: 0.3, unknownCount: 1, count: 4,
  });
  assert.throws(() => moneyMinor('NaN'));
  assert.throws(() => moneyMinor('-1'));
});

test('날짜별 집계는 주문마다 한 번, 날짜 내림차순으로 계산한다', () => {
  const days = groupLedgerDays([
    { date: '2026-11-01', amount: 20000, items: [{}, {}] },
    { date: '2026-11-02', amount: 2000 },
    { date: '2026-11-01', amount: 1000 },
  ]);
  assert.deepEqual(days.map(day => [day.date, day.total]), [['2026-11-02', 2000], ['2026-11-01', 21000]]);
});

test('0·음수·비정상·과도한 정밀도 수량은 1로 대체하지 않고 거절한다', () => {
  for (const value of ['', 0, -1, 'abc', Infinity, 0.001]) assert.throws(() => validateQuantity(value));
  assert.equal(validateQuantity('0.5'), 0.5);
});
