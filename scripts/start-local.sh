#!/usr/bin/env bash
set -uo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT=3200
URL="http://localhost:${PORT}"
PAGE_URL="http://127.0.0.1:${PORT}/"

# Ensure Node/pnpm from nvm are on PATH in non-interactive WSL shells
if [ -d "/home/taifrahaman/.nvm/versions/node/v24.22.1/bin" ]; then
  export PATH="/home/taifrahaman/.nvm/versions/node/v24.22.1/bin:${PATH}"
elif [ -s "${HOME}/.nvm/nvm.sh" ]; then
  # shellcheck source=/dev/null
  . "${HOME}/.nvm/nvm.sh"
fi

open_browser() {
  if command -v cmd.exe >/dev/null 2>&1; then
    cmd.exe /c start "${URL}" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "${URL}" >/dev/null 2>&1 || true
  fi
}

cd "${PROJECT_DIR}"

# Stop any previous Next.js dev server for this project before starting fresh
if pgrep -f "next dev" >/dev/null 2>&1 || pgrep -f "next-server" >/dev/null 2>&1; then
  echo "Stopping existing Next.js server..."
  pkill -f "next dev" >/dev/null 2>&1 || true
  pkill -f "next-server" >/dev/null 2>&1 || true
  sleep 1
fi

rm -f "${PROJECT_DIR}/.next/dev/lock"

# Wait until `/` finishes compiling and returns 200 before opening the browser
(
  for _ in $(seq 1 60); do
    if curl -fsS --max-time 15 "${PAGE_URL}" >/dev/null 2>&1; then
      open_browser
      exit 0
    fi
    sleep 1
  done
) &

echo "Starting Dorkari Sourcing at ${URL} (browser will open once ready)..."
pnpm dev
EXIT_CODE=$?

if [ "${EXIT_CODE}" -ne 0 ]; then
  echo ""
  echo "Server exited with error code ${EXIT_CODE}."
  read -r -p "Press Enter to close..."
fi

exit "${EXIT_CODE}"
