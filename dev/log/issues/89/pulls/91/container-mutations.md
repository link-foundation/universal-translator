# UT-16.7 array bindings, writes and aliases

The [experiment](../../../../../../experiments/issue-89/container-mutations.mjs)
uses the JavaScript translator and every registered formal target. It expands
47 defaults and 19 explicit editions, keeping each distinct even when the
writer produces identical bytes. Fourteen sources are JavaScript. Three
use PHP value assignment to test copying in the opposite direction.

Run from the repository root with Node, /usr/bin/python3, PHP, Ruby, Perl and sqlite3.

```sh
node --max-old-space-size=70 experiments/issue-89/container-mutations.mjs --native > container-mutations.jsonl
```

The command writes one JSON object per direction to stdout and one summary
per probe to stderr. It compares the same translation twice. `result` gives
the direct `meaningDifference` read-back comparison. `semantic` gives the
repository's `checkEquivalence` result after target-specific normalization.
Rejected translations, unreadable output, semantic discrepancies and native
failures produce exit status 1. Add `--strict-tree` to require raw agreement
as well. That stricter run exits 1 on SQL growth and the nested conditionals described below.

Omitting `--native` skips execution. The native check first validates each
original against its specified output. For the six default interpreters it
runs each translation separately and checks exit status zero, exact stdout
including line endings and empty stderr. Explicit older editions receive
only the grammar and equivalence checks.

| Probe | Expected lines | Equal Meta | Semantically equivalent | Matching native translations |
| --- | --- | ---: | ---: | ---: |
| Store through a constant binding | 7 | 66 | 66 | 6 |
| Rebind a mutable name | 8 | 66 | 66 | 6 |
| Store through an alias | 7 | 66 | 66 | 6 |
| Read through an alias | 7 | 66 | 66 | 6 |
| Store through two aliases | 7 | 66 | 66 | 6 |
| Rebind then store through the old alias | 8, 7 | 66 | 66 | 6 |
| Store before rebinding, then read both allocations | 7, 7, 8 | 66 | 66 | 6 |
| Append through an alias and read the original length | 3 | 65 | 66 | 6 |
| Store into a PHP copy | 1 | 66 | 66 | 6 |
| Conditional stores and growth through an alias | 7, 3 | 66 | 66 | 6 |
| Copy a modified PHP array twice and mutate each source | 2, 7 | 66 | 66 | 6 |
| Replace an array after a write through its alias | 4 | 66 | 66 | 6 |
| Skip both replacements and write through the original alias | 7 | 58 | 66 | 6 |
| Read a previous replacement in the next condition and initializer | 4 | 58 | 66 | 6 |
| Copy a PHP array after writing through an immutable index | 4 | 66 | 66 | 6 |
| Rebind four times with a shared original | 7, 2 | 66 | 66 | 6 |
| Rebind five times with a detached original | 2, 3 | 66 | 66 | 6 |
| **Total** | | **1,105** | **1,122** | **102** |

## Failures and scope

Before the fix the first eight probes tested locally (all rows except
store before rebinding) had seven incorrect native translations despite
equal Meta. PHP copied the three shared JavaScript examples. JavaScript,
Python, Ruby and Perl shared the PHP copy. A further probe found a write
before rebinding could print 1 then 7 in PHP where JavaScript printed 7
twice. The final version also prints the replacement's first element, 8.

Both readers now resolve straight-line local array aliases before target
selection. They direct access to the allocation that each name refers to
at that statement. A replacement literal gets a fresh name after evaluating
its initializer. Stores mark the owning array's elements writable. PHP
copies can materialize an independent pristine literal of scalar constants.

The first growth recognition pass runs before type inference. It left
`ys.push(7)` unresolved when `ys` referred to another binding. The typed
pass now recognizes standalone single-argument append methods declared by
the ontology on proven local aliases. It keeps the append in statement order
and resolves its receiver to the correct allocation. When a loop-free branch
mixes stores with growth and observes the length, both engines can reserve
space for each append site and increment a counter only at executed sites.
This needs a stable binding and reads and writes within the initial prefix.
The test exercises the inner and outer branches, including skipping both
appends. Unresolved calls, incompatible argument types, conditional
rebinding and escaping references remain outside this rule.

The PHP copy test writes 7 through a conditional, copies the result, then
writes 5 to the original. JavaScript previously emitted a shared reference
and printed 5. A second copy could also see a later write through the first
copy. Fixed-length scalar arrays now read the current elements from each
immediate source. SQLite evaluates those elements against the current row.
Before these changes 27 formal targets rejected the conditional probe and
SQLite rejected the copy probe. Both also passed the JavaScript
`programGaps` comparison across all 139 profiles including controlled
natural languages. Native coverage here is limited to the six interpreters.

All 66 profiles now accept the growth probe. SQL lowers the array literal
and append into a fixed three-element buffer, indexed stores and an explicit
cursor. This accounts for the one direct tree difference (`ArrayLiteral`
versus `NewArray`). The repository equivalence check applies that same
bounded-growth lowering to the source. SQLite independently printed `3`
for growth and `8` for ordinary array rebinding. The remaining targets
without a native run have only translation and read-back evidence.

The [JavaScript tests](../../../../../../js/tests/container-mutations.test.js)
passed with `bun test js/tests/container-mutations.test.js`. They also
execute a Python-to-JavaScript translation with reads before and after
growth through a detached alias. It printed 2, 3, 1 and 2 in order. The
[Rust tests](../../../../../../rust/tests/array_growth/container_mutations.rs)
are registered under `cargo test --test array_growth container_mutations`.
The native Rust-engine regression uses Node when installed. Rust formatting
was checked locally. Rust compilation and execution remain unverified here.

## Conditional rebinding

The local alias pass follows scalar declarations and conditions that read an
array without exposing it. When a branch rebinds a local to an existing
array or a scalar array literal, each path applies subsequent indexed
writes to its selected array. The tests distinguish the old owner from
the new one and include a user variable named `utarray0` to check generated
names. Both engines reserve new storage before the conditional and evaluate
computed elements at the original assignment. For example, if a write
through `ys` sets `xs[0]` to 4, then `xs = [xs[0]]` must copy 4. A later
write through `ys` must leave the replacement alone.

The pass processes successive conditions in reverse so that an earlier
replacement also redirects later tests and initializers. It handles up to
three such splits with one reassignment per arm, bounding expansion at
eight paths. Beyond three splits, loop-free programs over integer arrays
can instead store every allocation in a separate slice of a single buffer.
Rebinding changes the offset for one name. Each condition runs once, and
the translator checks that no name escapes, the index stays in bounds for
every allocation and the total fits in 16,384 integer slots. Length reads,
growth and unproven indices fall outside this transformation. Reproduce the
two cases separately with `--probe=offset-rebind-4 --probe=offset-rebind-5`.
The paired tests also check chains of 12 and 13 conditions and a collision
with the first generated buffer name.

Escaping references and more general control flow remain open.
Elixir and the seven machine targets read a single nested alternative as
an `If` in place of a `Block` containing that `If`. This accounts for eight
direct tree differences on each of the two successive replacement probes.
All six native checks matched on each probe.

PHP value copies now also snapshot a write through an immutable integer
index, including a chain of immutable names. A mutable index or a value
outside the declared length cannot prove that the array kept its shape.
