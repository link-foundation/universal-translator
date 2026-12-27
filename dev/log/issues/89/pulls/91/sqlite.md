# SQLite execution and readback

The 36 shared fixtures in `rust/tests/fixtures/sqlite-actions.json` include the 23 SQLite gaps from the earlier reference run. Both readers reconstruct programs from the SQLite statements. The JavaScript suite executes the statements with SQLite, checks output and checks for leftover transactions and temporary tables. Its file tests use in-memory implementations of the SQLite shell's readfile and writefile functions.

Run the JavaScript checks from the repository root.

```sh
node --test --test-concurrency=1 js/tests/{sqlite-actions,sqlite-flow,sql-values}.test.js
```

All 136 tests passed locally. Rust verification here was limited to formatting. The paired Rust tests are in `rust/tests/sql_values/sqlite_actions.rs`.

## Native requirements

Use SQLite with JSON functions. The argument script takes a JSON array of strings bound to `:ut_arguments` and defaults to an empty list. The native runner binds the bytes as hexadecimal data on each invocation, including replay. File programs use the shell's fileio functions. Only run trusted programs with filesystem access.

The worker and socket programs need a POSIX host, pthreads, SQLite development headers and loadable extensions. The native runner compiles the extension on demand. To run a generated system script independently, use the following commands in a private build directory with paths adjusted to the checkout.

```sh
gcc -std=c11 -pthread -shared -fPIC -Wall -Wextra -Werror -o ut_system.so common-library/sqlite_system.c
sqlite3 -batch -bail -cmd '.load ./ut_system.so sqlite3_utsystem_init' :memory: < program.sql
```

The extension runs two arithmetic workers or a loopback TCP request and reply. The translator checks UTF-8 byte counts against the receive sizes. Tests include changed operands and messages.

## Scope

Closed helper calls, classes and callbacks specialize at their call sites. Real arithmetic uses an exact grid of sixteenths where supported. More complex recursions use typed patterns in `data/runtime/sqlite-recursions.json`. Their slots allow changed inputs and bounds, with repeated values checked on readback. The recursive query family allows up to 64 statements and one million UTF-16 code units. Changes outside a rule's structure or domain require an independent supported translation. Arbitrary object graphs, recursion and network protocols remain outside these plans.

## Recursive text and independent inputs

A recursive query can append to a text column and print its final value.
Previously, the reader interpreted every state column as an integer or an
array, so it rejected the first text assignment. The two planners now check
the column type across every branch, including branches skipped at runtime.
They track UTF-16 lengths without constructing the intermediate text.
The bounds are 8 million live code units, 64 million carried across rows,
20,000 mixed output lines and 8 million output code units. Arithmetic on a
text column, uninitialized reads and exponential growth fail validation.

To reproduce the text case and check the independent scripts, run

```sh
bun --smol test js/tests/sqlite-flow.test.js -t 'bounds text accumulators'
bun --smol experiments/issue-89/sql-recipes.mjs
UT_SQL_TRACE=1 bun --smol experiments/issue-89/sql-survey.mjs 14103 20632
```

The second command verified 63 pinned observations for 57 independent scripts
through native SQLite and translated JavaScript. The renderer can reuse
a bounded input workspace across calls, copy integer arrays in chunks of
64 and compare single Unicode scalars as code points. A loop with a
non-unit step cannot use the contiguous result projection. The experiment
changes the step on page 8727 and checks that the renderer rejects it.
An unreviewed script must fail rendering or recursive-query validation.
The survey reports those two stages separately. The paired Rust job must
still verify each newly listed script.
