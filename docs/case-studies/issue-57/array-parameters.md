# Typed array parameters

## Ada

Both writers declared an inferred array parameter as `Long_Long_Integer`
and then used array attributes and indexing on it. Both readers also lacked
type mappings for `Integer_Array` and `Real_Array`. They now preserve the
element type in the subprogram heading and resolve parenthesized indexing
against the lexical binding. GNAT accepts the resulting unconstrained array
formal parameters with the bounds of each caller's array.

The independent Ada program walks its vectors backwards and uses the native
`Float_IO` output procedure. The native reference and both generated versions
agree for all five vectors, including bounds `0 .. -1` for the empty vector.
Both engines check recursive read-back in each direction and still pass the
WebAssembly and JVM binary references. The contract covers 104 textual targets.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-ada.log.gz)

Run the isolated tests and the native task probe from the repository root.

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'Ada unconstrained'
cargo test --locked --test real_numbers round_trips_ada_unconstrained_array_parameters_and_their_lengths
bun scripts/check-rosetta.mjs probe 780 ada target/debug/universal-translator
```
