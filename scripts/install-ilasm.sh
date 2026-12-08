#!/usr/bin/env bash
# ILAsm ships as a NuGet package for each runtime identifier.
set -euo pipefail

archive="$RUNNER_TEMP/ilasm.zip"
curl --fail --location --silent --show-error --retry 3 \
  https://api.nuget.org/v3-flatcontainer/runtime.linux-x64.microsoft.netcore.ilasm/8.0.0/runtime.linux-x64.microsoft.netcore.ilasm.8.0.0.nupkg \
  --output "$archive"
echo "e7c3c4a9a082a11c7e91ce74ba5dad83a8877f4ed85d5f8e1f2c9ea6c2cadee7  $archive" | sha256sum --check
unzip -qo "$archive" -d "$RUNNER_TEMP/ilasm"
ilasm="$RUNNER_TEMP/ilasm/runtimes/linux-x64/native/ilasm"
chmod +x "$ilasm"
echo "ILASM=$ilasm" >> "$GITHUB_ENV"
