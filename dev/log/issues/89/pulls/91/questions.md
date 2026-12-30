# UT-16.12 scoped questions and queries

The JavaScript [audit](../../../../../../experiments/issue-89/question-directions.mjs)
reads Python, emits each registered base target and compares the meaning of
the entire program after a fresh parse. Run
`node experiments/issue-89/question-directions.mjs` to repeat it.

| Python input | Programming targets retaining meaning out of 47 | Natural grammars retaining meaning | Write errors | Read differences |
| --- | --- | --- | --- | --- |
| `type(p)` | Python, JavaScript, TypeScript | 73/73 | 44 | 0 |
| `p.__doc__` | Python, JavaScript, TypeScript | 73/73 | 44 | 0 |
| `inspect.getsource(p)` after importing inspect | Python, JavaScript, TypeScript | 73/73 | 44 | 0 |
| `p??` | Python | 73/73 | 46 | 0 |
| `[p.__doc__ for p in people]` | Python, JavaScript, TypeScript | 73/73 | 44 | 0 |
| `[p.__doc__ for p in people if type(p) if p.age > 2]` | Python, JavaScript, TypeScript | 73/73 | 44 | 0 |

The filtered case previously changed getter order in JavaScript and
TypeScript by separating selection from projection. The writers now
evaluate both in one callback per row. A matching row returns a singleton
array, even when the value is null or itself an array. A skipped row
returns an empty array. The ES2015-compatible extraction step reads only
these array lengths and elements. The readers still preserve separate
effectful stages in user programs. SQL and C# LINQ still reject runtime reflection.
These comparisons concern syntax and meaning. They do not establish that
different runtimes expose identical types or documentation.

## Scope, filters and projected fields

The [JavaScript tests](../../../../../../js/tests/queries.test.js) and
[Rust tests](../../../../../../rust/tests/queries.rs) cover these cases.

- In `[type(x) for type in type(items) if type(x)]` only the source calls
  the built-in. The range variable binds the two other calls. The same
  rule applies to an imported alias for `inspect.getsource`.
  A documentation property and an explicit string key stay distinct.
- In `items.filter(x => x > 1).map(y => y + x)`, the map reads an outer
  `x`. Previously the merged projection read the row twice. The JavaScript
  test ran the translated Python with `x = 10` and input `[0, 2, 3]` and
  obtained `[12, 13]`.
- Python `[[r.a, r.b] for r in rows if r.a > 1 if r.b < 4]` and eager LINQ
  with two successive `where` clauses and an ordered two-field projection
  now produce the same query. The conjunction evaluates left to right.
  Native Python on the emitted program skipped the second test for a row
  lacking field `b` and returned `[[3, 2]]`.
- The SQL control `SELECT a, b FROM rows AS r WHERE a > 1 AND b < 4;`
  retains SQL truth and nullable operators through SQL, Python,
  JavaScript, TypeScript, C# and English. SQL null semantics remain
  separate from the host-language conjunction.

Run `node --test --test-concurrency=1 js/tests/questions.test.js js/tests/queries.test.js`.
All 46 tests passed locally. The Rust counterparts await CI. This scope
covers one range variable per selection. Joins, multiple generators,
general schema inference and dialect-wide coercion remain open.

## LINQ continuations

Run `bun --smol test js/tests/query-continuations.test.js`. The readers
build one deferred query per `select … into` stage. A continuation sees
the projected value under its new name. It cannot refer to the previous
range variable unless an outer binding supplies that name. Both writers
can emit a continuation that reuses a name, including after an intervening
stage. An inner `ToArray()` still forces a separate materialization.

Roslyn compiled the generated C# and printed `6,8`. The Python check
skipped a row whose SQL predicate was unknown and returned
`[[null, null], [4, 4]]`. The focused JavaScript run passed 50 tests.
These checks do not extend nested deferred execution to JavaScript,
TypeScript or SQL. The paired Rust cases are in
[continuations.rs](../../../../../../rust/tests/queries/continuations.rs).

## Qualified whole rows

For a single relation, `SELECT p.*` projects the row bound to the visible
alias `p`. Both readers reject a hidden relation name. A quoted `p."*"`
still selects the column named `*`. The regression composes a nullable
SQL predicate with a LINQ continuation that reuses the range name. Native
SQLite returned `[(21, 'Lin')]` for the original and emitted queries.
The focused Bun suite passed 51 tests. Mixed wildcard lists and joins
remain outside this check.

## Delimited SQLite identifiers

Both readers accept bracketed and backtick-quoted identifiers, escaped
backticks, delimited aliases without `AS`, and qualified references to
aliases named `true` or `false`. The tests reject hidden qualifiers
and unterminated identifiers. SQLite returned the expected rows for
five original queries and their five emitted forms. The focused Bun
suite passed 85 tests.

## Bare aliases and output names

`SELECT p.name label FROM people p WHERE p.active = 1` binds the bare
relation name and labels the projected column. Both readers distinguish
alias positions from clause keywords. A label that might also name an
input column cannot be resolved in a predicate without the schema. The
readers reject that ambiguity. The 88 focused checks covered qualified
references and clause boundaries. Native SQLite preserved the values
and column names. Output labels remain specific to SQL.
