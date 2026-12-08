#!/usr/bin/env bash
# Simulate curl transport failures without downloading a runtime.
set -euo pipefail

installer=${1:-"$(dirname "$0")/install-legacy-runtimes.sh"}
# shellcheck source=/dev/null
source <(sed -n '/^download() {$/,/^}$/p' "$installer")
downloads=$(mktemp -d)
trap 'rm -rf "$downloads"' EXIT

curl() {
  local http_version=2 output=
  while (($#)); do
    case $1 in
      --http1.1) http_version=1.1 ;;
      --output) output=$2; shift ;;
    esac
    shift
  done
  printf '%s\n' "$http_version" >> "$downloads/requests"
  if [[ $http_version == 2 ]]; then
    printf 'partial download\n' > "$output"
    return "$curl_status"
  fi
  printf 'rosetta runtime fixture\n' > "$output"
}

url=https://example.invalid/runtime.deb
file="$downloads/runtime.deb"
checksum=$(printf 'rosetta runtime fixture\n' | sha256sum)
checksum=${checksum%% *}
for curl_status in 56 92; do
  printf 'Simulating curl exit %s\n' "$curl_status"
  : > "$downloads/requests"
  download "$url" "$checksum" "$file"
  [[ $(cat "$downloads/requests") == $'2\n1.1' ]]
done

: > "$downloads/requests"
if download "$url" "$(printf '%064d' 0)" "$file"; then
  printf 'Invalid archive passed the checksum check\n' >&2
  exit 1
fi
[[ $(cat "$downloads/requests") == $'2\n1.1' ]]

: > "$downloads/requests"
curl_status=22
if download "$url" "$checksum" "$file"; then
  printf 'Failed request was treated as successful\n' >&2
  exit 1
else
  [[ $? == 22 ]]
fi
[[ $(cat "$downloads/requests") == 2 ]]
printf 'Transport fallback, checksum enforcement, and HTTP error propagation passed\n'
