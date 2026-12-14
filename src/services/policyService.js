// V2 adapter used by the integrated screens. Requires the documented migrations.
// Inject the existing Supabase client: createPolicyService(supabase).
// All financial arithmetic and unit conversion are authoritative in PostgreSQL.
export function createPolicyService(client) {
  const rpc = async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    if (error) throw error;
    return data;
  };
  const currentUser = async () => {
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('로그인이 필요합니다.');
    return data.user;
  };
  const pages = async (makeQuery) => {
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await makeQuery().range(offset, offset + 499);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 500) return rows;
    }
  };
  return {
    // Preserve requestId AND occurredAt across uncertain network retries.
    recordPurchase: ({ requestId, placeId, occurredAt, totalAmount, items, storeId = null, note = null, receiptPath = null }) =>
      rpc('checkgo_record_purchase_v2', {
        p_request_id: requestId, p_place_id: placeId, p_purchased_at: occurredAt,
        p_total_amount: totalAmount, p_items: items.map(item => ({
          item_id: item.itemId, unit_version: item.unitVersion,
          brand: item.brand?.trim() || null, purchase_unit: item.purchaseUnit,
          conversion_ratio: item.conversionRatio, quantity: item.quantity, line_total: item.lineTotal,
        })), p_store_id: storeId, p_note: note, p_receipt_image_path: receiptPath,
      }),
    consume: ({ requestId, inventoryId, quantity, unitVersion, occurredAt, note = null }) =>
      rpc('checkgo_consume_inventory_v2', { p_request_id: requestId, p_inventory_id: inventoryId,
        p_quantity: quantity, p_unit_version: unitVersion, p_moved_at: occurredAt, p_note: note }),
    async fetchInventory(placeId) {
      const user = await currentUser();
      if (placeId == null) throw new Error('장소를 선택해주세요.');
      return pages(() => client.from('inventories')
        .select('id,place_id,product_id,item_id,current_quantity,average_unit_cost,low_stock_excluded,updated_at,user_items!inventory_owned_item_fk(id,name,category_id,base_unit,unit_version,low_stock_threshold)')
        .eq('user_id', user.id).eq('place_id', placeId).is('retired_at', null).order('id'));
    },
    resolveItem: ({ name, categoryId, baseUnit, separate = false }) => rpc('checkgo_resolve_item', {
      p_name: name, p_category_id: categoryId, p_base_unit: baseUnit, p_separate: separate,
    }),
    async suggestItems({ name = '', categoryId = null }) {
      const user = await currentUser();
      const escaped = name.trim().replace(/[\\%_]/g, '\\$&');
      let query = client.from('user_items').select('id,product_id,name,category_id,base_unit,unit_version,low_stock_threshold')
        .eq('user_id', user.id).is('merged_into_id', null).ilike('name', `%${escaped}%`).order('name').order('id').limit(20);
      if (categoryId != null) query = query.eq('category_id', categoryId);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    async fetchWishlist() {
      const user = await currentUser();
      return pages(() => client.from('wishlist_items')
        .select('id,place_id,item_id,brand,brand_source,name,price,shop,created_at,places!wishlist_owned_place_fk(name,hidden_at),user_items!wishlist_owned_item_fk(name,base_unit)')
        .eq('user_id', user.id).eq('status', 'active').is('duplicate_of', null).order('id'));
    },
    saveWishlist: entries => rpc('checkgo_save_wishlist', { p_entries: entries.map(entry => ({
      place_id: entry.placeId, item_id: entry.itemId, brand: entry.brand?.trim() || null,
      name: entry.name, price: entry.price ?? null, shop: entry.shop ?? null,
    })) }),
    editWishlist: ({ id, brand, name, price = null, shop = null }) => rpc('checkgo_edit_wishlist', {
      p_id: id, p_brand: brand?.trim() || null, p_name: name, p_price: price, p_shop: shop,
    }),
    deleteWishlist: ids => rpc('checkgo_delete_wishlist', { p_ids: [...new Set(ids)] }),
    lowStock: ({ placeId = null, showExcluded = false } = {}) => rpc('checkgo_low_stock', {
      p_place_id: placeId, p_show_excluded: showExcluded,
    }),
    setLowStockExcluded: (ids, excluded) => rpc('checkgo_set_low_stock_excluded', {
      p_inventory_ids: [...new Set(ids)], p_excluded: excluded,
    }),
    async fetchPlaces({ includeHidden = false } = {}) {
      const user = await currentUser();
      return pages(() => {
        let query = client.from('places').select('id,user_id,name,place_type,icon_key,color,hidden_at')
          .eq('user_id', user.id).order('id');
        if (!includeHidden) query = query.is('hidden_at', null);
        return query;
      });
    },
    updatePlace: ({ id, name, iconKey, color, hidden }) => rpc('checkgo_update_place', {
      p_id: id, p_name: name, p_icon_key: iconKey, p_color: color, p_hidden: hidden,
    }),
    deletePlace: ({ id, confirmedName }) => rpc('checkgo_delete_place', { p_id: id, p_expected_name: confirmedName }),
    changeBaseUnit: ({ requestId, itemId, expectedVersion, newUnit, ratio }) => rpc('checkgo_change_base_unit', {
      p_request_id: requestId, p_item_id: itemId, p_expected_version: expectedVersion, p_new_unit: newUnit, p_ratio: ratio,
    }),
    productAnalysis: itemId => rpc('checkgo_product_analysis', { p_item_id: itemId }),
    previewMerge: ({ sourceId, targetId, ratio }) => rpc('checkgo_preview_item_merge', {
      p_source_id: sourceId, p_target_id: targetId, p_ratio: ratio,
    }),
    mergeItems: ({ requestId, sourceId, targetId, ratio, fingerprint }) => rpc('checkgo_merge_items', {
      p_request_id: requestId, p_source_id: sourceId, p_target_id: targetId, p_ratio: ratio, p_expected_fingerprint: fingerprint,
    }),
    async profilePhoto() {
      const user = await currentUser();
      const { data: profile, error } = await client.from('profiles').select('custom_avatar_path,avatar_url').eq('id', user.id).single();
      if (error) throw error;
      if (profile.custom_avatar_path) {
        const { data, error: signedError } = await client.storage.from('profile-images').createSignedUrl(profile.custom_avatar_path, 3600);
        if (signedError) throw signedError; // Do not silently display social image over a custom photo.
        return { url: data.signedUrl, source: 'custom', expiresIn: 3600 };
      }
      return { url: profile.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || null, source: 'social' };
    },
    async uploadProfilePhoto(file) {
      const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
      if (!file || !extensions[file.type] || file.size <= 0 || file.size > 5 * 1024 * 1024) {
        throw new Error('5MB 이하의 JPG, PNG, WebP 이미지를 선택해주세요.');
      }
      const user = await currentUser();
      const path = `${user.id}/${crypto.randomUUID()}.${extensions[file.type]}`;
      const { error } = await client.storage.from('profile-images').upload(path, file, { upsert: false, contentType: file.type });
      if (error) throw error;
      // Do not delete uploaded bytes on an ambiguous RPC failure (commit may have succeeded).
      await rpc('checkgo_set_profile_photo', { p_path: path });
      return path;
    },
    useSocialProfilePhoto: () => rpc('checkgo_set_profile_photo', { p_path: null }),
  };
}
