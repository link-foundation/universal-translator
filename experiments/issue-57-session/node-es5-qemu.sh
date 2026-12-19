#!/usr/bin/env bash
# Symlink this to node-es5 on non-x86 Linux. Use an extracted qemu-user
# with the v0.10.48 executable and x86-64 glibc tree in the same directory.
set -eu
root=${UT_NODE_ES5_SYSROOT:?set UT_NODE_ES5_SYSROOT to the runtime directory}
target=$(gcc -dumpmachine)
export LD_LIBRARY_PATH="$root/usr/lib/$target${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "$root/usr/bin/qemu-x86_64" -L "$root/guest" "$root/node" "$@"
