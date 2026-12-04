import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initializeNative } from './native/runtime'

void initializeNative().catch(() => {
  alert('앱 초기화에 실패했습니다. 앱을 완전히 종료한 뒤 다시 실행해주세요.')
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
