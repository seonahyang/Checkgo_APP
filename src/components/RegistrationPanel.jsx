import React, { useState, useRef, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { X, Camera, Plus } from 'lucide-react';
import { showToast } from './toast.js';
import { uploadReceipt } from '../receipt/receipt';
import { createInventoryItems, ownedItems, pendingPurchase } from '../services/inventoryService';
import { displayCategory } from '../services/policyClient.js';
import { multiplyDecimals, sumMoney } from '../services/decimalMath.js';
import { defaultRatio, suggestedQuantity } from '../services/stockRules.js';
import { koreaDate } from '../services/ledgerMath.js';
import {
  addNewProductWishlistItem,
  fetchWishlistPlaces,
} from '../services/wishlistService';

// 발표 후 false로 바꾸면 웹과 Android에서 기존 영수증 영역을 다시 표시합니다.
const HIDE_RECEIPT_FOR_PRESENTATION = true;
const showReceiptEntry = !HIDE_RECEIPT_FOR_PRESENTATION || Capacitor.getPlatform() === 'ios';

export default function RegistrationPanel({ 
  isOpen, 
  onClose, 
  selectedPlace, 
  currentCategory, 
  mode = 'inventory',
  onInventoryCreated,
  onWishlistCreated,
  drafts,
  onDraftsUsed,
  inventory = [],
}) {
  const isWishlistMode = mode === 'wishlist';
  const [ownOptions,setOwnOptions]=useState([]);
  const [formError,setFormError]=useState('');
  useEffect(()=>{
    if(!isOpen)return;
    let active=true;
    Promise.all([ownedItems(),pendingPurchase()]).then(([rows,pending])=>{
      if(!active)return;
      const options=rows.map(it=>({id:it.id,itemId:it.id,name:it.name,unit:it.base_unit,baseUnit:it.base_unit,unitVersion:it.unit_version,category:displayCategory(it.categories?.name)}));
      setOwnOptions(options);
      if(!pending) setItems(prev=>prev.map(line=>{
        if(line.itemId||line.separate)return line;
        const matches=options.filter(it=>it.name===line.name.trim()&&it.category===line.category);
        if(matches.length!==1)return line;
        const own=matches[0],unit=line.unitTouched?line.unit:own.unit;
        return {...line,itemId:own.itemId,unitVersion:own.unitVersion,baseUnit:own.unit,unit,conversionRatio:unit===own.unit?'1':''};
      }));
      if(pending && !isWishlistMode){setItems(pending.items.map((it,i)=>({...it,id:`pending-${i}`})));setCommonData(pending.commonData);setFormError('결과를 확인하지 못한 구매 요청을 복원했습니다. 원래 장소에서 다시 저장해 결과를 확인해주세요.');}
    }).catch(e=>{if(active)setFormError(e.message);});
    return()=>{active=false;};
  },[isOpen,isWishlistMode]);
  const [focusedRow, setFocusedRow] = useState(null);
  const receiptInputRef = useRef(null);
  const submittingRef = useRef(false);
  const videoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  
  const [isScanning, setIsScanning] = useState(false); 
  const [isSubmitting, setIsSubmitting] = useState(false); 
  const [receiptFile, setReceiptFile] = useState(null);
  const [autoRegister, setAutoRegister] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const [wishlistPlaces, setWishlistPlaces] = useState([]);
  const [wishlistForm, setWishlistForm] = useState({
    placeId: '',
    name: '',
    brand: '',
    category: '식료품',
    unit: '개',
    price: '', shop: '',
  });
  
  const [commonData, setCommonData] = useState({
    shop: '',
    purchasedAt: koreaDate(),
  });

  const [items, setItems] = useState([
    {
      id: Date.now(),
      name: '',
      brand: '',
      category: '식료품',
      quantity: '',
      unit: '개',
      unitPrice: '',
      lineTotal: ''
    }
  ]);

  useEffect(() => {
    if (!isOpen || !['식료품', '생필품', '화장품'].includes(currentCategory)) return;
    if (isWishlistMode) return;

    setItems(prevItems => prevItems.map(item => ({
      ...item,
      category: currentCategory,
    })));
  }, [currentCategory, isOpen, isWishlistMode]);

  // 홈·재고 부족에서 고른 품목을 입력칸에 채운다.
  useEffect(() => {
    if (!isOpen || isWishlistMode || !drafts?.length) return;
    setItems(drafts.map((draft, index) => ({ ...draft, id: Date.now() + index })));
    setReceiptFile(null);
    onDraftsUsed?.();
  }, [isOpen, isWishlistMode, drafts, onDraftsUsed]);

  const norm = value => String(value || '').replace(/\s/g, '');
  const pickSuggestion = (index, own) => {
    setItems(prev => prev.map((item, i) => i === index
      ? { ...item, shortage:undefined,itemId:own.itemId,unitVersion:own.unitVersion,baseUnit:own.unit,conversionRatio:'1',separate:false,name:own.name,unit:own.unit,category:own.category }
      : item));
    setFocusedRow(null);
  };

  useEffect(() => {
    if (!isOpen || !isWishlistMode) return;

    const loadWishlistOptions = async () => {
      try {
        const places = await fetchWishlistPlaces();

        const matchedSelectedPlace = places.find(place => (
          String(place.id) === String(selectedPlace?.id)
        ));

        setWishlistPlaces(places);
        setWishlistForm(prev => ({
          ...prev,
          placeId: prev.placeId || matchedSelectedPlace?.id?.toString() || places[0]?.id?.toString() || '',
        }));
      } catch (error) {
        console.error('위시리스트 옵션 불러오기 실패:', error);
        alert(`위시리스트 등록 정보를 불러오지 못했습니다.\n${error.message || ''}`);
      }
    };

    loadWishlistOptions();
  }, [isOpen, isWishlistMode, selectedPlace]);

  useEffect(() => {
    if (!isCameraOpen) return undefined;

    let isActive = true;

    const startCamera = async () => {
      try {
        setCameraError('');

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('이 브라우저에서는 카메라 촬영을 지원하지 않습니다.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
          },
          audio: false,
        });

        if (!isActive) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (error) {
        console.error('카메라 실행 실패:', error);
        setCameraError(
          error.name === 'NotAllowedError'
            ? '카메라 권한을 허용해주세요.'
            : error.message || '카메라를 실행하지 못했습니다.',
        );
      }
    };

    startCamera();

    return () => {
      isActive = false;
      cameraStreamRef.current?.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    };
  }, [isCameraOpen]);

  useEffect(() => {
    if (!isOpen) setIsCameraOpen(false);
  }, [isOpen]);

  const handleOcrClick = () => receiptInputRef.current.click();
  const handleCameraClick = () => setIsCameraOpen(true);

  const processReceiptFile = async (file) => {
    if (!file || submittingRef.current) return;
    submittingRef.current = true;

    setIsScanning(true);
    setReceiptFile(null);
    let analysisCompleted = false;

    try {
      const result = await uploadReceipt(file);
      analysisCompleted = true;
      setReceiptFile(file);

      const nextCommonData = {
        shop: result.shop || '', 
        purchasedAt: result.purchasedAt || koreaDate()
      };
      setCommonData(nextCommonData);

      if (result.items && result.items.length > 0) {
        const formattedItems = result.items.map((item, index) => ({
          id: Date.now() + index,
          name: item.name || '',
          brand: item.brand || '',
          category: item.category || '식료품',
          quantity: item.quantity?.toString() || '1',
          unit: item.unit || '개',
          unitPrice: item.price?.toString() || '',
          lineTotal: (item.lineTotal ?? (Math.round((item.quantity ?? 1) * (item.price ?? 0) * 100) / 100)).toString()
        }));
        setItems(formattedItems);

        if (autoRegister) {
          setIsSubmitting(true);
          await createInventoryItems({
            items: formattedItems,
            commonData: nextCommonData,
            selectedPlace,
            receiptFile: file,
          });
          try {await onInventoryCreated?.(selectedPlace);} catch {showToast('저장은 완료됐습니다. 목록을 새로고침해주세요.');}
          showToast(`${formattedItems.length}개 상품이 등록됐어요`);
          resetForm();
          onClose();
          return;
        }
      } else {
        alert(
          '영수증 글자는 분석했지만 상품 목록을 찾지 못해 자동 등록하지 않았습니다. 아래에서 품목을 직접 입력해주세요.',
        );
        return;
      }

      alert('영수증 분석 완료! 품목과 금액을 확인·수정한 뒤 저장해주세요.');
    } catch (error) {
      console.error(analysisCompleted ? '자동 등록 실패:' : '영수증 분석 실패:', error);
      alert(
        error.message ||
          (analysisCompleted
            ? '영수증은 분석했지만 자동 등록 중 오류가 발생했습니다.'
            : '영수증 분석 중 오류가 발생했습니다.'),
      );
    } finally {
      submittingRef.current = false;
      setIsScanning(false);
      setIsSubmitting(false);
    }
  };

  const handleReceiptUpload = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    await processReceiptFile(file);
  };

  const handleCameraCapture = async () => {
    const video = videoRef.current;
    if (!video?.videoWidth || !video?.videoHeight) {
      setCameraError('카메라 화면이 준비되지 않았습니다. 잠시 후 다시 시도해주세요.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) {
      setCameraError('촬영 이미지를 만들지 못했습니다.');
      return;
    }

    const file = new File([blob], `receipt-${Date.now()}.jpg`, {
      type: 'image/jpeg',
    });
    setIsCameraOpen(false);
    await processReceiptFile(file);
  };

  const handleCommonChange = (field, value) => {
    setCommonData(prev => ({ ...prev, [field]: value }));
  };

  const handleItemChange = (index, field, value) => {
    setItems(prevItems => {
      const newItems = [...prevItems]; 
      const currentItem = { ...newItems[index], [field]: value };
      if(field==='lineTotal')currentItem.payTyped=true;
      if(field==='name'||field==='category') {
        const matches=ownOptions.filter(it=>it.name===currentItem.name.trim()&&it.category===currentItem.category);
        currentItem.itemId=null;currentItem.unitVersion=null;currentItem.baseUnit=null;
        if(matches.length===1 && !currentItem.separate) Object.assign(currentItem,{itemId:matches[0].itemId,unitVersion:matches[0].unitVersion,baseUnit:matches[0].unit,unit:matches[0].unit,conversionRatio:'1'});
      }
      if(field==='separate') {currentItem.itemId=null;currentItem.unitVersion=null;currentItem.baseUnit=null;}
      if (['name','category','separate'].includes(field)) delete currentItem.shortage;
      if (field === 'quantity') currentItem.quantityEdited = true;
      if (field === 'unit') {
        currentItem.unitTouched = true;
        currentItem.conversionRatio = currentItem.baseUnit
          ? defaultRatio(currentItem.baseUnit, value) : '';
        currentItem.quantityEdited = false;
      }
      if (currentItem.shortage != null && !currentItem.quantityEdited &&
          (field === 'unit' || field === 'conversionRatio')) {
        currentItem.quantity = suggestedQuantity(currentItem.shortage, currentItem.unit, currentItem.conversionRatio);
        if (!currentItem.payTyped) {
          currentItem.lineTotal = '';
          if (currentItem.quantity && currentItem.unitPrice) {
            try {
              currentItem.lineTotal = multiplyDecimals(currentItem.quantity, currentItem.unitPrice, 2);
            } catch { /* Keep partial input editable. */ }
          }
        }
      }
      if(field==='unitPrice'||(field==='quantity'&&!currentItem.payTyped)) {
        try{currentItem.lineTotal=multiplyDecimals(currentItem.quantity,currentItem.unitPrice,2);}catch{/* Incomplete input remains editable. */}
      }
      newItems[index] = currentItem;
      
      return newItems;
    });
  };

  const addItem = () => {
    setItems(prev => [
      ...prev, 
      { id: Date.now(), name: '', brand: '', category: '식료품', quantity: '', unit: '개', unitPrice: '', lineTotal: '' }
    ]);
  };

  const removeItem = (indexToRemove) => {
    setItems(prev => prev.filter((_, index) => index !== indexToRemove));
  };

  const resetForm = () => {
    setCommonData({
      shop: '',
      purchasedAt: koreaDate(),
    });
    setItems([
      { id: Date.now(), name: '', brand: '', category: '식료품', quantity: '', unit: '개', unitPrice: '', lineTotal: '' }
    ]);
    setReceiptFile(null);
  };

  // OCR/직접 입력은 같은 구매 RPC 저장 경로를 사용합니다.
  const handleRegisterAll = async () => {
    if (submittingRef.current) return;
    const hasEmptyName = items.some(item => !item.name.trim());

    if (hasEmptyName) {
      alert('상품 이름을 입력해주세요.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await createInventoryItems({ items, commonData, selectedPlace, receiptFile });
      try {await onInventoryCreated?.(selectedPlace);} catch {showToast('저장은 완료됐습니다. 목록을 새로고침해주세요.');}
      showToast('상품이 등록됐어요');
      resetForm();
      onClose();
    } catch (error) {
      console.error('물품 등록 실패:', error);
      alert(`물품 등록 중 오류가 발생했습니다.\n${error.message || ''}`);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleWishlistFormChange = (field, value) => {
    setWishlistForm(prev => ({ ...prev, [field]: value, ...(['name','category'].includes(field)?{itemId:null,unitVersion:null}:{}) }));
  };

  const handleRegisterWishlist = async () => {
    if (submittingRef.current) return;
    if (!wishlistForm.placeId) {
      alert('장소를 선택해주세요.');
      return;
    }

    if (!wishlistForm.name.trim()) {
      alert('새 상품 이름을 입력해주세요.');
      return;
    }

    setIsSubmitting(true);
    submittingRef.current=true;

    try {
      await addNewProductWishlistItem(wishlistForm);
      await onWishlistCreated?.();
      showToast('위시에 담겼습니다');
      setWishlistForm(prev => ({
        ...prev,
        name: '',
        brand: '',
        price: '', shop: '',
      }));
      onClose();
    } catch (error) {
      console.error('위시리스트 추가 실패:', error);
      alert(`위시리스트 추가 중 오류가 발생했습니다.\n${error.message || ''}`);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  let grandTotal='0';try{grandTotal=sumMoney(items.map(item=>item.lineTotal||'0'));}catch{/* Show editable invalid input; save performs strict validation. */}

  return (
    <div inert={!isOpen || undefined} aria-hidden={!isOpen} role="dialog" aria-label={isWishlistMode?'위시리스트 등록':'구매 등록'} className={`safe-overlay fixed inset-y-0 right-0 w-full md:w-[500px] bg-white dark:bg-[#181818] shadow-[0_0_50px_rgba(0,0,0,0.1)] dark:shadow-none z-50 transform transition-transform duration-500 ease-in-out border-l border-gray-100 dark:border-[#2F2F2F] flex flex-col ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>

      <div className="flex items-center justify-between px-5 py-[18px] bg-brand text-white flex-shrink-0">
        <div>
          <h2 className="text-xl font-extrabold">
            {isWishlistMode ? '위시리스트 상품 등록' : '상품 등록'}
          </h2>
        </div>
        <button data-native-back={isOpen ? "40" : undefined} aria-label="등록 닫기" onClick={onClose} className="w-11 h-11 flex items-center justify-center">
          <X size={22} />
        </button>
      </div>
      
      {/* 프로필 표시 영역 싹 지움! 아주 깔끔해졌습니다! */}

      <div className="p-5 overflow-y-auto flex-1 min-h-0 space-y-3.5 custom-scrollbar">
        {isWishlistMode ? (
          <WishlistRegisterForm
            suggestions={ownOptions}
            onPick={own=>setWishlistForm(prev=>({...prev,itemId:own.itemId,unitVersion:own.unitVersion,name:own.name,category:own.category,unit:own.unit}))}
            places={wishlistPlaces}
            form={wishlistForm}
            isSubmitting={isSubmitting}
            onChange={handleWishlistFormChange}
            onCancel={onClose}
            onSubmit={handleRegisterWishlist}
          />
        ) : (
          <>
        {showReceiptEntry && (
          <>
            <input type="file" accept="image/*" className="hidden" ref={receiptInputRef} onChange={handleReceiptUpload} />

            <div className="rounded-[20px] border border-[#E3E8F4] dark:border-gray-800 p-5 text-center">
              <Camera size={32} className="mx-auto text-brand dark:text-blue-300" />
              <p className="font-extrabold mt-2 mb-3.5">{isScanning ? 'AI가 영수증을 분석 중입니다...' : '영수증으로 한 번에 등록'}</p>
              <div className="flex gap-2.5">
                <button type="button" onClick={handleCameraClick} disabled title="OCR은 이번 작업 범위에서 제외됩니다" className="flex-1 h-12 rounded-[14px] bg-brand text-white font-bold disabled:opacity-60">바로 촬영</button>
                <button type="button" onClick={handleOcrClick} disabled title="OCR은 이번 작업 범위에서 제외됩니다" className="flex-1 h-12 rounded-[14px] bg-blue-50 dark:bg-[#252B3D] text-brand dark:text-blue-300 font-bold disabled:opacity-60">갤러리</button>
              </div>
              <label className="mt-3 flex items-center justify-center gap-2 text-xs font-bold text-gray-500">
                <input type="checkbox" disabled checked={autoRegister} onChange={(event) => setAutoRegister(event.target.checked)} className="w-4 h-4 accent-blue-600" />
                분석 후 자동 등록
              </label>
            </div>
          </>
        )}

        <b className="block">직접 입력</b>{formError&&<p role="alert" className="text-sm text-red-600">{formError}</p>}

        <div className="space-y-3.5">
          {items.map((item, index) => (
            <div key={item.id} className="p-3 border border-[#E3E8F4] dark:border-gray-800 rounded-[18px] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-extrabold text-brand dark:text-blue-300">품목 {index + 1}</span>

                {items.length > 1 && (
                  <button type="button" aria-label="품목 삭제" onClick={() => removeItem(index)} className="w-8 h-7 text-lg text-gray-500">×</button>
                )}
              </div>

              {(() => {
                const query = norm(item.name);
                const same = ownOptions.find(own => own.itemId===item.itemId);
                const existing = same && inventory.find(row => row.itemId === same.itemId && String(row.placeId) === String(selectedPlace?.id));
                const suggestions = query && !same ? ownOptions.filter(own => norm(own.name).includes(query)).slice(0, 5) : [];
                return (
                  <>
                    <div className="relative grid grid-cols-2 gap-2.5" onFocus={() => setFocusedRow(item.id)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedRow(null); }}>
                      <InputGroup label="상품 이름" placeholder="예: 닭가슴살" value={item.name} onChange={(e) => handleItemChange(index, 'name', e.target.value)} />
                      <InputGroup label="브랜드 (선택)" placeholder="예: N사" value={item.brand} onChange={(e) => handleItemChange(index, 'brand', e.target.value)} />
                      {focusedRow === item.id && suggestions.length > 0 && (
                        <div role="listbox" aria-label="기존 품목" className="absolute left-0 right-0 top-full z-10 mt-1 rounded-2xl border border-[#E3E8F4] dark:border-[#333] bg-white dark:bg-[#222] shadow-xl overflow-hidden">
                          {suggestions.map(own => (
                            <button type="button" role="option" aria-selected="false" key={own.id} onClick={() => pickSuggestion(index, own)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
                              <b className="text-sm">{own.name}</b>
                              <span className="text-xs text-gray-500">{[own.brand, own.category, `기본 단위 ${own.unit}`].filter(Boolean).join(' · ')}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {same && <p className="text-xs font-bold text-brand dark:text-blue-300">{existing ? `기존 재고 ${existing.quantity}${same.unit}에 환산한 수량이 더해져요` : `기본 재고 단위: ${same.unit} · 환산한 수량으로 합산돼요`}</p>}
                  </>
                );
              })()}

              {item.shortage != null && item.quantity === '0' &&
                <p className="text-xs text-gray-500">부족분이 0입니다. 구매할 수량을 입력해주세요.</p>}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-1">
                  <InputGroup label="수량" type="number" placeholder="0" value={item.quantity} onChange={(e) => handleItemChange(index, 'quantity', e.target.value)} />
                </div>
                <div className="col-span-1 min-w-0">
                  <label className="block mb-1.5 text-xs font-bold text-gray-500">단위</label>
                  <select aria-label="구매 단위" value={item.unit} onChange={(e) => handleItemChange(index, 'unit', e.target.value)} className="w-full h-12 px-3 text-[15px] rounded-[14px] border border-[#E3E8F4] bg-white dark:bg-[#2A2A2A] dark:border-gray-700">
                    <option>개</option>
                    <option>팩</option>
                    <option>g</option>
                    <option>ml</option><option>kg</option><option>L</option><option>봉</option><option>롤</option>
                    {!['개', '팩', 'g', 'ml','kg','L','봉','롤'].includes(item.unit) && <option>{item.unit}</option>}
                  </select>
                </div>
                <div className="col-span-1 min-w-0">
                  <label className="block mb-1.5 text-xs font-bold text-gray-500">카테고리</label>
                  <select aria-label="품목 카테고리" value={item.category} onChange={(e) => handleItemChange(index, 'category', e.target.value)} className="w-full h-12 px-3 text-[15px] rounded-[14px] border border-[#E3E8F4] bg-white dark:bg-[#2A2A2A] dark:border-gray-700">
                    <option>식료품</option>
                    <option>생필품</option>
                    <option>화장품</option>
                  </select>
                </div>
              </div>

              {item.baseUnit && item.unit!==item.baseUnit && <div className="rounded-xl bg-blue-50 dark:bg-gray-800 p-3 space-y-2">
                <InputGroup label={`1${item.unit} = 몇 ${item.baseUnit}?`} type="number" value={item.conversionRatio||''} onChange={e=>handleItemChange(index,'conversionRatio',e.target.value)} />
                <p className="text-xs text-gray-500">{(()=>{try{return `환산 재고: ${multiplyDecimals(item.quantity,item.conversionRatio)}${item.baseUnit}`;}catch{return '환산 비율을 입력해주세요.';}})()}</p>
              </div>}
              <label className="flex items-center gap-2 text-xs text-gray-500"><input type="checkbox" checked={!!item.separate} onChange={e=>handleItemChange(index,'separate',e.target.checked)} />환산할 수 없는 별도 품목으로 등록</label>
              <div className="grid grid-cols-2 gap-2.5">
                <InputGroup label="구매 단위당 가격" type="number" placeholder="0원" value={item.unitPrice} onChange={(e) => handleItemChange(index, 'unitPrice', e.target.value)} />
                <InputGroup label="결제금액" type="number" placeholder="0원" value={item.lineTotal} onChange={(e) => handleItemChange(index, 'lineTotal', e.target.value)} />
              </div>
            </div>
          ))}

          <button 
            onClick={addItem}
            className="w-full h-12 rounded-[14px] border border-dashed border-[#D1D5DB] bg-[#F3F4F6] dark:bg-[#252525] text-[#4B5563] dark:text-gray-300 font-extrabold flex items-center justify-center gap-2"
          >
            <Plus size={18} />
            <span>품목 추가</span>
          </button>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <InputGroup label="구매처 (선택)" placeholder="예: 이마트" value={commonData.shop} onChange={(e) => handleCommonChange('shop', e.target.value)} />
            <InputGroup label="구매 일자" type="date" value={commonData.purchasedAt} onChange={(e) => handleCommonChange('purchasedAt', e.target.value)} />
          </div>
        </div>

          </>
        )}
      </div>

      {!isWishlistMode && (
        <div className="shrink-0 border-t border-[#E3E8F4] dark:border-gray-800 px-5 py-3">
          <div className="flex justify-between items-end mb-3">
            <span className="text-sm font-bold text-gray-500">총 결제금액</span>
            <b className="text-2xl text-brand dark:text-blue-300">{grandTotal.toLocaleString()}원</b>
          </div>
          <div className="flex gap-2.5">
            <button onClick={onClose} className="w-[107px] h-[51px] rounded-[14px] bg-blue-50 dark:bg-gray-800 text-brand dark:text-gray-300 font-extrabold">취소</button>
            <button onClick={handleRegisterAll} disabled={isSubmitting || isScanning} className="flex-1 h-[51px] rounded-[14px] bg-brand text-white font-extrabold disabled:opacity-60">{isSubmitting ? '저장 중...' : '저장'}</button>
          </div>
        </div>
      )}

      {showReceiptEntry && isCameraOpen && (
        <div className="safe-overlay fixed inset-0 z-[70] bg-black flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 text-white">
            <div>
              <p className="font-black">영수증 촬영</p>
              <p className="text-xs text-white/60 mt-1">영수증 전체가 화면 안에 들어오게 맞춰주세요.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsCameraOpen(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20"
              data-native-back="70" aria-label="카메라 닫기"
            >
              <X size={24} />
            </button>
          </div>

          <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            <div className="absolute inset-6 border-2 border-white/50 rounded-3xl pointer-events-none" />
            {cameraError && (
              <div className="absolute inset-x-6 top-6 p-4 bg-red-500/90 text-white text-sm font-bold rounded-2xl">
                {cameraError}
              </div>
            )}
          </div>

          <div className="p-6 flex justify-center bg-black">
            <button
              type="button"
              onClick={handleCameraCapture}
              disabled={!!cameraError}
              className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center disabled:opacity-40"
              aria-label="영수증 촬영하기"
            >
              <span className="w-16 h-16 rounded-full bg-white active:scale-90 transition-transform" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function WishlistRegisterForm({ places, form, isSubmitting, onChange, onCancel, onSubmit, suggestions, onPick }) {
  return (
    <div className="space-y-6">
      <div className="p-6 bg-blue-50/60 dark:bg-blue-900/10 rounded-3xl border border-blue-100 dark:border-blue-900/30">
        <p className="text-sm font-black text-blue-700 dark:text-blue-300">아직 재고에 없는 구매 후보를 등록하세요.</p>
        <p className="text-xs text-blue-500/80 dark:text-blue-300/70 mt-1 font-medium">
          기존 재고 상품은 인벤토리 상세 화면에서 위시리스트로 보낼 예정입니다.
        </p>
      </div>

      <div className="space-y-4">
        <SelectGroup
          label="필요한 장소"
          value={form.placeId}
          onChange={(event) => onChange('placeId', event.target.value)}
        >
          {places.map(place => (
            <option key={place.id} value={place.id}>{place.name}</option>
          ))}
        </SelectGroup>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <InputGroup
              label="브랜드 (선택)"
              placeholder="예: 하림"
              value={form.brand}
              onChange={(event) => onChange('brand', event.target.value)}
            />
            <InputGroup
              label="상품 이름"
              placeholder="예: 닭가슴살"
              value={form.name}
              onChange={(event) => onChange('name', event.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <SelectGroup
              label="카테고리"
              value={form.category}
              onChange={(event) => onChange('category', event.target.value)}
            >
              <option>식료품</option>
              <option>생필품</option>
              <option>화장품</option>
            </SelectGroup>
            <SelectGroup
              label="단위"
              value={form.unit}
              onChange={(event) => onChange('unit', event.target.value)}
            >
              <option>개</option>
              <option>팩</option>
              <option>g</option>
              <option>ml</option>
              <option>kg</option>
              <option>롤</option>
            </SelectGroup>
          </div>
        </div>

        {!form.itemId && form.name && <div className="flex flex-wrap gap-2">{suggestions.filter(it=>it.name.includes(form.name)).slice(0,5).map(it=><button key={it.itemId} type="button" className="border rounded-xl px-3 py-2 text-sm" onClick={()=>onPick(it)}>{it.name} · {it.unit}</button>)}</div>}
        <InputGroup label="예상 단가 (선택)" type="number" value={form.price||''} onChange={e=>onChange('price',e.target.value)} />
        <InputGroup label="구매처 (선택)" value={form.shop||''} onChange={e=>onChange('shop',e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-4 pt-6 border-t border-gray-100 dark:border-gray-800">
        <button onClick={onCancel} className="py-4 bg-gray-50 dark:bg-gray-800 text-gray-500 font-black rounded-2xl hover:bg-gray-100 transition-all text-sm uppercase tracking-widest">
          Cancel
        </button>
        <button
          onClick={onSubmit}
          disabled={isSubmitting || places.length === 0}
          className="py-4 bg-blue-600 text-white rounded-2xl font-black hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-xl shadow-blue-500/20 text-sm uppercase tracking-widest"
        >
          {isSubmitting ? 'Adding...' : 'Add Wishlist'}
        </button>
      </div>
    </div>
  );
}

function SelectGroup({ label, value, onChange, children }) {
  return (
    <div className="space-y-2">
      <label className="text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest">{label}</label>
      <select
        aria-label={label}
        value={value}
        onChange={onChange}
        className="w-full p-3.5 text-sm rounded-xl border border-gray-100 dark:bg-[#2A2A2A] dark:border-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all font-bold shadow-inner"
      >
        {children}
      </select>
    </div>
  );
}

function InputGroup({ label, placeholder, type = "text", value, onChange }) {
  return (
    <label className="block min-w-0 text-xs font-bold text-gray-500">
      {label}
      <input type={type} step={type==='number'?'any':undefined} placeholder={placeholder} value={value} onChange={onChange}
        className="mt-1.5 w-full h-12 px-3 text-[15px] font-normal rounded-[14px] border border-[#E3E8F4] bg-white text-[#14213D] dark:bg-[#2A2A2A] dark:border-gray-700 dark:text-white" />
    </label>
  );
}
