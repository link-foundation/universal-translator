#!/usr/bin/env bash
# Run from the checkout after the package and dev shell are in the Nix store.
set -euo pipefail
system=${1:?Pass the flake system, for example x86_64-linux}
expected=$(nix eval --offline --no-update-lock-file --raw ".#packages.$system.default.outPath")
version=$(nix eval --offline --no-update-lock-file --raw ".#packages.$system.default.version")
actual=$(cd result && pwd -P)
if [[ "$actual" != "$expected" ]]; then
  echo "Expected $system package $expected, found $actual" >&2
  exit 1
fi

nix run --offline --no-update-lock-file . -- languages | grep -F python
result=$(echo 'console.log("Hello");' | nix run --offline --no-update-lock-file . -- translate javascript python -)
test "$result" = 'print("Hello")'

work=$(mktemp -d "${TMPDIR:-/tmp}/translator.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
profile="$work/profile"
nix profile add --offline --no-update-lock-file --profile "$profile" .
(
  cd "$work"
  cli="$profile/bin/universal-translator"
  test "$(env -i HOME="$PWD" PATH=/nonexistent "$cli" --version)" = "$version"
  env -i HOME="$PWD" PATH=/nonexistent "$cli" languages | grep -F python
  result=$(echo 'console.log("Hello");' | env -i HOME="$PWD" PATH=/nonexistent "$cli" translate javascript python -)
  test "$result" = 'print("Hello")'
)

# A runner may already have Git, Node and Rust. Verify the shell supplies them.
nix develop --offline --no-update-lock-file . --command bash -eu -s -- "$profile" <<'CHECK'
for tool in node npm cargo rustc rustfmt cargo-clippy git; do
  path=$(command -v "$tool")
  case "$path" in
    /nix/store/*) "$tool" --version ;;
    *) echo "Unexpected $tool outside the Nix store: $path" >&2; exit 1 ;;
  esac
done
node -e 'process.exit(Number(process.versions.node.split(".")[0] !== "24"))'
# Translation alone never loads the platform-specific graphics dependency.
node -e 'require(process.argv[1]).createCanvas(1, 1)' "$1/lib/universal-translator/node_modules/@napi-rs/canvas"
CHECK
