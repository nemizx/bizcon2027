#!/usr/bin/env bash
# Runs on the EC2 server. Called by GitHub Actions over SSH.
set -euo pipefail
APP_DIR="${APP_DIR:-$HOME/apps/bizcon2027}"
cd "$APP_DIR"
git fetch origin main
git reset --hard origin/main
npm ci
npm run build
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save
