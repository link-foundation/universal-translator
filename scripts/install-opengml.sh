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
# one compiler job and optimizes only the bytecode dispatch loop.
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

# Standalone scripts must collect expired arrays between game frames.
lifetime=$("$install_dir/ogm" "$repo_dir/experiments/issue-89/opengml-array-lifetime.gml")
diff -u <(printf 'True\n20042\n') <(printf '%s\n' "$lifetime")

# Whole real operands stay wide and decimals round once.
wide_output=$("$install_dir/ogm" "$repo_dir/experiments/issue-89/opengml-wide.gml")
diff -u <(printf '182605794\n-1\n500000000\n-500000000\n4294967294\nTrue\n4294967297\n4294967294\n4294967293\n') <(printf '%s\n' "$wide_output")

# The signature includes a return type before its parameters. Exercise
# OpenGML's zero-, one- and two-argument Unix FFI using the actual adapter.
cc -std=c11 -shared -fPIC "$repo_dir/common-library/gml_system.c" -o "$work/ut_gml_system.so"
cat > "$work/worker.gml" <<'GML'
var start_job = external_define("./ut_gml_system.so", "ut_gml_start", dll_cdecl, ty_real, 0);
var finish_job = external_define("./ut_gml_system.so", "ut_gml_finish", dll_cdecl, ty_real, 1, ty_real);
var join_job = external_define("./ut_gml_system.so", "ut_gml_join", dll_cdecl, ty_real, 1, ty_real);
var child = external_call(start_job);
if (child == 0) {
    external_call(finish_job, 6 * 7);
}
show_debug_message(external_call(join_job, child));
var listen_job = external_define("./ut_gml_system.so", "ut_gml_listen", dll_cdecl, ty_real, 2, ty_string, ty_real);
var close_job = external_define("./ut_gml_system.so", "ut_gml_close", dll_cdecl, ty_real, 1, ty_real);
var server = external_call(listen_job, "127.0.0.1", 0);
external_call(close_job, server);
GML
runner=$(realpath "$install_dir/ogm")
if ! worker_output=$(cd "$work" && "$runner" worker.gml); then
  printf '%s\n' "$worker_output" >&2
  exit 1
fi
diff -u <(printf '42\n') <(printf '%s\n' "$worker_output")

# Ensure the external process exit both flushes pending output and returns
# the requested status through the interpreter.
cat > "$work/status.gml" <<'GML'
show_debug_message("before");
external_call(external_define("./ut_gml_system.so", "ut_gml_exit", dll_cdecl, ty_real, 1, ty_real), 7);
show_debug_message("after");
GML
status=0
output=$(cd "$work" && "$runner" status.gml) || status=$?
if [[ "$status" != 7 || "$output" != before ]]; then
  printf 'OpenGML expected status 7 and output before, got %s and %s\n' "$status" "$output" >&2
  exit 1
fi
