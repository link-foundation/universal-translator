#!/usr/bin/env bash
# Run in a clean container with only Bun and the already-built translator.
set -euo pipefail
[[ ${UT_TRANSLATION_ONLY:-} == 1 ]]
for tool in rustc cargo gcc clang cc python python3 node java javac swiftc go dotnet zig; do
  if command -v "$tool" >/dev/null; then
    echo "Unexpected target tool in the translation-only image: $tool" >&2
    exit 1
  fi
done

check_translation() {
  local source
  source=$("$@" translate python rust - --all-or-nothing <<< 'print(42)')
  [[ $source == *'fn main()'* && $source == *'println!'* ]]
  if "$@" translate python rust - --all-or-nothing <<< 'print('; then
    echo 'Malformed Python was accepted' >&2
    exit 1
  fi
  echo "$* accepted valid Python and rejected malformed Python without a target compiler."
}

translator=${UT_RUST:-target/debug/universal-translator}
check_translation bun bin/universal-translator.js
check_translation "$translator"
UT_RUST="$translator" bun --smol --eval '
  import assert from "node:assert/strict";
  import { createTranslator } from "./js/src/index.js";
  import { translationProfiles } from "./scripts/parity/profiles.mjs";
  import { javascriptEngine, rustEngine, checkedTranslation, prepareChecked } from "./scripts/check-rosetta.mjs";
  import greeting from "./examples/rosetta/19.json" with { type: "json" };

  const profiles = translationProfiles(createTranslator());
  assert.ok(profiles.length);
  for (const engine of [javascriptEngine(), rustEngine(process.env.UT_RUST)]) {
    const prepared = prepareChecked(engine, greeting, profiles, false, []);
    for (const target of profiles) {
      const code = checkedTranslation(prepared, greeting.source, "javascript", target);
      assert.ok(code.trim(), target);
      assert.ok(checkedTranslation(prepared, code, target, "javascript").trim(), target);
    }
    console.log(engine.name, "translated and read back", profiles.length, "profiles");
  }
'
