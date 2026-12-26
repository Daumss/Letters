require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const pool = require('./config/db');
const { requireAuth, requireAdmin } = require('./bridge/auth');
const { getAllowedOrigins, requireOrigin } = require('./bridge/security');
const { publicMessage, errorStatus } = require('./utils/http');
const authRoutes = require('./routes/authRoutes');
const invitationRoutes = require('./routes/invitationRoutes');
const meRoutes = require('./routes/meRoutes');
const letterRoutes = require('./routes/letterRoutes');
const peopleRoutes = require('./routes/peopleRoutes');
const adminRoutes = require('./routes/adminRoutes');
const pushRoutes = require('./routes/pushRoutes');

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

if (!process.env.AUTH_TOKEN_SECRET && !process.env.COOKIE_SECRET) {
  console.error('AUTH_TOKEN_SECRET(또는 COOKIE_SECRET) 환경변수가 필요합니다.');
  process.exit(1);
}
if (isProd && (!process.env.PUBLIC_ORIGIN || !process.env.DB_PASSWORD)) {
  console.error('운영 환경에서는 PUBLIC_ORIGIN과 DB_PASSWORD가 필요합니다.');
  process.exit(1);
}

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
    },
  },
  referrerPolicy: { policy: 'no-referrer' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
}));

app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());
app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    const allowed = getAllowedOrigins();
    if (allowed.size === 0 || allowed.has(origin)) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Authorization'],
}));

app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(requireOrigin);

app.use('/api/auth', authRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/me', requireAuth, meRoutes);
app.use('/api/letters', requireAuth, letterRoutes);
app.use('/api/people', requireAuth, peopleRoutes);
app.use('/api/admin', requireAuth, requireAdmin, adminRoutes);
app.use('/api/push', requireAuth, pushRoutes);

// 운영 이미지에서는 빌드된 프론트엔드를 같은 서버에서 제공한다.
const publicDir = path.join(__dirname, '../public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, _next) => {
  const status = errorStatus(err);
  const message = publicMessage(err);
  if (status >= 500) {
    console.error(err);
  } else {
    console.warn('[request-error]', status, message);
  }
  res.status(status).json({ error: message });
});

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
  process.exit(1);
});

const server = app.listen(PORT, () => {
  console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
});

const gracefulShutdown = (signal) => {
  console.log(`\n[${signal}] 수신: 서버를 안전하게 종료합니다...`);
  server.close(async () => {
    console.log('HTTP 서버 종료 완료.');
    try {
      await pool.end();
      console.log('PostgreSQL 연결 풀 종료 완료.');
      process.exit(0);
    } catch (err) {
      console.error('DB 연결 종료 중 에러:', err);
      process.exit(1);
    }
  });
  setTimeout(() => {
    console.error('강제 종료 진행 (타임아웃)');
    process.exit(1);
  }, 10000);
};

process.on('SIGHUP', () => gracefulShutdown('SIGHUP'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
