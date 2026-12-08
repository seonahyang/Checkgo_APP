import React, { useState, useRef, useEffect } from 'react';
import { X, Camera, Sparkles, ImagePlus, Trash2, Plus } from 'lucide-react';
import { showToast } from './toast.js';
import { uploadReceipt } from '../receipt/receipt';
import { createInventoryItems } from '../services/inventoryService';
import { koreaDate } from '../services/ledgerMath.js';
import {
  addNewProductWishlistItem,
  fetchWishlistPlaces,
} from '../services/wishlistService';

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
  const isWishlistMode = mode === 'wishlist';
  const [wishlistPlaces, setWishlistPlaces] = useState([]);
  const [wishlistForm, setWishlistForm] = useState({
    placeId: '',
    name: '',
    brand: '',
    category: '식료품',
    unit: '개',
    desiredQuantity: '1',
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
      ? { ...item, name: own.name, brand: own.brand, unit: own.unit, category: own.category }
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
          await onInventoryCreated?.(selectedPlace);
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
      const qty = Number(currentItem.quantity) || 0;
      const unitPrice = Number(currentItem.unitPrice) || 0;
      const lineTotal = Number(currentItem.lineTotal) || 0;
      
      if (field === 'lineTotal') currentItem.payTyped = value !== '';

      if (field === 'lineTotal' && qty > 0) {
        currentItem.unitPrice = Math.round(lineTotal / qty).toString();
      }

      if (field === 'unitPrice' && qty > 0) {
        currentItem.lineTotal = (Math.round(qty * unitPrice * 100) / 100).toString();
      }

      if (field === 'quantity' && qty > 0) {
        if (unitPrice > 0 && !currentItem.payTyped) {
          currentItem.lineTotal = (Math.round(qty * unitPrice * 100) / 100).toString();
        } else if (lineTotal > 0) {
          currentItem.unitPrice = Math.round(lineTotal / qty).toString();
        } else if (unitPrice > 0) {
          currentItem.lineTotal = (Math.round(qty * unitPrice * 100) / 100).toString();
        }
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
      await onInventoryCreated?.(selectedPlace);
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
    setWishlistForm(prev => ({ ...prev, [field]: value }));
  };

  const handleRegisterWishlist = async () => {
    if (!wishlistForm.placeId) {
      alert('장소를 선택해주세요.');
      return;
    }

    if (!wishlistForm.name.trim()) {
      alert('새 상품 이름을 입력해주세요.');
      return;
    }

    setIsSubmitting(true);

    try {
      await addNewProductWishlistItem(wishlistForm);
      await onWishlistCreated?.();
      showToast('위시에 담겼습니다');
      setWishlistForm(prev => ({
        ...prev,
        name: '',
        brand: '',
        desiredQuantity: '1',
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

  const grandTotal = items.reduce((sum, item) => sum + (Number(item.lineTotal) || 0), 0);

  return (
    <div className={`safe-overlay fixed inset-y-0 right-0 w-full md:w-[500px] bg-white dark:bg-[#181818] shadow-[0_0_50px_rgba(0,0,0,0.1)] dark:shadow-none z-50 transform transition-transform duration-500 ease-in-out border-l border-gray-100 dark:border-[#2F2F2F] flex flex-col ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>

      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-50 dark:border-[#2F2F2F] flex-shrink-0">
        <div>
          <h2 className="text-2xl font-black tracking-tight">
            {isWishlistMode ? '위시리스트 상품 등록' : '상품 등록'}
          </h2>
        </div>
        <button data-native-back={isOpen ? "40" : undefined} aria-label="등록 닫기" onClick={onClose} className="p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-full transition-all active:scale-90">
          <X size={24} className="text-gray-400 hover:text-black dark:hover:text-white" />
        </button>
      </div>
      
      {/* 프로필 표시 영역 싹 지움! 아주 깔끔해졌습니다! */}

      <div className="p-5 overflow-y-auto flex-1 min-h-0 space-y-5 custom-scrollbar">
        {isWishlistMode ? (
          <WishlistRegisterForm
            places={wishlistPlaces}
            form={wishlistForm}
            isSubmitting={isSubmitting}
            onChange={handleWishlistFormChange}
            onCancel={onClose}
            onSubmit={handleRegisterWishlist}
          />
        ) : (
          <>
        
        <input type="file" accept="image/*" className="hidden" ref={receiptInputRef} onChange={handleReceiptUpload} />

        <div className={`p-10 border-3 border-dashed rounded-[2rem] flex flex-col items-center justify-center gap-4 transition-all shadow-sm relative overflow-hidden ${isScanning ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-900/20' : 'border-gray-100 dark:border-gray-800 hover:border-blue-400 hover:bg-blue-50/20 dark:hover:bg-blue-900/10 group'}`}>
          {isScanning ? (
            <>
              <div className="w-16 h-16 rounded-[1.5rem] bg-blue-600 flex items-center justify-center text-white shadow-xl animate-pulse">
                <Sparkles size={32} className="animate-spin-slow" />
              </div>
              <div className="text-center">
                <p className="text-sm font-black text-blue-600 dark:text-blue-400">AI가 영수증을 분석 중입니다...</p>
                <p className="text-[11px] mt-1 font-medium text-gray-500">잠시만 기다려주세요</p>
              </div>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-[1.5rem] bg-gray-50 dark:bg-gray-800 flex items-center justify-center transition-all shadow-xl group-hover:scale-110">
                <Camera size={32} className="text-gray-400 dark:text-gray-500" />
              </div>
              <div className="text-center">
                <p className="text-sm font-black text-gray-600 dark:text-gray-300">영수증 촬영/업로드</p>
                <p className="text-[11px] mt-1 font-medium text-gray-500">한 장의 영수증에서 다수의 물품을 읽어냅니다</p>
              </div>
              <div className="flex gap-3 mt-2 z-10">
                <button type="button" onClick={handleCameraClick} disabled={isScanning} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 disabled:opacity-60 transition-all shadow-lg shadow-blue-500/20 active:scale-95">
                  <Camera size={14} /> 바로 촬영
                </button>
                <button type="button" onClick={handleOcrClick} disabled={isScanning} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-60 transition-all shadow-sm active:scale-95">
                  <ImagePlus size={14} /> 갤러리
                </button>
              </div>
            </>
          )}
        </div>

        <label className="flex items-center justify-between gap-4 px-5 py-4 bg-blue-50/60 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-2xl cursor-pointer">
          <div>
            <p className="text-sm font-black text-blue-700 dark:text-blue-300">분석 후 자동 등록</p>
            <p className="text-[11px] mt-1 font-medium text-blue-500/80 dark:text-blue-300/70">
              품목을 식료품·생필품·화장품으로 분류해 바로 저장합니다.
            </p>
          </div>
          <input
            type="checkbox"
            checked={autoRegister}
            onChange={(event) => setAutoRegister(event.target.checked)}
            className="w-5 h-5 accent-blue-600 flex-shrink-0"
          />
        </label>

        <div className="p-6 bg-gray-50 dark:bg-gray-900/50 rounded-3xl border border-gray-100 dark:border-gray-800 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles size={16} className="text-blue-500" />
            <h3 className="font-black text-sm tracking-tight">영수증 공통 정보</h3>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputGroup label="구매 쇼핑몰(스토어)" placeholder="예: 이마트" value={commonData.shop} onChange={(e) => handleCommonChange('shop', e.target.value)} />
            <InputGroup label="구매 일자" type="date" value={commonData.purchasedAt} onChange={(e) => handleCommonChange('purchasedAt', e.target.value)} />
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-sm tracking-tight flex items-center gap-2">
              <span className="w-2 h-2 bg-blue-500 rounded-full"></span> 등록할 물품 목록 ({items.length}개)
            </h3>
          </div>

          {items.map((item, index) => (
            <div key={item.id} className="relative p-4 border border-[#E3E8F4] dark:border-gray-800 rounded-[20px] space-y-4 bg-white dark:bg-transparent group">
              
              {items.length > 1 && (
                <button 
                  onClick={() => removeItem(index)} 
                  className="absolute top-4 right-4 p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all"
                >
                  <Trash2 size={18} />
                </button>
              )}

              {(() => {
                const query = norm(item.name);
                const same = inventory.find(own => norm(own.name) === query && own.category === item.category);
                const suggestions = query && !same ? inventory.filter(own => norm(own.name).includes(query)).slice(0, 5) : [];
                return (
                  <>
                    <div className="relative grid grid-cols-2 gap-4 pt-2" onFocus={() => setFocusedRow(item.id)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedRow(null); }}>
                      <InputGroup label="상품 이름" placeholder="예: 닭가슴살" value={item.name} onChange={(e) => handleItemChange(index, 'name', e.target.value)} />
                      <InputGroup label="브랜드 (선택)" placeholder="예: N사" value={item.brand} onChange={(e) => handleItemChange(index, 'brand', e.target.value)} />
                      {focusedRow === item.id && suggestions.length > 0 && (
                        <div role="listbox" aria-label="기존 품목" className="absolute left-0 right-0 top-full z-10 mt-1 rounded-2xl border border-[#E3E8F4] dark:border-[#333] bg-white dark:bg-[#222] shadow-xl overflow-hidden">
                          {suggestions.map(own => (
                            <button type="button" role="option" aria-selected="false" key={own.id} onClick={() => pickSuggestion(index, own)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
                              <b className="text-sm">{own.name}</b>
                              <span className="text-xs text-gray-500">{[own.brand, own.category, `현재 ${own.quantity}${own.unit}`].filter(Boolean).join(' · ')}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {same && <p className="text-xs font-bold text-brand dark:text-blue-300">기존 재고(현재 {same.quantity}{same.unit})에 수량이 더해져요</p>}
                  </>
                );
              })()}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <InputGroup label="수량" type="number" placeholder="0" value={item.quantity} onChange={(e) => handleItemChange(index, 'quantity', e.target.value)} />
                </div>
                <div className="col-span-1 space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">단위</label>
                  <select value={item.unit} onChange={(e) => handleItemChange(index, 'unit', e.target.value)} className="w-full p-3.5 text-sm rounded-xl border border-gray-100 dark:bg-[#2A2A2A] dark:border-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50 font-bold transition-all">
                    <option>개</option>
                    <option>팩</option>
                    <option>g</option>
                    <option>ml</option>
                    {!['개', '팩', 'g', 'ml'].includes(item.unit) && <option>{item.unit}</option>}
                  </select>
                </div>
                <div className="col-span-1 space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">카테고리</label>
                  <select value={item.category} onChange={(e) => handleItemChange(index, 'category', e.target.value)} className="w-full p-3.5 text-sm rounded-xl border border-gray-100 dark:bg-[#2A2A2A] dark:border-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50 font-bold transition-all">
                    <option>식료품</option>
                    <option>생필품</option>
                    <option>화장품</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pb-2">
                <InputGroup label="개당 가격(단가)" type="number" placeholder="₩ 0" value={item.unitPrice} onChange={(e) => handleItemChange(index, 'unitPrice', e.target.value)} />
                <InputGroup label="결제금액" type="number" placeholder="₩ 0" value={item.lineTotal} onChange={(e) => handleItemChange(index, 'lineTotal', e.target.value)} />
              </div>
            </div>
          ))}

          <button 
            onClick={addItem}
            className="w-full h-12 rounded-2xl bg-[#F3F4F6] dark:bg-[#252525] text-[#4B5563] dark:text-gray-300 font-extrabold flex items-center justify-center gap-2"
          >
            <Plus size={18} />
            <span>품목 추가</span>
          </button>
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
            <button onClick={onClose} className="flex-1 h-12 rounded-xl bg-[#F3F4F6] dark:bg-gray-800 text-[#4B5563] dark:text-gray-300 font-extrabold">취소</button>
            <button onClick={handleRegisterAll} disabled={isSubmitting || isScanning} className="flex-[2] h-12 rounded-xl bg-brand text-white font-extrabold disabled:opacity-60">{isSubmitting ? '저장 중...' : '저장'}</button>
          </div>
        </div>
      )}

      {isCameraOpen && (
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

function WishlistRegisterForm({ places, form, isSubmitting, onChange, onCancel, onSubmit }) {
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

        <InputGroup
          label="필요 수량"
          type="number"
          placeholder="1"
          value={form.desiredQuantity}
          onChange={(event) => onChange('desiredQuantity', event.target.value)}
        />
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
    <div className="space-y-2">
      <label className="text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest">{label}</label>
      <input 
        type={type} 
        placeholder={placeholder} 
        value={value}        
        onChange={onChange}   
        className="w-full p-3.5 text-sm rounded-xl border border-gray-100 dark:bg-[#2A2A2A] dark:border-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all placeholder:text-gray-300 dark:placeholder:text-gray-600 font-bold shadow-inner" 
      />
    </div>
  );
}
