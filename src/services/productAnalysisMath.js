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
  const dates = movements.map(row => Date.parse(`${koreaDate(row.moved_at)}T00:00:00Z`)).sort((a, b) => a - b);
  let interval = 0;
  for (let i = 1; i < dates.length; i++) interval += (dates[i] - dates[i - 1]) / 86400000;
  const pricedRows = priced.filter(row => row.unitCost != null);
  const pricedQuantity = pricedRows.reduce((sum, row) => sum + Number(row.quantity), 0);
  return {
    averagePurchasePrice: pricedQuantity > 0 ? pricedRows.reduce((sum, row) => sum + Number(row.line_total), 0) / pricedQuantity : null,
    stock, averageCost, unknownCost,
    purchaseCount: new Set(purchases.map(row => row.purchase_order_id)).size,
    usageCount: movements.length,
    latest: priced[0] || null, cheapest,
    averageUsageDays: dates.length < 2 ? null : interval / (dates.length - 1),
    unknownPriceCount: priced.filter(row => row.unitCost == null).length,
    inventories,
  };
}
