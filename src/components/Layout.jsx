// 왼쪽 사이드 바 + 상단 헤더 틀
import React, { createElement, useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Apple,
  Package,
  Sparkles,
  ShoppingCart,
  User,
  Plus,
  Calendar,
  LogOut,
  Moon,
  Sun,
  AlertTriangle,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Check,
  Home,
  Building2
} from 'lucide-react';

import RegistrationPanel from './RegistrationPanel';
import { supabase } from '../supabaseClient';

const NavItem = ({ icon, label, active, onClick }) => (
    <button
      onClick={onClick}
      className={`flex items-center gap-3 w-full p-3 rounded-xl text-sm transition-all ${
        active
          ? 'bg-gray-200/50 dark:bg-gray-800 font-bold text-black dark:text-white shadow-sm'
          : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 font-medium'
      }`}
    >
      {icon}
      {label}
    </button>
  );

// 모바일 하단 탭 바 아이템
const BottomTabItem = ({ icon, label, active, onClick }) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center justify-center flex-1 py-2 gap-0.5 transition-all ${
      active
        ? 'text-brand dark:text-blue-300'
        : 'text-[#5B6478] dark:text-gray-400'
    }`}
  >
    {icon}
    <span className="text-[11px] font-bold">{label}</span>
  </button>
);

const CATEGORIES = [{ name: '식료품', icon: Apple }, { name: '생필품', icon: Package }, { name: '화장품', icon: Sparkles }];
const menuHead = 'px-2 pt-4 pb-1 text-xs font-bold text-gray-400';
const menuRow = 'flex items-center gap-3.5 w-full px-2 rounded-xl text-[15px] font-bold';

const Logo = ({ dark = false }) => (
  <span className={`text-[22px] font-extrabold tracking-tighter ${dark ? 'text-brand dark:text-white' : 'text-white'}`}>
    Check <span className={dark ? 'text-blue-500' : 'text-[#93C5FD]'}>go.</span>
  </span>
);

const PlaceIcon = ({ place, size }) => {
  const Icon = /집|본가/.test(place?.name || '') ? Home : Building2;
  return <Icon size={size} />;
};

const MenuRow = ({ icon, label, onClick }) => (
  <button onClick={onClick} className={menuRow}>
    {createElement(icon, { size: 20, className: 'text-brand dark:text-blue-300' })}{label}
  </button>
);

export default function Layout({
  children,
  view,
  setView,
  selectedPlace,
  setSelectedPlace,
  places = [],
  isDarkMode,
  setIsDarkMode,
  isSidePanelOpen,
  setIsSidePanelOpen,
  navigateTo,
  currentCategory,
  onInventoryCreated,
  onWishlistCreated,
  onLogout
}) {

  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("사용자");
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isPlaceDropdownOpen, setIsPlaceDropdownOpen] = useState(false);
  const selectedCategory = CATEGORIES.some(c => c.name === currentCategory) ? currentCategory : 'all';
  const [isHeaderPlaceOpen, setIsHeaderPlaceOpen] = useState(false);
  const [isMenuPlaceOpen, setIsMenuPlaceOpen] = useState(false);
  const mainRef = useRef(null);

  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [view]);

  const managePlaces = () => {
    setIsPlaceDropdownOpen(false);
    setIsMobileMenuOpen(false);
    setIsSidePanelOpen(false);
    setView('place-select');
  };

  const handlePlaceSelect = (place) => {
    setSelectedPlace(place);
    setIsPlaceDropdownOpen(false);
    setIsMenuPlaceOpen(false);
    if (!isMobileMenuOpen) setView('dashboard');
  };

  useEffect(() => {
    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUserEmail(user.email);
        const savedName = user.user_metadata?.name || user.user_metadata?.full_name;
        const savedAvatar = user.user_metadata?.avatar_url;

        if (savedAvatar) setAvatarUrl(savedAvatar);
        if (savedName) setUserName(savedName);
        else setUserName(user.email.split('@')[0]);
      }
    };
    fetchUser();
  }, []);

  const handleNavClick = (viewName, category) => {
    if (category) navigateTo(viewName, category);
    else setView(viewName);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className={`app-shell flex h-screen transition-colors duration-200 bg-white text-gray-900 dark:bg-[#121212] dark:text-[#E3E3E3]`}>

      {/* --- 왼쪽 메인 사이드바 (PC 전용) --- */}
      <aside className="hidden md:flex w-64 border-r border-gray-200 dark:border-[#2F2F2F] flex-col bg-[#FBFBFB] dark:bg-[#181818] transition-colors duration-200">

        {/* 로고 */}
        <div className="px-6 pt-6 pb-4 cursor-pointer" onClick={() => setView('dashboard')}>
          <Logo dark />
        </div>

        {/* 장소 드롭다운 */}
        <div className="relative px-4 pb-4 border-b border-gray-100 dark:border-[#2F2F2F]">
          <button
            onClick={() => setIsPlaceDropdownOpen(prev => !prev)}
            className="flex items-center gap-1.5 group px-2 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <div className={`w-3 h-3 rounded-full flex-shrink-0 ${selectedPlace?.color || 'bg-blue-500'}`}></div>
            <span className="text-base font-black text-gray-800 dark:text-gray-100 group-hover:text-blue-500 transition-colors">
              {selectedPlace ? selectedPlace.name : '나의 공간'}
            </span>
            <ChevronDown size={14} className={`text-gray-400 group-hover:text-blue-500 transition-all flex-shrink-0 ${isPlaceDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {isPlaceDropdownOpen && (
            <>
              <div data-native-back="30" className="fixed inset-0 z-10" onClick={() => setIsPlaceDropdownOpen(false)} />
              <div className="absolute left-4 right-4 top-full mt-1 z-20 bg-white dark:bg-[#252525] border border-gray-100 dark:border-[#333] rounded-2xl shadow-xl overflow-hidden">
                {places.map(place => (
                  <button
                    key={place.id}
                    onClick={() => handlePlaceSelect(place)}
                    className="flex items-center gap-3 w-full px-4 py-3 text-sm hover:bg-gray-50 dark:hover:bg-[#2F2F2F] transition-colors"
                  >
                    <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${place.color}`}></div>
                    <span className="font-bold text-gray-800 dark:text-white flex-1 text-left">{place.name}</span>
                    {selectedPlace?.id === place.id && <Check size={14} className="text-blue-500 flex-shrink-0" />}
                  </button>
                ))}
                <button onClick={managePlaces} className="w-full px-4 py-3 text-left text-sm font-bold text-blue-600 border-t">＋ 장소 추가/관리</button>
              </div>
            </>
          )}
        </div>

        {/* 중간: 네비게이션 메뉴들 */}
        <nav className="flex-1 space-y-1 overflow-y-auto custom-scrollbar p-4 pr-3">
          <NavItem active={view === 'dashboard'} onClick={() => setView('dashboard')} icon={<LayoutDashboard size={18}/>} label="홈" />
          <NavItem active={view === 'wishlist'} onClick={() => setView('wishlist')} icon={<ShoppingCart size={18}/>} label="위시리스트" />
          <NavItem active={view === 'low-stock'} onClick={() => setView('low-stock')} icon={<AlertTriangle size={18}/>} label="재고 부족 확인" />
          <div className="pt-6 pb-2 px-2 text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em]">Inventory</div>
          <NavItem active={view === 'list' && currentCategory === '식료품'} onClick={() => navigateTo('list', '식료품')} icon={<Apple size={18}/>} label="식료품" />
          <NavItem active={view === 'list' && currentCategory === '생필품'} onClick={() => navigateTo('list', '생필품')} icon={<Package size={18}/>} label="생필품" />
          <NavItem active={view === 'list' && currentCategory === '화장품'} onClick={() => navigateTo('list', '화장품')} icon={<Sparkles size={18}/>} label="화장품" />

          <div className="pt-6 pb-2 px-2 text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em]">Account</div>
          <NavItem active={view === 'ledger'} onClick={() => setView('ledger')} icon={<Calendar size={18}/>} label="가계부" />
          <NavItem active={view === 'calendar'} onClick={() => setView('calendar')} icon={<Calendar size={18}/>} label="캘린더" />

          <div className="pt-2 space-y-1">
            <button onClick={() => setIsDarkMode(!isDarkMode)} className="flex items-center gap-3 w-full p-3 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-all">
              {isDarkMode ? <Sun size={18}/> : <Moon size={18}/>}
              <span className="font-semibold">{isDarkMode ? '라이트 모드' : '다크 모드'}</span>
            </button>
            <button onClick={onLogout} className="flex items-center gap-3 w-full p-3 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all">
              <LogOut size={18}/>
              <span className="font-semibold">로그아웃</span>
            </button>
          </div>
        </nav>

        {/* 프로필 - 하단 고정 */}
        <button
          onClick={() => setView('profile')}
          className={`p-4 mx-4 mb-3 bg-white dark:bg-[#252525] border rounded-2xl shadow-sm flex-shrink-0 text-left transition-all hover:shadow-md ${view === 'profile' ? 'border-blue-300 dark:border-blue-700' : 'border-gray-100 dark:border-[#333]'}`}
        >
          <div className="flex items-center gap-3">
            {avatarUrl ? (
              <img src={avatarUrl} alt="profile" className="w-10 h-10 rounded-full object-cover" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 flex items-center justify-center font-black text-lg">
                {userName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="flex flex-col overflow-hidden">
              <span className="font-bold text-sm text-gray-900 dark:text-white truncate">
                {userName}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400 truncate">
                {userEmail}
              </span>
            </div>
          </div>
        </button>
      </aside>

      {/* --- 모바일 전체 화면 메뉴 (오른쪽에서 들어옴) --- */}
      {isMobileMenuOpen && (
        <div className="safe-overlay menu-in md:hidden fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#121212]">
          <div className="shrink-0 flex items-center justify-between bg-brand px-5 py-3">
            <Logo />
            <button data-native-back="20" aria-label="메뉴 닫기" onClick={() => setIsMobileMenuOpen(false)} className="w-11 h-11 flex items-center justify-center text-white">
              <X size={26} />
            </button>
          </div>

          <nav className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
            <div className="rounded-2xl overflow-hidden bg-blue-50 dark:bg-[#1E2436]">
              <button onClick={() => setIsMenuPlaceOpen(prev => !prev)} aria-expanded={isMenuPlaceOpen} className="flex items-center gap-3.5 w-full p-3.5 text-left">
                <span className="w-12 h-12 shrink-0 rounded-2xl bg-brand text-white flex items-center justify-center"><PlaceIcon place={selectedPlace} size={24} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-bold text-gray-500 dark:text-gray-400">현재 장소</span>
                  <span className="block text-lg font-extrabold truncate">{selectedPlace?.name || '나의 공간'}</span>
                </span>
                <span className="rounded-full bg-white dark:bg-[#252525] px-3 py-1.5 text-xs font-extrabold text-brand dark:text-blue-300">{isMenuPlaceOpen ? '닫기' : '변경'}</span>
              </button>
              {isMenuPlaceOpen && (
                <div className="bg-white dark:bg-[#1B1B1B] px-2 py-1">
                  {places.map(place => (
                    <button key={place.id} onClick={() => handlePlaceSelect(place)} className={menuRow}>
                      <PlaceIcon place={place} size={20} />
                      <span className="flex-1 text-left">{place.name}</span>
                      {selectedPlace?.id === place.id && <Check size={16} />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <h2 className={menuHead}>재고</h2>
            <div className="flex gap-2">
              {CATEGORIES.map(({ name, icon }) => (
                <button key={name} onClick={() => handleNavClick('list', name)} className="flex-1 flex flex-col items-center gap-1.5 py-3 rounded-2xl bg-gray-100/70 dark:bg-[#1E1E1E] text-[13px] font-bold">
                  {createElement(icon, { size: 22, className: 'text-brand dark:text-blue-300' })}{name}
                </button>
              ))}
            </div>

            <h2 className={menuHead}>바로가기</h2>
            <MenuRow icon={LayoutDashboard} label="홈" onClick={() => handleNavClick('dashboard')} />
            <MenuRow icon={ShoppingCart} label="위시리스트" onClick={() => handleNavClick('wishlist')} />
            <MenuRow icon={Calendar} label="가계부" onClick={() => handleNavClick('ledger')} />

            <h2 className={menuHead}>관리</h2>
            <MenuRow icon={AlertTriangle} label="재고 부족 확인" onClick={() => handleNavClick('low-stock')} />
            <MenuRow icon={Home} label="장소 추가·관리" onClick={managePlaces} />

            <h2 className={menuHead}>설정</h2>
            <MenuRow icon={isDarkMode ? Sun : Moon} label={isDarkMode ? '라이트 모드' : '다크 모드'} onClick={() => setIsDarkMode(!isDarkMode)} />
            <MenuRow icon={LogOut} label="로그아웃" onClick={onLogout} />
          </nav>

          <div className="shrink-0 px-4 pb-4 pt-2">
            <button onClick={() => handleNavClick('profile')} className="flex items-center gap-3.5 w-full text-left rounded-2xl border border-[#E3E8F4] dark:border-[#333] bg-gray-50 dark:bg-[#1E1E1E] px-3.5 py-2.5">
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="w-12 h-12 rounded-full object-cover" />
              ) : (
                <span className="w-12 h-12 shrink-0 rounded-full overflow-hidden bg-blue-50 dark:bg-[#252B3D]">
                  <svg aria-hidden="true" viewBox="0 0 48 48" fill="#A9B6D3"><circle cx="24" cy="18" r="10" /><path d="M5 48c0-11 8.5-17 19-17s19 6 19 17z" /></svg>
                </span>
              )}
              <span className="flex-1 min-w-0">
                <span className="block font-bold truncate">{userName}</span>
                <span className="block text-xs text-gray-500 truncate">{userEmail}</span>
              </span>
              <ChevronRight size={18} className="text-gray-400" />
            </button>
          </div>
        </div>
      )}

      {/* --- 메인 콘텐츠 영역 --- */}
      <main ref={mainRef} className="flex-1 overflow-y-auto flex flex-col bg-white dark:bg-[#121212] min-w-0">
        {/* 모바일 상단 바 */}
        <header className="md:hidden shrink-0 sticky top-0 z-30 flex items-center justify-between bg-brand px-5 py-3">
          <button onClick={() => setView('dashboard')} aria-label="홈으로"><Logo /></button>
          <div className="flex items-center gap-1">
            <div className="relative">
              <button onClick={() => setIsHeaderPlaceOpen(prev => !prev)} aria-label="장소 변경" aria-expanded={isHeaderPlaceOpen} className="flex items-center gap-1 h-11 max-w-40 px-4 rounded-full bg-white/15 text-white text-[13px] font-bold">
                <span className="truncate">{selectedPlace?.name || '나의 공간'}</span>
                <ChevronDown size={14} className="shrink-0" />
              </button>
              {isHeaderPlaceOpen && (
                <>
                  <div data-native-back="30" className="fixed inset-0 z-10" onClick={() => setIsHeaderPlaceOpen(false)} />
                  <div className="absolute right-0 top-12 z-20 w-52 max-h-72 overflow-y-auto rounded-2xl border border-[#E3E8F4] dark:border-[#333] bg-white dark:bg-[#1E1E1E] shadow-xl py-1">
                    {places.map(place => (
                      <button key={place.id} onClick={() => { setSelectedPlace(place); setIsHeaderPlaceOpen(false); }} className="flex items-center justify-between w-full px-4 py-3 text-sm font-bold text-gray-900 dark:text-gray-100">
                        <span className="truncate">{place.name}</span>
                        {selectedPlace?.id === place.id && <Check size={16} className="text-brand dark:text-blue-300" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <button aria-label="메뉴" onClick={() => { setIsMenuPlaceOpen(false); setIsMobileMenuOpen(true); }} className="w-11 h-11 flex items-center justify-center text-white">
              <Menu size={22} />
            </button>
          </div>
        </header>

        {/* 재고 화면의 품목 전환 */}
        {view === 'list' && (
          <div className="md:hidden flex gap-1 mx-4 mt-4 p-1 rounded-2xl border border-[#E3E8F4] dark:border-[#333]" role="group" aria-label="품목 선택">
            {[{ name: 'all', label: '전체' }, ...CATEGORIES].map(({ name, label = name }) => (
              <button key={name} aria-pressed={selectedCategory === name} onClick={() => navigateTo('list', name)} className={`flex-1 rounded-xl text-[13px] font-bold ${selectedCategory === name ? 'bg-brand text-white' : 'text-gray-500'}`}>{label}</button>
            ))}
          </div>
        )}

        {/* PC 상단 바 */}
        <header className="hidden md:flex h-14 shrink-0 items-center justify-end px-10 sticky top-0 bg-white/80 dark:bg-[#121212]/80 backdrop-blur-md z-10">
          <button onClick={() => setIsSidePanelOpen(true)} className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold">
            <Plus size={16} />상품 등록
          </button>
        </header>

        {/* 콘텐츠 — 모바일은 하단 탭 바 높이만큼 pb 확보 */}
        <div className="app-content px-4 pt-4 pb-20 md:px-10 md:pt-8 md:pb-8 lg:px-14 lg:pt-10 max-w-7xl mx-auto w-full">
          {children}
        </div>
      </main>

      {/* --- 모바일 하단 탭 바 --- */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#181818] border-t border-[#E3E8F4] dark:border-[#2F2F2F] flex items-stretch h-16 safe-area-pb">
        <BottomTabItem icon={<LayoutDashboard size={22} />} label="홈" active={view === 'dashboard'} onClick={() => setView('dashboard')} />
        <BottomTabItem icon={<Package size={22} />} label="재고" active={view === 'list'} onClick={() => navigateTo('list', selectedCategory)} />
        <div className="flex-1 flex justify-center">
          <button aria-label="상품 등록" onClick={() => setIsSidePanelOpen(true)} className="-mt-5 w-14 h-14 rounded-2xl bg-brand text-white flex items-center justify-center shadow-lg shadow-blue-900/30">
            <Plus size={26} />
          </button>
        </div>
        <BottomTabItem icon={<ShoppingCart size={22} />} label="위시" active={view === 'wishlist'} onClick={() => setView('wishlist')} />
        <BottomTabItem icon={<Calendar size={22} />} label="가계부" active={view === 'ledger' || view === 'calendar'} onClick={() => setView('ledger')} />
      </nav>

      <RegistrationPanel
        isOpen={isSidePanelOpen}
        onClose={() => setIsSidePanelOpen(false)}
        selectedPlace={selectedPlace}
        currentCategory={currentCategory}
        mode={view === 'wishlist' ? 'wishlist' : 'inventory'}
        onInventoryCreated={onInventoryCreated}
        onWishlistCreated={onWishlistCreated}
      />
    </div>
  );
}
