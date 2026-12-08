import { createElement, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { showToast, TOAST_EVENT } from './toast.js';

export const card = 'rounded-[20px] border border-[#E3E8F4] dark:border-[#333]';
export const softButton = 'rounded-xl bg-blue-50 dark:bg-[#252B3D] text-brand dark:text-blue-300 font-extrabold disabled:opacity-40';
export const grayButton = 'rounded-xl bg-[#F3F4F6] dark:bg-[#252525] text-[#4B5563] dark:text-gray-300 font-extrabold disabled:opacity-40';
export const primaryButton = 'rounded-xl bg-brand text-white font-extrabold disabled:opacity-40';
export const field = 'w-full h-11 px-3 rounded-xl border border-[#E3E8F4] dark:border-[#333] bg-white dark:bg-[#1E1E1E] text-sm font-bold';

export const notReady = () => showToast('준비 중인 기능이에요');

export function ToastHost() {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    let timer;
    const onToast = event => {
      clearTimeout(timer);
      setToast({ message: event.detail, key: Date.now() });
      timer = setTimeout(() => setToast(null), 2400);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => { clearTimeout(timer); window.removeEventListener(TOAST_EVENT, onToast); };
  }, []);
  if (!toast) return null;
  return (
    <div key={toast.key} role="status" className="toast-fade pointer-events-none fixed inset-x-0 bottom-28 z-[80] flex justify-center px-6">
      <span className="rounded-full bg-[#14213D] text-white text-sm font-bold px-5 py-3 text-center">{toast.message}</span>
    </div>
  );
}

export function Dialog({ title, onClose, children }) {
  return (
    <div className="safe-overlay fixed inset-0 z-[60] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-[#14213D]/45" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className="relative w-full max-w-sm max-h-full overflow-y-auto rounded-[22px] bg-white dark:bg-[#181818] p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-lg font-extrabold break-words min-w-0">{title}</h2>
          <button data-native-back="50" aria-label="닫기" onClick={onClose} className="w-11 h-11 shrink-0 flex items-center justify-center text-gray-500"><X size={22} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, message, busy, onCancel, onConfirm, children }) {
  return (
    <Dialog title={title} onClose={onCancel}>
      {message && <p className="text-[13px] text-gray-500">{message}</p>}
      {children}
      <div className="flex gap-2.5 mt-5">
        <button onClick={onCancel} className={`${grayButton} flex-1 h-12`}>취소</button>
        <button onClick={onConfirm} disabled={busy} className={`${primaryButton} flex-1 h-12`}>확인</button>
      </div>
    </Dialog>
  );
}

export const PageTitle = ({ icon, children }) => (
  <h1 className="flex items-center gap-2 text-[22px] font-extrabold tracking-tight">
    {createElement(icon, { size: 24, className: 'text-brand dark:text-blue-300' })}{children}
  </h1>
);

export const Avatar = ({ src, className = 'w-12 h-12' }) => src ? (
  <img src={src} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
) : (
  <span className={`${className} shrink-0 rounded-full overflow-hidden bg-blue-50 dark:bg-[#252B3D] block`}>
    <svg aria-hidden="true" viewBox="0 0 48 48" fill="#A9B6D3" className="w-full h-full"><circle cx="24" cy="18" r="10" /><path d="M5 48c0-11 8.5-17 19-17s19 6 19 17z" /></svg>
  </span>
);
