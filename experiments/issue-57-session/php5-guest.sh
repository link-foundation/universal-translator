#!/bin/sh
# Optional launcher for the archived PHP 5 CLI with a guest Linux x86_64
# sysroot and transparent x86_64 emulation.
set -eu
root=$(dirname "$0")/..
lib="$root/guest/usr/lib/x86_64-linux-gnu"
prefix="$root/php5"
exec "$lib/ld-linux-x86-64.so.2" \
  --library-path "$lib:$prefix/usr/lib/x86_64-linux-gnu:$prefix/lib/x86_64-linux-gnu:$prefix/usr/lib" \
  "$prefix/usr/bin/php5" "$@"
