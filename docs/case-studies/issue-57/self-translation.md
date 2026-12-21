# Self-translation through shared concepts

Run these checks at the repository root with the usual dependencies prepared.
The second command also requires rustc and a linker. It creates a temporary
executable and removes it after the check.

```sh
node --test js/tests/self-translation*.test.js
node experiments/issue-57-session/self-translation-rust.mjs
```

## What crosses the language boundary

The first complete module pair is `js/src/meta/question-aspects.js` and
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
  is downloaded into the ignored grammar cache and verified by SHA-256.
  Its [public domain dedication](https://github.com/link-foundation/meta-ontology/blob/a4db5bbb25b8817536e41b63ec81f58fab8018c6/LICENSE)
  applies to Git blob `7ef6bd76a3b5a23f938c0ba47548340c73140919`.
  The adapter reads start, category and expands links and writes
  [nested executable rules](../../../experiments/issue-57-session/arithmetic.lino),
  including left recursion. The arithmetic
  check renames the two parameters to x and y for this grammar only and
  verifies each expression's operator category before translation. The
  translator reads the original declaration and supplies the typed semantics.
- Upstream already shares data. The [meta-language morphology input](https://github.com/link-foundation/meta-language/blob/bf0b8463ce1140aafd26ada3962afd6bd2df6861/js/scripts/morphology-source/meta-ontology-russian-grammar.lino)
  and [meta-ontology Russian grammar](https://github.com/link-foundation/meta-ontology/blob/a4db5bbb25b8817536e41b63ec81f58fab8018c6/networks/grammar/ru.lino)
  have the same Git blob `a8b4d34c6d493987459931bb8657b2b76c0568dd`.
  This establishes snapshot reuse. It does not establish automatic updates
  or a runtime dependency on the ontology kernel.

Compare the conversion with a clean download using
`node experiments/issue-57-session/arithmetic.mjs | diff - experiments/issue-57-session/arithmetic.lino`.
CI enables the same comparison with `VERIFY_GRAMMAR_SOURCES=1`.
The [original input](data/2026-12-19/arith-before.log.gz) failed the nested
grammar round trip. [The converted grammar](data/2026-12-19/arith-after.log.gz)
passes the same check, including multiplication precedence and rejection of
malformed expressions. Ordinary local parsing uses the converted file offline.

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

## Exported text functions

At `6e44081e` the [source audit](data/2026-12-16-continuation/tx3-audit.jsonl.gz)
covers 222 JavaScript files, 221 Rust files and 13 declarations. The
[summary](data/2026-12-16-continuation/tx3-audit.log.gz) shows two successes
in each direction. The remaining 220 JavaScript and 219 Rust files stop
at the reader. Declarations are counted separately.

The second pair is `js/src/meta/language-id.js` and
`rust/src/meta/language_id.rs`. The module comments now use the same
wording so the reverse direction can recover the documentation too.
[Text rules](../../../experiments/issue-57-session/text-functions.lino)
describe five operations on text. The adapter parses named exports with
the shared grammar builder, uses concrete byte spans for captures and
checks repeated bindings and names. The intermediate Links represent
the operation, names and literals. The emitters apply language-specific
naming rules. The accepted layouts require well-formed Unicode and
a single BMP separator for splitting, since JavaScript advances by
one UTF-16 code unit. Unsupported shapes still block the module.

[203 checks](data/2026-12-16-continuation/tx2-tests.log.gz) cover the
readers, reverse translation and negative cases including duplicate
bindings. [Regeneration](data/2026-12-16-continuation/tx4-derived.log.gz)
matches both Rust files byte for byte. Compiling multiple generated
modules at crate scope first [failed with E0753](data/2026-12-16-continuation/tx3-rust.log.gz)
because an inner documentation comment followed a different item.
Compiling each in its own module preserves the comments.
[Execution](data/2026-12-16-continuation/tx4-rust.log.gz) compares both
languages on missing, empty, repeated and Unicode separator cases.

## December 18 question and answer keys

The third pair connects `js/src/meta/questions.js` and
`rust/src/meta/question_keys.rs`. Both sides now use the same aspect
list to build the question and answer keys used by the natural language
reader, writer and catalog. The Links grammar captures a literal prefix
and the argument to interpolate. It requires the argument to be bound
and accepts only lowercase ASCII letters and hyphens in the prefix.
The re-export has a distinct dependency on the static array pair above.
An unknown owner, a different dependency or an inconsistent binding fails
the translation.

The 17 tests in `js/tests/self-translation*.test.js` and
`js/tests/source-roundtrip.test.js` passed under Node and Bun.
The Rust probe compiled the translated modules together and compared both
functions against JavaScript with all four aspects and seven additional
strings, including empty and multilingual text. The
[whole-file audit](data/2026-12-18/self-translation.jsonl.gz) found
three complete pairs among 457 files. It still rejects 219 JavaScript
modules, 219 Rust modules and 13 declaration files.

## December 19 ordered delimiter scans

The fourth pair is the block comment scanner used by the lexer, comment
language detection and layout. The [Links grammar](../../../experiments/issue-57-session/text-functions.lino)
captures the names of the arguments and local variables, the quote
character and the order of the four branches. A reader must recognize
each branch exactly once and check every use of its bindings. For example,
opening a nested group must advance by the length of the opening mark.
Using the closing mark there makes translation fail even when both marks
happen to have equal lengths.

The caller supplies nonempty delimiters, the index of a known opener and
flags for nesting and quoted text. The JS caller can omit either flag
to select false. The Rust call passes both explicitly. The index and
exclusive end count elements in the input sequence. The JS lexer uses
UTF-16 offsets into strings. Layout and the Rust scanner use scalar
arrays. The [cases](../../../experiments/issue-57-session/scan-inputs.mjs)
compare the consumed prefix using the appropriate unit in each calling
convention. This avoids treating an emoji as a single JS code unit.
The quote test accepts one scalar occupying one UTF-16 code unit. The
return value pairs an end offset with a flag for a complete match.

Each checked-in body translates to the other one byte for byte. The two
files have different documentation. The translated documentation follows
the source, so only the return leg must reproduce the entire original.
This pair remains a port in the issue 32 comparison, which reserves the
derived list for identical files. Caller translation and arbitrary loops
remain open. The reverse test also changes the bindings, the quote to π
and the priority of closing over opening when the two markers coincide.

```sh
node --test js/tests/self-translation.test.js js/tests/self-translation-reverse.test.js js/tests/source-roundtrip.test.js
bun experiments/issue-57-session/self-translation-rust.mjs
node experiments/issue-57-session/audit-self-translation.mjs 1/1
```

[Node](data/2026-12-19/scanner-node.log.gz) passed 21 tests before the
additional rejected-token check. [Bun](data/2026-12-19/refactor-tests.log.gz)
passed the expanded suite including grammar replay. The
[Rust executable](data/2026-12-19/scanner-rust.log.gz) matched all nine
scan inputs. The [semantic audit](data/2026-12-19/scan-self.log.gz)
still exits unsuccessfully with 218 unread modules in each language and 13
untranslated declarations.

## December 20 searches over a suffix of records

The fifth complete JavaScript input is
[the WebAssembly control helper](../../../js/src/formal/machine-reader-wasm-control.js).
It finds the last frame outside a trailing sequence of conditional arms.
A loop at that position can restart across the arms. An intervening block
prevents the search from reaching an older loop.

The `suffix-search` rule captures the exported name, the record sequence,
two field tests, the selected record, the index and the suffix length.
The [Links layouts](../../../experiments/issue-57-session/text-functions.lino)
read and emit both languages. JavaScript uses `findLastIndex` and Rust uses
`rposition`. The Rust result is an optional pair containing a borrow of the
record and the number of skipped elements. The Rust local gets a prefix so
a JavaScript identifier such as `loop` remains legal. Both readers reject
conflicting names and require exact reconstruction.

The inputs must be dense arrays of ordinary records with side-effect-free
fields and no inherited negative index. The Rust caller supplies two pure
predicates matching the truth values of the named JavaScript fields.
For the WebAssembly helper these indicate an alternate branch label and
a loop label. Absent labels count as false. The standalone Rust check
compares eight inputs against the original JavaScript, including an empty
stack, a top-level loop, nested loops and a block hiding an outer loop.
The reverse tests also start from a Rust function using unrelated field
names. The repository has four independently checked-in Rust modules with
verified round trips. The fifth Rust implementation is generated. Translating
the WebAssembly callers and their frame types remains open.

## Ordered maps from a JSON import

`js/src/meta/io.js` enumerates the I/O operations once. Its first
export shares the original records. The other two maps capture strings
during initialization. Replacing a record in the JSON dependency leaves
the first map unchanged. Editing a shared record changes the visible
record, while the two lookup tables retain their original strings.

The nested Links record the import, ordered entries, projection with a
nonempty text filter and inverse projection. Rust receives the dependency
from a loader once per instance. The host supplies entries in JavaScript
`Object.entries` order and shares row handles. A repeated key updates
its value at its first position. Reversing the projected map must use
that order, including when several keys map to the same value.

Run `bun test js/tests/map-exports.test.js` for two-way reconstruction,
renamed bindings, invalid data and altered operations. Run
`bun experiments/issue-57-session/check-map-exports.mjs` to compile
the emitted Rust, compare the actual tables and test mutation and repeated
keys. This profile requires a resolved JSON object of records, text fields
for the projection and canonical module syntax. General computed values,
getters and live updates to the derived tables remain outside this profile.

## Checked frequency tables

The grammar for a frequency module records three operations. A file
supplies groups of readings and a map of unsigned counts. One query
returns the count for a key or zero. The other selects the first entry
with the supplied form and collects counts in caller order. A missing
group, missing form or nonpositive count gives no result. An empty
request with a matching form succeeds with an empty list.

In JavaScript the projection determines the key of the count table.
The Rust reader must also match the field in the deserializer with the
field in the lookup. Both functions must resolve the same import.
The grammar handles canonical identifiers and paths under
`data/translation`. It checks the imported counts against the Rust
`u32` range. The accepted JSON must survive a parse and serialization
with only whitespace changes. This rejects duplicate fields and numeric
spellings such as `1.0` that JavaScript would normalize to integers.
The profile assumes an immutable asset, string arguments and dense
arrays of strings. It does not model arbitrary JavaScript objects or
mutation after import.

Run `bun test js/tests/frequency-modules.test.js` for reconstruction
from either complete module, independent renaming, scope errors,
incompatible data and changed guards. Set `UT_TRACE_MODULES=1` to see
both trees and the emitted source on a round-trip mismatch. The
[whole-source audit](data/2026-12-20/freq68-audit.jsonl.gz) recognizes
17 JavaScript files, 9 Rust files and 5 declarations. The remaining
438 files are still blocked.

## Numeric annotations

The two imprecision modules exposed a difference before translation.
JavaScript used a truth test on an existing annotation. Rust checked for
a string. As a result JavaScript replaced an empty label on a fractional
value while Rust kept it. Reproduce the [overwrite](data/2026-12-20/tags78-red.log.gz)
with `bun test js/tests/ranking.test.js -t 'preserves existing text annotations'`
on the parent of c886c83c. Both versions now keep every existing string,
including an empty string. Decimal text remains exact. For binary64 values
typed as integers the classifier distinguishes fractional or nonfinite
values from integers outside the safe range.

The Links grammar records the tree dependency, integer classifier and
postorder visitor separately. Every classifier must be called, every call
must bind locally, and tag names must be safe as both bindings and literal
keys. Both tree dependencies must resolve to the repository implementations.
The first [reverse parse](data/2026-12-20/tags78-try.log.gz) lost the target
path. Deriving it relative to the peer meta directory lets the reader
check the import again without embedding a list of eligible programs.

Run `bun test js/tests/annotation-modules.test.js` to check both complete
files, renaming, shared and distinct classifiers, malformed guards, captures
and imports. The [focused tests](data/2026-12-20/tags78-tests.log.gz) and
[whole-source audit](data/2026-12-20/tags78-audit.jsonl.gz) verify
reconstruction of 18 JavaScript files, 10 Rust files and 5 declarations.
The remaining 436 files still need support. The tree implementation itself
is a dependency and does not count as a translated file.

The [audit after adding the two callback readers](data/2026-12-20/callback81c-audit.jsonl.gz)
checks 471 complete modules. The 33 previously reconstructed files still
round-trip. The remaining 438 include the new JavaScript and Rust readers.
Run `bun experiments/issue-57-session/audit-self-translation.mjs` for
per-file obligations and failed stages.

### Sibling text modules on December 21

The natural-language catalogue imports a generated vocabulary. The
[initial tests](data/2026-12-21/batch177-red.log.gz) show why translating
an isolated string table loses information. A value in the outer table
can be a reference to a constant exported from a sibling. Translate the
binding and its use as separate Links and reconstruct both files. The
reader rejects dynamic expressions, cycles, extra statements and paths
outside the sibling directory. Retain the formatting directive as a
documentation node. A bare leaf after the import changed the path
parsed from the indented table in the [first attempt](data/2026-12-21/batch177-try.log.gz).

Run `node experiments/issue-57-session/check-text-imports.mjs` to compile
the resulting Rust module and compare every length-prefixed key and
value with JavaScript in enumeration order. The [native comparison](data/2026-12-21/batch177d-native.log.gz)
matched all 74 entries and 878,686 bytes. The [five focused suites](data/2026-12-21/batch177d-tests.log.gz)
passed 36 tests. The [original audit](data/2026-12-21/batch177-self.jsonl.gz)
and [new audit](data/2026-12-21/batch177c-self.jsonl.gz) cover the same
477 files. Reconstruction increased from 33 to 34 files, including
19 of 232 JavaScript files, 10 of 232 Rust files and 5 of 13 TypeScript
files. The remaining 443 files still prevent full self-translation.
