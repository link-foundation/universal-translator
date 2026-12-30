#!/usr/bin/env bash
set -euo pipefail

# Use Ubuntu's primary archives to avoid stalled runner mirrors.
apt_sources="$RUNNER_TEMP/native-tools.list"
cat > "$apt_sources" <<'EOF'
deb [signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://archive.ubuntu.com/ubuntu noble main universe
deb [signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://archive.ubuntu.com/ubuntu noble-updates main universe
deb [signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://security.ubuntu.com/ubuntu noble-security main universe
EOF
apt_options=(
  -o "Dir::Etc::sourcelist=$apt_sources" -o 'Dir::Etc::sourceparts=-'
  -o Acquire::Retries=2 -o Acquire::https::Timeout=20
)
# File I/O and portable CLI comparisons need a subset of the native tools.
packages=(lua5.3 lua5.1 nasm php-cli jasmin-sable r-base-core gobjc gdc nim fp-compiler gnat gfortran sqlite3 libsqlite3-dev)
packages+=(liblua5.3-dev liblua5.1-0-dev)
# GNU as with gcc builds the AT&T dialect, the cross compiler and
# qemu run the ARM64 one, lli runs LLVM IR and wabt assembles
# WebAssembly text.
packages+=(gcc-aarch64-linux-gnu libc6-dev-arm64-cross qemu-user llvm wabt)
# A direct request also upgrades the runner's installed Python, venv and
# headers during a mirror sync. Only install a missing interpreter.
if ! command -v python3.12 >/dev/null; then
  packages+=(python3.12)
fi
case "${1:-}" in
  --cli-only) ;;
  '')
    # opam, OCaml and GMP build Rocq when its cache is cold.
    packages+=(gcc lua5.4 liblua5.4-dev ruby perl octave opam ocaml-nox libgmp-dev)
    if [[ ${INSTALL_ROSETTA_SCALARS:-false} == true ]]; then
      packages+=(elixir agda-bin agda-stdlib ghc libghc-network-dev libghc-random-dev crystal)
    fi
    if [ "${INSTALL_OPENGML:-true}" != false ]; then
      packages+=(g++ libffi-dev patch pkg-config scons)
    fi
    ;;
  *) echo "Usage: $0 [--cli-only]" >&2; exit 2 ;;
esac
if ! sudo apt-get "${apt_options[@]}" update --error-on=any; then
  # A mirror may publish InRelease before the corresponding package
  # indexes. Each endpoint carries both signed suites on amd64.
  echo "Retrying the Ubuntu update and security indexes on alternate mirrors" >&2
  sed -i -e '/ noble-security /s|https://security.ubuntu.com/|https://archive.ubuntu.com/|' \
    -e '/ noble-updates /s|https://archive.ubuntu.com/|https://security.ubuntu.com/|' "$apt_sources"
  sudo apt-get "${apt_options[@]}" update --error-on=any
fi
# The CLI workflow installs ILAsm separately and has no package cache.
if [[ ${1:-} == --cli-only ]]; then
  exec sudo apt-get "${apt_options[@]}" install --yes --no-install-recommends "${packages[@]}"
fi
# Each matrix job otherwise fetches the same half gigabyte of archives.
# Install through APT as usual so missing and updated packages are fetched.
archives=$(mktemp -d "$RUNNER_TEMP/apt-archives.XXXXXXXX")
chmod 755 "$archives"
cache="$RUNNER_TEMP/native-debs"
apt_options+=(-o "Dir::Cache::archives=$archives")
if [[ -d "$cache" ]]; then
  apt-get "${apt_options[@]}" -o Acquire::ForceHash=SHA256 --print-uris \
    install --yes --no-install-recommends "${packages[@]}" |
    bash scripts/restore-native-packages.sh "$cache" "$archives"
fi
sudo apt-get "${apt_options[@]}" install --yes --no-install-recommends "${packages[@]}"
# On a prefix match the action saves a fresh key. Include any new downloads
# and drop stale files from the previous key.
if [[ -d "$cache" ]]; then
  mv -- "$cache" "$archives/previous"
fi
mkdir "$cache"
find "$archives" -maxdepth 1 -type f -name '*.deb' -exec mv -t "$cache" -- {} +
bash scripts/install-ilasm.sh
