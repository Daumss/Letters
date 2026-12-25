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

function cspPlugin(command) {
  const directives = {
    'default-src': "'self'",
    'base-uri': "'self'",
    'object-src': "'none'",
    'frame-ancestors': "'none'",
    'form-action': "'self'",
    'img-src': "'self' data: blob:",
    // 개발 모드에서만 Vite/React Refresh 인라인 프리앰블을 허용한다.
    'script-src': command === 'serve' ? "'self' 'unsafe-inline'" : "'self'",
    'style-src': "'self' 'unsafe-inline'",
    'font-src': "'self' data:",
    'connect-src': command === 'serve' ? "'self' ws: wss:" : "'self'",
    'referrer': 'no-referrer',
  };
  const content = Object.entries(directives).map(([k, v]) => `${k} ${v}`).join('; ');
  return {
    name: 'letter-csp',
    transformIndexHtml(html) {
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${content}">`);
    },
  };
}

export default defineConfig(({ command }) => ({
  //  logLevel: 'warn',
  plugins: [react(), cspPlugin(command)],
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
}))

