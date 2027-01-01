# Rosetta Code modular arithmetic checks

Three previously absent tasks now have [independent solutions and expected results](../../../../../../examples/rosetta/integer-search/README.md#modular-arithmetic).
They cover one modular inverse, three systems of congruences and 64 Jacobi
symbols, including zeros and negative signs. The unextended inventory had
1,217 contract files for 1,794 pinned pages. These three pages reduce that
gap by three. A file alone gives no guarantee of completeness.

Run `bun --smol experiments/issue-104/probe-modular.mjs` with Node, Python,
SQLite and Java available. The [recorded probe](rosetta-modular.log.gz)
checked all 131 independent textual inputs per page through the JavaScript
engine and compared the resulting JavaScript behavior with the expected
outputs. It also checked translation from JavaScript through every profile
and back, and direct ontology equivalence for all twelve directions among
JavaScript, Python, Rust and Go. Native checks covered JavaScript, Python,
SQLite, WebAssembly and JVM classes. This probe does not run the Rust
engine or the other native compilers.

The inventory also now reports the run number and names of any unknown
observation fields. Previously a correctly spelled `stdout` could let a
misspelled optional expectation pass through the inventory and remain
unchecked during execution. The [shard tests](../../../../../../js/tests/rosetta-inventory.test.js)
exercise this failure on a priority draft with two runs.
