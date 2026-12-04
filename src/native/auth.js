import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { supabase } from '../supabaseClient';

export const authRedirectUrl = () => Capacitor.isNativePlatform()
  ? 'com.checkgo.app://auth/callback'
  : window.location.origin;

export async function startOAuth(provider) {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: authRedirectUrl(), skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('로그인 URL을 받지 못했습니다.');
  if (Capacitor.isNativePlatform()) await Browser.open({ url: data.url });
  else window.location.assign(data.url);
}

let exchangingCode = null;
let completedCode = null;
export async function handleAuthUrl(rawUrl) {
  const url = new URL(rawUrl);
  if (url.protocol !== 'com.checkgo.app:' || url.hostname !== 'auth' || url.pathname !== '/callback') return;
  const code = url.searchParams.get('code');
  if (code && (code === exchangingCode || code === completedCode)) return;
  try {
    const error = url.searchParams.get('error_description') || url.searchParams.get('error');
    if (error) throw new Error(error);
    if (!code) return;
    exchangingCode = code;
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;
    completedCode = code;
  } catch (error) {
    alert(`로그인을 완료하지 못했습니다. 로그인 버튼을 눌러 다시 시작해주세요.\n${error.message}`);
  } finally {
    exchangingCode = null;
    if (Capacitor.getPlatform() === 'ios') await Browser.close().catch(() => {});
  }
}
