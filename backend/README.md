# CheckGo Receipt OCR API

기존 `feat/yk-backend`를 NAVER Cloud CLOVA OCR 영수증 인식 API를 사용하는
OCR 전용 서버로 정리한 디렉터리입니다.

```bash
npm install
cp .env.example .env
npm run start:dev
```

`backend/.env`에 CLOVA OCR 콘솔에서 발급한 값을 입력합니다.

```dotenv
CLOVA_OCR_INVOKE_URL=발급받은_영수증_OCR_Invoke_URL
CLOVA_OCR_SECRET=발급받은_Secret_Key
```

## API

`POST /receipt/upload`

- Content-Type: `multipart/form-data`
- 파일 필드: `file`
- 이미지 최대 크기: 4MB (앱은 전송 전에 이미지 압축 시도)

```bash
curl -F "file=@test-receipt.png" http://localhost:3000/receipt/upload
```

응답:

```json
{
  "shop": "페이히어 카페",
  "purchasedAt": "2024-08-21",
  "items": [
    {
      "name": "Americano",
      "brand": "",
      "category": "식료품",
      "quantity": 1,
      "unit": "개",
      "price": 5000,
      "lineTotal": 5000
    }
  ],
  "confidence": 83,
  "warnings": []
}
```


## 기존 Production 서버와 Capacitor 앱 연결

기존 서버: `https://check-go-ocr-api.vercel.app/receipt/upload`.
새 프로젝트를 만들지 않고 기존 Vercel OCR 프로젝트를 사용합니다.
웹은 루트 `vercel.json`의 `/api/receipt/upload` 프록시를 그대로 사용합니다.

### 계정 소유자가 할 작업

1. Vercel Dashboard에서 위 도메인이 연결된 OCR 프로젝트를 선택합니다.
2. Settings → Environment Variables에서 Production의 `FRONTEND_ORIGIN`을 수정합니다.
   기존 허용 주소는 유지하고 `capacitor://localhost,https://localhost`를 추가합니다.
   예: `https://check-go-app.vercel.app,http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost,https://localhost`
3. `CLOVA_OCR_INVOKE_URL`, `CLOVA_OCR_SECRET`은 **백엔드 프로젝트에만** 유지합니다.
   프런트엔드의 `VITE_` 변수나 Git에 복사하지 않습니다. 채팅에 키를 보낼 필요도 없습니다.
4. Deployments에서 현재 Production 배포의 Redeploy를 실행합니다. 환경변수 변경만으로
   기존 실행 배포가 갱신되지는 않습니다. 배포 완료 후 Production 도메인이 새 배포를 가리키는지 확인합니다.
5. 아래 요청이 204와 해당 `Access-Control-Allow-Origin`을 반환하는지 확인합니다.

```sh
curl -i -X OPTIONS -H 'Origin: https://localhost' -H 'Access-Control-Request-Method: POST' https://check-go-ocr-api.vercel.app/receipt/upload
curl -i -X OPTIONS -H 'Origin: capacitor://localhost' -H 'Access-Control-Request-Method: POST' https://check-go-ocr-api.vercel.app/receipt/upload
```

로컬 `src/cors.ts`에도 두 앱 Origin을 명시적으로 허용했습니다. 배포 코드가
`FRONTEND_ORIGIN`을 지원하지 않는 이전 버전이면 이 변경을 기존 배포 소스에 반영해야 합니다.
현재 작업 트리 전체를 무조건 main에 덮어쓰지 말고, 팀의 배포 브랜치와 Root Directory
설정을 확인해 OCR 변경만 반영하세요. 로컬에는 Vercel 프로젝트 연결이 없어 원격 설정을 변경하지 않았습니다.

### 앱 설정과 검증

프런트엔드 `.env.local`에 다음 **공개 URL만** 넣고 다시 빌드·동기화합니다.

```dotenv
VITE_NATIVE_RECEIPT_API_URL=https://check-go-ocr-api.vercel.app/receipt/upload
```

```sh
npm run build
npx cap sync
```

이 변수는 앱에만 적용됩니다. `VITE_RECEIPT_API_URL`은 기존 웹/앱 공통 재정의 옵션으로
유지합니다. 앱 URL을 지정하지 않으면 기존 공통 옵션을 사용합니다.

앱에서 테스트 장소 선택 → 갤러리 → 영수증 선택 → 분석 결과 확인·수정 → 저장 순서로
검증합니다. 자동 등록은 기본 해제되어 있습니다. 구매 등록 후 재고 증가, 구매 가계부와
홈의 선택 장소 구매액 증가를 확인하며 소비금액에는 더하지 않습니다.
실제 영수증의 개인정보가 필요하지 않으므로 검증에는 합성 영수증을 사용할 수 있습니다.

참고: https://vercel.com/docs/environment-variables/managing-environment-variables
