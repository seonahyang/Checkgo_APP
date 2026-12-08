import { supabase } from '../supabaseClient';
import { getOwnedPlace } from './placeService.js';
import { koreaDate, moneyMinor, purchaseTimestamp, validateQuantity } from './ledgerMath.js';

const CATEGORY_NAME_MAP = {
  '식료품': '식품',
  '생필품': '생활용품',
  '화장품': '화장품',
};

const DISPLAY_CATEGORY_NAME_MAP = {
  '식품': '식료품',
  '생활용품': '생필품',
  '화장품': '화장품',
};

const RECEIPT_BUCKET = 'receipt-images';

const getCurrentUser = async () => {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!data.user) throw new Error('로그인이 필요합니다.');

  return data.user;
};

const getPlace = ({ selectedPlace, placeId }) => getOwnedPlace(placeId ?? selectedPlace?.id);

const getLatestPurchaseByProductId = async ({ userId, productIds }) => {
  if (productIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from('purchase_order_items')
    .select(`
      id,
      purchase_order_id,
      product_id,
      unit_price,
      line_total,
      purchase_orders (
        purchased_at,
        stores (name)
      )
    `)
    .eq('user_id', userId)
    .in('product_id', productIds);

  if (error) throw error;

  return (data || []).reduce((latestByProductId, item) => {
    const current = latestByProductId.get(item.product_id);
    const currentDate = current?.purchase_orders?.purchased_at || '';
    const nextDate = item.purchase_orders?.purchased_at || '';

    if (!current || nextDate > currentDate) {
      latestByProductId.set(item.product_id, item);
    }

    return latestByProductId;
  }, new Map());
};

const normalizeInventoryItem = ({ inventory, latestPurchase }) => {
  const product = inventory.products || {};
  const category = product.categories?.name || '';
  const unitPrice = Number(latestPurchase?.unit_price || 0);
  const quantity = Number(inventory.current_quantity) || 0;

  return {
    id: inventory.id,
    productId: inventory.product_id,
    placeId: inventory.place_id,
    latestPurchaseOrderId: latestPurchase?.purchase_order_id || null,
    latestPurchaseOrderItemId: latestPurchase?.id || null,
    category: DISPLAY_CATEGORY_NAME_MAP[category] || category,
    name: product.name || '',
    brand: product.brand || '',
    place: inventory.places?.place_type || inventory.place_id,
    date: koreaDate(latestPurchase?.purchase_orders?.purchased_at || inventory.updated_at),
    averageUnitCost: inventory.average_unit_cost == null ? null : Number(inventory.average_unit_cost),
    shop: latestPurchase?.purchase_orders?.stores?.name || '',
    quantity,
    threshold: product.low_stock_threshold,
    latestUnitPrice: unitPrice || null,
    price: unitPrice * quantity,
    unit: product.unit || '개',
    unitPrice: unitPrice ? `${unitPrice.toLocaleString()}원/1${product.unit || '개'}` : '',
  };
};

export const fetchInventory = async (selectedPlaceOrId) => {
  const user = await getCurrentUser();
  const selectedPlace = typeof selectedPlaceOrId === 'object' ? selectedPlaceOrId : null;
  const place = await getPlace({
    userId: user.id,
    selectedPlace,
    placeId: typeof selectedPlaceOrId === 'object' ? null : selectedPlaceOrId,
  });

  if (!place) return [];

  const { data, error } = await supabase
    .from('inventories')
    .select(`
      id,
      place_id,
      product_id,
      current_quantity,
      average_unit_cost,
      updated_at,
      places (id, name, place_type),
      products (
        id,
        name,
        brand,
        unit,
        low_stock_threshold,
        is_food,
        categories (name)
      )
    `)
    .eq('user_id', user.id)
    .eq('place_id', place.id)
    .order('updated_at', { ascending: false });

  if (error) throw error;

  const productIds = [...new Set((data || []).map((item) => item.product_id))];
  const latestPurchaseByProductId = await getLatestPurchaseByProductId({
    userId: user.id,
    productIds,
  });

  return (data || []).map((inventory) => normalizeInventoryItem({
    inventory,
    latestPurchase: latestPurchaseByProductId.get(inventory.product_id),
  }));
};

const getOrCreateStore = async (name) => {
  if (!name) return null;

  const { data: existing, error: readError } = await supabase
    .from('stores')
    .select('id')
    .eq('name', name)
    .maybeSingle();

  if (readError) throw readError;
  if (existing) return existing;

  const { data, error } = await supabase
    .from('stores')
    .insert({ name })
    .select('id')
    .single();

  if (error) throw error;
  return data;
};

const getCategory = async (categoryName) => {
  const dbCategoryName = CATEGORY_NAME_MAP[categoryName] || categoryName;
  const { data, error } = await supabase
    .from('categories')
    .select('id, name')
    .eq('name', dbCategoryName)
    .single();

  if (error) throw error;
  return data;
};

// 내 재고에 같은 이름·카테고리의 품목이 있으면 브랜드·단위가 달라도 그 품목을 재사용한다.
// (같은 장소의 품목 우선) products는 모든 사용자가 공유하므로 남의 품목에는 이름만으로 합치지 않는다.
const findOwnedProduct = async ({ userId, placeId, name, categoryId }) => {
  const { data, error } = await supabase
    .from('inventories')
    .select('place_id, products!inner (id, name, brand, unit)')
    .eq('user_id', userId)
    .eq('products.name', name)
    .eq('products.category_id', categoryId)
    .order('updated_at', { ascending: false });

  if (error) throw error;
  const match = data.find((row) => row.place_id === placeId) || data[0];
  return match?.products || null;
};

const getOrCreateProduct = async (item, { userId, placeId, cache }) => {
  const category = await getCategory(item.category);
  const name = item.name.trim();
  const key = `${category.id}:${name}`;
  // 한 번에 같은 품목을 두 줄 입력한 경우에도 하나로 합친다.
  if (cache.has(key)) return cache.get(key);

  const owned = await findOwnedProduct({ userId, placeId, name, categoryId: category.id });
  if (owned) {
    cache.set(key, owned);
    return owned;
  }

  let query = supabase
    .from('products')
    .select('id, name, brand, unit')
    .eq('name', name)
    .eq('category_id', category.id)
    .eq('unit', item.unit || '개');

  if (item.brand?.trim()) {
    query = query.eq('brand', item.brand.trim());
  } else {
    query = query.is('brand', null);
  }

  const { data: existing, error: readError } = await query.maybeSingle();

  if (readError) throw readError;
  if (existing) {
    cache.set(key, existing);
    return existing;
  }

  const { data, error } = await supabase
    .from('products')
    .insert({
      category_id: category.id,
      name,
      brand: item.brand?.trim() || null,
      unit: item.unit || '개',
      is_food: category.name === '식품',
    })
    .select('id, name, brand, unit')
    .single();

  if (error) throw error;
  cache.set(key, data);
  return data;
};

const getReceiptExtension = (file) => {
  const fileExtension = file.name?.split('.').pop()?.toLowerCase();
  if (fileExtension && /^[a-z0-9]+$/.test(fileExtension)) return fileExtension;

  const mimeExtension = file.type?.split('/')[1]?.toLowerCase();
  return mimeExtension === 'jpeg' ? 'jpg' : mimeExtension || 'jpg';
};

const uploadReceiptImage = async ({ file, userId, purchasedAt }) => {
  if (!file) return null;

  const purchasedYear = purchasedAt?.slice(0, 4) || new Date().getFullYear().toString();
  const extension = getReceiptExtension(file);
  const objectPath = `${userId}/${purchasedYear}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .upload(objectPath, file, {
      cacheControl: '3600',
      contentType: file.type || 'image/jpeg',
      upsert: false,
    });

  if (error) {
    throw new Error(`영수증 이미지 저장 실패: ${error.message}`);
  }

  return objectPath;
};

const removeReceiptImage = async (objectPath) => {
  if (!objectPath) return;

  const { error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .remove([objectPath]);

  if (error) {
    console.error('영수증 이미지 정리 실패:', error);
  }
};

export const createInventoryItems = async ({
  items,
  commonData,
  selectedPlace,
  receiptFile,
}) => {
  const user = await getCurrentUser();
  const place = await getPlace({ userId: user.id, selectedPlace });

  if (!place) {
    throw new Error('선택한 장소를 Supabase places 테이블에서 찾지 못했습니다.');
  }

  if (!items.length) throw new Error('구매 품목을 입력해주세요.');
  purchaseTimestamp(commonData.purchasedAt); // validate before any upload/write
  const normalized = items.map(item => {
    if (!item.name?.trim()) throw new Error('상품 이름을 입력해주세요.');
    const quantity = validateQuantity(item.quantity);
    const minor = moneyMinor(item.lineTotal);
    if (minor === null) throw new Error('각 품목의 실제 결제금액을 입력해주세요.');
    return { item, quantity, minor };
  });
  const totalMinor = normalized.reduce((sum, line) => sum + line.minor, 0);
  if (!Number.isSafeInteger(totalMinor)) throw new Error('결제금액 범위를 초과했습니다.');
  const store = await getOrCreateStore(commonData.shop?.trim());
  const rpcItems = [];
  const cache = new Map();
  for (const { item, quantity, minor } of normalized) {
    const product = await getOrCreateProduct(item, { userId: user.id, placeId: place.id, cache });
    rpcItems.push({ product_id: product.id, quantity, line_total: minor / 100 });
  }
  const receiptImagePath = await uploadReceiptImage({
    file: receiptFile, userId: user.id, purchasedAt: commonData.purchasedAt,
  });
  const { data, error } = await supabase.rpc('checkgo_record_purchase', {
    p_place_id: place.id,
    p_purchased_at: purchaseTimestamp(commonData.purchasedAt),
    p_total_amount: totalMinor / 100,
    p_items: rpcItems,
    p_store_id: store?.id || null,
    p_receipt_image_path: receiptImagePath,
  });
  if (error) {
    // Only a definite PostgreSQL rejection guarantees rollback. A lost response
    // may follow a committed transaction, so do not delete its receipt/retry it.
    if (/^[0-9A-Z]{5}$/.test(error.code || '')) await removeReceiptImage(receiptImagePath);
    throw rpcError(error);
  }
  // Refresh is the caller's responsibility: a read failure is not a failed write.
  return data;
};

const rpcError = (error) => {
  const message = error.message || '';
  if (message.includes('Opening cost')) return new Error('기존 재고의 평균원가가 미확인입니다. 원가를 확인한 뒤 다시 진행해주세요.');
  if (message.includes('Insufficient')) return new Error('현재 재고보다 많은 수량을 사용할 수 없습니다.');
  if (message.includes('Backdated')) return new Error('이 상품의 더 늦은 입출고 내역이 있습니다. 과거 날짜 등록은 원가 재계산이 필요합니다.');
  if (!/^[0-9A-Z]{5}$/.test(error.code || '')) {
    return new Error('저장 결과를 확인하지 못했습니다. 중복 등록을 막기 위해 재시도 전에 가계부와 재고를 확인해주세요.');
  }
  return new Error(message);
};

export const updateInventoryItem = async ({ item, updates, selectedPlace }) => {
  const user = await getCurrentUser();
  const quantity = Number(updates.quantity);

  if (!updates.name?.trim()) {
    throw new Error('상품 이름을 입력해주세요.');
  }

  if (Number.isNaN(quantity) || quantity < 0) {
    throw new Error('수량은 0 이상으로 입력해주세요.');
  }

  if (quantity !== Number(item.quantity)) {
    throw new Error('수량은 구매 등록 또는 사용 처리로 변경해주세요.');
  }

  const { error: productError } = await supabase
    .from('products')
    .update({
      name: updates.name.trim(),
      brand: updates.brand?.trim() || null,
    })
    .eq('id', item.productId);

  if (productError) throw productError;

  if (item.latestPurchaseOrderId) {
    const store = await getOrCreateStore(updates.shop?.trim());

    const { error: orderError } = await supabase
      .from('purchase_orders')
      .update({
        store_id: store?.id || null,
      })
      .eq('id', item.latestPurchaseOrderId)
      .eq('user_id', user.id);

    if (orderError) throw orderError;
  }

  return fetchInventory(selectedPlace);
};

export const deleteInventoryItems = async ({ itemIds, selectedPlace }) => {
  const user = await getCurrentUser();

  const { data: existing, error: readError } = await supabase.from('inventories')
    .select('id, current_quantity').in('id', itemIds).eq('user_id', user.id);
  if (readError) throw readError;
  if (existing.some(row => Number(row.current_quantity) !== 0)) {
    throw new Error('재고가 남은 항목은 삭제할 수 없습니다. 사용 처리로 이력을 먼저 기록해주세요.');
  }

  const { error } = await supabase
    .from('inventories')
    .delete()
    .eq('current_quantity', 0)
    .in('id', itemIds)
    .eq('user_id', user.id);

  if (error) throw error;

  return fetchInventory(selectedPlace);
};

export const consumeInventoryItem = async ({ item, amount = 1 }) => {
  await getCurrentUser();
  const quantity = validateQuantity(amount);
  if (quantity > Number(item.quantity)) throw new Error('현재 재고보다 많은 수량을 사용할 수 없습니다.');
  const { data, error } = await supabase.rpc('checkgo_consume_inventory', {
    p_inventory_id: item.id,
    p_quantity: quantity,
    p_moved_at: new Date().toISOString(),
    p_note: '사용 처리',
  });
  if (error) throw rpcError(error);
  return data;
};
