#!/usr/bin/env bash
# Use a downloaded Linux CI binary with an isolated loader on a host that
# supports x86-64 execution but lacks the matching system libraries.
set -eu
dir=${CLI_LIB_DIR:?Path to extracted x86_64-linux-gnu shared libraries}
exec "$dir"/ld-linux-x86-64.so.2 --library-path "$dir" "${CLI_BINARY:?Path to the CI translator}" "$@"
