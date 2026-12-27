# Compositional selection queries

From the repository root, run:

```sh
node examples/queries/verify-native.mjs
```

The example requires Python 3 (with SQLite), Node and a .NET SDK. It uses four
records in memory and removes its temporary C# project afterward. The existing
native CI job executes the same check.

This selection returns `[19, 43]` in SQLite and its Python, JavaScript and C#
translations:

```sql
SELECT age + 1 FROM people AS person WHERE age >= 18 AND age < 65;
```

The data contains ages 12, 18, 42 and 70. C# materializes the SQL result with
`ToArray()`. A Python generator translates to deferred LINQ instead; changing the
second age to 21 leaves the materialized result at `[19, 43]` and changes the
subsequently enumerated result to `[22, 43]`.

The C# check also compiles complete generated functions with array and enumerable
return types, nested comprehensions, and a range variable that shadows a source
binding. The translator gives the C# range variable a distinct local name.

## Named collections

For a named collection of string-keyed rows, a direct selection of one or
more columns preserves input order. SQL materializes the result. A LINQ
projection can defer the field lookup until the caller asks for the next row.
The supported expressions vary by target. The tests also cover SQL null
values, negation and membership. Joins, grouping and ordering remain outside
the single-relation subset.

A single deferred lookup such as `from person in people select person.Name;`
creates a SQLite temporary view. Supply the named input as a rowid table in
the intended row order, with `_rowid_` available as the implicit ordering key.
Keep that binding stable and reserve `temp.ut_deferred` on the connection.
To enumerate, open a cursor with `SELECT * FROM temp.ut_deferred;`. It reads
the field values at enumeration time, including SQL nulls. Close the cursor
and run `DROP VIEW temp.ut_deferred;` before reusing the name. An ordinary
eager projection still emits a bare `SELECT`.

Run `node examples/queries/verify-callbacks.mjs` with a PHP CLI to exercise
the PHP 5 output on sparse input keys. This profile uses anonymous functions
(PHP 5.3 and later). The deferred result is a closure. A call returns
`array(true, $value)` for a row, including a null value, or `array(false)`
when exhausted. The ECMAScript 5 output uses a `next()` method returning
`{ done: false, value: ... }` or `{ done: true }`. Both forms capture the input
once. The reader checks the bindings, cursor updates and termination conditions
before reconstructing a deferred projection.
