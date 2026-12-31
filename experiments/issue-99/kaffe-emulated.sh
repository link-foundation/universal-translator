#!/usr/bin/env bash
# Link as bin/java-1.4 and bin/javac-1.4 under the legacy runtime prefix.
# On arm64, use the Ubuntu qemu-user x86-64 interpreter and an isolated
# amd64 sysroot with libc6, libgcc-s1 and zlib1g extracted under amd64/.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
prefix="$root/java14/usr"
kaffe="$prefix/lib/kaffe/pthreads"
export KAFFEHOME="$kaffe/jre"
export KAFFELIBRARYPATH="$KAFFEHOME/lib/x86_64:$kaffe/lib"
export BOOTCLASSPATH="$KAFFEHOME/lib/kaffe-vminterface.jar:$KAFFEHOME/lib/glibj.zip:$KAFFEHOME/lib/kaffe-zlib.jar"
lib="$root/amd64/usr/lib/x86_64-linux-gnu"
vm="$KAFFEHOME/bin/kaffe-bin"
ulimit -c 0 -s 8192
if [[ ${1:-} == -version ]]; then exec 2>&1; fi
if [[ ${0##*/} == javac-1.4 ]]; then
  exec java -XX:ActiveProcessorCount=1 -Xmx128m -classpath "$prefix/share/java/ecj.jar" \
    org.eclipse.jdt.internal.compiler.batch.Main -1.4 -target 1.4 -encoding UTF-8 \
    -bootclasspath "$KAFFEHOME/lib/glibj.zip" "$@"
fi
ulimit -v 802816
exec "$root/usr/bin/qemu-x86_64" -E "LD_LIBRARY_PATH=$KAFFELIBRARYPATH:$lib" \
  "$lib/ld-linux-x86-64.so.2" "$vm" -Xmx128m -Dfile.encoding=UTF-8 "$@"
