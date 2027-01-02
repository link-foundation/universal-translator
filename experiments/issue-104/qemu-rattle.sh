#!/usr/bin/env bash
# Run a single pinned Rattle compiler step with bounded emulation memory.
set -eu
ulimit -v 860160
ulimit -s 65536
ulimit -c 0
exec "${QEMU_X86_64:?}" "$@"
