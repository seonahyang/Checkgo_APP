import { showToast } from './components/toast.js';
import { toPurchaseDraft } from './services/stockRules.js';
import React, { useState, useEffect, useRef } from 'react';
import { Settings, Home, School, Briefcase, Building2, TreePine, Car, Heart, Star, Coffee } from 'lucide-react';

import { supabase } from './supabaseClient';

import LoginPage from './auth/LoginPage';
import SignupPage from './auth/SignupPage';
import ProfilePage from './pages/ProfilePage';
import Layout from './components/Layout';
import StockPage from './pages/StockPage';
import DashboardPage from './pages/DashboardPage';
import WishlistPage from './pages/WishlistPage';
import PlaceSelectPage from './pages/PlaceSelectPage';
import LowStockPage from './pages/LowStockPage';
import LedgerPage from './pages/LedgerPage';
import { consumeInventoryItem, deleteInventoryItems, fetchInventory, updateInventoryItem, changeBaseUnit } from './services/inventoryService';
import { addWishlistItem } from './services/wishlistService';

import { createPlace, fetchPlaces, updatePlace, deletePlace } from './services/placeService.js';

const decoratePlace = (place) => {
  let appearance = {};
  try {
    appearance = JSON.parse(localStorage.getItem(`checkgo:placeAppearance:${place.user_id}:${place.id}`)) || {};
  } catch { /* Browser preferences are optional; DB places still load. */ }
  const Icon = { Home, School, Briefcase, Building2, TreePine, Car, Heart, Star, Coffee }[place.icon_key || appearance.iconKey]
    || { home: Home, dorm: School, office: Briefcase }[place.place_type] || Building2;
  const colors = ['bg-blue-600', 'bg-blue-500', 'bg-green-500', 'bg-violet-500', 'bg-red-500', 'bg-orange-500', 'bg-pink-500', 'bg-yellow-500', 'bg-teal-500'];
  const defaultColor = 'bg-blue-600';
  const iconKey = Object.entries({ Home, School, Briefcase, Building2, TreePine, Car, Heart, Star, Coffee }).find(([, value]) => value === Icon)?.[0];
  return { ...place, iconKey, color: colors.includes(place.color) ? place.color : colors.includes(appearance.color) ? appearance.color : defaultColor, isShared: false, icon: <Icon size={40} />, smallIcon: <Icon size={18} /> };
};



// --- 메인 컴포넌트 ---
export default function App() {
  const [places, setPlaces] = useState([]);
  const [authUserId, setAuthUserId] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [placesUserId, setPlacesUserId] = useState(null);
  const [placesError, setPlacesError] = useState('');
  const [placesReload, setPlacesReload] = useState(0);

  const addPlace = async (input) => {
    const expectedUser = currentUserIdRef.current;
    const created = await createPlace(input);
    if (!expectedUser || currentUserIdRef.current !== expectedUser) return;
    try {
      localStorage.setItem(`checkgo:placeAppearance:${expectedUser}:${created.id}`, JSON.stringify({ iconKey: input.iconKey, color: input.color }));
    } catch { /* A saved DB place must not fail because browser storage is full. */ }
    setPlaces(prev => [...prev.filter(place => place.id !== created.id), decoratePlace(created)]);
    try {
      const rows = await fetchPlaces();
      if (currentUserIdRef.current === expectedUser) {
        setPlaces(rows.map(decoratePlace));
        setPlacesError('');
      }
    } catch {
      if (currentUserIdRef.current === expectedUser) setPlacesError('장소는 저장됐지만 목록 갱신에 실패했습니다. 새로고침해주세요.');
    }
  };

  const [currentCategory, setCurrentCategory] = useState(() => {
    const savedCategory = localStorage.getItem('currentCategory');
    return savedCategory ? savedCategory : 'all';
  });
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const savedTheme = localStorage.getItem('isDarkMode');
    return savedTheme === 'true' ? true : false;
  });
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);
  const [inventory, setInventory] = useState([]);
  const [inventoryError, setInventoryError] = useState('');
  const [registerDrafts, setRegisterDrafts] = useState(null);
  const [wishlistRefreshKey, setWishlistRefreshKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const currentUserIdRef = useRef(null);
  const consumingIds = useRef(new Set());
  const [ledgerRefreshKey, setLedgerRefreshKey] = useState(0);
  const [view, setView] = useState(() => {
    const savedView = localStorage.getItem('currentView');
    return savedView ? savedView : 'login';
  });
  const [selectedPlace, setSelectedPlace] = useState(null);

  useEffect(() => {
    localStorage.setItem('currentView', view);
  }, [view]);

  useEffect(() => {
    if (!authUserId || placesUserId !== authUserId) return;
    const key = `checkgo:selectedPlace:${authUserId}`;
    if (selectedPlace) localStorage.setItem(key, String(selectedPlace.id));
    else localStorage.removeItem(key);
  }, [selectedPlace, authUserId, placesUserId]);

  useEffect(() => {
    localStorage.setItem('currentCategory', currentCategory);
  }, [currentCategory]);

  useEffect(() => {
    localStorage.setItem('isDarkMode', isDarkMode);
  }, [isDarkMode]);

  useEffect(() => {
    let active = true;
    let eventSeen = false;
    const acceptSession = (session) => {
      if (!active) return;
      const id = session?.user?.id || null;
      // 로그아웃 상태가 되면 마지막 선택 장소를 지워, 다시 로그인할 때 장소 선택부터 시작한다.
      if (!id) {
        Object.keys(localStorage)
          .filter(key => key.startsWith('checkgo:selectedPlace:'))
          .forEach(key => localStorage.removeItem(key));
      }
      if (currentUserIdRef.current !== id) {
        currentUserIdRef.current = id;
        setAuthUserId(id);
        setSelectedPlace(null);
        setPlaces([]);
        setPlacesUserId(null);
        setPlacesError('');
        setInventory([]);
        setInventoryError('');
        setIsSidePanelOpen(false);
        setView(id ? 'place-select' : 'login');
      } else if (!id) {
        setView(previous => previous === 'signup' ? previous : 'login');
      }
      setAuthReady(true);
    };
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      eventSeen = true;
      acceptSession(session);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!eventSeen) acceptSession(data.session);
    }).catch(() => { if (!eventSeen) acceptSession(null); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!authUserId) return;
    let active = true;
    fetchPlaces().then(rows => {
      if (!active || currentUserIdRef.current !== authUserId) return;
      const nextPlaces = rows.map(decoratePlace);
      const savedId = localStorage.getItem(`checkgo:selectedPlace:${authUserId}`);
      const restored = nextPlaces.find(place => String(place.id) === savedId && !place.hidden_at) || null;
      setPlaces(nextPlaces);
      setPlacesUserId(authUserId);
      setPlacesError('');
      setSelectedPlace(restored);
      if (restored) setView(previous => previous === 'place-select' ? 'dashboard' : previous);
    }).catch(error => {
      if (active && currentUserIdRef.current === authUserId) {
        setPlacesError(error.message || '장소 목록을 불러오지 못했습니다.');
        setPlacesUserId(authUserId);
      }
    });
    return () => { active = false; };
  }, [authUserId, placesReload]);

  const selectedPlaceRef=useRef(null);
  useEffect(()=>{selectedPlaceRef.current=selectedPlace?.id;},[selectedPlace]);
  const loadInventory = async (place = selectedPlace) => {
    const expectedUser=currentUserIdRef.current;
    try {
      setInventoryError('');
      const data = place ? await fetchInventory(place) : [];
      if(expectedUser===currentUserIdRef.current && place?.id===selectedPlaceRef.current) setInventory(data);
    } catch (error) {
      console.error('재고 불러오기 실패:', error);
      setInventoryError(`재고 데이터를 불러오지 못했습니다. ${error.message || ''}`);
    }
  };

  const handleAddInventoryItemToWishlist = async (item) => {
    if (!item.placeId || !item.itemId) {
      alert('위시리스트에 추가할 상품 정보를 찾지 못했습니다.');
      return;
    }

    try {
      await addWishlistItem({
        placeId: item.placeId,
        itemId: item.itemId, brand: item.brand, name: item.name, price: item.latestUnitPrice, shop: item.shop,
      });
      setWishlistRefreshKey(prev => prev + 1);
      showToast('위시에 담겼습니다');
    } catch (error) {
      console.error('위시리스트 추가 실패:', error);
      alert(`위시리스트 추가 중 오류가 발생했습니다.\n${error.message || ''}`);
      throw error;
    }
  };

  const handleUpdateInventoryItem = async ({ item, updates }) => {
    try {
      const nextInventory = await updateInventoryItem({
        item,
        updates,
        selectedPlace,
      });
      setInventory(nextInventory);
      showToast('상품 정보를 수정했어요');
    } catch (error) {
      console.error('상품 수정 실패:', error);
      alert(`상품 수정 중 오류가 발생했습니다.\n${error.message || ''}`);
      throw error;
    }
  };

  const handleDeleteInventoryItems = async (items) => {
    try {
      const nextInventory = await deleteInventoryItems({
        itemIds: items.map(i => i.id),
        selectedPlace,
      });
      setInventory(nextInventory);
    } catch (error) {
      console.error('삭제 실패:', error);
      throw error;
    }
  };

  const handleConsumeInventoryItem = async (item, amount = 1) => {
    if (consumingIds.current.has(item.id)) return;
    consumingIds.current.add(item.id);
    try {
      await consumeInventoryItem({ item, amount });
      setLedgerRefreshKey(key => key + 1);
      await loadInventory();
      showToast(`${amount}${item.unit || '개'} 사용을 기록했어요`);
    } catch (error) {
      alert(error.message || '사용 처리에 실패했습니다.');
      throw error;
    } finally {
      consumingIds.current.delete(item.id);
    }
  };

  useEffect(() => {
    const place = selectedPlace;
    let active = true;
    Promise.resolve().then(async () => {
      try {
        if (!active) return;
        setInventoryError('');
        setInventory([]);
        const data = place ? await fetchInventory(place) : [];
        if (active) setInventory(data);
      } catch (error) {
        if (active) setInventoryError(`재고 데이터를 불러오지 못했습니다. ${error.message || ''}`);
      }
    });
    return () => { active = false; };
  }, [selectedPlace]);

 //다크모드
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // 뷰 전환 함수
  const navigateTo = (newView, category = null) => {
    if (category) setCurrentCategory(category);
    setView(newView);
    setIsSidePanelOpen(false);
  };

  useEffect(() => {
    const onBack = () => {
      if (isSidePanelOpen) setIsSidePanelOpen(false);
      else if (view === 'signup') setView('login');
      else if (view === 'dashboard') setView('place-select');
      else if (!['login', 'place-select'].includes(view)) setView(selectedPlace ? 'dashboard' : 'place-select');
    };
    window.addEventListener('checkgo:back', onBack);
    return () => window.removeEventListener('checkgo:back', onBack);
  }, [view, selectedPlace, isSidePanelOpen]);

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(`로그아웃 실패: ${error.message}`);
      return;
    }

    setSelectedPlace(null);
    setInventory([]);
    setInventoryError('');
    setIsSidePanelOpen(false);
    localStorage.removeItem('selectedPlace');
    localStorage.removeItem('authUserId');
    localStorage.setItem('currentView', 'login');
    setView('login');
  };


  if (!authReady) return <p role="status" className="p-8">로그인 정보를 확인하는 중입니다.</p>;

   if (view === 'login') {
     return <LoginPage setView={setView} />;
    }
  
  // 회원가입 화면
  if (view === 'signup') {
    return (
      <SignupPage 
        setView={setView} 
        onSignupSuccess={() => {
          setView('login');
        }} 
      />
    );
  }

  if (view === 'place-select') {
    return (
      <PlaceSelectPage
        setSelectedPlace={setSelectedPlace}
        setView={setView}
        PLACES={places}
        addPlace={addPlace}
        updatePlace={async (place, changes) => {
          const result = await updatePlace({ id:place.id, ...changes });
          setPlaces(prev => prev.map(p => p.id===result.id ? decoratePlace(result) : p));
          if (selectedPlace?.id===result.id) {
            setSelectedPlace(result.hidden_at ? null : decoratePlace(result));
            if(result.hidden_at) setInventory([]);
          }
          setLedgerRefreshKey(v=>v+1);
        }}
        deletePlace={async place => {
          await deletePlace({id:place.id,confirmedName:place.name});
          setPlaces(prev=>prev.filter(p=>p.id!==place.id));
          if(selectedPlace?.id===place.id){setSelectedPlace(null);setInventory([]);}
          setLedgerRefreshKey(v=>v+1);setWishlistRefreshKey(v=>v+1);
        }}
        loading={placesUserId !== authUserId}
        error={placesError}
        onRetry={() => setPlacesReload(value => value + 1)}
      />
    );
  }
   // 대시보드, 리스트 등 여러 화면에서 똑같은 Props를 반복해서 적지 않도록 객체로 묶어줍니다.
  const registerShortage = items => {
    setRegisterDrafts(items.map(toPurchaseDraft));
    setIsSidePanelOpen(true);
  };
  const layoutProps = {
    view,
    setView,
    navigateTo,
    selectedPlace,
    setSelectedPlace,
    places: places.filter(p=>!p.hidden_at),
    isDarkMode,
    setIsDarkMode,
    isSidePanelOpen,
    setIsSidePanelOpen,
    searchQuery,
    setSearchQuery,
    currentCategory,
    inventory,
    onInventoryCreated: async (place) => {
      setLedgerRefreshKey(key => key + 1);
      setWishlistRefreshKey(key=>key+1);
      await loadInventory(place);
    },
    onWishlistCreated: () => setWishlistRefreshKey(prev => prev + 1),
    registerDrafts,
    onDraftsUsed: () => setRegisterDrafts(null),
    onLogout: handleLogout
  };

  // 2. Layout(사이드바)이 필요한 화면들
  if (view === 'dashboard') {
    return (
      <Layout {...layoutProps}>
        <DashboardPage 
          refreshKey={ledgerRefreshKey}
          inventoryError={inventoryError}
          inventory={inventory}
          currentCategory={currentCategory}
          selectedPlace={selectedPlace} setView={setView}
          navigateTo={navigateTo}
          onRegisterItems={registerShortage} />
      </Layout>
    );
  }

  if (view === 'list') {
    return (
      <Layout {...layoutProps}>
        <StockPage
          inventory={inventory}
          inventoryError={inventoryError}
          currentCategory={currentCategory}
          navigateTo={navigateTo}
          onRegister={() => setIsSidePanelOpen(true)}
          onAddWishlist={handleAddInventoryItemToWishlist}
          onUpdateItem={handleUpdateInventoryItem}
          onConsumeItem={handleConsumeInventoryItem}
          onDeleteItems={handleDeleteInventoryItems}
          onChangeUnit={async input=>{await changeBaseUnit(input);setLedgerRefreshKey(v=>v+1);await loadInventory();}}
        />
      </Layout>
    );
  }

  if (view === 'ledger' || view === 'calendar') {
    return <Layout {...layoutProps}><LedgerPage refreshKey={ledgerRefreshKey} calendar={view === 'calendar'} onChangeView={setView} /></Layout>;
  }

  if (view === 'wishlist') {
    return (
      <Layout {...layoutProps}>
        <WishlistPage
          PLACES={places}
          wishlistRefreshKey={wishlistRefreshKey}
          onAdd={() => setIsSidePanelOpen(true)}
        />
      </Layout>
    );
  }


  if (view === 'profile') {
    return (
      <Layout {...layoutProps }>
        <ProfilePage setView={setView} />
      </Layout>
    );
  }

  if (view === 'low-stock') {
    return (
      <Layout {...layoutProps}>
        <LowStockPage inventory={inventory} onRegisterItems={registerShortage} selectedPlace={selectedPlace} places={places.filter(p=>!p.hidden_at)} refreshKey={ledgerRefreshKey} onChanged={async()=>{setLedgerRefreshKey(v=>v+1);await loadInventory();}}
          onWishlistCreated={() => setWishlistRefreshKey(prev => prev + 1)} />
      </Layout>
    );
  }
  
  return (
    <Layout {...layoutProps}>
      <div className="p-24 text-center">
        <div className="w-20 h-20 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-6">
          <Settings size={32} className="text-gray-300 animate-spin-slow" />
        </div>
        <h2 className="text-2xl font-black mb-2 tracking-tight">준비 중인 화면입니다</h2>
        <p className="text-gray-400 font-medium">조금만 기다려주세요! 더 똑똑한 기능을 개발 중입니다.</p>
        <button onClick={() => setView('dashboard')} className="mt-8 text-sm font-black text-blue-600 border-b-2 border-blue-600 pb-0.5 tracking-tight">대시보드로 돌아가기</button>
      </div>
    </Layout>
  );
}
