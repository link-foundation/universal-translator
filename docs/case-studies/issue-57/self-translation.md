# Self-translation through shared concepts

Run these checks at the repository root with the usual dependencies prepared.
The second command also requires rustc and a linker. It creates a temporary
executable and removes it after the check.

```sh
node --test js/tests/self-translation*.test.js
node experiments/issue-57-session/self-translation-rust.mjs
```

## What crosses the language boundary

The complete module pair is `js/src/meta/question-aspects.js` and
`rust/src/meta/questions.rs`. The issue 32 forward adapter reads one frozen
array export. The reverse adapter starts with the Rust file alone. It uses
the translator's Rust reader on the initializer in a local binding, checks
the shared `ArrayLiteral` and `Text` nodes, and requires exact reproduction
of the constant by the Rust emitter. It maps crate visibility back to a
named JavaScript export under this convention. The tests execute the recovered
module, compare exports and ordered values, check immutability and regenerate
the checked-in Rust bytes. JavaScript quoting and whitespace can change.
The profile accepts canonical Rust formatting with optional leading module
comments. Extra items, mismatched bounds and nonliteral elements fail closed.

The other two checks extract the declarations of `add` and `multiply` from
`js/src/index.js`. They compare the typed function trees before translation,
after reading the emitted Rust and after translating back to JavaScript.
The runtime checks compare both generated languages against the original
exports for three integer pairs per function. Rust also checks the array
against the imported JavaScript values. These examples stay within exact
JavaScript integer arithmetic and Rust i64 bounds. Floating point, coercion,
overflow and signed zero remain outside this check.

## Which upstream code and data are involved

- The JavaScript grammar engine uses the meta-language revision in
  `vendor/meta-language-grammar/SOURCE.json`. Cargo pins meta-language 1.1.0.
  These experiments use the JavaScript engine for both directions.
- [The arithmetic network](https://github.com/link-foundation/meta-ontology/blob/a4db5bbb25b8817536e41b63ec81f58fab8018c6/networks/grammar/arithmetic.lino)
  is copied under `experiments/issue-57-session/arithmetic.lino` under the
  [upstream public domain dedication](https://github.com/link-foundation/meta-ontology/blob/a4db5bbb25b8817536e41b63ec81f58fab8018c6/LICENSE).
  Its Git blob is `7ef6bd76a3b5a23f938c0ba47548340c73140919`.
  The adjacent adapter reads start, category and expands links and builds
  meta-language grammar rules, including left recursion. The arithmetic
  check renames the two parameters to x and y for this grammar only and
  verifies each expression's operator category before translation. The
  translator reads the original declaration and supplies the typed semantics.
- Upstream already shares data. The [meta-language morphology input](https://github.com/link-foundation/meta-language/blob/bf0b8463ce1140aafd26ada3962afd6bd2df6861/js/scripts/morphology-source/meta-ontology-russian-grammar.lino)
  and [meta-ontology Russian grammar](https://github.com/link-foundation/meta-ontology/blob/a4db5bbb25b8817536e41b63ec81f58fab8018c6/networks/grammar/ru.lino)
  have the same Git blob `a8b4d34c6d493987459931bb8657b2b76c0568dd`.
  This establishes snapshot reuse. It does not establish automatic updates
  or a runtime dependency on the ontology kernel.

## Remaining scope

The checked-in Rust module is the only independently sourced reverse case.
The arithmetic cases use generated Rust. Full translation of the engine
remains open. For example, translating the whole entry point would require
ES module reexports, imports and the asynchronous timer in `delay`. The
local Rust writer records these limitations in `data/ontology/support.lino`.
The tests for issue 32 retain the distinction between complete modules and
fragments. Neither upstream grammar project failed on the arithmetic examples.

## Whole-source audit

Run the following command at the root. It writes one JSON record per file
to stdout, totals to stderr, and exits 1 if any file is blocked. Append
`1/2` and `2/2` in separate runs to split the sorted file list in two.

```sh
node --max-old-space-size=192 experiments/issue-57-session/audit-self-translation.mjs > /tmp/self-translation.jsonl
```

At commit `428efa14` the audit covered all 419 tracked files in both source
trees. The two successful rows describe the same module pair.

| Source                  | Files | Round trips | Blocked reading source | Declaration only |
| ----------------------- | ----: | ----------: | ---------------------: | ---------------: |
| JavaScript              |   204 |           1 |                    203 |                0 |
| Rust                    |   202 |           1 |                    201 |                0 |
| TypeScript declarations |    13 |           0 |                      0 |               13 |

Each blocked row records its stage and the first diagnostic, capped at 320
characters for engine exceptions. JavaScript rows also carry the issue 32
inventory of potential obligations and source lines where available. In
`js/src/meta/library-members.js` this inventory encounters an unclassified
tagged template at line 139. The reader still runs and reports its own
failure separately. An unexpected apostrophe was the first reader error in
138 Rust files. Further failures can emerge after that token is supported.

Every executable file goes through the closed static adapter if applicable
or through the full program reader. The general route uses `toMeta` and
`fromMeta` for both legs and compares `effectOf` on all three programs.
It rejects unverified imports, module obligations, empty output, identity
output and changes to the effect. It also checks returned source bytes to
guard against omissions in the initial reading. A formatting change alone
can therefore block the general route at `source-fidelity`. The static
adapter checks canonical Rust bytes in both directions. The audit never
substitutes fragments or copied source. Its structural results are separate
from the execution checks above.

Run the audit regression tests with `node --test js/tests/source-roundtrip.test.js`.
