# TestFlight Invite

> A self-hosted web service that lets beta testers sign up for your TestFlight group by entering their Apple ID — no manual work required.

**[中文文档 →](./README.zh.md)**

---

## Features

| | |
|---|---|
| **One-click sign-up** | Users enter their Apple ID (+ optional nickname); the invitation is sent automatically or queued for admin review |
| **Self-service removal** | Testers can leave the beta group themselves, with optional reason & feedback |
| **Auto-approve toggle** | Enable to call the App Store Connect API immediately on submission; disable to hold requests for manual review |
| **Admin dashboard** | Approve, retry, reject, or delete records; real-time stats; one-click CSV export |
| **Custom admin path** | Change `/admin` to any slug (e.g. `/manage`) to reduce exposure |
| **App branding** | Custom name and logo (remote URL or local file path) configurable via `.env` |
| **Dark mode** | Follows system preference; user can override to light / dark / system |
| **Bilingual UI** | Chinese and English, auto-detected from the browser, switchable in-page |
| **Confetti on success** | Powered by [canvas-confetti](https://github.com/catdad/canvas-confetti) |
| **Docker-ready** | One-command local run; `deploy.sh` for one-command remote deployment |

---

## Requirements

- **Node.js 18+** (or Docker)
- An [App Store Connect API Key](https://appstoreconnect.apple.com/access/integrations/api) with **App Manager** role
- Your app's **App ID** and **Beta Group ID**

---

## Quick Start

### Local — Node.js

```bash
# 1. Clone & install
git clone https://github.com/your-username/testflight-invite.git
cd testflight-invite
npm install

# 2. Configure
cp .env.example .env
#  → open .env and fill in your values

# 3. Place your .p8 private key
mkdir keys
cp ~/Downloads/AuthKey_XXXXXXXXXX.p8 keys/

# 4. Run
npm run dev      # development (auto-restarts on file changes)
npm start        # production
```

Open <http://localhost:3000> for the invite page.
Admin panel: <http://localhost:3000/admin> (or whatever `ADMIN_PATH` you configured).

### Local — Docker

```bash
cp .env.example .env    # fill in your values
mkdir -p keys data
cp ~/Downloads/AuthKey_XXXXXXXXXX.p8 keys/

docker compose up -d
```

---

## One-Command Remote Deployment

> **Remote prerequisite:** Docker + Docker Compose plugin
> Install with: `curl -fsSL https://get.docker.com | sh`

```bash
./deploy.sh user@your-server.com

# deploy to a custom directory
./deploy.sh user@your-server.com /opt/testflight-invite
```

What the script does:

1. `rsync` source code to the server (excludes `.env`, `keys/`, `data/`, `node_modules/`)
2. Syncs `.env` and `keys/` separately with `chmod 600`
3. Ensures the `data/` directory exists on the remote
4. Runs `docker compose build --pull && docker compose up -d --remove-orphans`

---

## Configuration

Copy `.env.example` → `.env` and fill in all required fields.

### Server

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP listen port |
| `SESSION_SECRET` | — | **Required.** Random string for session encryption (`openssl rand -hex 32`) |

### Admin

| Variable | Default | Description |
|----------|---------|-------------|
| `ADMIN_PASSWORD` | — | **Required.** Dashboard login password |
| `ADMIN_PATH` | `admin` | URL slug for the admin panel. `manage` → `/manage` |

### App Branding

| Variable | Default | Description |
|----------|---------|-------------|
| `APP_NAME` | `TestFlight 内测` | Page title and heading shown to users |
| `APP_LOGO_URL` | _(empty)_ | App icon on the invite page. Accepts a remote URL (`https://…`) or a local path (`./assets/icon.png`). Leave blank to use the default SVG. |

### Invite Behaviour

| Variable | Default | Description |
|----------|---------|-------------|
| `AUTO_APPROVE` | `false` | `true` → invite via App Store Connect API immediately on submission. `false` → save as pending; admin must click **Approve**. Can also be toggled live from the admin dashboard without a server restart. |

### App Store Connect API

| Variable | Description |
|----------|-------------|
| `ASC_API_KEY_ID` | Key ID from **App Store Connect → Users and Access → Integrations → API Keys** |
| `ASC_ISSUER_ID` | Issuer ID shown on the same page |
| `ASC_PRIVATE_KEY_PATH` | Path to the `.p8` file, e.g. `./keys/AuthKey_XXXXXXXXXX.p8` |
| `ASC_APP_ID` | Your app's numeric App ID (found under App Information in App Store Connect) |
| `ASC_BETA_GROUP_ID` | Beta group ID — see below |

#### Finding your Beta Group ID

```bash
curl -H "Authorization: Bearer <your-jwt>" \
  "https://api.appstoreconnect.apple.com/v1/apps/<ASC_APP_ID>/betaGroups"
```

The `id` field in the response is your `ASC_BETA_GROUP_ID`.

---

## Project Structure

```
testflight-invite/
├── server.js              # Express entry point, middleware, /api/config
├── db.js                  # SQLite setup, auto-migration, prepared statements
├── appstore.js            # App Store Connect API client (ES256 JWT + HTTPS)
├── routes/
│   ├── invite.js          # POST /api/invite   POST /api/remove
│   └── admin.js           # Admin pages, REST API, settings endpoints
├── views/
│   ├── index.html         # User-facing invite page
│   ├── admin-login.html   # Admin login
│   └── admin.html         # Admin dashboard
├── public/
│   ├── style.css          # Shared styles (CSS variables, dark / light theme)
│   └── i18n.js            # zh / en translation strings
├── keys/                  # .p8 private key — git-ignored, mounted read-only in Docker
├── data/                  # SQLite database — git-ignored, persisted as Docker volume
├── Dockerfile
├── docker-compose.yml
├── deploy.sh              # One-command remote deploy via rsync + SSH
└── .env.example           # Configuration template
```

---

## API Reference

### Public

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Invite page |
| `GET` | `/api/config` | Returns `appName`, `appLogoUrl`, `autoApprove` (no secrets) |
| `POST` | `/api/invite` | Submit Apple ID for an invitation |
| `POST` | `/api/remove` | Self-remove Apple ID from the beta group |

**POST /api/invite** — body:
```json
{ "email": "user@example.com", "nickname": "optional" }
```

**POST /api/remove** — body:
```json
{
  "email": "user@example.com",
  "reason": "no_longer | too_many_bugs | changed_mind | other",
  "feedback": "optional free text"
}
```

### Admin (prefix = `/<ADMIN_PATH>`, session required)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/<path>` | Dashboard |
| `GET` | `/<path>/login` | Login page |
| `POST` | `/<path>/login` | Authenticate |
| `POST` | `/<path>/logout` | Log out |
| `GET` | `/<path>/api/invites` | List records (optional `?status=`) |
| `POST` | `/<path>/api/invites/:id/approve` | Approve / retry — calls App Store Connect API |
| `PUT` | `/<path>/api/invites/:id/status` | Manually set status |
| `DELETE` | `/<path>/api/invites/:id` | Remove from TestFlight group + delete record |
| `GET` | `/<path>/api/export` | Download all records as UTF-8 BOM CSV |
| `GET` | `/<path>/api/settings` | Read runtime settings |
| `PUT` | `/<path>/api/settings` | Update runtime settings (e.g. `{ "autoApprove": true }`) |

---

## Invite Status Flow

```
User submits
     │
     ├─ AUTO_APPROVE=true ──► [App Store Connect API]
     │                               ├─ success → invited ✓
     │                               └─ failure → failed  ✗  (admin can retry)
     │
     └─ AUTO_APPROVE=false ─► pending
                                  │
                         Admin clicks Approve
                                  │
                         [App Store Connect API]
                                  ├─ success → invited ✓
                                  └─ failure → failed  ✗
```

Additional statuses: `rejected` (admin), `removed` (self-removal or admin delete).

---

## Production Deployment Checklist

### Required before going live

| Item | Detail |
|------|--------|
| **HTTPS** | Always run behind a TLS-terminating reverse proxy (Nginx/Caddy). Never expose port 3000 directly. |
| **SESSION_SECRET** | Generate with `openssl rand -hex 32`. The server refuses to start if it's missing or uses the placeholder value. |
| **COOKIE_SECURE** | Set `COOKIE_SECURE=true` in `.env` when behind HTTPS so the session cookie is marked `Secure`. |
| **Firewall** | Allow only ports 80 and 443 from the internet. Block 3000. |
| **ADMIN_PATH** | Use a non-obvious slug (e.g. a random word). The login route is also rate-limited (5 attempts / 15 min per IP). |
| **ADMIN_PASSWORD** | Use a strong password (≥ 16 random characters). `openssl rand -base64 16` |

### Reverse proxy (Nginx example)

```nginx
server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    location / {
        proxy_pass         http://127.0.0.1:3000;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

> **`trust proxy`** is already enabled in `server.js` so rate limiting and session security work correctly behind a proxy. If you expose the app **directly** to the internet without a proxy, remove `app.set('trust proxy', 1)` from `server.js`.

### Rate limits

| Endpoint | Limit |
|----------|-------|
| `POST /api/invite` | 10 requests / 15 min / IP |
| `POST /api/remove` | 5 requests / 15 min / IP |
| `POST /<ADMIN_PATH>/login` | 5 attempts / 15 min / IP |

### Security features summary

- `.env`, `keys/`, `data/` are git-ignored and excluded from Docker images via `.dockerignore`
- Session cookies: `httpOnly`, `sameSite: strict`, optionally `secure`
- Security headers on every response: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`
- Request body size capped at 32 KB
- Input length limits: email ≤ 254 chars, nickname ≤ 50 chars, feedback ≤ 500 chars
- CSV export sanitized against formula injection
- `/api/app-logo` restricted to image file extensions only
- All admin API routes require a valid session; unauthenticated JSON requests get `401`

---

## License

MIT
