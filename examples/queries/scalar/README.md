# Standalone field selections

A query such as `SELECT age FROM people;` projects one field from every row in
source order. A LINQ expression such as `from person in people select person.Name;`
defers projection until the consumer requests a value. The scalar profiles cover
one standalone selection on a named external table. Filters, joins, expressions
over fields and multiple projections remain outside this subset. The reader
recognizes the emitted syntax and checks that the selector uses its bound row.
It requires the same internal whitespace.

Crystal, Elixir and Rattle emit expressions. Supply the input variable as an
ordered array, list or vector of string-keyed records. Include the projected
key on every row. Use a nullable value type such as Crystal's `Int64?`, Elixir's
`nil` alongside integers, or `Option<i64>` in a Rattle `BTreeMap<String, Option<i64>>`.
Rattle clones the projected cell and borrows the input for the iterator's lifetime.
A deferred Crystal or Rattle expression returns a consumable iterator. Evaluate
the expression again to restart it. Elixir returns a stream.

## Blood and Kova

Include the generated definitions alongside a host with the signatures in
[host.blood](host.blood) or [host.kova](host.kova). Call `ut_select(1)` for the
example table. The host owns the data and uses opaque `i64` handles for tables,
rows and cells. Handle zero denotes a null cell. Encode actual integer zero with
a nonzero handle.

- `ut_count(table)` gives the row count.
- `ut_row(table, index)` returns a row handle for a zero-based index below the
  count. Counts and indices use Blood's `u64` or Kova's `usize`.
- `ut_lookup(row, key)` reads a nullable cell. The example binds row 11 to
  age handle 101 and Name handle 102. Row 12 contains nulls.

An eager selection yields a vector or list of cell handles, such as
`[101, 0]`. Keep those cell values stable for the lifetime of the result.
A deferred selection stores only the table handle. For a view returned by
`ut_select(1)`, enumerate from zero up to but excluding `ut_len(view)` and call
`ut_at(view, index)` each time. For Name the example returns 102 then zero.
Keep the table available for as long as the view is used.

Run `node --test js/tests/scalar-selections.test.js` to check translation and
readback. The host tests translate the example functions to JavaScript and run
the lookups there. Native compilation is outside these tests.
