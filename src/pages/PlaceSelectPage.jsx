import { useState, useRef, useEffect } from 'react';
import { Plus, ShoppingCart, X, Check, Pencil, Home, School, Briefcase, Building2, TreePine, Car, Heart, Star, Coffee } from 'lucide-react';

import { Confirm, ToastHost } from '../components/ui';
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
  'bg-blue-600', 'bg-blue-500', 'bg-green-500', 'bg-violet-500', 'bg-red-500',
  'bg-orange-500', 'bg-pink-500', 'bg-yellow-500', 'bg-teal-500',
];

const TYPES = [
  ['home', '집'], ['dorm', '기숙사'], ['office', '회사'], ['other', '기타'], ['custom', '직접 입력'],
];

export default function PlaceSelectPage({ PLACES, setSelectedPlace, setView, addPlace, updatePlace, deletePlace, loading, error, onRetry }) {
  const [showHidden, setShowHidden] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteName, setDeleteName] = useState('');
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState(null); // 편집 중인 장소
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('Home');
  const [selectedColor, setSelectedColor] = useState('bg-blue-600');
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
    if (target) {
      savingRef.current=true; setSaving(true);
      try {
        await updatePlace(target,{name,iconKey:selectedIcon,color:selectedColor,hidden:!!target.hidden_at});
        showToast('장소 정보를 저장했어요');setShowModal(false);
      } catch(error){setFormError(error.message);} finally {savingRef.current=false;setSaving(false);}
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
      setSelectedColor('bg-blue-600');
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
    <main className="min-h-screen flex flex-col items-center justify-center gap-8 bg-white text-[#14213D] dark:bg-[#121212] dark:text-white px-6 py-7">
      <p className="text-[40px] font-extrabold tracking-tighter text-brand dark:text-white">Check <span className="text-blue-500">go.</span></p>
      <div className="flex gap-3 text-sm"><button className="min-h-11 px-3 rounded-full border" onClick={()=>setShowHidden(false)} aria-pressed={!showHidden}>사용 중인 장소</button><button className="min-h-11 px-3 rounded-full border" onClick={()=>setShowHidden(true)} aria-pressed={showHidden}>숨긴 장소 · 복원</button></div>
      <h1 className="text-lg font-bold text-gray-500 text-center">{editing ? '장소 수정' : '관리할 장소를 선택하세요'}</h1>
      {loading && <p role="status" className="mb-6">장소를 불러오는 중입니다.</p>}
      {error && <div role="alert" className="mb-6 p-4 rounded-xl bg-red-50 text-red-700 max-w-lg">{error}<button onClick={onRetry} className="block underline mt-2 min-h-11">목록 새로고침</button></div>}
      {!loading && !error && PLACES.length === 0 && <p className="mb-6 text-gray-500">아직 등록된 장소가 없습니다. 첫 장소를 추가해주세요.</p>}
      <div className="grid w-full max-w-[324px] grid-cols-3 gap-x-[18px] gap-y-[22px] justify-center">
        {PLACES.filter(place=>showHidden ? !!place.hidden_at : !place.hidden_at).map(place => (
          <button key={place.id} onClick={() => {
              if (!editing && !place.hidden_at) { setSelectedPlace(place); setView('dashboard'); return; }
              setTarget(place); setName(place.name); setSelectedIcon(place.iconKey); setSelectedColor(place.color); setFormError(''); setShowModal(true);
            }}
            className="flex flex-col items-center gap-2.5 min-w-0 rounded-[22px] focus-visible:outline-2 focus-visible:outline-blue-500"
            aria-label={`${place.name} ${editing ? '편집' : '선택'}`}>
            <span className={`w-full aspect-square rounded-[22px] flex items-center justify-center ${place.color || 'bg-blue-600'} text-white relative`}>{place.icon}{editing && <span className="absolute inset-0 rounded-[22px] bg-[#0A1228]/60 flex items-center justify-center"><Pencil size={26} /></span>}</span>
            <span className="text-[13px] font-bold break-keep">{place.name}</span>
          </button>
        ))}
        <button ref={addButtonRef} disabled={loading} onClick={() => { setTarget(null); setName(''); setSelectedIcon('Home'); setSelectedColor('bg-blue-600'); setFormError(''); setShowModal(true); }}
          className="flex flex-col items-center gap-2.5 disabled:opacity-50" aria-label="장소 추가">
          <span className="w-full aspect-square rounded-[22px] flex items-center justify-center bg-blue-50 dark:bg-gray-800 text-brand dark:text-blue-300"><Plus size={32} /></span>
          <span className="text-[13px] font-bold break-keep">추가</span>
        </button>
        <button disabled={loading || !PLACES.length} onClick={() => setEditing(value => !value)} className="flex flex-col items-center gap-2.5 disabled:opacity-50">
          <span className="w-full aspect-square rounded-[22px] flex items-center justify-center bg-blue-50 dark:bg-gray-800 text-brand dark:text-blue-300">{editing ? <Check size={30} /> : <Pencil size={28} />}</span>
          <span className="text-[13px] font-bold break-keep">{editing ? '완료' : '변경'}</span>
        </button>
      </div>
      <button onClick={() => setView('wishlist')} className="flex items-center gap-2.5 h-12 px-[22px] rounded-full border border-[#E3E8F4] dark:border-gray-800 font-bold">
        <ShoppingCart size={18} />위시리스트 바로가기
      </button>
      <ToastHost />

      <dialog ref={dialogRef} aria-labelledby="add-place-title" onCancel={event => { event.preventDefault(); close(); }}
        className="mt-auto mb-0 mx-auto w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-t-[28px] bg-white dark:bg-[#1E1E1E] text-gray-900 dark:text-white p-6 shadow-2xl backdrop:bg-black/50">
        <form onSubmit={handleAdd}>
          <div className="flex items-center justify-between mb-6">
            <h2 id="add-place-title" className="text-lg font-bold">{target ? '장소 편집' : '장소 추가'}</h2>
            <button type="button" disabled={saving} onClick={close} aria-label="닫기" className="min-h-11 min-w-11 flex items-center justify-center"><X size={22} /></button>
          </div>
          <label className="block text-sm font-bold text-gray-500 dark:text-gray-400 mb-2" htmlFor="place-name">장소 이름</label>
          <input id="place-name" required maxLength={80} value={name} disabled={saving} onChange={event => setName(event.target.value)} placeholder="예: 할머니 댁"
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
          {target && <div className="grid grid-cols-2 gap-2 mt-3">
            <button type="button" disabled={saving} className="min-h-11 rounded-xl bg-blue-50 text-blue-700 text-sm" onClick={async()=>{
              setSaving(true);try{await updatePlace(target,{name:target.name,iconKey:target.iconKey,color:target.color,hidden:!target.hidden_at});setShowModal(false);}catch(e){setFormError(e.message);}finally{setSaving(false);}
            }}>{target.hidden_at?'장소 복원':'장소 숨기기'}</button>
            <button type="button" disabled={saving} className="min-h-11 rounded-xl bg-red-50 text-red-700 text-sm" onClick={()=>{setDeleting(target);setDeleteName('');setFormError('');setShowModal(false);}}>영구 삭제</button>
          </div>}
        </form>
        <ToastHost />
      </dialog>
      {deleting && <Confirm title="장소 영구 삭제" message="이 장소의 재고·구매·소비·위시리스트와 가계부·캘린더 기록이 삭제되며 복구할 수 없습니다. 장소 이름을 입력해주세요." busy={saving} onCancel={()=>{if(!saving)setDeleting(null);}} onConfirm={async()=>{
        if(deleteName!==deleting.name){setFormError('장소 이름이 일치하지 않습니다.');return;}
        setSaving(true);try{await deletePlace(deleting);setDeleting(null);setShowModal(false);showToast('장소를 삭제했어요');}catch(e){setFormError(e.message);}finally{setSaving(false);}
      }}><input aria-label="삭제할 장소 이름" value={deleteName} disabled={saving} onChange={e=>setDeleteName(e.target.value)} className="w-full border rounded-xl p-3 mt-3" />{formError&&<p role="alert" className="text-red-600 text-sm">{formError}</p>}</Confirm>}
    </main>
  );
}
