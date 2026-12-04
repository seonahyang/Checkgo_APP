import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeProduct } from './productAnalysisMath.js';
const purchase = (id, quantity, line_total, date) => ({ id, purchase_order_id: id, quantity, line_total, purchase_orders: { purchased_at: date } });
test('개당 단가·주문 횟수·전체 장소 가중원가·한국 날짜 간격', () => {
  const result = analyzeProduct({
    inventories: [{ current_quantity: 7, average_unit_cost: 2000 }, { current_quantity: 5, average_unit_cost: 3000 }],
    purchases: [purchase(1, 10, 20000, '2026-10-31T00:00:00Z'), purchase(2, 5, 15000, '2026-11-02T00:00:00Z')],
    movements: ['2026-11-06', '2026-11-01', '2026-11-03'].map(day => ({ moved_at: `${day}T00:00:00+09:00` })),
  });
  assert.equal(result.stock, 12);
  assert.equal(result.averageCost, 29000 / 12);
  assert.equal(result.cheapest.id, 1);
  assert.equal(result.latest.unitCost, 3000);
  assert.equal(result.purchaseCount, 2);
  assert.equal(result.usageCount, 3);
  assert.equal(result.averageUsageDays, 2.5);
});
test('미확인 원가와 0원, 같은 날 OUT, 주문 중복을 구분한다', () => {
  const result = analyzeProduct({ inventories: [{current_quantity: 1, average_unit_cost: null}], purchases: [purchase(1, 1, null, '2026-11-01'), purchase(1, 1, 0, '2026-11-01')], movements: [{moved_at:'2026-11-01T15:00:00Z'}, {moved_at:'2026-11-02T02:00:00Z'}] });
  assert.equal(result.averageCost, null);
  assert.equal(result.cheapest.unitCost, 0);
  assert.equal(result.purchaseCount, 1);
  assert.equal(result.averageUsageDays, 0);
  assert.equal(analyzeProduct({inventories:[],purchases:[],movements:[]}).averageUsageDays, null);
});
