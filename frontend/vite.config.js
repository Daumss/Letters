import { defineConfig, createLogger } from 'vite'
import react from '@vitejs/plugin-react'

// Vite 기본 로거 생성 및 hmr update 로그 필터링 설정
const logger = createLogger()
const originalInfo = logger.info

logger.info = (msg, options) => {
  if (msg.includes('hmr update')) {
    return // hmr update 로그는 무시
  }
  originalInfo(msg, options)
}

export default defineConfig({
  //  logLevel: 'warn',
  plugins: [react()],
  customLogger: logger, // 커스텀 로거 적용
  server: {
    proxy: {
      // /api로 시작하는 요청을 3000번 백엔드 서버로 우회
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})

