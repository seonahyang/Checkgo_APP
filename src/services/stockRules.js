export const minimumOf = item => item.threshold == null ? 1 : Number(item.threshold);
export const isLowStock = item => !item.lowStockExcluded && Number(item.quantity) <= minimumOf(item);
export const toPurchaseDraft = item => ({
  itemId:item.itemId,unitVersion:item.unitVersion,name:item.name,brand:'',category:item.category,
  baseUnit:item.unit,unit:item.unit,conversionRatio:'1',quantity:'',unitPrice:'',lineTotal:'',
});
