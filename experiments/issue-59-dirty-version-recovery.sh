#!/usr/bin/env bash
# An earlier workflow step merges changesets before the release job refreshes main.
set -euo pipefail

temp_dir="$(mktemp -d)"
trap 'rm -rf "$temp_dir"' EXIT
cd "$temp_dir"
git init -q -b main
git config user.name "Release regression fixture"
git config user.email "fixture@example.org"

mkdir .changeset
printf 'Change A\n' > .changeset/a.md
printf 'Change B\n' > .changeset/b.md
printf '1.0.0\n' > version.txt
git add .
git commit -qm 'Validated checkout'
validated_sha="$(git rev-parse HEAD)"

git rm -q .changeset/a.md .changeset/b.md
printf '1.0.1\n' > version.txt
git add version.txt
git commit -qm 'Recovered version commit'

git checkout -q --detach "$validated_sha"
cat .changeset/a.md .changeset/b.md > .changeset/merged.md
rm .changeset/a.md .changeset/b.md
if git rebase main; then
  echo 'Expected rebase to reject the modified checkout.' >&2
  exit 1
fi
git restore .changeset/a.md .changeset/b.md
rm .changeset/merged.md
git merge --ff-only main
test "$(cat version.txt)" = '1.0.1'
