# Unicode case folding in imported grammars

The native Tree-sitter importer used JavaScript `toLowerCase`/`toUpperCase` for
case-insensitive patterns. `ß` expanded to `SS`, producing an invalid native
`char` declaration. An initial compatibility guard reported that production
unsupported. It still missed simple regex equivalents such as `k`/`K`,
`s`/`ſ`, and final Greek sigma. ASCII-only range folding also missed
supplementary characters and additional members of ASCII equivalence classes.

Tree-sitter documents its use of [Rust regex syntax](https://tree-sitter.github.io/tree-sitter/creating-parsers/2-the-grammar-dsl.html).
The repository's `regex-syntax 0.8.12` dependency uses Unicode 16 simple case
folding. The fix generates equivalence classes from the pinned
[Unicode 16 CaseFolding.txt](https://www.unicode.org/Public/16.0.0/ucd/CaseFolding.txt),
using only common (`C`) and simple (`S`) mappings. Full (`F`) and Turkic (`T`)
mappings are excluded. The source digest, version, copyright and license are
retained with the compact table. Its 1,454 groups cover 2,938 scalars and match
every entry of the independently generated Rust reference table.

The guarded dependency patch replaces its folding function with a local helper.
Literals use complete equivalence classes. Ranges add equivalent scalars without
enumerating the whole Unicode space. Negation closes the excluded set first;
intersection, subtraction and symmetric difference close both operands before
the operation, following `regex-syntax`'s `visit_class_set_binary_op_post`.
Thus `/ß/i` accepts `ß` and `ẞ`, while rejecting `SS`; `/[a-z]/i` also accepts
Kelvin sign and long s. Default folding does not equate dotted/dotless Turkish i
with ASCII i. Ligatures do not expand into multiple characters.

Fifteen small acceptance/rejection fixtures include these cases, Unicode
properties, supplementary-plane ranges and set operators. Their imported Links
programs are shared with the Rust workspace test. Both executors must preserve
the original bytes even for rejected input. The JavaScript test regenerates
each Links program in memory and checks it against the shared fixture.

Before the fix, 11 of the 15 cases failed. Afterward, the focused Node and Bun
grammar suites pass 36 tests. The complete reference-table comparison passes
without compiling Rust. The new Rust fixture requires hosted execution; local
compilation remains constrained by the 2.92 GiB container limit. Captured logs
are in `data/2026-12-05-continuation`.

Reproduce the data and focused checks with:

```sh
curl -fL https://www.unicode.org/Public/16.0.0/ucd/CaseFolding.txt -o .cache/CaseFolding-16.0.0.txt
node experiments/issue-57-session/build-case-folding.mjs
node experiments/issue-57-session/build-folding-fixtures.mjs
node experiments/issue-57-session/verify-folding-reference.mjs /path/to/regex-syntax-0.8.12/src/unicode_tables/case_folding_simple.rs
node --test --test-timeout=30000 js/tests/grammar-case-folding.test.js js/tests/grammar-catalog.test.js js/tests/grammar-workspace.test.js
```

The 46-source catalog still reports 19 converted, 24 incomplete and three failed
sources. Every source retains unverified semantic lowering. This change does
not implement contextual reserved words, missing scanners, the importer's
existing Unicode-property approximations, inline regex flags, or different
Unicode versions used by other pinned generator releases. Those require
separate implementation and verification before grammar completeness can be
claimed. All 1,792 Rosetta contracts remain incomplete; the strict gate stays
failing and PR 58 remains draft. The upstream defect and proposed correction
are tracked in [Meta Language issue 260](https://github.com/link-foundation/meta-language/issues/260).
