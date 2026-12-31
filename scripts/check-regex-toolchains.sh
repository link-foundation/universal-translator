#!/usr/bin/env bash
# Exercise the same TypeScript source with both translators and real compilers.
set -euo pipefail
: "${UT_RUST:?Expected the tested Rust executable}"
# shellcheck source=/dev/null
source scripts/with-scalar-compilers.sh
status=0
node scripts/rattle-project.mjs verify examples/rattle/identity || status=1
bash scripts/check-native-examples.sh regex-compiled || status=1
env -u UT_RUST bun experiments/issue-89/regex-compiled.mjs kova blood rattle || status=1
bun experiments/issue-89/regex-compiled.mjs kova blood rattle || status=1
bun experiments/issue-89/blood-recipes.mjs --native || status=1
bun experiments/issue-99/list-text-copies.mjs || status=1
bun scripts/check-rosetta.mjs probe-text 377 blood,kova "$UT_RUST" || status=1
bun scripts/check-rosetta.mjs probe-text 4709 blood,kova "$UT_RUST" || status=1
for profile in blood kova rattle; do
  env -u UT_RUST bun experiments/issue-89/path-recipes.mjs "$profile" --native || status=1
  bun experiments/issue-89/path-recipes.mjs "$profile" --native || status=1
done
exit "$status"
