#!/usr/bin/env bash
set -euo pipefail

pending="$(find .changeset -maxdepth 1 -name '*.md' ! -name README.md | wc -l)"
if [ "$pending" -eq 0 ]; then
  echo "::notice title=No changesets to version::Skipped the versioning dry run."
  exit 0
fi
trap 'git restore --source=HEAD --staged --worktree -- .' EXIT
npm run changeset:version
git status --short
