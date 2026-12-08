import { useState, useRef, useEffect } from 'react';
import { Plus, ShoppingCart, X, Check, Pencil, Home, School, Briefcase, Building2, TreePine, Car, Heart, Star, Coffee } from 'lucide-react';

import { ToastHost } from '../components/ui';
import { notReady } from '../components/styles.js';
import { showToast } from '../components/toast.js';

const ICON_OPTIONS = [
  { key: 'Home',      el: <Home size={28} /> },
  { key: 'School',    el: <School size={28} /> },
  { key: 'Briefcase', el: <Briefcase size={28} /> },
  { key: 'Building2', el: <Building2 size={28} /> },
  { key: 'TreePine',  el: <TreePine size={28} /> },
  { key: 'Car',       el: <Car size={28} /> },
  { key: 'Heart',     el: <Heart size={28} /> },
  { key: 'Star',      el: <Star size={28} /> },
  { key: 'Coffee',    el: <Coffee size={28} /> },
];

const COLOR_OPTIONS = [
  'bg-blue-500', 'bg-green-500', 'bg-violet-500', 'bg-red-500',
  'bg-orange-500', 'bg-pink-500', 'bg-yellow-500', 'bg-teal-500',
];

const TYPES = [
  ['home', '집'], ['dorm', '기숙사'], ['office', '회사'], ['other', '기타'], ['custom', '직접 입력'],
];

export default function PlaceSelectPage({ PLACES, setSelectedPlace, setView, addPlace, updateAppearance, loading, error, onRetry }) {
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState(null); // 편집 중인 장소
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('Home');
  const [selectedColor, setSelectedColor] = useState('bg-blue-500');
  const [type, setType] = useState('home');
  const [customType, setCustomType] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const savingRef = useRef(false);
  const dialogRef = useRef(null);
  const addButtonRef = useRef(null);

  useEffect(() => {
    if (showModal) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [showModal]);

  const close = () => {
    if (savingRef.current) return;
    setShowModal(false);
    addButtonRef.current?.focus();
  };
  const handleAdd = async (event) => {
    event.preventDefault();
    if (savingRef.current) return;
    setFormError('');
    // 이름 변경·삭제는 백엔드 작업 뒤에 연결한다. 아이콘·색상은 이 기기에 저장한다.
    if (target) {
      updateAppearance(target, { iconKey: selectedIcon, color: selectedColor });
      showToast('아이콘과 색상을 저장했어요');
      setShowModal(false);
      return;
    }
    if (PLACES.some(place => place.name === name.trim())) {
      setFormError('이미 같은 이름의 장소가 있습니다. 다른 이름을 입력해주세요.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await addPlace({ name, placeType: type === 'custom' ? customType : type, iconKey: selectedIcon, color: selectedColor });
      setSelectedIcon('Home');
      setSelectedColor('bg-blue-500');
      setName('');
      setType('home');
      setCustomType('');
      setShowModal(false);
      addButtonRef.current?.focus();
    } catch (failure) {
      setFormError(failure.message || '장소를 저장하지 못했습니다.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-white text-gray-900 dark:bg-[#121212] dark:text-white px-6 py-12">
      <p className="text-[28px] font-extrabold tracking-tighter text-brand dark:text-white mb-6">Check <span className="text-blue-500">go.</span></p>
      <h1 className="text-xl md:text-3xl font-bold mb-8 md:mb-14 tracking-tight text-center">{editing ? '장소 수정' : '관리할 장소를 선택하세요'}</h1>
      {loading && <p role="status" className="mb-6">장소를 불러오는 중입니다.</p>}
      {error && <div role="alert" className="mb-6 p-4 rounded-xl bg-red-50 text-red-700 max-w-lg">{error}<button onClick={onRetry} className="block underline mt-2 min-h-11">목록 새로고침</button></div>}
      {!loading && !error && PLACES.length === 0 && <p className="mb-6 text-gray-500">아직 등록된 장소가 없습니다. 첫 장소를 추가해주세요.</p>}
      <div className="grid grid-cols-3 md:flex md:flex-wrap gap-3 md:gap-10 justify-center w-full max-w-xs md:max-w-none">
        {PLACES.map(place => (
          <button key={place.id} onClick={() => {
              if (!editing) { setSelectedPlace(place); setView('dashboard'); return; }
              setTarget(place); setName(place.name); setSelectedIcon(place.iconKey); setSelectedColor(place.color); setFormError(''); setShowModal(true);
            }}
            className="group cursor-pointer text-center relative min-w-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-blue-500"
            aria-label={`${place.name} ${editing ? '편집' : '선택'}`}>
            <span className={`w-full aspect-square md:w-40 md:h-40 rounded-2xl ${place.color || 'bg-blue-500'} flex items-center justify-center text-white mb-3 md:mb-5 group-hover:ring-8 group-hover:ring-gray-100 dark:group-hover:ring-gray-800 transition-all transform group-hover:scale-105 shadow-2xl`}>{place.icon}</span>
            <span className="block text-xs md:text-xl font-bold text-gray-400 group-hover:text-black dark:group-hover:text-white transition-colors break-words">{place.name}</span>
          </button>
        ))}
        <button ref={addButtonRef} disabled={loading} onClick={() => { setTarget(null); setName(''); setSelectedIcon('Home'); setSelectedColor('bg-blue-500'); setFormError(''); setShowModal(true); }}
          className="group cursor-pointer text-center min-w-0 rounded-2xl disabled:opacity-50" aria-label="장소 추가">
          <span className="w-full aspect-square md:w-40 md:h-40 rounded-2xl bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-300 mb-3 md:mb-5 group-hover:bg-gray-100 dark:group-hover:bg-gray-700 transition-all shadow-inner"><Plus size={40} className="md:hidden" /><Plus size={54} className="hidden md:block" /></span>
          <span className="text-xs md:text-xl font-bold text-gray-300">추가</span>
        </button>
        <button disabled={loading || !PLACES.length} onClick={() => setEditing(value => !value)} className="group cursor-pointer text-center min-w-0 rounded-2xl disabled:opacity-50">
          <span className="w-full aspect-square md:w-40 md:h-40 rounded-2xl bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-400 mb-3 md:mb-5">{editing ? <Check size={36} /> : <Pencil size={32} />}</span>
          <span className="text-xs md:text-xl font-bold text-gray-400">{editing ? '완료' : '변경'}</span>
        </button>
      </div>
      <button onClick={() => setView('wishlist')} className="mt-12 md:mt-24 flex items-center gap-3 px-6 md:px-8 py-3 md:py-4 border-2 border-gray-100 dark:border-gray-800 rounded-full hover:bg-gray-50 dark:hover:bg-gray-800 transition-all shadow-sm font-bold text-gray-600 dark:text-gray-300 group text-sm md:text-base">
        <ShoppingCart size={18} />위시리스트 바로가기
      </button>
      <ToastHost />

      <dialog ref={dialogRef} aria-labelledby="add-place-title" onCancel={event => { event.preventDefault(); close(); }}
        className="m-auto w-[calc(100%_-_2rem)] max-w-sm max-h-[85dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#1E1E1E] text-gray-900 dark:text-white p-6 shadow-2xl backdrop:bg-black/50">
        <form onSubmit={handleAdd}>
          <div className="flex items-center justify-between mb-6">
            <h2 id="add-place-title" className="text-lg font-bold">{target ? '장소 편집' : '장소 추가'}</h2>
            <button type="button" disabled={saving} onClick={close} aria-label="닫기" className="min-h-11 min-w-11 flex items-center justify-center"><X size={22} /></button>
          </div>
          <label className="block text-sm font-bold text-gray-500 dark:text-gray-400 mb-2" htmlFor="place-name">장소 이름</label>
          <input id="place-name" required maxLength={80} value={name} disabled={saving} readOnly={!!target} onClick={() => { if (target) notReady(); }} onChange={event => setName(event.target.value)} placeholder="예: 할머니 댁"
            className="w-full px-4 py-2.5 mb-5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-base font-medium focus:outline-none focus:ring-2 focus:ring-blue-500" />
          {!target && <>
          <label className="block text-sm font-bold text-gray-500 dark:text-gray-400 mb-2" htmlFor="place-type">장소 유형</label>
          <select id="place-type" value={type} disabled={saving} onChange={event => setType(event.target.value)} className="w-full border rounded-xl p-3 mb-5 bg-white dark:bg-[#1E1E1E] text-base">
            {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {type === 'custom' && <>
            <label className="block text-sm font-bold text-gray-500 dark:text-gray-400 mb-2" htmlFor="place-custom-type">유형 직접 입력</label>
            <input id="place-custom-type" required maxLength={40} disabled={saving} value={customType} onChange={event => setCustomType(event.target.value)} placeholder="예: 연구실"
              className="w-full px-4 py-2.5 mb-5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-base font-medium focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </>}
          </>}
            <div className="mb-5">
              <label className="block text-sm font-bold text-gray-500 dark:text-gray-400 mb-2">아이콘</label>
              <div className="grid grid-cols-5 gap-2">
                {ICON_OPTIONS.map(({ key, el }) => (
                  <button
                    type="button" disabled={saving} aria-label={`아이콘 ${key}`} aria-pressed={selectedIcon === key} key={key}
                    onClick={() => setSelectedIcon(key)}
                    className={`p-2.5 rounded-xl flex items-center justify-center transition-all ${
                      selectedIcon === key
                        ? 'bg-blue-500 text-white shadow-md scale-105'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                    }`}
                  >
                    {el}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-bold text-gray-500 dark:text-gray-400 mb-2">색상</label>
              <div className="flex flex-wrap gap-2">
                {COLOR_OPTIONS.map(color => (
                  <button
                    type="button" disabled={saving} aria-label={`색상 ${color}`} aria-pressed={selectedColor === color} key={color}
                    onClick={() => setSelectedColor(color)}
                    className={`w-9 h-9 rounded-full ${color} transition-all ${
                      selectedColor === color ? 'ring-4 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>

          {formError && <p role="alert" className="text-sm text-red-600 mb-4">{formError}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={saving} onClick={close} className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-h-11">취소</button>
            <button type="submit" disabled={saving || !name.trim() || (type === 'custom' && !customType.trim())} className="flex-1 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed min-h-11">{saving ? '저장 중…' : target ? '저장' : '추가'}</button>
          </div>
          {target && <button type="button" onClick={notReady} className="w-full mt-2 min-h-11 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm font-bold text-gray-500">삭제</button>}
        </form>
        <ToastHost />
      </dialog>
    </main>
  );
}
