import test from 'node:test';
import assert from 'node:assert/strict';
import { isLowStock, toPurchaseDraft, defaultRatio, suggestedQuantity } from './stockRules.js';

test('부족재고 경계와 제외, 단위 환산 후 기준 보존', () => {
  assert.ok(isLowStock({quantity:1}));
  assert.ok(!isLowStock({quantity:1.01}));
  assert.ok(!isLowStock({quantity:0,lowStockExcluded:true}));
  assert.ok(!isLowStock({quantity:0.5,threshold:0.001}));
});
test('구매 초안은 부족분을 환산하고 v2 품목과 단위 버전을 유지', () => {
  const draft = toPurchaseDraft({itemId:42,unitVersion:2,unit:'kg',quantity:0.4,threshold:2});
  assert.equal(draft.quantity,'1.6');
  assert.equal(draft.itemId,42);
  assert.equal(draft.unitVersion,2);
  assert.equal(draft.baseUnit,'kg');
  assert.equal(toPurchaseDraft({quantity:1,unit:'개'}).quantity,'1');
});
test('무게·부피는 소수 유지, 개수는 올림, 직접 환산 비율 반영', () => {
  const draft = toPurchaseDraft({quantity:0.8,threshold:1,unit:'kg'});
  assert.equal(draft.quantity,'0.2');
  assert.equal(suggestedQuantity(draft.shortage,'g',defaultRatio('kg','g')),'200');
  assert.equal(suggestedQuantity(draft.shortage,'팩','0.15'),'2');
  assert.equal(suggestedQuantity(draft.shortage,'팩','0.5'),'1');
  assert.equal(suggestedQuantity(draft.shortage,'팩',''),'');
  assert.equal(suggestedQuantity(draft.shortage,'L',defaultRatio('ml','L')),'0.0002');
  assert.equal(toPurchaseDraft({quantity:1,threshold:1,unit:'kg'}).quantity,'0');
});
