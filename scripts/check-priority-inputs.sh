#!/usr/bin/env bash
# Run each profile even if an earlier native check found a mismatch.
set -euo pipefail
: "${UT_RUST:?Expected the tested Rust executable}"
export LLI=${LLI:-lli-18}
if ! command -v "$LLI" >/dev/null; then
  sudo apt-get update
  sudo apt-get install -y llvm-18
fi
status=0
for profile in bash llvm; do
  node experiments/issue-89/priority-inputs.mjs "$profile" || status=1
done
exit "$status"
