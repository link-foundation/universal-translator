# Engine translation

## Initial comparison at 9a5e2cc7a

[Issue 32](https://github.com/link-foundation/universal-translator/issues/32)
asks for a comparison with the maintained Rust port and for regeneration
to prevent drift. There are two different tests of completeness.

* The [forward report](evidence/engine-report.md.gz) lists 395 JavaScript
  modules and 15 declarations. It links each source to its Rust candidates
  and lists missing capabilities. Of the 395, 20 emitted a module, 264
  emitted fragments and 111 emitted no Rust. None passed the separate
  whole-program translation path. The [archive](evidence/engine-diffs.tar.gz)
  includes the full JSON report with line ranges and 318 comparisons of
  emitted text with Rust candidates. A file with no output has no patch.
  Empty patches mean that the emitted bytes match.
* The [two-way audit](evidence/engine-roundtrip.jsonl.gz) checks each
  original file independently. JavaScript passed 20 of 395, declarations
  passed 5 of 15 and Rust passed 11 of 369. The two JSON files in
  `js/src` contain halves of one compiled WebAssembly dependency. They
  were counted as JavaScript statements by the original audit. The
  [Rust-to-Python test](../../../../../../js/tests/rust-python.test.js)
  loads the combined module and exercises its public entry points.

Both reports count files. They cannot establish that a Rust module with
a different representation implements the same API. Six derived files
match byte for byte. The regeneration test now includes the corpus
frequency tables and numeric annotations. A separate comparison rejects
any newly identical module missing from the regeneration list.

## Reproduction

Choose a fresh output directory. The last command exits 1 while any
source is refused and reports separate counts by language. The
`programs` job uploads this JSONL even when another parity step fails.

```sh
node experiments/issue-32/self-translate.mjs --check-derived
node experiments/issue-32/self-translate.mjs --output ./engine-audit
node --test --test-concurrency=1 js/tests/{source-roundtrip,rust-python}.test.js
bun experiments/issue-57-session/audit-self-translation.mjs > engine-audit/roundtrip.jsonl
```

The forward audit initially stopped at inherited TypeScript interfaces
and tagged templates because the syntax inventory lacked entries.
The inventory now records both obligations. The writer still needs to
preserve interface inheritance and the raw and cooked strings passed to
a tag. At this revision 385 files contain export obligations and 338
contain imports. A safe module translation needs resolved bindings,
initialization order and target APIs. Dynamic property access in 369
files and implicit coercions in 366 require value and type information
before the writer can choose equivalent Rust operations. Check any
extension against the original file, the emitted file and the return
translation before counting it. Fragment output stays outside the
successful totals.

## Scanner follow-up

The [scanner comparison](evidence/engine-diffs.tar.gz) showed that only
the leading documentation differed. The two ports now share the
explanation of nesting and grammar-specific quote handling. Seven
engine pairs regenerate byte for byte. The reverse test no longer strips
comments and compares nine delimiter cases through the recovered
function. All 35 source, reverse, round-trip and text export tests passed
under Node. Bun also verified regeneration and the separate Objpak
runtime generator. Its output uses language-specific constants, so it
stays separate from the general module count.


## Declaration and runtime comparison at 4d87ddc40

The [forward audit](evidence/self-report-7.md.gz) covered 397 JavaScript
files and 15 declarations. Twenty files yielded modules, 265 yielded
fragments and 112 yielded no Rust. Six declarations yielded Rust API
signatures. Nine declarations were refused. This comparison matches
declarations to the port of their runtime file and reports signature
differences separately from executable implementations.

The [two-way report](evidence/typed-self.jsonl.gz) and
[counts](evidence/typed-self.log.gz) cover the same files plus 370 Rust
sources. The passing paths include 20 JavaScript modules, 11 Rust modules
and six TypeScript declarations. All 745 refusals still fail the gate.
The interface for question lookups now retains the named string union and
field documentation. The [Node](evidence/typed-forward.log.gz) and
[Bun](evidence/typed-forward-bun.log.gz) runs passed 42 tests each.
[Seven derived modules](evidence/typed-derived.log.gz) still regenerate exactly.

The interval comparison exposed two concrete differences in the
handwritten Rust implementation. Trimming used the Rust whitespace set
instead of the ECMAScript set for U+FEFF and U+0085, and subtracting one
from a recovery row of zero could underflow. See the [whitespace](evidence/spans-before.log.gz)
and [row](evidence/spans-row-before.log.gz) regressions, the
[Rust comparison](evidence/spans-rs-before.log.gz) and the
[18 passing comparisons and six tests](evidence/spans-after.log.gz).

## Keyword tables at a54c33463

The [generated lexer table](../../../../../../js/src/meta/scalar-keywords.js)
pairs identifier keys with single-quoted strings. The reader only
recognized template literals after those keys. The [two failing tests](evidence/keywords-before.log.gz)
use the generated module and an unsorted pair with escaped characters.
Sorting would change JavaScript enumeration. A vector of owned pairs
preserves declaration order, with an identifier entry in the text table
and a distinct Rust initializer for the literal form. The reader still
refuses duplicates, computed keys, mixed forms and effects.

The [19 tests](evidence/keywords-after.log.gz) compare the two directions,
including exact recovery of the source and the same Links. The [native
comparison](evidence/keyword-rust.log.gz) compiles the output, checks every
key and value in order, then checks a write through the Rust binding.
The [diff against the maintained module](evidence/keyword-port.patch.gz)
shows why this file stays out of the [seven exact regenerations](evidence/keyword-derived.log.gz).
The maintained port includes the external lexer files and also implements
`is_reserved`. Replacing it with a mutable table would lose that function.

The [forward report](evidence/keyword-forward.md.gz) lists all 413 inputs.
The [two-way audit](evidence/keyword-self.jsonl.gz) and [summary](evidence/keyword-self.log.gz)
cover 398 JavaScript sources, 15 declarations and 371 Rust sources.
The passing counts are 21, 6 and 11 respectively. The gate exits 1 for
the remaining 746 files.

```sh
bun --smol test js/tests/{text-exports,source-roundtrip,text-imports}.test.js
node experiments/issue-57-session/self-translation-rust.mjs
```
