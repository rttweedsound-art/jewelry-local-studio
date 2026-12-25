#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo ""
echo "  =========================================="
echo "    Jewelry Local Studio (100% Local PC)"
echo "  =========================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "  [!] Node.js is not installed."
  echo "  Please install Node.js 20 LTS or newer from https://nodejs.org"
  echo "  then run Start-Mac-Linux.command again."
  read -r -p "Press Enter to exit..."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "  [1/2] Installing desktop dependencies for first launch..."
  npm install
fi

echo "  [2/2] Starting Jewelry Local Studio desktop app..."
npm run desktop
