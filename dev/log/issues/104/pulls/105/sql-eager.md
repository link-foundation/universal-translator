# SQLite calls inside loops and expressions

The [native comparison](https://github.com/link-foundation/universal-translator/actions/runs/53248752183/job/164909869727)
at `39657e76e` passed 26 of 29 text tasks. Both engines rejected Perlin
noise at [lines 2141–2143](evidence/164909869727.log.gz), optics data
analysis at lines 2155–2157 and Hex dump at lines 2160–2162. The same
failure affected matrix powers at [line 432](evidence/164909868539.log.gz)
and Wolstenholme numbers at [line 457](evidence/164909868594.log.gz).
The [local regression](evidence/eager-before.log.gz) failed at line 11.

The original expression substitution path supports small arithmetic
helpers. It cannot substitute a sequence of statements into an expression.
The separate control flow path reused one result variable. A second call
in the same expression would overwrite it. The optics and hex examples
also contain dozens of consecutive equality tests with constant writes.
Copying every arm into the query would consume its instruction budget.

Both planners now evaluate nested eager arguments first. Each invocation
has a separate result and a local scope at its original statement. Loops
and guards still determine whether and how often the statements run.
Consecutive matches on an unchanged key can scan shared literal columns.
The scan preserves source order, the last matching write and the initial
value for missing keys. A closed flow must pass the same termination,
arithmetic, index and cumulative storage checks as before. Recursive
calls, effects in helpers, free names and calls in short-circuit tests
cannot use this path. The pass allows up to 16 calls and four active
helper bodies.

## Reproduction

```sh
bun --smol test js/tests/sqlite-nested-calls.test.js
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/sqlite-*.test.js
bun --smol experiments/issue-104/sql-translation.mjs 961 18599 9983 18691 20200
python3 experiments/issue-104/sql-plans.py
cargo test -j 1 --test sqlite_nested_calls
```

- The [initial broader check](evidence/eager-checks.log.gz) caught four
  unexpected acceptances of straight-line helpers. After reserving those
  cases for the existing arithmetic path, [411 tests passed](evidence/eager-checks-two.log.gz)
  and one native test was skipped by translation-only mode. All
  [seven nested call tests](evidence/eager-after.log.gz) passed in native mode.
- The [candidate trace](evidence/eager-hosted.log.gz) tested 89 programs with
  helpers from the first failing shards. Five reached the integer planner.
  All five passed [SQL readback and native output](evidence/eager-native-five.log.gz)
  using the JavaScript translator. Other refusals include allocation size,
  cumulative copies, unsupported text operations and transition limits.
- The [isolated Rust planner check](evidence/eager-compare-five.log.gz)
  used the same JavaScript reader inputs and compared all expanded
  statement trees, including the literal tables. Peak child RSS was
  347,640 KiB. This check omits the Rust reader, emitter and source
  locations. The full Rust regression still needs hosted verification.
- The [parity inventory tests](evidence/parity-eager.log.gz) passed and
  [537 packaged fixtures](evidence/fixture-eager.log.gz) were present.
  These checks cover the registered contracts. The full catalog and
  self-translation reports remain separate.

## Conditional calls and loop exits

The [divisibility job](evidence/164909869788.log.gz) failed on both engines
at lines 2104–2109. Page [2006](evidence/branches-before-2006.log.gz)
returned from two nested conditions inside a counted loop. Specialization
had passed the loop unchanged to a planner that cannot execute returns.
It now saves the result, stops the counted loop and guards the remaining
statements. A return inside a deeper loop cannot use that break. The
tests cover an empty iteration range, the first iteration and rejection
of a counter read outside its scope.

Page [9910](evidence/branches-before-9910.log.gz) calls a helper in a branch
test. The previous planner expanded only initializers, assignments and
printed values. The new invocation stays inside the enclosing scope.
A call in a short-circuited right operand still cannot be hoisted.
The [algebra job](evidence/164909869753.log.gz) at lines 2155–2157
exposed [another refusal](evidence/tropical-before.log.gz) on page 13784.
A conditional return inside a nested helper now moves all following
statements to the alternate branch. A test checks a skipped division by
zero and rejection when the divisor can actually be zero.

```sh
bun --smol experiments/issue-104/sql-translation.mjs 2006 9910 13784
bun --smol test js/tests/sqlite-nested-calls.test.js
bun --smol test js/tests/sqlite-flow.test.js -t 'scopes a counted loop'
python3 experiments/issue-104/sql-plans.py
```

- All three [native outputs and readbacks](evidence/tropical-native.log.gz)
  and [12 nested call tests](evidence/tropical-tests.log.gz) passed.
- [The existing test](evidence/branches-suite.log.gz) required rejection
  of an in-scope return. Its [replacement](evidence/branches-counted.log.gz)
  verifies actual values. The [translation suite](evidence/tropical-suite.log.gz)
  passed 417 tests and skipped one native-only test.
- [Eight isolated Rust expansions](evidence/tropical-plans.log.gz) matched
  the JavaScript statements. This harness supplies the original tree for
  the single counted helper directly to the scope and expansion functions.
  Both full Rust test targets still require hosted verification.
