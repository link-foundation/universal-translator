# Priority fixture audit

I compared every partial contract with the live textual profiles and the
Wasm and JVM binary formats. The [audit log](rosetta-partial.log.gz)
contains page IDs and titles grouped by missing inputs, before and after
the Bash checks. Both inventories loaded and validated the fixture manifests.

| Missing inputs | Before | After |
| --- | ---: | ---: |
| SQL | 181 | 194 |
| SQL, Bash | 78 | 65 |
| SQL, machine inputs | 18 | 21 |
| SQL, Bash, machine inputs | 14 | 11 |
| Total partial tasks | 291 | 291 |

The nine machine inputs are NASM, GAS, ARM64, CIL, JVM, LLVM, WAT, Wasm
and JVM class files. No edition-specific gaps were found. Of the 32
missing NASM inputs, 28 were rejected by the renderer, including 25 for
multiplication. Four rendered, but native and binary fixture verification
remains open.

The SQL fixture renderer rejected 224 recipes, including 71 for vector
workspace. Of the 67 that rendered, the JavaScript reader rejected 66 for
invalid or unbounded integer control flow and page 11907 for arithmetic
outside the portable recursive query subset. None qualified for inclusion.

Of 92 missing Bash inputs, page 796 failed callback type checks and page
11682 failed ontology readback. The other 90 passed translation and
readback. A short 2.2-second screen helped select candidates for full
checks. Its timeouts do not establish failures under the native runner's
120-second limit. Of 17 candidates tested with the full runner, 16
matched all expected observations in native Bash and through JavaScript
readback. Only those 16 joined the reviewed list, including biorhythms,
Bézier intersections and CORDIC. Page 18723 exceeded the full native
timeout. Rust readbacks remain for CI.

## Reproduction

Run `node experiments/issue-99/recipe-gaps.mjs` for the remaining
renderer gaps. To check a rendered candidate, use
`UT_TRANSLATION_ONLY=1 node experiments/issue-89/priority-inputs.mjs sql 11907`.
The [Bash command](../../../../../../examples/rosetta/priority.md#additional-typed-inputs)
checks all 16 accepted recipes with native execution enabled. The focused
test runs under Node and Bun.

```sh
node --test --test-name-pattern='reads back Bash digit searches' js/tests/rosetta-priority-inputs.test.js
bun test -t 'reads back Bash digit searches' js/tests/rosetta-priority-inputs.test.js
```
