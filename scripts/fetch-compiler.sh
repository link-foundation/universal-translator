#!/usr/bin/env bash
fetch_compiler() {
  local name=$1 url=$2 digest=$3
  shift 3
  local archive="${root:?}/$name.tar.gz"
  curl --fail --location --silent --show-error --retry 3 --retry-all-errors "$url" -o "$archive"
  printf '%s  %s\n' "$digest" "$archive" | sha256sum --check
  mkdir "${root:?}/$name"
  tar -xzf "$archive" -C "${root:?}/$name" "$@"
  export PATH="${root:?}/$name:$PATH"
}
