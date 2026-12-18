#!/usr/bin/env bash
# Use the SDK's own Roslyn without restoring packages or starting a build server.
set -euo pipefail
export DOTNET_CLI_TELEMETRY_OPTOUT=1
sdk="$(dotnet --list-sdks | tail -1)"
sdk_dir="${sdk#*[}"
roslyn="${sdk_dir%]}/${sdk%% *}/Roslyn/bincore"
runtime="$(dotnet --list-runtimes | grep '^Microsoft.NETCore.App ' | tail -1)"
runtime_dir="${runtime#*[}"
version="$(cut -d' ' -f2 <<< "$runtime")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
references=()
for file in "${runtime_dir%]}/$version/"*.dll "$roslyn"/Microsoft.CodeAnalysis{,.CSharp,.VisualBasic}.dll; do
  references+=("-reference:$file")
done
dotnet "$roslyn/csc.dll" -nologo -noconfig -nostdlib -parallel- \
  "${references[@]}" "-out:$tmp/oracle.dll" "$(dirname "$0")/csharp-scanner-oracle.cs"
cp "$roslyn"/Microsoft.CodeAnalysis{,.CSharp,.VisualBasic}.dll "$tmp/"
cp "$roslyn/csc.runtimeconfig.json" "$tmp/oracle.runtimeconfig.json"
language="${1:-csharp}"
dotnet "$tmp/oracle.dll" "data/grammars/$language/scanner-samples.json" "$language"
