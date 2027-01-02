#!/usr/bin/env bash
# Replay a concurrent preview, a fresh release, then a rerun using only
# temporary file-based repositories. Run from the repository root after npm ci.
set -euo pipefail
export GIT_ALLOW_PROTOCOL=file npm_config_offline=true npm_config_ignore_scripts=true
unset GITHUB_TOKEN GH_TOKEN RELEASE_PR_TOKEN NODE_AUTH_TOKEN
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Run this replay even when the real changeset has already been consumed.
# git archive may lazily fetch .gitattributes from outside a sparse checkout.
# Use only materialized files so the entire replay can run offline.
mkdir -p "$work/release/docs/screenshots"
cp -R scripts .changeset package.json package-lock.json CHANGELOG.md .prettierignore .prettierrc "$work/release/"
cp -R docs/screenshots/example-app "$work/release/docs/screenshots/"
cd "$work/release"
cat > .changeset/replay.md <<'EOF'
---
'@link-foundation/universal-translator': patch
---

Exercise a preview refresh before publication.
EOF
export GITHUB_OUTPUT="$work/outputs"
git init -qb main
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
git clone -q --bare . "$work/remote.git"
git remote add origin "$work/remote.git"

run_versioner() {
  : > "$GITHUB_OUTPUT"
  if ! node scripts/version-and-commit.mjs --mode "$@" > "$work/version.log" 2>&1; then
    tail -50 "$work/version.log"
    exit 1
  fi
  grep -aoE 'Fast-forwarding over.*|Current version:.*|New version:.*' "$work/version.log" || true
}

replay_release() {
  local expected release
  expected=$(git rev-parse HEAD)
  git reset --hard "$GITHUB_SHA"
  run_versioner "$@"
  test "$(git rev-parse HEAD^)" = "$expected"
  grep -Fx version_committed=true "$GITHUB_OUTPUT"
  release=$(git rev-parse HEAD)
  test "$release" = "$(git --git-dir="$work/remote.git" rev-parse main)"
  git reset --hard "$GITHUB_SHA"
  run_versioner "$@"
  test "$(git rev-parse HEAD)" = "$release"
  grep -Fx already_released=true "$GITHUB_OUTPUT"
  echo "Recovered the exact $1 release on retry."
}

replay_release changeset
GITHUB_SHA=$(git rev-parse HEAD)
printf 'next preview\n' > "$preview"
git commit -qam preview
git push origin main
replay_release instant --bump-type patch --description "Exercise instant versioning"
