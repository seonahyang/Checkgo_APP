import { showToast } from './toast.js';

export const card = 'rounded-[20px] border border-[#E3E8F4] dark:border-[#333]';
export const softButton = 'rounded-xl bg-blue-50 dark:bg-[#252B3D] text-brand dark:text-blue-300 font-extrabold disabled:opacity-40';
export const grayButton = 'rounded-xl bg-[#F3F4F6] dark:bg-[#252525] text-[#4B5563] dark:text-gray-300 font-extrabold disabled:opacity-40';
export const primaryButton = 'rounded-xl bg-brand text-white font-extrabold disabled:opacity-40';
export const field = 'w-full h-11 px-3 rounded-xl border border-[#E3E8F4] dark:border-[#333] bg-white dark:bg-[#1E1E1E] text-sm font-bold';

export const notReady = () => showToast('준비 중인 기능이에요');
