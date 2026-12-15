import { koreaDate } from './ledgerMath.js';

export function analyzeProduct({ inventories, purchases, movements }) {
  const stock = inventories.reduce((sum, row) => sum + Number(row.current_quantity), 0);
  const held = inventories.filter(row => Number(row.current_quantity) > 0);
  const unknownCost = held.some(row => row.average_unit_cost == null);
  const averageCost = stock > 0 && !unknownCost
    ? held.reduce((sum, row) => sum + Number(row.current_quantity) * Number(row.average_unit_cost), 0) / stock : null;
  const priced = purchases.map(row => ({
    ...row,
    unitCost: row.line_total == null || Number(row.quantity) <= 0 ? null : Number(row.line_total) / Number(row.quantity),
  })).sort((a, b) => (b.purchase_orders?.purchased_at || '').localeCompare(a.purchase_orders?.purchased_at || '') || Number(b.id) - Number(a.id));
  const cheapest = priced.filter(row => row.unitCost != null).reduce((best, row) => !best || row.unitCost < best.unitCost ? row : best, null);
  const pricedRows = priced.filter(row => row.unitCost != null);
  const pricedQuantity = pricedRows.reduce((sum, row) => sum + Number(row.quantity), 0);
  return {
    averagePurchasePrice: pricedQuantity > 0 ? pricedRows.reduce((sum, row) => sum + Number(row.line_total), 0) / pricedQuantity : null,
    stock, averageCost, unknownCost,
    purchaseCount: new Set(purchases.map(row => row.purchase_order_id)).size,
    usageCount: movements.length,
    latest: priced[0] || null, cheapest,
    ...analysisIntervals(purchases, movements),
    unknownPriceCount: priced.filter(row => row.unitCost == null).length,
    inventories,
  };
}

// The consecutive calendar gaps sum to the span between first and last day.
function averageGap(days) {
  if (days.length < 2) return null;
  days.sort();
  const span = Date.parse(days.at(-1)) - Date.parse(days[0]);
  return span / 86400000 / (days.length - 1);
}

export function analysisIntervals(purchases, movements) {
  const purchaseDays = purchases.map(row => row.purchase_orders?.purchased_at).filter(Boolean).map(koreaDate);
  const usageDays = movements.map(row => row.moved_at).filter(Boolean).map(koreaDate);
  return {
    averagePurchaseDays: averageGap([...new Set(purchaseDays)]),
    averageUsageDays: averageGap(usageDays),
  };
}
