require('dotenv').config();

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

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));

// Session
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'change-me-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }, // 24h
  })
);

// Rate limiting
app.use('/api/invite', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { ok: false, message: '请求过于频繁，请稍后再试' },
}));
app.use('/api/remove', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { ok: false, message: '请求过于频繁，请稍后再试' },
}));

// Determine whether APP_LOGO_URL is a remote URL or a local file path
function isRemoteUrl(s) {
  return /^https?:\/\//i.test(s);
}

// Serve a local logo file at a stable internal path
app.get('/api/app-logo', (req, res) => {
  const raw = (process.env.APP_LOGO_URL || '').trim();
  if (!raw || isRemoteUrl(raw)) return res.status(404).end();
  const abs = path.isAbsolute(raw) ? raw : path.join(__dirname, raw);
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
