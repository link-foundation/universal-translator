#!/usr/bin/env bash
# Extract the archived Linux x86-64 tools used by the ES5 and PHP 5 probes.
set -euo pipefail

runtime_dir=$(mkdir -p "${1:?Usage: install-es5-php5.sh DIRECTORY}" && cd "$1" && pwd)
mkdir -p "$runtime_dir/bin" "$runtime_dir/php5"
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
