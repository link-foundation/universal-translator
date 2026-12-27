#!/usr/bin/env bash
# The hosted runner is x86-64. Native ARM programs use a static cross-build.
set -euo pipefail
: "${UT_RUST:?Expected the tested Rust executable}"
bun experiments/issue-89/regex-profiles.mjs
export LLI=${LLI:-lli-18}
packages=()
if ! command -v elixir >/dev/null; then
  packages+=(elixir)
fi
if ! command -v sqlite3 >/dev/null || [[ ! -f /usr/include/sqlite3ext.h ]]; then
  packages+=(sqlite3 libsqlite3-dev)
fi
if [[ -z ${JASMIN_CLASSPATH:-} ]] && ! command -v jasmin >/dev/null; then
  packages+=(jasmin-sable)
fi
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

bun experiments/issue-89/regex-elixir.mjs

# Reuse the two host libraries, while assembling and executing every
# candidate in fresh directories. Never reuse a previous candidate's output.
host=$(mktemp -d)
trap 'rm -rf "$host"' EXIT
bash scripts/build-priority-hosts.sh "$host"
export UT_MACHINE_HOST_DIR="$host"
node experiments/issue-89/build-jvm-inputs.mjs

# Bound parallel assemblers and emulators by the resources left on this
# runner. Allow 2 GiB for each Node worker and its child, plus 1 GiB spare.
workers=$(node --input-type=module -e '
  import { availableParallelism, freemem } from "node:os";
  const available = process.availableMemory?.() ?? freemem();
  const slots = Math.floor((available / 2 ** 30 - 1) / 2);
  console.log(Math.max(1, Math.min(4, availableParallelism(), slots)));
')
echo "Native priority worker limit is $workers"

# Include newly reviewed profiles automatically. A failing profile still
# lets xargs schedule the remaining inputs and fails the combined step.
node --input-type=module -e '
  import { profiles } from "./examples/rosetta/priority/verified-recipes.mjs";
  import { readbackProfiles } from "./examples/rosetta/priority/readback-profiles.mjs";
  if (!Object.keys(profiles).length) throw new Error("No native profiles");
  for (const id of Object.keys(profiles)) console.log(id);
  for (const id of Object.keys(readbackProfiles)) console.log(id);
' | xargs -n 1 -P "$workers" node experiments/issue-89/priority-inputs.mjs
