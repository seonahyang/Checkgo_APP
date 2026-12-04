import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { supabase } from '../supabaseClient';
import { handleAuthUrl } from './auth';

// Registered once before React mounts; handles both warm and cold OAuth returns.
export async function initializeNative() {
  if (!Capacitor.isNativePlatform()) return;
  document.documentElement.classList.add('native-app');
  await App.addListener('appUrlOpen', ({ url }) => { void handleAuthUrl(url); });
  await App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
  await App.addListener('backButton', () => {
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (dialog) {
      const event = new Event('cancel', { cancelable: true });
      if (dialog.dispatchEvent(event)) dialog.close();
      return;
    }
    const close = [...document.querySelectorAll('[data-native-back]')]
      .filter(node => node.getBoundingClientRect().width && node.getBoundingClientRect().left < innerWidth)
      .sort((a, b) => Number(b.dataset.nativeBack) - Number(a.dataset.nativeBack))[0];
    if (close) close.click();
    else window.dispatchEvent(new Event('checkgo:back'));
  });
  await Keyboard.addListener('keyboardWillShow', () => {
    document.documentElement.classList.add('keyboard-open');
  });
  await Keyboard.addListener('keyboardDidShow', () => {
    document.activeElement?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  await Keyboard.addListener('keyboardWillHide', () => {
    document.documentElement.classList.remove('keyboard-open');
  });
  supabase.auth.startAutoRefresh();
  const launch = await App.getLaunchUrl();
  if (launch?.url) await handleAuthUrl(launch.url);
}
