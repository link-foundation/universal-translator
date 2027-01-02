# Rechecking the native failures

The [native run](https://github.com/link-foundation/universal-translator/actions/runs/53248752183)
tested `39657e76e`. The [captured workflow](evidence/53248752183.log.gz)
includes earlier failures even where a later local replay succeeded.
For individual lines below, use the linked job logs.

## SQLite integer calls

[Prime searches](evidence/164909873452.log.gz) failed at lines 2119,
2128, 2131, 2134, 2137 and 2185. [Decimal carry](evidence/164909873461.log.gz)
failed at line 2132. The translator refused the programs before SQLite
could execute them. Three changes preserve where a call takes effect.

- Use a single-iteration loop to leave a nested helper. Propagate an
  early return through each intervening loop without breaking the
  caller's loop. Compare the [first failure](evidence/prime-before.log.gz)
  and [native results](evidence/prime-native.log.gz).
- A helper may assign and print at a direct assignment. Keep that output
  in sequence with the caller's writes. [Carry result](evidence/carry-native.log.gz).
- Evaluate calls in a while condition on entry and after every iteration,
  including a continue. [Back edge results](evidence/retest-native.log.gz)
  and [broader tests](evidence/loops-suite.log.gz) cover this change.

[Super-Poulet search](evidence/prime-trace-after.log.gz) then exceeded
600,000 transitions. Test factors in pairs within the signed 16-bit
search. The factorial prime search mixed a numeric helper and a printing
procedure, so it now walks digits and trial factors in one program.
[Other lengths](evidence/factorial-checks.log.gz) check the arithmetic
in C with overflow trapping, Python and JavaScript.

[Paraffins](evidence/164909873501.log.gz) failed at lines 2446–2448.
Repeated expansion of branch-count helpers exceeded the statement
budget. Count multisets of branches by marking one occurrence and
removing identical copies. This needs [29 instructions](evidence/paraffins-trace.log.gz).
[Markov text](evidence/164909873579.log.gz) failed at lines 8328 and 8438.
Select occurrences by rank in packed windows in corpus order. The
[73 instructions](evidence/markov-trace.log.gz) retain the seed, duplicate
weights and stopping rules. All four original JavaScript searches remain
executable test oracles. The Python implementations retain their own
algorithms.

| Page | Before | After |
| --- | --- | --- |
| 8178 | [139 passed](evidence/paraffins-primary.log.gz) | [140 passed](evidence/paraffins-candidate.log.gz) |
| 11308 | [139 passed](evidence/markov-primary.log.gz) | [140 passed](evidence/markov-candidate.log.gz) |
| 14387 | [139 passed](evidence/factorial-primary.log.gz) | [140 passed](evidence/factorial-probes.log.gz) |
| 14391 | [139 passed](evidence/poulet-primary.log.gz) | [140 passed](evidence/poulet-probes.log.gz) |

The [same shard](evidence/164909873579.log.gz) refused fixed records at
lines 9052 and 9163. Each of 800 output positions visited slots in a
compressed byte stream. Each visit scanned all 48 literal keys. Both
translators now index a constant column directly for consecutive keys
starting at zero. Check both bounds before reading. Keep the ordered
scan for sparse or repeated keys. [Before](evidence/dense-before.log.gz)
and [after](evidence/markov-native.log.gz) cover defaults, duplicates,
SQL execution and readback. [Thirteen paired trees](evidence/dense-plans.log.gz)
matched in the isolated Rust and JavaScript planners. This uses one
reader and does not replace a full Rust test.

## Sequences and loop scope

The [new contracts](../../../../../../examples/rosetta/more-examples.md#jacobsthal-and-pell-numbers)
cover pages 14186 and 14192. [Eight example tests](evidence/pell-native.log.gz)
compare the portable calculations with arbitrary precision, reference
indices and recurrence identities. The [signed C checks](evidence/pell-signed.log.gz)
exercise both outputs. [Jacobsthal](evidence/jacob-probes.log.gz) and
[Pell](evidence/counters-probes.log.gz) each passed 140 focused checks.
These include 131 independent inputs, machine execution and SQLite.
The probe also checks twelve directions using the JavaScript engine.

Eleven [Pell readbacks](evidence/pell-repeated-counter.log.gz) lost the
identity of two local variables named `k`. A descending loop takes the
form of a while loop after lowering. Its initializer needs a declaration
before the pass that separates duplicate counter names. Compare the
[small reproduction](evidence/counters-before.log.gz) with the
[scope tests](evidence/counters-tests.log.gz). Folding adjacent single-use
expressions also brings the independent Python input within the SQLite
instruction budget.

At `a6fe2c19a`, the [PR workflow](evidence/53261246925.log.gz) reported
stale parity records on lines 30642, 35375 and 49072. The [regenerated
inventory](evidence/dense-inventory.log.gz) checked 5,297 records and
passed 21 tests. Line 43959 expected any change of a Fibonacci bound to
fail. Rechecking the bound correctly supports a shrinking loop. The
[reproduction](evidence/fibonacci-mutable.log.gz) and [regression](evidence/fibonacci-after.log.gz)
check its exact output and rejection of unbounded growth.

## Linked file truncation

[Native file tests](evidence/164909873647.log.gz) lines 2142–2160 and
2193–2222 passed a 64-bit size to wrappers expecting a 32-bit parameter.
The C# and Kotlin overloads now preserve the size through the native
call. Truncate a five-byte file through a symbolic link to three bytes.
Check the same size, a negative value, extension and 4,294,967,297,
which would wrap to 1 if narrowed. [Before](evidence/linked-before.log.gz)
and [after](evidence/linked-after.log.gz) exercise both C# profiles and
Kotlin with the JavaScript engine. [Common library tests](evidence/linked-common.log.gz)
passed ten cases. Rust generation still needs the hosted check.

## Reproduction

Run the probes with the native tools installed. Narrow the page list
to isolate a failure. The [three SQL replays](evidence/dense-sql.log.gz)
compare stdout byte for byte.

```sh
bun --smol test js/tests/sqlite-nested-calls.test.js js/tests/sql-values.test.js
bun --smol experiments/issue-104/sql-translation.mjs 7978 8178 11308 12109 13648 14387 14391 18580 18638
python3 experiments/issue-104/sql-plans.py
python3 experiments/issue-104/check-prime-searches.py
node --test --test-concurrency=1 js/tests/rosetta-{jacobsthal,pell}-numbers.test.js
bun --smol experiments/issue-104/probe-modular.mjs 8178 11308 14186 14192 14387 14391
bun --smol experiments/issue-57-session/linked-paths.mjs - csharp,csharp@5,kotlin
```
