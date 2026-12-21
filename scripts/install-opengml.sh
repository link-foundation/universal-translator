#!/usr/bin/env bash
# Install the pinned Linux command-line GML runner. Requires SCons, a C++
# compiler, pkg-config and libffi development files.
set -euo pipefail

install_dir=${1:?Usage: install-opengml.sh DIRECTORY [SOURCE_ARCHIVE]}
revision=8c128dcccb03beadfa0e5a11230adb2fd301594b
checksum=271bf9a1812a4cc056dc9563c550cbe106667a9d570f779a415531b696ea0c2c
repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

archive=${2:-"$work/opengml.tar.gz"}
if [ "$#" -lt 2 ]; then
  curl --fail --location --silent --show-error --retry 3 \
    "https://codeload.github.com/maiple/opengml/tar.gz/$revision" \
    --output "$archive"
fi
printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check
tar -xzf "$archive" --directory "$work" --strip-components=1
patch --directory "$work" --strip=1 --batch --forward \
  < "$repo_dir/experiments/issue-57-session/opengml-headless.patch"
# Omit graphics, sound, networking and the Wine FFI bridge. The build uses
# one compiler job and no optimization to bound memory on small runners.
if ! (cd "$work" && scons -j1 headless=1 sound= sockets= zugbruecke= release=1 build/ogm) > "$work/build.log" 2>&1; then
  tail -n 100 "$work/build.log" >&2
  exit 1
fi
install -D "$work/build/ogm" "$install_dir/ogm"
"$install_dir/ogm" --version

# Exercise both the default and explicit initial array values.
array_output=$("$install_dir/ogm" "$repo_dir/experiments/issue-57-session/opengml-array-create.gml")
diff -u <(printf '4\n0\n0\n7\n') <(printf '%s\n' "$array_output")

empty_array_output=$("$install_dir/ogm" "$repo_dir/experiments/issue-57-session/opengml-empty-array.gml")
diff -u <(printf '0\n0\n0\n1\n4\n') <(printf '%s\n' "$empty_array_output")
