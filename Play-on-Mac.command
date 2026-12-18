#!/bin/bash
# Private loopback-only preview. Closing this Terminal stops the server.
set -e
cd "$(dirname "$0")"
command -v python3 >/dev/null || { echo "Install Python 3 from python.org, then try again."; exit 1; }
PORT=8765
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port $PORT is in use. Close the previous preview before restarting."; exit 1
fi
python3 -m http.server "$PORT" --bind 127.0.0.1 &
PID=$!
trap 'kill "$PID" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$PID"
open "http://127.0.0.1:$PORT/"
echo "Close this Terminal window to stop the private preview."
wait "$PID"
