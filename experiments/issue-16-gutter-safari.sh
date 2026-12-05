#!/usr/bin/env bash
# Run against the same directory layout previously staged by the Safari job.
# Usage: bash experiments/issue-16-gutter-safari.sh SITE_DIR CURRENT_BASE [REFERENCE_BASE]
set -euo pipefail

site=${1:?Pass the directory containing the locally built site}
base=${2:?Pass the subdirectory containing the current build}
reference=${3:-}
mkdir -p safari-output
sudo -n safaridriver --enable
safaridriver --port 4444 > safari-output/driver.log 2>&1 &
driver=$!
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$site" > safari-output/server.log 2>&1 &
static_server=$!
trap 'kill "$static_server" "$driver" 2>/dev/null || true' EXIT
node experiments/issue-16-gutter-safari.mjs http://127.0.0.1:4444 "http://127.0.0.1:4173/$base/" safari-output/current | tee safari-output/current.jsonl
if [[ -n "$reference" ]]; then
  node experiments/issue-16-gutter-safari.mjs http://127.0.0.1:4444 "http://127.0.0.1:4173/$reference/" safari-output/reference 'untranslated (line 1)' --allow-native-selection | tee safari-output/reference.jsonl
fi
