#!/usr/bin/env bash
# Extract archived Linux x86-64 runtimes for the Rosetta Code edition probes.
set -euo pipefail

runtime_dir=$(mkdir -p "${1:?Usage: install-legacy-runtimes.sh DIRECTORY}" && cd "$1" && pwd)
mkdir -p "$runtime_dir/bin" "$runtime_dir/php5" "$runtime_dir/scala29" "$runtime_dir/java14"
downloads=$(mktemp -d)
trap 'rm -rf "$downloads"' EXIT

download() {
  local url=$1 checksum=$2 file=$3
  local curl_options=(--fail --location --silent --show-error --retry 3)
  curl "${curl_options[@]}" "$url" --output "$file" || {
    local status=$?
    # Retry a receive failure (56) or an HTTP/2 stream error (92).
    if [[ $status != 56 && $status != 92 ]]; then
      return "$status"
    fi
    printf 'Retrying %s over HTTP/1.1\n' "${url##*/}" >&2
    curl --http1.1 --retry-all-errors "${curl_options[@]}" "$url" --output "$file" || return "$?"
  }
  printf '%s  %s\n' "$checksum" "$file" | sha256sum --check --quiet || return "$?"
  printf 'Verified %s (%s)\n' "${url##*/}" "$checksum"
}

node_release=node-v0.10.48-linux-x64
download "https://nodejs.org/dist/v0.10.48/$node_release.tar.gz" \
  82f5fe186349ca69d8889d1079dbb86ae77ce54fce5282b806c359ce360cec7b "$downloads/node.tar.gz"
tar -xzf "$downloads/node.tar.gz" -O "$node_release/bin/node" > "$runtime_dir/bin/node-es5"
chmod +x "$runtime_dir/bin/node-es5"

while read -r checksum package; do
  download "https://archive.debian.org/debian/pool/main/$package" "$checksum" "$downloads/php.deb"
  dpkg-deb -x "$downloads/php.deb" "$runtime_dir/php5"
done <<'PACKAGES'
dad1634385b115415303baa03146363e4d74efa2ada2c7ef9955bf10cd986f7d p/php5/php5-cli_5.6.33+dfsg-0+deb8u1_amd64.deb
6b84be5836b6133478cb58c00815124c8429cfac2ac5525343ea9f45b685f732 libo/libonig/libonig2_5.9.5-3.2+deb8u1_amd64.deb
f513a611c0ba9b8496fe5b8bc5bd9a39c924e134d5230801dd92e429d77e204e p/pcre3/libpcre3_8.35-3.3+deb8u4_amd64.deb
261cd55255b4af9332c48f90566b9a5dc85d717fb61631d2b5805a6e3e48b6c3 q/qdbm/libqdbm14_1.8.78-5+b1_amd64.deb
3915d91e7f7d8c89360fd897d8bf0e2cf21d34f2b23edb97a7fa74d90fcf25b7 o/openssl/libssl1.0.0_1.0.1t-1+deb8u8_amd64.deb
PACKAGES

cat > "$runtime_dir/bin/php5" <<'PHP'
#!/usr/bin/env bash
prefix=$(cd "$(dirname "$0")/../php5" && pwd) || exit 1
export LD_LIBRARY_PATH="$prefix/usr/lib/x86_64-linux-gnu:$prefix/lib/x86_64-linux-gnu:$prefix/usr/lib"
exec "$prefix/usr/bin/php5" "$@"
PHP
chmod +x "$runtime_dir/bin/php5"

download 'https://archive.debian.org/debian/pool/main/o/openjdk-7/openjdk-7-jre-headless_7u181-2.6.14-1~deb8u1_amd64.deb' \
  4635c358809ad2d4fc5ea965779272779a3296a10400c52130dd2b6830408ac1 "$downloads/java7.deb"
dpkg-deb -x "$downloads/java7.deb" "$runtime_dir/scala29"

scala_maven=https://maven-central.storage-download.googleapis.com/maven2/org/scala-lang
download "$scala_maven/scala-compiler/2.9.3/scala-compiler-2.9.3.jar" \
  599a45b48307ac71b66c7e25f6c5313c31a9899f5018b9b33f2ac0606fe00aac "$runtime_dir/scala29/scala-compiler.jar"
download "$scala_maven/scala-library/2.9.3/scala-library-2.9.3.jar" \
  463cf85bb6fb521cb9a38452c227e0ed1c367e71c8c10a7e4c893a7eebdd4a48 "$runtime_dir/scala29/scala-library.jar"

cat > "$runtime_dir/bin/scalac-2.9" <<'SCALA'
#!/usr/bin/env bash
prefix=$(cd "$(dirname "$0")/../scala29" && pwd) || exit 1
java7="$prefix/usr/lib/jvm/java-7-openjdk-amd64/jre/bin/java"
classpath="$prefix/scala-compiler.jar:$prefix/scala-library.jar"
if [[ ${0##*/} == scala-2.9 ]]; then
  exec "$java7" -Dscala.usejavacp=true -Xmx200m -cp "$classpath" scala.tools.nsc.MainGenericRunner "$@"
fi
if [[ ${1:-} == -version ]]; then
  exec "$java7" -Xmx200m -cp "$classpath" scala.tools.nsc.Main "$@" 2>&1
fi
exec "$java7" -Dscala.usejavacp=true -Xmx200m -cp "$classpath" scala.tools.nsc.Main "$@"
SCALA
cp "$runtime_dir/bin/scalac-2.9" "$runtime_dir/bin/scala-2.9"
chmod +x "$runtime_dir/bin/scalac-2.9" "$runtime_dir/bin/scala-2.9"

# These hashes are listed in the Debian Lenny amd64 Packages index.
while read -r checksum package; do
  download "https://archive.debian.org/debian/pool/main/$package" "$checksum" "$downloads/java14.deb"
  dpkg-deb -x "$downloads/java14.deb" "$runtime_dir/java14"
done <<'PACKAGES'
266c81b74cb2ff6fc2eedfb491386489f61a18c493548a41c0d243b7c619b826 k/kaffe/kaffe-common_1.1.8-5.2_all.deb
366966a3e581e127b040dfc517aa429a09180572bbe37984967304e2b77756c7 k/kaffe/kaffe-pthreads_1.1.8-5.2_amd64.deb
c8446f2ca011b50fe950219050e7392d44545349062f92ef7040497ed741a1c2 e/ecj/libecj-java_3.3.0+0728-9_all.deb
PACKAGES

cat > "$runtime_dir/bin/java-1.4" <<'JAVA'
#!/usr/bin/env bash
prefix=$(cd "$(dirname "$0")/../java14/usr" && pwd) || exit 1
kaffe="$prefix/lib/kaffe/pthreads"
export KAFFEHOME="$kaffe/jre"
export LD_LIBRARY_PATH="$KAFFEHOME/lib/x86_64:$kaffe/lib"
export KAFFELIBRARYPATH="$LD_LIBRARY_PATH"
export BOOTCLASSPATH="$KAFFEHOME/lib/kaffe-vminterface.jar:$KAFFEHOME/lib/glibj.zip:$KAFFEHOME/lib/kaffe-zlib.jar"
vm="$KAFFEHOME/bin/kaffe-bin"
ulimit -c 0
if [[ ${0##*/} == javac-1.4 ]]; then
  exec "$vm" -Xmx128m -classpath "$prefix/share/java/ecj.jar" \
    org.eclipse.jdt.internal.compiler.batch.Main -1.4 -target 1.4 -encoding UTF-8 \
    -bootclasspath "$KAFFEHOME/lib/glibj.zip" "$@"
fi
if [[ ${1:-} == -version ]]; then
  exec "$vm" "$@" 2>&1
fi
exec "$vm" -Xmx128m -Dfile.encoding=UTF-8 "$@"
JAVA
cp "$runtime_dir/bin/java-1.4" "$runtime_dir/bin/javac-1.4"
chmod +x "$runtime_dir/bin/java-1.4" "$runtime_dir/bin/javac-1.4"

while read -r edition checksum url; do
  prefix="$runtime_dir/python-$edition"
  mkdir -p "$prefix"
  download "$url" "$checksum" "$downloads/python.deb"
  dpkg-deb -x "$downloads/python.deb" "$prefix"
done <<'PACKAGES'
2.7 37e9186a93140908a6e0d8e0eaaa0eeb135d30fae00d57d698004accc43a137c https://old-releases.ubuntu.com/ubuntu/pool/main/p/python2.7/libpython2.7-minimal_2.7.16-2ubuntu0.2_amd64.deb
2.7 c5f7686577ae2dfaff0caca48643a044cbb8637d34c855eebbb48202ac44f900 https://old-releases.ubuntu.com/ubuntu/pool/main/p/python2.7/python2.7-minimal_2.7.16-2ubuntu0.2_amd64.deb
2.7 cfe3c6e002d7b2147b0905204955407efc0a3692703a667e0135f7fee6c6932b https://old-releases.ubuntu.com/ubuntu/pool/main/p/python2.7/libpython2.7-stdlib_2.7.16-2ubuntu0.2_amd64.deb
2.7 551c41114052761c2a5ba4294d0409c4f1f978873bc629c9a8b6aaaee994821b https://old-releases.ubuntu.com/ubuntu/pool/main/o/openssl/libssl1.1_1.1.1b-1ubuntu2.4_amd64.deb
2.7 9f409446469198b272fc5acd5440a7733ececb1dddd91f22ed34a563aa4f737b https://old-releases.ubuntu.com/ubuntu/pool/main/libf/libffi/libffi6_3.2.1-9_amd64.deb
3.5 a8fb8bd96fb498f48a58c5e1d5cf1dd8b78821607959cb1f1a7b01e7162f5ae1 https://old-releases.ubuntu.com/ubuntu/pool/main/p/python3.5/libpython3.5-minimal_3.5.3-1ubuntu0~17.04.2_amd64.deb
3.5 1f2fbcfac5d56ce26a4f23ce7928ad26e011f99f47a7602542202c257e27ca9f https://old-releases.ubuntu.com/ubuntu/pool/main/p/python3.5/python3.5-minimal_3.5.3-1ubuntu0~17.04.2_amd64.deb
3.5 6de6e6feb5c2e3681d3011c464abb00fe3b9cf4eb4f52ee284416c73fd7df381 https://old-releases.ubuntu.com/ubuntu/pool/main/p/python3.5/libpython3.5-stdlib_3.5.3-1ubuntu0~17.04.2_amd64.deb
3.5 1a6773b57863a599c18f4658bb41dd064c04b49d8d74fd840cf2d118a05615c7 https://old-releases.ubuntu.com/ubuntu/pool/main/o/openssl/libssl1.0.0_1.0.2g-1ubuntu11.4_amd64.deb
3.5 76f942bb9968d23b17f99f4741f7ce990422f339408d876aa3e7857e727daedf https://old-releases.ubuntu.com/ubuntu/pool/main/m/mpdecimal/libmpdec2_2.4.2-1_amd64.deb
3.5 8396d4a5eb9c827d779728f55aba8456c8ac153ff14069411a7e4b0b7ab06f43 https://old-releases.ubuntu.com/ubuntu/pool/main/n/ncurses/libncursesw5_6.0+20160625-1ubuntu1_amd64.deb
3.5 5c30efa64b3d18dcb34779b0d4f8c33e9fca3eea66dd3e7de492aa772d81d751 https://old-releases.ubuntu.com/ubuntu/pool/main/n/ncurses/libtinfo5_6.0+20160625-1ubuntu1_amd64.deb
3.5 647f958429e17496bc96f188befd8229d30b2c1719255a5e8d15b5cd7be8593b https://old-releases.ubuntu.com/ubuntu/pool/main/r/readline/libreadline7_7.0-0ubuntu2_amd64.deb
3.13 a4aa6a9a8c77f87bfe545e1d14ec42c001d189ace90e3aa75deec882b39dee49 https://deb.debian.org/debian/pool/main/p/python3.13/libpython3.13-minimal_3.13.5-2+deb13u5_amd64.deb
3.13 c1fda9e7b1bf15b2fa75a238d8a8710e142fe14c722fc650c5fc614f078c9073 https://deb.debian.org/debian/pool/main/p/python3.13/python3.13-minimal_3.13.5-2+deb13u5_amd64.deb
3.13 db161322a3481d2c0c3b9a3b9a03c3ab0e2b1718f54b88755fb4a3f939165b84 https://deb.debian.org/debian/pool/main/p/python3.13/libpython3.13-stdlib_3.13.5-2+deb13u5_amd64.deb
3.13 ffefb9af363e0e4592251b2533eb06453c8e470f7772e40263c4b2129251a6d5 https://deb.debian.org/debian/pool/main/o/openssl/libssl3t64_3.5.9-1~deb13u1_amd64.deb
3.13 67c70904c8d494b4631e136a6bdb692cbb44515757d63c55e7bd1d2016f9f09f https://deb.debian.org/debian/pool/main/o/openssl/openssl-provider-legacy_3.5.9-1~deb13u1_amd64.deb
PACKAGES

for edition in 2.7 3.5 3.13; do
  wrapper="$runtime_dir/bin/python$edition"
  cat > "$wrapper" <<'PYTHON'
#!/usr/bin/env bash
program=${0##*/}
prefix=$(cd "$(dirname "$0")/../python-${program#python}" && pwd) || exit 1
export PYTHONHOME="$prefix/usr"
export LD_LIBRARY_PATH="$prefix/usr/lib/x86_64-linux-gnu:$prefix/lib/x86_64-linux-gnu"
if [[ $program == python3.13 ]]; then
  export OPENSSL_MODULES="$prefix/usr/lib/x86_64-linux-gnu/ossl-modules"
fi
exec "$prefix/usr/bin/$program" "$@"
PYTHON
  chmod +x "$wrapper"
  "$wrapper" - "$edition" <<'PYTHON'
import ctypes
import curses.panel
import readline
import sqlite3
import ssl
import sys
from _hashlib import openssl_sha256

assert '.'.join(map(str, sys.version_info[:2])) == sys.argv[1]
assert openssl_sha256(b'abc').hexdigest() == 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
if sys.version_info[0] == 3:
    import _decimal
    assert _decimal.Decimal('1.25') + _decimal.Decimal('0.75') == 2
print('Verified Python %s native extensions (%s, SQLite %s)' % (
    sys.argv[1], ssl.OPENSSL_VERSION, sqlite3.sqlite_version))
PYTHON
done
