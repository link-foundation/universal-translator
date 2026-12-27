#!/usr/bin/env bash
# The hosted runner is x86-64. Native ARM programs use a static cross-build.
set -euo pipefail
: "${UT_RUST:?Expected the tested Rust executable}"
export LLI=${LLI:-lli-18}
packages=()
if ! command -v nasm >/dev/null; then
  packages+=(nasm)
fi
if ! command -v "$LLI" >/dev/null; then
  packages+=(llvm-18)
fi
if [[ $(uname -m) != aarch64 ]] && {
  ! command -v aarch64-linux-gnu-gcc >/dev/null ||
  ! command -v qemu-aarch64 >/dev/null
}; then
  packages+=(gcc-aarch64-linux-gnu libc6-dev-arm64-cross qemu-user)
fi
if ((${#packages[@]})); then
  sudo apt-get update
  sudo apt-get install -y "${packages[@]}"
fi

# Include newly reviewed profiles automatically. A failing profile still
# lets xargs schedule the remaining inputs and fails the combined step.
node --input-type=module -e '
  import { profiles } from "./examples/rosetta/priority/verified-recipes.mjs";
  if (!Object.keys(profiles).length) throw new Error("No native profiles");
  for (const id of Object.keys(profiles)) console.log(id);
' | xargs -n 1 -P 2 node experiments/issue-89/priority-inputs.mjs
