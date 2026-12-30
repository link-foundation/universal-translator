#!/bin/bash
set -eu
ulimit -v 196608
ulimit -s 8192
ulimit -c 0
exec "${OGM_RUNNER:?Set OGM_RUNNER to the headless runner}" "$@"
