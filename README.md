# CheckGo Frontend

> 배포 사이트: [https://check-go-app.vercel.app](https://check-go-app.vercel.app)

## 실행

프런트:

```bash
npm ci
cp .env.example .env.local
# .env.local의 Supabase URL과 공개 키를 팀에서 전달받은 값으로 채운 뒤 실행
npm run dev
```

OCR 백엔드(별도 터미널):

```bash
cd backend
npm ci
npm run start:dev
```

프런트는 `http://localhost:5173`, OCR 서버는 `http://localhost:3000`에서
실행됩니다. `backend/.env`에는 CLOVA OCR의 Invoke URL과 Secret Key를
설정해야 합니다.

## 영수증 OCR 연동

프런트는 `multipart/form-data`의 `file` 필드로 영수증 이미지를 전송합니다.

- 개발 기본 URL: `/api/receipt/upload`
- Vite 프록시 대상: `RECEIPT_API_PROXY_TARGET` (기본값 `http://127.0.0.1:3000`)
- 별도 배포 API: `VITE_RECEIPT_API_URL`

백엔드는 아래 형태로 응답하는 것을 권장합니다. `store_name`, `product_name`,
`unit_price`, `line_total` 같은 snake_case 응답도 프런트에서 정규화합니다.

```json
{
  "shop": "이마트",
  "purchasedAt": "2026-06-18",
  "items": [
    {
      "name": "우유",
      "brand": "서울우유",
      "quantity": 2,
      "unit": "개",
      "price": 2800,
      "lineTotal": 5600
    }
  ]
}
```

Vercel Functions의 요청 본문 제한을 고려해 이미지는 최대 4MB까지 허용하며
프런트 요청 제한 시간은 60초, 백엔드의 CLOVA 요청 제한 시간은 30초입니다.

백엔드는 OCR 분석만 수행합니다. 사용자가 등록 화면에서 결과를 검수한 뒤
`Supabase에 저장`을 눌렀을 때 아래 테이블에 저장됩니다.

- `stores`
- `purchase_orders`
- `purchase_order_items`
- `stock_movements`
- `inventories`

Supabase 연결 정보는 `.env`의 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`로
설정합니다 (`.env.example` 참고).

새 Supabase 프로젝트는 SQL Editor에서 `supabase/00_schema.sql`(스키마, RLS,
Storage 버킷 포함)과 `supabase/01_master_data.sql`(카테고리/매장/상품)을
순서대로 한 번 실행한 후, `supabase/migrations/`의 두 SQL을 파일명 순서대로 검토·적용해야 현재 구매/소비 RPC와 원가 컬럼을 사용할 수 있습니다. 기존 공유 Supabase 프로젝트에는 이미 존재하는 스키마/RPC를 재실행하지 마세요. `04`~`07`번 파일은 1학기 변경 이력이며
`00_schema.sql`에 모두 반영되어 있습니다.

원본 영수증 이미지는 비공개 `receipt-images` Storage 버킷에 사용자별 경로로
저장됩니다.

## Vercel 배포

프런트와 OCR 백엔드는 같은 저장소에서 별도 Vercel 프로젝트로 배포합니다.

1. 백엔드 프로젝트의 Root Directory를 `backend`로 설정합니다.
2. 백엔드 환경 변수에 아래 값을 등록합니다.
   - `CLOVA_OCR_INVOKE_URL`
   - `CLOVA_OCR_SECRET`
   - `FRONTEND_ORIGIN` (배포된 프런트 주소)
3. 프런트 프로젝트의 Root Directory는 저장소 루트로 설정합니다.
4. 프런트 환경 변수 `VITE_RECEIPT_API_URL`에
   `https://백엔드주소/receipt/upload`를 등록합니다.
5. 환경 변수를 변경한 뒤에는 해당 프로젝트를 다시 배포합니다.

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Capacitor iOS / Android 앱

기존 React/Vite `dist`를 앱에 포함합니다. 웹은 `npm run dev`로 그대로 실행하며,
앱은 개발 서버 없이 실행됩니다. 앱 이름은 **첵고**, 앱 ID는 `com.checkgo.app`입니다.
DB, RLS, RPC 및 Supabase 프로젝트는 변경하지 않습니다.

### 실행

- Node 22 이상, Xcode 26 이상(iOS), Android SDK 36 및 **JDK 21**(Android)이 필요합니다.
- `npm ci` 후 기존 `.env.local`의 Supabase URL과 공개 anon/publishable 키를 사용합니다.
- `npm run build` → `npx cap sync` → `npx cap run ios` 또는 `npx cap run android`
- 단축 명령: `npm run ios`, `npm run android` (빌드와 sync 포함)
- IDE: `npm run ios:open`, `npm run android:open`
- iOS 프로젝트: `ios/App/App.xcodeproj` (Swift Package Manager)
- Android 프로젝트: `android/` (Gradle), 디버그 APK: `android/app/build/outputs/apk/debug/app-debug.apk`
- 소스나 환경변수를 수정하면 반드시 다시 build + sync 해야 합니다.
- 실제 iPhone 설치는 Xcode에서 개발 팀과 서명 설정이 필요합니다.

이 Mac은 기본 Java 및 Android Studio 내장 Java가 Gradle 8.14와 호환되지 않아,
설치된 JDK 21을 명시하여 Android 빌드를 검증했습니다:

```sh
JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home npm run android
```

다른 Mac에서는 설치된 JDK 21 경로로 바꿉니다. Android Studio의 Gradle JDK도 21로
설정합니다. `android/local.properties`의 `sdk.dir`는 로컬 SDK 경로이며 Git에 포함하지 않습니다.

### 인증과 외부 OAuth

이메일 로그인은 기존 `signInWithPassword`를 사용합니다. 앱은 WebView의 영속 저장소에
세션과 PKCE verifier를 저장하고 앱 활성화 시 토큰 갱신을 재개합니다.
웹 브라우저와 앱은 저장소가 서로 다르므로 각각 로그인해야 합니다.
앱 삭제 또는 앱 데이터 삭제 시 로컬 세션이 사라지는 것은 정상입니다.

Google/카카오/Apple 버튼은 앱에서 시스템 브라우저를 열고 아래 주소로 복귀합니다.

```text
com.checkgo.app://auth/callback
```

**Supabase Dashboard → Authentication → URL Configuration → Redirect URLs에 위 주소를
추가해야 합니다.** 현재 작업에서는 원격 Supabase 설정을 변경하지 않았습니다.
기존 웹 URL과 localhost 허용 주소는 유지하세요. 각 Provider도 Supabase에서 활성화되어
있어야 하며, Provider 콘솔의 콜백은 Supabase의 `https://<project>.supabase.co/auth/v1/callback`
주소를 사용합니다. 앱 custom scheme을 Provider의 Supabase 콜백 대신 넣지 마세요.

앱의 `appUrlOpen` 및 cold-start launch URL을 처리하고 `exchangeCodeForSession`으로
PKCE 코드를 교환합니다. 웹의 기존 OAuth 동작은 유지합니다. 새 로그인 흐름을 앱에서
시작하고 동일한 앱으로 돌아와야 합니다. 오래된 callback URL이나 이메일 링크를 재사용하지
마세요. 이메일 인증 링크도 앱 복귀 주소를 사용하므로 같은 기기에서 시작·완료 후 로그인합니다.
과거 `OAuth state has expired` 오류의 실제 원인은 과거 로그 없이 확정할 수 없으며,
현재 공급자별 실제 인증 검증은 별도로 필요합니다.

### 모바일 보완

- viewport-fit, iOS safe area 및 Android SystemBars inset CSS 적용
- 동적 화면 높이, 하단 탭의 홈 인디케이터 여백, 키보드 표시 시 탭 숨김
- 모바일 입력 글자 16px, 버튼 최소 44px, 다이얼로그 높이 제한
- Android 뒤로가기: 열린 dialog/카메라/등록 패널/메뉴를 먼저 닫고 상세 화면에서 홈으로,
  홈에서 장소 선택으로 이동합니다. 로그인·장소 선택 화면에서는 그대로 유지합니다.
- 영수증 파일 입력은 기존 HTML 파일 선택을 사용하고 카메라 권한 설명/선언을 추가했습니다.

앱에는 Vite/Vercel `/api` 프록시가 없습니다. 영수증 OCR은 빌드 전에 `.env.local`의
`VITE_NATIVE_RECEIPT_API_URL`에 기기에서 접근 가능한 **전체 HTTPS 업로드 URL**을 지정해야 합니다.
이 앱 전용 변수는 웹의 기존 `/api` 프록시를 유지합니다. 기존 공통 `VITE_RECEIPT_API_URL`도 지원합니다.
백엔드 CORS는 앱 Origin인 `capacitor://localhost`(iOS), `https://localhost`(Android)를
허용해야 합니다. 설정이 없으면 앱에서 안내 메시지를 표시하며 직접 입력 등록은 유지합니다.
Supabase 요청은 기존 HTTPS SDK 요청을 사용하며 OCR과 별개입니다.

### 검증 상태 (2026-12-05 재검증)

- 공유 기준 브랜치 `codex/rpc-ledger`; 기존 변경 보존. 검증·앱 전환 과정에서 DB/RPC를 변경하지 않았습니다.
- Supabase Auth 설정 조회 HTTP 200, 이메일 로그인 활성화 확인.
- `npm run build` → `npx cap sync`: 통과 (500 kB 초과 번들 경고는 남음).
- iOS Simulator 빌드·설치·실행 및 로그인 화면 확인: 통과 (iPhone 17 Pro / iOS 26.5).
- Android debug APK 빌드·설치·실행: 통과 (Pixel 7 에뮬레이터 / JDK 21).
- 기존 가계부·상품분석 계산 테스트 8개 통과.
- OCR 백엔드 CORS 테스트 12개 및 `npm run build` 통과.
- 기존 localhost 웹 HTTP 200 및 로그인 화면 표시 확인. 웹 로그인 이후 재검증은 별도.

사용자가 Android 앱에서 직접 이메일 로그인한 뒤, 앱 WebView의 실제 UI를 통해 아래
테스트를 수행했습니다. 테스트 데이터는 승인받은 별도 장소에만 생성했고 보존했습니다.

| 검증 항목 | 결과 |
| --- | --- |
| 이메일 로그인 | 실제 장소 목록 조회 및 장소 선택 화면 전환 확인 |
| 장소 추가/선택 | `앱 검증 2026-12-05` 생성·선택 성공 |
| 구매/재고 | `앱검증 생수 1205` 3개 × 1,000원 등록, 재고 3개 확인 |
| 사용 처리 | 빈 수량 거절, 2개 사용 성공, 남은 재고 1개 |
| 구매/소비 가계부 | 구매 3,000원 / 소비 2,000원, 날짜별·월별 내역 일치 |
| 캘린더 | 12월 5일 구매 3,000원·소비 2,000원 및 상세 내역 확인 |
| 상품 분석 | 재고 1개, 평균원가 1,000원, 구매 1회·사용 1회 확인 |
| 부족재고 | 테스트 상품 수량 1개로 표시 |
| 앱 강제 종료/재실행 | 로그인·선택 장소 복원, 소비 캘린더 기록 유지 |
| 모바일 레이아웃 | 검사 화면 폭 411px, 문서 폭 411px; Safe Area 상단 51px·하단 24px |
| 분석 모달 | 411×914 화면에서 모달 약 379×729px로 화면 내부 표시 |
| 키보드·스크롤 | Android 축소형 키보드에서 입력창 표시·하단 탭 숨김·등록 패널 세로 스크롤 확인 |
| 영수증 선택기 | Android 시스템 사진 선택기 실행 확인. 이미지 전달 및 OCR 업로드 완료는 미검증 |
| iOS 전체 기능·실기기 | 로그인 화면까지만 확인. 전체 흐름·전체 크기 키보드·사진/카메라 권한 검증 필요 |
| 소셜 로그인 | 팀원 외부 설정 진행 중; 이번 검증 대상 제외 |

### 확인된 문제와 남은 작업

1. 앱 `.env.local`에 공개 URL `VITE_NATIVE_RECEIPT_API_URL=https://check-go-ocr-api.vercel.app/receipt/upload`를
   설정했습니다. 웹의 `/api/receipt/upload` 프록시와 기존 공통 URL 재정의는 유지됩니다.
2. 배포된 OCR 서버는 기존 웹 Origin에 204, 두 앱 Origin에 500을 반환했습니다.
   로컬 `backend/src/cors.ts`에 두 앱 Origin을 추가했고 백엔드 전체 테스트 24개와 빌드를 통과했습니다.
   **Production의 CORS 반영은 아직 확인되지 않았습니다.** 계정 소유자가 환경변수 설정·재배포한 뒤
   앱에서 업로드를 다시 확인해야 합니다. 자세한 절차는 `backend/README.md`를 참고하세요.
   기존 서버에 합성 영수증을 전송한 실제 OCR 요청은 HTTP 201로 성공했고, 생수 2개 × 1,000원 = 2,000원을
   인식했습니다. 이것은 서버 OCR 검증이며 앱에서 이미지 선택부터 구매 저장까지의 완료를 뜻하지 않습니다.
3. 홈의 월 지출액은 기존 `getPurchaseLedger` 및 `getMonthlyPurchaseTotal`을 재사용하도록 수정했습니다.
   서버 쿼리에 선택 장소를 적용하며 구매 주문 총액만 합산합니다. 소비금액은 합산하지 않습니다.
   구매/사용 후 갱신 키, 장소 전환, 한국 시간 월 변경, 화면 복귀 시 조회를 갱신하고 실패는 재시도 상태로 표시합니다.
   Android 실제 홈에서 테스트 장소 3,000원, 본가 0원을 확인했습니다(테스트 장소 소비 2,000원 제외).
   유통기한·추천·공유 활동 예시는 제거하고 실제 연동 데이터가 없는 빈 상태로 대체했습니다.
   OCR 자동 등록 기본값은 해제하여 인식 → 결과 수정 → 저장 순서로 진행할 수 있습니다.
4. 로그아웃/재로그인, WebView 새로고침, 전체 크기 키보드 및 실기기 UI·파일 업로드 검증은 남아 있습니다.

설정 참고: [Capacitor 환경 요구사항](https://capacitorjs.com/docs/v8/getting-started/environment-setup),
[Supabase 네이티브 딥링크](https://supabase.com/docs/guides/auth/native-mobile-deep-linking).


## 팀원 작업 시작

```sh
git clone --branch codex/rpc-ledger https://github.com/seonahyang/Checkgo_APP.git
cd Checkgo_APP
git switch -c feat/frontend-design
npm ci
cp .env.example .env.local
# Supabase URL/공개 키를 별도로 전달받아 .env.local에 입력
npm run dev
```

기존 clone에서는 작업 중인 변경을 먼저 보존한 후 `git fetch origin`과
`git switch -c feat/frontend-design origin/codex/rpc-ledger`로 별도 작업 브랜치를 만듭니다.
로그인/앱 공통 파일(`src/auth/`, `src/supabaseClient.js`, `src/App.jsx`, `src/native/`)은
팀원과 변경 범위를 공유하세요. 앱 실행은 위 Capacitor 절차를 따릅니다.

`.env.local`, OCR Secret, 서명 인증서, 빌드 결과, 개인 IDE 설정과 검증 캡처는 공유하지 않습니다.
`.env.example`은 자리표시자이며 실제 인증 값은 별도로 설정해야 합니다.
`supabase/maintenance/`는 수동 관리용입니다. 설치·배포 때 실행하지 마세요.
**OCR 서버 CORS 재배포와 앱에서의 최종 OCR 구매 등록 검증은 미완료입니다.**

## 발표 통합본 재현

저장소 루트에서 Node 24와 npm을 사용합니다. 실제 .env.local과 서명 키, 빌드 결과물은 Git에 포함하지 않습니다.
.env.example을 참고해 VITE_SUPABASE_URL과 VITE_SUPABASE_ANON_KEY에 대상 프로젝트의 URL과 공개용 키를 설정합니다.
OCR은 웹의 VITE_RECEIPT_API_URL 및 앱의 VITE_NATIVE_RECEIPT_API_URL을 확인합니다.
Vite 환경변수는 빌드할 때 반영됩니다. 운영 연결 전에 해당 DB에 20261211~12 마이그레이션 네 개가 적용됐는지 확인합니다.
기존 운영 DB에 초기화 SQL이나 테스트 데이터를 실행하지 마세요.

```sh
npm ci
npm run lint
npm test
npx playwright install chromium
npm run test:browser
npm run test:db
npm run build
npx cap sync android
(cd android && ./gradlew assembleDebug)
```

브라우저 테스트는 5177 포트와 모의 API를 사용합니다. DB 테스트는 macOS/Linux에서 PostgreSQL 18의
initdb, pg_ctl, psql, createdb 및 Python 3가 필요합니다. 임시 클러스터는 전용 Unix 소켓에서만 실행하고 종료합니다.
Android는 JDK 21, Android SDK 및 ANDROID_HOME이 필요합니다. 웹은 dist, 테스트 APK는
android/app/build/outputs/apk/debug/app-debug.apk에 생성됩니다. 공개 배포 전 실기기 검증과 서명 설정이 별도로 필요합니다.
