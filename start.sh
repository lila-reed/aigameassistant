#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ENTRY="$PROJECT_DIR/server/scripts/main.js"
if [[ ! -f "$ENTRY" ]]; then
    echo "Error: server/scripts/main.js was not found in aigameassistant." >&2
    exit 1
fi
for tool in node npm; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        echo "Error: install Node.js 26 with npm and ensure both are on PATH." >&2
        exit 1
    fi
done

cd "$PROJECT_DIR"
node "server/lilanode/scripts/initialize_workspace.cjs"
PORT="${PORT:-$(node -p "require('./server/config/main.json').port")}"
if [[ "${1:-}" == "--foreground" ]]; then
    exec node "$ENTRY"
fi

mkdir -p "$PROJECT_DIR/.bin"
LOG_FILE="$PROJECT_DIR/.bin/server.log"
nohup node "$ENTRY" >"$LOG_FILE" 2>&1 </dev/null &
echo "AI Game Assistant started. Log: $LOG_FILE"
if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://127.0.0.1:$PORT" >/dev/null 2>&1 &
fi
