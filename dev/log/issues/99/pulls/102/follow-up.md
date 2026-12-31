# Follow-up experiments for [PR 102](https://github.com/link-foundation/universal-translator/pull/102)

## Host bindings and imported operations

At 07:39 UTC on December 31, SQLite still rejected collection calls as
[non-query programs](evidence/sql36-before.gz). The first reverse test
also showed a [lost binding](evidence/sql36-first.gz). Writing only the
lines between the fragment markers dropped the import that distinguishes
a stack constructor from a free function named stackCreate. Keep the
generated common library imports in JavaScript, ES5 and TypeScript.
This also exposed [six Agda statements](evidence/parts-wide5-errors.gz).
Apply the same integer default used for a free map element to unknown
stack and queue elements while retaining explicitly inferred types.

Run `node examples/queries/sql-collections.mjs` for [native checks](evidence/sql36-native.gz).
The host keeps typed collection handles on a single connection and binds
arguments, lines and an in-memory file map. It evaluates one projection on
one row at a time. A mutation or I/O operation must occupy the entire
projection because SQLite does not order sibling expressions. The
translator supplies no implicit file access. A standalone SQLite client
needs the named bindings to evaluate these fragments.

At 07:44 UTC, [317 focused checks](evidence/sql36-suite.gz) passed.
Reproduce with `bun test js/tests/{fragments,demo-fragments,query-identifiers,sql-values,language-versions}.test.js`.
See [format and lint](evidence/sql36-format.gz) and the [structural inventory](evidence/sql36-parity.gz).
The [demo replay](evidence/parts-wide6.gz) wrote 65,346 of 65,608
selections. All 791 SQL expressions round-trip through JavaScript.
The [262 remaining errors](evidence/parts-wide6-errors.gz) affect SQL
statements and functions. Rust validation runs in CI.
