import { koreaDate } from './ledgerMath.js';

export function purchaseHistory({ rows, unit }, brand = '') {
  // normalized_quantity follows the current base unit even after a unit change.
  const volume = { ml: 1, l: 1000 }[unit?.toLowerCase()];
  const basis = volume ? '100mL' : unit;
  const history = rows.map(row => {
    const order = row.purchase_orders;
    const quantity = Number(row.normalized_quantity);
    const price = Number(row.line_total) * (volume ? 100 : 1) / (quantity * (volume || 1));
    return {
      ...row, brand: row.brand?.trim() || '미입력',
      time: Date.parse(order.purchased_at), date: koreaDate(order.purchased_at),
      store: order.stores?.name?.trim() || '미입력',
      price: basis && quantity > 0 && row.line_total != null && Number.isFinite(price) && price >= 0 ? price : null,
    };
  }).sort((a, b) => b.time - a.time || Number(b.id) - Number(a.id));
  const filtered = history.filter(row => !brand || row.brand === brand);
  const best = brand ? filtered.reduce((min, row) =>
    row.price != null && (!min || row.price < min.price) ? row : min, null) : null;
  return { brands: [...new Set(history.map(row => row.brand))], filtered, best, basis };
}
