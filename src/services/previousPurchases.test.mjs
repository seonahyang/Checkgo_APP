import test from 'node:test';
import assert from 'node:assert/strict';
import { purchaseHistory } from './previousPurchases.js';

test('브랜드별 환산 최저가와 구매처, 최신순, 미확인 가격', () => {
  const rows = [1000, 900, 0, 1000].map((quantity, id) => ({
    id, normalized_quantity: quantity, line_total: [2750, 2600, 100, 1500][id],
    brand: id === 3 ? 'B' : 'A',
    purchase_orders: { purchased_at: '2026-10-0' + (id+1) + 'T01:00:00Z', stores: id ? null : {name:'동네 마트'} },
  }));
  const result = purchaseHistory({ rows, unit:'mL' }, 'A');
  assert.deepEqual(result.filtered.map(row => row.id), [2,1,0]);
  assert.equal(result.best.price, 275);
  assert.equal(result.best.date, '2026-10-01');
  assert.equal(result.best.store, '동네 마트');
  assert.equal(result.filtered[0].store, '미입력');
  assert.equal(purchaseHistory({ rows, unit:'개' }, 'B').best.price, 1.5);
  assert.equal(purchaseHistory({ rows, unit:'mL' }).best, null);
  assert.equal(purchaseHistory({ rows:[{...rows[0], normalized_quantity:1}], unit:'L' }, 'A').best.price, 275);
});
