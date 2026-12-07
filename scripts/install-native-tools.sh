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
# opam, OCaml and GMP build Rocq when its cache is cold.
packages=(lua5.4 lua5.3 lua5.1 python3.12 nasm php-cli ruby jasmin-sable perl r-base-core gobjc gdc nim fp-compiler gnat gfortran octave opam ocaml-nox libgmp-dev sqlite3)
# GNU as with gcc builds the AT&T dialect, the cross compiler and
# qemu run the ARM64 one, lli runs LLVM IR and wabt assembles
# WebAssembly text.
packages+=(gcc gcc-aarch64-linux-gnu libc6-dev-arm64-cross qemu-user llvm wabt)
if [ "${INSTALL_OPENGML:-true}" != false ]; then
  packages+=(g++ libffi-dev patch pkg-config scons)
fi
sudo apt-get "${apt_options[@]}" update --error-on=any
sudo apt-get "${apt_options[@]}" install --yes --no-install-recommends "${packages[@]}"
# ILAsm ships as a NuGet package for each runtime identifier.
curl --fail --location --silent --show-error --retry 3 \
  https://api.nuget.org/v3-flatcontainer/runtime.linux-x64.microsoft.netcore.ilasm/8.0.0/runtime.linux-x64.microsoft.netcore.ilasm.8.0.0.nupkg \
  --output "$RUNNER_TEMP/ilasm.zip"
unzip -q "$RUNNER_TEMP/ilasm.zip" -d "$RUNNER_TEMP/ilasm"
chmod +x "$RUNNER_TEMP/ilasm/runtimes/linux-x64/native/ilasm"
echo "ILASM=$RUNNER_TEMP/ilasm/runtimes/linux-x64/native/ilasm" >> "$GITHUB_ENV"
