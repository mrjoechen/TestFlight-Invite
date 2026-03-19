# TestFlight Invite

**[中文文档](./README.zh.md)**

A self-hosted TestFlight beta invitation service. Users submit their Apple ID to join your beta group — the server handles the App Store Connect API calls automatically.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

---

## Features

- **Invite flow** — users submit their Apple ID (+ optional nickname) to request access
- **Auto-approve** — optionally call the App Store Connect API immediately on submission, or hold for admin review
- **Self-removal** — users can remove their own Apple ID from the beta group at any time
- **Admin dashboard** — view all submissions, filter by status, approve / reject / delete, export CSV
- **i18n** — Chinese & English, auto-detected from browser language, manually switchable
- **Dark mode** — follows system theme, manually overridable
- **Configurable** — app name, logo, admin path, and auto-approve are all environment variables

## Project Structure

```
testflight-invite/
├── server.js               # Express entry point
├── db.js                   # SQLite database (better-sqlite3)
├── appstore.js             # App Store Connect API client (JWT auth)
├── routes/
│   ├── invite.js           # POST /api/invite   POST /api/remove
│   └── admin.js            # Admin dashboard routes (configurable path)
├── views/
│   ├── index.html          # Public invite page
│   ├── admin.html          # Admin dashboard
│   └── admin-login.html    # Admin login
├── public/
│   ├── style.css           # Shared styles (CSS variables + dark mode)
│   └── i18n.js             # zh / en translations
├── .env.example            # Configuration template
└── package.json
```

## Quick Start

### 1. Clone & install

```bash
git clone https://github.com/YOUR_USERNAME/testflight-invite.git
cd testflight-invite
npm install
```

### 2. Configure

```bash
cp .env.example .env
```

Edit `.env`:

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `SESSION_SECRET` | Session encryption key — use a long random string | — |
| `ADMIN_PASSWORD` | Admin dashboard password | — |
| `ADMIN_PATH` | Admin panel URL path segment | `admin` |
| `APP_NAME` | App name shown on the invite page | `TestFlight 内测` |
| `APP_LOGO_URL` | App icon — remote URL **or** local file path (absolute/relative) | *(default SVG)* |
| `AUTO_APPROVE` | `true` = call API on submission; `false` = admin must approve | `false` |
| `ASC_API_KEY_ID` | App Store Connect API Key ID | — |
| `ASC_ISSUER_ID` | App Store Connect Issuer ID | — |
| `ASC_PRIVATE_KEY_PATH` | Path to the downloaded `.p8` private key | — |
| `ASC_APP_ID` | Your App ID in App Store Connect | — |
| `ASC_BETA_GROUP_ID` | Target beta group ID | — |

**Getting App Store Connect credentials:**

1. Go to [App Store Connect → Users and Access → Integrations → API Keys](https://appstoreconnect.apple.com/access/integrations/api), create an API Key, and download the `.p8` file.
2. Find your `ASC_BETA_GROUP_ID` by querying:
   ```
   GET https://api.appstoreconnect.apple.com/v1/apps/{appId}/betaGroups
   ```

### 3. Run

```bash
# Production
npm start

# Development (auto-restart on file changes, requires Node.js 18.11+)
npm run dev
```

- Invite page: `http://localhost:3000`
- Admin panel: `http://localhost:3000/<ADMIN_PATH>`

## How It Works

### Auto-approve enabled (`AUTO_APPROVE=true`)

```
User submits Apple ID
  → Saved to DB (pending)
  → App Store Connect API called immediately
      POST /v1/betaTesters  →  create tester & add to group
      POST /v1/betaTesterInvitations  →  send invitation email
  → Status updated to "invited" (or "failed" on error)
```

### Manual review (`AUTO_APPROVE=false`)

```
User submits Apple ID
  → Saved to DB (pending)
Admin logs in → clicks "Approve"
  → App Store Connect API called
  → Status updated to "invited" (or "failed")
```

### Self-removal

```
User clicks "Leave Beta" at the bottom of the invite page
  → Enters Apple ID, selects reason, optionally leaves feedback
  → Confirms removal
  → Server removes tester from beta group via API
  → Status updated to "removed"
```

## API Reference

### Public endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Invite page |
| `POST` | `/api/invite` | Submit Apple ID for an invitation |
| `POST` | `/api/remove` | Self-remove from beta group |
| `GET` | `/api/config` | Page config (app name, logo, auto-approve flag) |

### Admin endpoints (require session auth, path prefix = `ADMIN_PATH`)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/<path>` | Admin dashboard |
| `GET` | `/<path>/login` | Login page |
| `POST` | `/<path>/login` | Authenticate |
| `POST` | `/<path>/logout` | Log out |
| `GET` | `/<path>/api/invites` | List submissions (supports `?status=` filter) |
| `POST` | `/<path>/api/invites/:id/approve` | Approve / retry (calls ASC API) |
| `PUT` | `/<path>/api/invites/:id/status` | Update status (e.g. reject) |
| `DELETE` | `/<path>/api/invites/:id` | Delete record + remove from beta group |
| `GET` | `/<path>/api/export` | Export all records as CSV |
| `GET` | `/<path>/api/settings` | Get runtime settings |
| `PUT` | `/<path>/api/settings` | Update runtime settings (auto-approve toggle) |

## Submission Statuses

| Status | Meaning |
|--------|---------|
| `pending` | Submitted, awaiting admin action |
| `invited` | API call succeeded, invitation email sent |
| `failed` | API call failed (retryable) |
| `rejected` | Rejected by admin |
| `removed` | Removed from beta group |

## Security Notes

- `.env` and `.p8` private key files are excluded by `.gitignore` — **never commit them**
- `data.db` (and WAL files) are also excluded — they contain real user data
- Use a long random string for `SESSION_SECRET` in production
- Rate limiting is applied to `/api/invite` (10 req / 15 min) and `/api/remove` (5 req / 15 min)
- Consider running behind a reverse proxy (Nginx / Caddy) with HTTPS in production

## License

MIT
