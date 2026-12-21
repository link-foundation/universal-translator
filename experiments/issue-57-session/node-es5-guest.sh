#!/bin/sh
# Optional launcher for a Linux x86_64 Node 0.10 executable on a host with
# transparent x86_64 emulation but no guest system libraries installed.
set -eu
root=$(dirname "$0")/..
lib="$root/guest/usr/lib/x86_64-linux-gnu"
exec "$lib/ld-linux-x86-64.so.2" --library-path "$lib" "$root/node-es5" "$@"
