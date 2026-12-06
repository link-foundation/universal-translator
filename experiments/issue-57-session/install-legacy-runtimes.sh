#!/usr/bin/env bash
# Extract archived Linux x86-64 runtimes for the Rosetta Code edition probes.
set -euo pipefail

runtime_dir=$(mkdir -p "${1:?Usage: install-legacy-runtimes.sh DIRECTORY}" && cd "$1" && pwd)
mkdir -p "$runtime_dir/bin" "$runtime_dir/php5" "$runtime_dir/scala29"
downloads=$(mktemp -d)
trap 'rm -rf "$downloads"' EXIT

download() {
  local url=$1 checksum=$2 file=$3
  curl --fail --location --silent --show-error --retry 3 "$url" --output "$file"
  printf '%s  %s\n' "$checksum" "$file" | sha256sum --check --quiet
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

while read -r edition checksum url; do
  prefix="$runtime_dir/python-$edition"
  mkdir -p "$prefix"
  download "$url" "$checksum" "$downloads/python.deb"
  dpkg-deb -x "$downloads/python.deb" "$prefix"
done <<'PACKAGES'
2.7 37e9186a93140908a6e0d8e0eaaa0eeb135d30fae00d57d698004accc43a137c https://old-releases.ubuntu.com/ubuntu/pool/main/p/python2.7/libpython2.7-minimal_2.7.16-2ubuntu0.2_amd64.deb
2.7 c5f7686577ae2dfaff0caca48643a044cbb8637d34c855eebbb48202ac44f900 https://old-releases.ubuntu.com/ubuntu/pool/main/p/python2.7/python2.7-minimal_2.7.16-2ubuntu0.2_amd64.deb
2.7 cfe3c6e002d7b2147b0905204955407efc0a3692703a667e0135f7fee6c6932b https://old-releases.ubuntu.com/ubuntu/pool/main/p/python2.7/libpython2.7-stdlib_2.7.16-2ubuntu0.2_amd64.deb
3.5 a8fb8bd96fb498f48a58c5e1d5cf1dd8b78821607959cb1f1a7b01e7162f5ae1 https://old-releases.ubuntu.com/ubuntu/pool/main/p/python3.5/libpython3.5-minimal_3.5.3-1ubuntu0~17.04.2_amd64.deb
3.5 1f2fbcfac5d56ce26a4f23ce7928ad26e011f99f47a7602542202c257e27ca9f https://old-releases.ubuntu.com/ubuntu/pool/main/p/python3.5/python3.5-minimal_3.5.3-1ubuntu0~17.04.2_amd64.deb
3.5 6de6e6feb5c2e3681d3011c464abb00fe3b9cf4eb4f52ee284416c73fd7df381 https://old-releases.ubuntu.com/ubuntu/pool/main/p/python3.5/libpython3.5-stdlib_3.5.3-1ubuntu0~17.04.2_amd64.deb
3.13 a4aa6a9a8c77f87bfe545e1d14ec42c001d189ace90e3aa75deec882b39dee49 https://deb.debian.org/debian/pool/main/p/python3.13/libpython3.13-minimal_3.13.5-2+deb13u5_amd64.deb
3.13 c1fda9e7b1bf15b2fa75a238d8a8710e142fe14c722fc650c5fc614f078c9073 https://deb.debian.org/debian/pool/main/p/python3.13/python3.13-minimal_3.13.5-2+deb13u5_amd64.deb
3.13 db161322a3481d2c0c3b9a3b9a03c3ab0e2b1718f54b88755fb4a3f939165b84 https://deb.debian.org/debian/pool/main/p/python3.13/libpython3.13-stdlib_3.13.5-2+deb13u5_amd64.deb
PACKAGES

for edition in 2.7 3.5 3.13; do
  wrapper="$runtime_dir/bin/python$edition"
  cat > "$wrapper" <<'PYTHON'
#!/usr/bin/env bash
program=${0##*/}
prefix=$(cd "$(dirname "$0")/../python-${program#python}/usr" && pwd) || exit 1
export PYTHONHOME="$prefix"
exec "$prefix/bin/$program" "$@"
PYTHON
  chmod +x "$wrapper"
done
