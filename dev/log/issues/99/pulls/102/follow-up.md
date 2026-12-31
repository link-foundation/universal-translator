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

## Single SQL statements

At 07:46 UTC, run `bun test js/tests/fragments.test.js -t 'single-row frame'`
to reproduce the [unsupported declaration](evidence/sql37-before.gz).
A statement needs a scope. Use a single row of caller-defined columns
for values, an alias on the update that initializes a binding, and
distinct relations for output and returns. Keep existing standalone
SQLite output for closed literals. Require matching array receivers,
in-bounds indices and the canonical JSON path. A surrounding script must
supply in-range values for free indices. A bare return adds a row as well.

Checking returned JavaScript exposed an [array error](evidence/sql37-fail.gz)
in a declaration. Whole-program fixed-point arithmetic scaled 1 and 2.5
to 16 and 40. It needs the rest of the program to restore the scale.
Keep standalone statements out of that specialization. The
[focused test](evidence/sql37-focus.gz) and [native SQLite example](evidence/sql37-frame.gz)
check real values and distinguish output from returning early.
Run `node examples/queries/sql-frame.mjs` to execute the example.

At 07:52 UTC [319 tests](evidence/sql37-suite.gz), [native scalar tests](evidence/sql37-native.gz),
[format and lint](evidence/sql37-format.gz), [inventory](evidence/sql37-parity.gz)
and [eight module checks](evidence/sql37-mapping.gz) passed.
The [59-profile replay](evidence/parts-wide7.gz) now checks all SQL
fragments on readback. It passed 65,530 of 65,608 selections.
There are [78 errors](evidence/parts-wide7-errors.gz), including 18 functions.

[CI for afcf1c34e](https://github.com/link-foundation/universal-translator/actions/runs/52918500936/job/163832722551)
verified live membership of all 1,794 tasks. See [line 473](evidence/163832722551.log.gz).
Lines 439–457 checked 12 directions on 607 tasks. Lines 422–424
failed on 581 absent and 323 incomplete contracts on that revision.
