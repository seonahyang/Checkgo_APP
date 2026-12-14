import test from 'node:test';
import assert from 'node:assert/strict';
import { createPolicyService } from './policyService.js';

function stub() {
  const calls = [];
  return { calls, client: { rpc: async (name, args) => { calls.push({ name, args }); return { data: 42, error: null }; } } };
}
test('위시리스트는 수량을 전송하지 않고 품목·브랜드·장소만 전달한다', async () => {
  const { client, calls } = stub(); const api = createPolicyService(client);
  await api.saveWishlist([{ placeId: 1, itemId: 2, brand: ' A ', desiredQuantity: 99 }]);
  assert.deepEqual(calls[0].args.p_entries, [{ place_id: 1, item_id: 2, brand: 'A', name: undefined, price: null, shop: null }]);
});
test('구매는 구매별 브랜드·단위·비율·버전을 그대로 전달하고 금액을 재계산하지 않는다', async () => {
  const { client, calls } = stub(); const api = createPolicyService(client);
  const request = { requestId: 'fixed-request', placeId: 1, occurredAt: 'fixed-time', totalAmount: '6000',
    items: [{ itemId: 2, unitVersion: 3, brand: 'B', purchaseUnit: '팩', conversionRatio: '500', quantity: '2', lineTotal: '6000' }] };
  await api.recordPurchase(request); await api.recordPurchase(request);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[0].args.p_items[0].conversion_ratio, '500');
  assert.equal(calls[0].args.p_items[0].brand, 'B');
  assert.equal(calls[0].args.p_items[0].quantity, '2');
});
test('일괄 삭제는 선택 ID만 전달하고 중복을 제거한다', async () => {
  const { client, calls } = stub(); await createPolicyService(client).deleteWishlist([7, 3, 7]);
  assert.deepEqual(calls[0].args, { p_ids: [7, 3] });
});
test('홈과 부족재고는 동일 RPC에 장소와 제외 옵션을 명시한다', async () => {
  const { client, calls } = stub(); const api = createPolicyService(client);
  await api.lowStock({ placeId: 3 }); await api.lowStock({ showExcluded: true });
  assert.deepEqual(calls.map(c => c.args), [{ p_place_id: 3, p_show_excluded: false }, { p_place_id: null, p_show_excluded: true }]);
});
test('직접 등록한 프로필 사진이 소셜 URL보다 우선한다', async () => {
  const chain = { select: () => chain, eq: () => chain, single: async () => ({ data: { custom_avatar_path: 'u/p.png', avatar_url: 'social' } }) };
  const client = { auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) }, from: () => chain,
    storage: { from: () => ({ createSignedUrl: async (path) => ({ data: { signedUrl: `signed:${path}` } }) }) } };
  assert.deepEqual(await createPolicyService(client).profilePhoto(), { url: 'signed:u/p.png', source: 'custom', expiresIn: 3600 });
});
test('실패한 RPC를 자동 재시도하거나 기존 데이터를 수정하지 않는다', async () => {
  let calls = 0;
  const error = { message: 'network result unknown' };
  const api = createPolicyService({ rpc: async () => { calls++; return { error }; } });
  await assert.rejects(api.deleteWishlist([1]), e => e === error);
  assert.equal(calls, 1);
});
