# Translation without installed target languages

The [CI request](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8159456778)
applies to both engines. A source file can be valid input even when the
runner has no interpreter for it. Previously the native matrix, paired
Rosetta probes, unit tests and app tests could all invoke target tools.
Removing the matrix alone would still leave implicit runtime dependencies.

## Routine checks

The release workflow sets `UT_TRANSLATION_ONLY=1` on pushes, pull requests
and release paths. Reusable workflows receive a Boolean opt-in because they
do not inherit the caller's workflow environment. The translator build still
uses Rust and the JavaScript test infrastructure. The paired checks still
require successful translation and parse generated code back where supported.
The [inventory requirement](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8115874753)
and open parity requirements are independent of executing programs.

To reproduce the clean check after installing dependencies and building
the CLI with `cargo build --locked --bin universal-translator`, run

```sh
docker run --rm --network none -v "$PWD:/work:ro" -w /work \
  -v "$(command -v bun):/usr/local/bin/bun:ro" \
  -e UT_TRANSLATION_ONLY=1 ubuntu:24.04 bash scripts/check-translation-only.sh
```

The script checks that target tools are absent, requires Rust source from
Python `print(42)`, and requires a nonzero status for `print(`. Both engines
also translate and read back a greeting across every registered profile.
The workflow performs this check after building the current CLI.
`js/tests/rosetta-translation-only.test.js` checks that a readback error
propagates even when no behavior observer runs.
`js/tests/native-target-groups.test.js` verifies the workflow defaults,
installation guards and optional release dependencies.

## Explicit execution

In Actions, dispatch **Checks and release** with `release_mode=native`.
This requests the native matrix, native conformance and the execution
parts of the paired tests for that run. Missing tools or failed execution
can fail that dispatch. For app execution use the **Example app** workflow
with `execute_examples` enabled. Production app features remain available.

For a small local comparison, run both commands from the repository root.

```sh
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/regex-profiles.mjs javascript
env -u UT_TRANSLATION_ONLY bun experiments/issue-89/regex-profiles.mjs javascript
```

The first command emits and reads the validator. The second additionally
evaluates the generated JavaScript against the regex examples. A successful
translation alone does not establish native behavior.
