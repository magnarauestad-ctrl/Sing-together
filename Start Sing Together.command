#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 is required to start Sing Together."
  read -r -p "Press Enter to close."
  exit 1
fi
ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
echo "Starting Sing Together. Leave this window open."
echo "On your Mac: http://localhost:8765"
if [ -n "$ip" ]; then
  echo "On a phone on the same network: http://$ip:8765"
else
  echo "Could not find the network address. Connect to Wi-Fi and try again."
fi
echo "Use a trusted network only; others on the network can open the app."
echo "Press Ctrl+C to stop."
python3 -m http.server 8765 --bind 0.0.0.0
status=$?
if [ "$status" -ne 0 ]; then
  echo "The server could not start. Check whether port 8765 is already in use."
  read -r -p "Press Enter to close."
fi
exit "$status"
