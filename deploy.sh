#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# One-command deploy to a remote Linux server via SSH + Docker Compose
#
# Usage:
#   ./deploy.sh <user@host>
#   ./deploy.sh <user@host> [remote-dir]      # relative to $HOME on remote
#
# Prerequisites (local):
#   - rsync, ssh
#   - .env file in project root  (never committed)
#   - .p8 key file in ./keys/    (never committed)
#
# Prerequisites (remote):
#   - Docker + Docker Compose plugin
#     Install: curl -fsSL https://get.docker.com | sh
#   - SSH access (key-based recommended)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

TARGET="${1:-}"
REMOTE_SUBDIR="${2:-testflight-invite}"   # relative to $HOME on the remote

if [[ -z "$TARGET" ]]; then
  echo "Usage: ./deploy.sh user@host [remote-dir]"
  exit 1
fi

# ── Helpers ───────────────────────────────────────────────────────────────────
log() { echo -e "\033[1;36m▶  $*\033[0m"; }
ok()  { echo -e "\033[1;32m✔  $*\033[0m"; }
die() { echo -e "\033[1;31m✖  $*\033[0m" >&2; exit 1; }

# ── Preflight checks ──────────────────────────────────────────────────────────
[[ -f ".env" ]] || die ".env not found — copy .env.example and fill in your values"
[[ -d "keys" ]] || die "keys/ directory not found — put your .p8 file inside it"
ls keys/*.p8 &>/dev/null || die "No .p8 file found in keys/ — add your App Store Connect private key"
command -v rsync >/dev/null 2>&1 || die "rsync is required (brew install rsync  /  apt install rsync)"

# ── Prepare remote directories ────────────────────────────────────────────────
log "Preparing remote directories on $TARGET"
# Use single-quotes around the remote command so $HOME expands on the server
ssh "$TARGET" 'mkdir -p $HOME/'"$REMOTE_SUBDIR"'/keys $HOME/'"$REMOTE_SUBDIR"'/data'

# ── Sync source code (secrets and data excluded) ──────────────────────────────
log "Syncing source code → $TARGET:~/$REMOTE_SUBDIR"
rsync -az --delete \
  --exclude='.env' \
  --exclude='keys/' \
  --exclude='data/' \
  --exclude='node_modules/' \
  --exclude='.git/' \
  --exclude='*.p8' \
  --exclude='data.db*' \
  . "$TARGET:"'$HOME'"/$REMOTE_SUBDIR/"

# ── Sync secrets (no --delete so the DB volume is never touched) ──────────────
log "Syncing .env and keys/"
rsync -az .env  "$TARGET:"'$HOME'"/$REMOTE_SUBDIR/.env"
rsync -az keys/ "$TARGET:"'$HOME'"/$REMOTE_SUBDIR/keys/"

# Set strict permissions; use find so an empty keys/ dir doesn't cause errors
ssh "$TARGET" '
  chmod 600 $HOME/'"$REMOTE_SUBDIR"'/.env
  find $HOME/'"$REMOTE_SUBDIR"'/keys -type f -exec chmod 600 {} +
'

# ── Build image and restart container ─────────────────────────────────────────
log "Building image and restarting container on $TARGET"
ssh "$TARGET" '
  set -e
  cd $HOME/'"$REMOTE_SUBDIR"'
  docker compose build --pull
  docker compose up -d --remove-orphans
  docker compose ps
'

# Detect the PORT from .env for the success message
APP_PORT=$(grep -E '^PORT=' .env 2>/dev/null | cut -d= -f2 | tr -d ' ' || echo "3000")
APP_PORT="${APP_PORT:-3000}"

ok "Deployment complete!"
ok "  Invite page : http://$TARGET:$APP_PORT"
ok "  Admin panel : http://$TARGET:$APP_PORT/\$(grep -E '^ADMIN_PATH=' .env 2>/dev/null | cut -d= -f2 | tr -d ' ' || echo admin)"
