import { startOAuth } from '../native/auth';
import React, { useState } from 'react';
import kakaoLogo from '../assets/kakao.png';
import googleLogo from '../assets/google.png';
import { supabase } from '../supabaseClient';

const input = 'w-full h-12 px-4 rounded-2xl border border-[#E3E8F4] dark:bg-[#2A2A2A] dark:border-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm';

const LoginPage = ({ setView }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthProvider, setOauthProvider] = useState('');

  const handleLogin = async () => {
    if (!email || !password) {
      alert('이메일과 비밀번호를 입력해주세요.');
      return;
    }

    setIsSubmitting(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        alert(`로그인 실패: ${error.message}`);
        return;
      }

      setView('place-select');
    } catch (error) {
      console.error('로그인 오류:', error);
      alert('로그인 중 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOAuthLogin = async (provider) => {
    setOauthProvider(provider);

    try {
      await startOAuth(provider);
      setOauthProvider('');
    } catch (error) {
      console.error(`${provider} 로그인 오류:`, error);
      alert(`${provider} 로그인 실패: ${error.message}`);
      setOauthProvider('');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-brand text-gray-900 dark:text-white">
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-white">
        <h1 className="text-[40px] font-extrabold tracking-tighter">Check <span className="text-[#93C5FD]">go.</span></h1>
        <p className="mt-2 text-sm text-white/75">모든 곳의 재고를 한눈에</p>
      </div>
      <div className="w-full max-w-md mx-auto rounded-t-[28px] md:rounded-[28px] md:mb-12 bg-white dark:bg-[#1E1E1E] px-6 pt-7 pb-8 space-y-3">
        <input type="email" aria-label="이메일" placeholder="이메일" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        <input type="password" aria-label="비밀번호" placeholder="비밀번호" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !isSubmitting) handleLogin(); }} className={input} />
        <button onClick={handleLogin} disabled={isSubmitting} className="w-full h-13 min-h-12 rounded-2xl bg-brand text-white font-extrabold disabled:opacity-60">
          {isSubmitting ? '로그인 중...' : '로그인'}
        </button>
        <button onClick={() => handleOAuthLogin('kakao')} disabled={!!oauthProvider} className="flex w-full min-h-12 items-center justify-center gap-2.5 rounded-2xl bg-[#FEE500] text-[#191919] font-bold disabled:opacity-60">
          <img src={kakaoLogo} alt="" className="w-5 h-5 object-contain" />카카오로 계속하기
        </button>
        <button onClick={() => handleOAuthLogin('google')} disabled={!!oauthProvider} className="flex w-full min-h-12 items-center justify-center gap-2.5 rounded-2xl border border-[#E3E8F4] dark:border-gray-700 font-bold disabled:opacity-60">
          <img src={googleLogo} alt="" className="w-5 h-5 object-contain" />Google로 계속하기
        </button>
        <div className="text-sm text-center text-gray-500 font-medium">
          계정이 없으신가요?{" "}
          <button 
            onClick={() => setView('signup')} 
            className="text-brand dark:text-blue-300 cursor-pointer hover:underline font-bold"
          >
            회원가입
          </button>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
