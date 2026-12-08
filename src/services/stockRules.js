// 부족 기준: 품목의 최소 수량(없거나 1 미만이면 1) 이하
export const minimumOf = item => Math.max(Number(item.threshold) || 0, 1);
export const isLowStock = item => Number(item.quantity) <= minimumOf(item);
// 부족 품목을 등록 화면에 옮길 때 쓰는 기본값
export const toPurchaseDraft = item => {
  const quantity = Math.max(minimumOf(item) - Number(item.quantity), 1);
  const unitPrice = Number(item.latestUnitPrice) || 0;
  return {
    name: item.name, brand: item.brand || '', category: item.category, unit: item.unit || '개',
    quantity: String(quantity), unitPrice: unitPrice ? String(unitPrice) : '',
    lineTotal: unitPrice ? String(Math.round(quantity * unitPrice * 100) / 100) : '',
  };
};
