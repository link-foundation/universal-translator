#!/usr/bin/env bash
# Read apt-get --print-uris from freshly authenticated indexes. The cache
# supplies only bytes. Never use its file names, metadata or checksums as
# authority for a privileged install.
set -euo pipefail

cache=${1:?package cache}
archives=${2:?fresh APT archive directory}
count=0
while read -r _ file _ checksum; do
  [[ "$file" =~ ^[a-z0-9][A-Za-z0-9._+%:~-]*\.deb$ ]] || continue
  [[ "$checksum" =~ ^SHA256:[0-9a-f]{64}$ ]] || continue
  [[ -f "$cache/$file" && ! -L "$cache/$file" ]] || continue
  cp -- "$cache/$file" "$archives/$file"
  actual=$(sha256sum -- "$archives/$file")
  if [[ "${actual%% *}" == "${checksum#SHA256:}" ]]; then
    count=$((count + 1))
  else
    rm -- "$archives/$file"
  fi
done
echo "Verified $count cached Ubuntu packages against the current signed indexes"
