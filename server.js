require('dotenv').config();

// Fail fast if SESSION_SECRET is not set (or still uses the example placeholder)
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === 'your-random-session-secret') {
  console.error('[FATAL] SESSION_SECRET is not set. Run: openssl rand -hex 32');
  process.exit(1);
}

const express = require('express');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

const inviteRoutes = require('./routes/invite');
const makeAdminRouter = require('./routes/admin');
const { getSetting } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Normalize admin path: keep only safe characters, fall back to 'admin'
const rawAdminPath = (process.env.ADMIN_PATH || 'admin').replace(/[^a-zA-Z0-9_-]/g, '') || 'admin';
const ADMIN_PATH = '/' + rawAdminPath;

// Trust the first reverse proxy so rate limiters and req.ip see the real client IP.
// Remove this line if the app is exposed directly to the internet (no Nginx/Caddy).
app.set('trust proxy', 1);

// ── Security headers ──────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0'); // modern browsers handle this; explicit 0 disables legacy mode
  next();
});

// Middleware
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Session
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 24 * 60 * 60 * 1000, // 24h
      httpOnly: true,
      sameSite: 'strict',
      // Set secure:true when behind HTTPS (recommended in production)
      secure: process.env.COOKIE_SECURE === 'true',
    },
  })
);

// ── Rate limiting ─────────────────────────────────────────────────────────────
const rl = (max, windowMs = 15 * 60 * 1000) =>
  rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false,
    message: { ok: false, message: '请求过于频繁，请稍后再试' } });

app.use('/api/invite', rl(10));   // 10 submissions per 15 min per IP
app.use('/api/remove', rl(5));    // 5 removals per 15 min per IP

// Admin login rate limit applied in makeAdminRouter (needs adminPath), see routes/admin.js

// ── Logo serving ──────────────────────────────────────────────────────────────
const ALLOWED_IMG_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico']);

function isRemoteUrl(s) {
  return /^https?:\/\//i.test(s);
}

// Serve a local logo file at a stable path, restricted to image extensions only
app.get('/api/app-logo', (req, res) => {
  const raw = (process.env.APP_LOGO_URL || '').trim();
  if (!raw || isRemoteUrl(raw)) return res.status(404).end();
  const abs = path.isAbsolute(raw) ? raw : path.join(__dirname, raw);
  if (!ALLOWED_IMG_EXTS.has(path.extname(abs).toLowerCase())) {
    return res.status(400).send('Invalid file type');
  }
  if (!fs.existsSync(abs)) return res.status(404).send('Logo file not found');
  res.sendFile(abs);
});

// Public config endpoint (safe — no secrets)
app.get('/api/config', (req, res) => {
  const autoApproveRow = getSetting.get('auto_approve');
  const raw = (process.env.APP_LOGO_URL || '').trim();
  // Expose a usable URL to the client:
  //   - remote URL  → pass through as-is
  //   - local path  → rewrite to /api/app-logo
  //   - empty       → ''
  const appLogoUrl = raw
    ? (isRemoteUrl(raw) ? raw : '/api/app-logo')
    : '';
  res.json({
    appName: process.env.APP_NAME || 'TestFlight 内测',
    appLogoUrl,
    autoApprove: autoApproveRow?.value === 'true',
  });
});

// Routes
app.use(inviteRoutes);
app.use(makeAdminRouter(ADMIN_PATH));

// Serve public invite page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`TestFlight invite server running at http://localhost:${PORT}`);
  console.log(`Admin panel: http://localhost:${PORT}${ADMIN_PATH}`);
});
