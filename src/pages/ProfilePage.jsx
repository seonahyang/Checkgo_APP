import { Avatar } from '../components/ui';
import { showToast } from '../components/toast.js';
import React, { useState, useRef, useEffect } from 'react';
import { Camera } from 'lucide-react';

// 🚨 중요: supabaseClient 파일 경로가 맞는지 꼭 확인해줘! (예: '../supabaseClient' 또는 './supabaseClient')
import { policy } from '../services/policyClient.js';
import { supabase } from '../supabaseClient'; 

export default function ProfilePage() {
  const [error,setError]=useState('');
  const saving=useRef(false);
  const [profileImage, setProfileImage] = useState(null); 
  const [imageFile, setImageFile] = useState(null); 
  const [nickname, setNickname] = useState(''); 
  const [fullName, setName] = useState(''); 
  const [email, setEmail] = useState(''); 
  const [isLoading, setIsLoading] = useState(false); // 저장 중 버튼 잠금을 위한 상태

  // 숨겨진 input 태그를 조종
  const fileInputRef = useRef(null); 
 
  // --- 1. 수퍼베이스에서 내 정보 불러오기 ---
  useEffect(() => {
    const fetchUserProfile = async () => {
      try {
        // 수퍼베이스에 로그인된 유저 정보 가져오기
        const { data: { user }, error } = await supabase.auth.getUser();

        if (error) throw error;

        if (user) {
          setEmail(user.email);
          // user_metadata 안에 저장된 이름, 닉네임, 사진 URL을 꺼내옵니다.
          setName(user.user_metadata?.full_name || user.user_metadata?.name || '');
          setNickname(user.user_metadata?.nickname || '');

          const photo=await policy.profilePhoto();setProfileImage(photo.url);
        }
      } catch (error) {
        setError(error.message);
      }
    };

    fetchUserProfile();
  }, []);

  // --- 2. 로직 함수 ---
 
  // 사진 변경 버튼을 클릭했을 때 실행되는 함수
  const handleProfileClick = () => {
    fileInputRef.current.click();
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0]; 
    
    if (file) {
      // 1. 나중에 수퍼베이스 Storage에 올릴 진짜 파일 보관
      setImageFile(file);

      // 2. 화면에 바로 띄워주기 위해 미리보기 임시 주소 생성
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfileImage(reader.result); 
      };
      reader.readAsDataURL(file);
    }
  };

  // 🚀 수퍼베이스에 변경사항 진짜 저장하기
 // 🚀 수퍼베이스에 변경사항 진짜 저장하기
  const handleSave = async () => {
    if(saving.current)return; saving.current=true;setError('');
    try {
      setIsLoading(true); // 저장 시작! 버튼 비활성화
      if(imageFile) await policy.uploadProfilePhoto(imageFile);
      const {error:updateError}=await supabase.auth.updateUser({data:{full_name:fullName,nickname}});
      if (updateError) throw updateError;

      setProfileImage((await policy.profilePhoto()).url);
      window.dispatchEvent(new Event('checkgo:profile-updated'));
      showToast('프로필을 저장했어요');
      setImageFile(null); // 저장 성공했으니 파일 보관함 비우기

    } catch (error) {
      console.error('저장 중 오류:', error);
      setError(error.message);
    } finally {
      setIsLoading(false); saving.current=false;
    }
  };

  // --- 3. UI 렌더링 ---
  const input = 'mt-1.5 w-full h-[52px] px-4 rounded-[14px] border border-[#E3E8F4] dark:border-gray-700 text-[15px] font-normal text-[#14213D] dark:text-white bg-white dark:bg-[#2A2A2A]';
  const caption = 'block text-xs font-bold text-gray-500';
  return (
    <div className="max-w-md mx-auto px-1 flex flex-col gap-[18px] min-h-[calc(100dvh-188px)]">
      <h1 className="text-[22px] font-extrabold">프로필 설정</h1>{error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" ref={fileInputRef} onChange={handleImageChange} disabled={isLoading} />
      <div className="flex flex-col items-center gap-2.5">
        <div className="relative">
          <Avatar src={profileImage} className="w-[104px] h-[104px]" />
          <button aria-label="사진 변경" onClick={handleProfileClick} disabled={isLoading} className="absolute -right-1.5 -bottom-1 w-11 h-11 rounded-full border-[3px] border-white dark:border-[#121212] bg-blue-50 dark:bg-[#252B3D] text-brand dark:text-blue-300 flex items-center justify-center"><Camera size={18} /></button>
        </div>
        <span className="text-[13px] text-gray-500">사진 변경 (JPG·PNG·WebP, 5MB 이하)</span>
        <button disabled={isLoading} className="text-sm underline min-h-11" onClick={async()=>{setIsLoading(true);try{await policy.useSocialProfilePhoto();setImageFile(null);setProfileImage((await policy.profilePhoto()).url);window.dispatchEvent(new Event('checkgo:profile-updated'));}catch(e){setError(e.message);}finally{setIsLoading(false);}}}>소셜 프로필 사진 사용</button>
      </div>
      <label className={caption}>이메일 (계정)<input type="email" value={email} readOnly className={`${input} !bg-[#F6F7FB] dark:!bg-[#222] !text-gray-500`} /></label>
      <label className={caption}>이름<input value={fullName} onChange={(e) => setName(e.target.value)} placeholder="이름을 입력하세요" disabled={isLoading} className={input} /></label>
      <label className={caption}>닉네임 (선택)<input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="사용할 닉네임을 입력하세요" disabled={isLoading} className={input} /></label>
      <div className="flex-1" />
      <button onClick={handleSave} disabled={isLoading} className="h-[52px] rounded-[14px] bg-brand text-white font-extrabold disabled:opacity-50">{isLoading ? '저장 중...' : '변경사항 저장'}</button>
    </div>
  );
}
