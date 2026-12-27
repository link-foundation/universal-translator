# SQLite execution for C and C++ library operations

Both implementations use the typed rules in `data/runtime/sqlite-native.json`.
The matcher checks the entire typed body before portable lowering can fold
C++ constants. A dollar sign binds a local name, including the receiver of
a member call. An at sign binds a value used by the SQL statement. Readback
parses each literal, checks ranges, repeated bindings and dependent indices,
and reconstructs the typed operations. Byte indexing returns an integer.
A scoped import stays inside its original block.

These rules cover specific combinations of expressions and control flow.
The input values can vary within the declared domains. In particular,
the view and single-byte character rules restrict raw literal operands to
unescaped printable ASCII. Text length uses UTF-8 bytes. The unsigned
template operation uses 32-bit unsigned arithmetic. Arbitrary templates,
destructors and exception hierarchies remain outside this translation.

The example runner loads `common-library/sqlite_io.c` for byte copies and
formatted word and signed integer extraction. It gives the shell the SQL
through `.read` so input bytes are available on standard input. Argument
scripts bind a JSON array of strings to `:ut_arguments`. Only for this
standalone shell does the runner build the extension with
`-DUT_SQLITE_PROCESS`, enabling a direct call to return a process exit
status. Leave that flag off when embedding SQLite.

The JavaScript tests execute generated statements using the SQLite CLI and
check the output, process status and independent Meta readback. They require
SQLite with JSON and loadable extensions, GCC and SQLite development headers.
Run from the repository root.

```sh
node --test --test-concurrency=1 js/tests/{sqlite-native,sqlite-flow,sqlite-actions,sql-values}.test.js
cargo test --test sql_values sqlite_native
```
