#!/usr/bin/env bash
# Replay a concurrent preview, a fresh release, then a rerun using only
# temporary file-based repositories. Run from the repository root after npm ci.
set -euo pipefail
export GIT_ALLOW_PROTOCOL=file npm_config_offline=true npm_config_ignore_scripts=true
unset GITHUB_TOKEN GH_TOKEN RELEASE_PR_TOKEN NODE_AUTH_TOKEN
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export GITHUB_OUTPUT="$work/outputs"
git init -qb main "$work/release"
git archive HEAD scripts .changeset package.json package-lock.json CHANGELOG.md .prettierignore .prettierrc docs/screenshots/example-app | tar -xC "$work/release"
cd "$work/release"
git config user.name Test
git config user.email test@example.invalid
git add .
git commit -qm validated
ln -s "$root/node_modules" node_modules
GITHUB_SHA=$(git rev-parse HEAD)
export GITHUB_SHA
preview=docs/screenshots/example-app/example-app-en-light.png
printf 'test preview\n' > "$preview"
git commit -qam preview
expected=$(git rev-parse HEAD)
git clone -q --bare . "$work/remote.git"
git remote add origin "$work/remote.git"
git reset --hard "$GITHUB_SHA"
node scripts/version-and-commit.mjs --mode changeset
test "$(git rev-parse HEAD^)" = "$expected"
grep -Fx version_committed=true "$GITHUB_OUTPUT"
release=$(git rev-parse HEAD)
test "$release" = "$(git --git-dir="$work/remote.git" rev-parse main)"
git reset --hard "$GITHUB_SHA"
node scripts/version-and-commit.mjs --mode changeset
test "$(git rev-parse HEAD)" = "$release"
grep -Fx already_released=true "$GITHUB_OUTPUT"
echo 'Replayed a pending release after preview and recovered the exact release on retry.'
