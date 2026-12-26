#!/usr/bin/env bash
# Installs Dart, Julia, Scala, Groovy and Zig for the native translation job.
#
# Pinned official archives, checked against their SHA-256 sums.
# Noble's scala (2.11) and groovy (2.4) predate the runner's JDK,
# and Noble has no Zig package.
# Archives are cached between runs, every attempt is capped at
# three minutes so a stalled transfer moves on, and downloads fall
# back to a mirror, because hosts such as Maven Central answer HTTP 429
# to GitHub runners from time to time.
#
# Usage: bash scripts/install-native-archives.sh [--file-io-only|--rosetta-only|--jvm-dotnet-only]
# The full install sets the GitHub Actions environment. File I/O mode
# extracts Dart and Julia under RUNNER_TEMP for its caller to run directly.
# Rosetta mode adds Scala and Groovy to the GitHub Actions path.
# JVM and .NET mode installs just Scala and Groovy.
set -euo pipefail

scope=${1:-}
if [[ $# -gt 1 || ( $# -eq 1 && $scope != --file-io-only && $scope != --rosetta-only && $scope != --jvm-dotnet-only ) ]]; then
  echo 'Usage: install-native-archives.sh [--file-io-only|--rosetta-only|--jvm-dotnet-only]' >&2
  exit 2
fi

tools="$RUNNER_TEMP/tools"
archives="$RUNNER_TEMP/tools-archives"
mkdir -p "$tools" "$archives"

# fetch "<url> [mirror]" <file name> <sha256>
fetch() {
  local urls=$1 name=$2 sum=$3
  if [ -f "$archives/$name" ] && echo "$sum  $archives/$name" | sha256sum --check --status; then
    echo "Using cached $name"
  else
    local ok=
    for url in $urls; do
      if curl --fail --location --silent --show-error --retry 3 --retry-all-errors \
        --retry-delay 5 --connect-timeout 20 --max-time 180 "$url" --output "$archives/$name" &&
        echo "$sum  $archives/$name" | sha256sum --check --quiet; then
        ok=1
        break
      fi
      echo "Download of $name from $url failed, trying the next source"
    done
    [ -n "$ok" ] || { echo "::error::Could not download $name"; exit 1; }
  fi
  cp "$archives/$name" "$tools/$name"
}
if [[ "$scope" != --jvm-dotnet-only ]]; then
  fetch https://storage.googleapis.com/dart-archive/channels/stable/release/3.14.5/sdk/dartsdk-linux-x64-release.zip \
    dart.zip a3adc63537fd9b84a3cc53bd3efff002f9360afb73ca9da6c43e1295e1b1051c
  unzip -qo "$tools/dart.zip" -d "$tools"
  fetch https://julialang-s3.julialang.org/bin/linux/x64/1.13/julia-1.13.5-linux-x86_64.tar.gz \
    julia.tar.gz 3e43b510e4174d2cf711d181eeb6980f87116224eac9d8c9a0ec21d6ec8acad1
  tar -xzf "$tools/julia.tar.gz" -C "$tools"
  if [[ "$scope" == --file-io-only ]]; then
    exit 0
  fi
  {
    echo "$tools/dart-sdk/bin"
    echo "$tools/julia-1.13.5/bin"
  } >> "$GITHUB_PATH"
fi
fetch https://github.com/scala/scala3/releases/download/3.10.1/scala3-3.10.1.tar.gz \
  scala.tar.gz 02bffb7cb800138fc78f54a42fa802feac50918d2202f58d4cd781abf6e953c9
fetch "https://repo1.maven.org/maven2/org/apache/groovy/groovy-binary/5.1.5/groovy-binary-5.1.5.zip
  https://maven-central.storage-download.googleapis.com/maven2/org/apache/groovy/groovy-binary/5.1.5/groovy-binary-5.1.5.zip" \
  groovy.zip 1796d43a3240a577ee816b1d5f637fc9f8de74b597e3639daba4ae3f9651f855
unzip -q "$tools/groovy.zip" -d "$tools"
tar -xzf "$tools/scala.tar.gz" -C "$tools"
# Use the same JDK for Groovy, javac and java in all native matrix groups.
if [[ -x "${JAVA_HOME_21_X64:-}/bin/java" && -n "${JAVA_HOME_21_X64:-}" ]]; then
  echo "JAVA_HOME=$JAVA_HOME_21_X64" >> "$GITHUB_ENV"
  echo "$JAVA_HOME_21_X64/bin" >> "$GITHUB_PATH"
fi
echo "GROOVY_HOME=$tools/groovy-5.1.5" >> "$GITHUB_ENV"
{
  echo "$tools/scala3-3.10.1/bin"
  echo "$tools/groovy-5.1.5/bin"
} >> "$GITHUB_PATH"
if [[ "$scope" == --rosetta-only || "$scope" == --jvm-dotnet-only ]]; then
  exit 0
fi
fetch "https://ziglang.org/download/0.17.1/zig-x86_64-linux-0.17.1.tar.xz
  https://zig.linus.dev/zig/zig-x86_64-linux-0.17.1.tar.xz" \
  zig.tar.xz 3581863e3cbcfd0fce0efc682ce7e9e93da96668a977791d356a26d2a7e9b17a
tar -xJf "$tools/zig.tar.xz" -C "$tools"
echo "$tools/zig-x86_64-linux-0.17.1" >> "$GITHUB_PATH"
