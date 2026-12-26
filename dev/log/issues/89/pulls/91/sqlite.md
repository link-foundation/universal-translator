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
