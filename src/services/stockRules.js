export const minimumOf = item => item.threshold == null ? 1 : Number(item.threshold);
export const isLowStock = item => !item.lowStockExcluded && Number(item.quantity) <= minimumOf(item);

const countUnits = new Set(['개', '팩', '봉', '롤']);
const scale = 10n ** 12n;

// RPC quantities and conversion ratios have at most 12 fractional digits.
function scaled(value) {
  const raw = String(value);
  const fixed = /e/i.test(raw) ? Number(value).toFixed(12) : raw;
  const [whole, fraction = ''] = fixed.split('.');
  return BigInt(whole + fraction.padEnd(12, '0').slice(0,12));
}

export function defaultRatio(base, purchase) {
  if (base === purchase) return '1';
  return ({'kg:g':'0.001', 'g:kg':'1000', 'l:ml':'0.001', 'ml:l':'1000'})[
    base.toLowerCase() + ':' + purchase.toLowerCase()
  ] ?? '';
}

export function suggestedQuantity(shortage, unit, ratio) {
  if (!/^\d+(\.\d{1,12})?$/.test(ratio) || !(Number(ratio) > 0)) return '';
  const divisor = scaled(ratio);
  if (!divisor) return '';
  const amount = BigInt(shortage);
  if (countUnits.has(unit)) {
    const count = (amount + divisor - 1n) / divisor;
    return String(count > 0n ? count : 1n);
  }
  const rounded = (amount * scale + divisor / 2n) / divisor;
  const digits = String(rounded).padStart(13, '0');
  return (digits.slice(0, -12) + '.' + digits.slice(-12)).replace(/\.?0+$/, '') || '0';
}

export function toPurchaseDraft(item) {
  const difference = scaled(minimumOf(item)) - scaled(item.quantity);
  const shortage = String(difference > 0n ? difference : 0n);
  return {
    itemId: item.itemId, unitVersion: item.unitVersion, name: item.name,
    brand: '', category: item.category, baseUnit: item.unit, unit: item.unit,
    conversionRatio: '1', shortage, quantity: suggestedQuantity(shortage, item.unit, '1'),
    unitPrice: '', lineTotal: '',
  };
}

export function stockForRegistration(row, inventory) {
  const stock = inventory.find(item => item.id === row.inventory_id);
  return {
    ...stock, id:row.inventory_id, itemId:row.item_id, name:row.name,
    placeId:row.place_id, unit:row.base_unit, quantity:row.current_quantity,
    threshold:row.threshold,
  };
}
