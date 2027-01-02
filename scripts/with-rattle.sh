#!/usr/bin/env bash
# Source after defining fetch_compiler and a temporary root. The compiler,
# syntax importer and library share a single, content-addressed dependency.
set -euo pipefail
if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  root=$(mktemp -d)
  trap 'rm -rf "$root"' EXIT
  # shellcheck source=/dev/null
  source scripts/fetch-compiler.sh
fi
manifest=data/grammars/scalar/keyword-sources.json
if ! command -v rattle >/dev/null || [[ -z ${RATTLE_LIBRARY:-} ]]; then
  revision=$(jq -er '.rattle.revision' "$manifest")
  repository=$(jq -er '.rattle.repository' "$manifest")
fi
if ! command -v rattle >/dev/null; then
  release=$(jq -er '.rattle.compiler.release' "$manifest")
  archive=$(jq -er '.rattle.compiler.archive' "$manifest")
  digest=$(jq -er '.rattle.compiler.sha256' "$manifest")
  fetch_compiler rattle "$repository/releases/download/$release/$archive" "$digest" rattle REVISION
  test "$(cat "$root/rattle/REVISION")" = "$revision"
fi
if [[ -z ${RATTLE_LIBRARY:-} ]]; then
  source_dir="$root/rattle-source"
  git init -q "$source_dir"
  git -C "$source_dir" sparse-checkout set rattle/library rattle/bazel rattle/logic rattle/antt \
    rattle/tests/arrays/parameters rattle/tests/main \
    rattle/tests/prover/{doubled,imports,scalars/limits} \
    rattle/tests/programs/by_hand/slots rattle/tests/programs/levels/{app,block,claim,inherits,lists} \
    rattle/tests/errors rattle/third_party/rust/tests/errors rattle/tests/language \
    rattle/third_party/{rust,rust-blog}/tests/language \
    rattle/tests/first_programs rattle/third_party/comprehensive-rust/tests/first_programs \
    rattle/tests/dialect rattle/third_party/{rust,downcast-rs}/tests/dialect \
    antt/lib antt/port/collections antt/port/seplogic \
    x86-model/x86/antt/X86/{Base,Init,Std} x86-model/x86-user/antt/X86User/{Abi,Linux/External,Machine} \
    x86-model/third_party/lean4/x86/antt/X86
  git -C "$source_dir" remote add origin "$repository.git"
  git -C "$source_dir" fetch -q --filter=blob:none --depth=1 origin "$revision"
  git -C "$source_dir" checkout -q --detach "$revision"
  # AnTT and Rattle link to modules outside the initially selected libraries.
  (
    cd "$source_dir"
    find antt/lib antt/port rattle/logic -xtype l -name '*.antt' -exec realpath -m --relative-to=. {} + |
      sed 's,/[^/]*$,,' | LC_ALL=C sort -u | git sparse-checkout add --stdin
  )
  export RATTLE_LIBRARY="$source_dir/rattle/library"
fi
if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  "$@"
fi
