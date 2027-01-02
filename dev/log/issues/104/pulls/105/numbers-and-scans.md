# Bit positions, numeric types and character input

## New independent programs

[Page 8217](evidence/8217-probe.log.gz) exercises both ends of powers
of 42 and 1302. Multiplication over four 16-bit limbs keeps the carry
and product within signed 32-bit bounds. The separate JavaScript
implementation uses unsigned shifts and BigInt. The Python reference
isolates the low bit and measures the bit lengths directly.

[Page 10218](evidence/10218-probe.log.gz) compares exact integerness
with distance at most 0.00001 from the nearest integer. A portable
fraction and decimal exponent permit very large values. The [Python
example](../../../../../../examples/rosetta/integerness.py) checks native
integers, floats, complex values, fractions and decimals. The portable
samples use integral imaginary components. Native floating-point checks
can examine only the value stored after rounding.

Both logs record 131 independent source checks and twelve directed
comparisons. The [native replay](evidence/bits-integers-native.log.gz)
checks C with signed overflow trapping, Python and SQLite. The
[rebuild](evidence/bits-integers-build.log.gz) and focused
[Node](evidence/bits-integers.log.gz) and [Bun](evidence/bits-integers-bun.log.gz)
tests cover the fixtures. Other language runtimes need separate execution.

## Guessing games

[The failing test](evidence/scanner-before.log.gz) reports an unsupported
call at line 11. The independent recipe compiler could neither draw a
random target nor call a helper that consumes characters. A scalar
subquery with no outer references can reuse an earlier answer. Instead
each read site now uses its own columns in the outer recursive query.
An empty first read selects the EOF return. The descending search stops
at the first match and preserves the fallback for a miss. The SQL reader
checks termination separately.

[All eight sessions](evidence/scanner-native.log.gz) matched in SQLite
and after translation to JavaScript. The [Node](evidence/scanner-node.log.gz)
and [Bun](evidence/scanner-after.log.gz) checks also count the random
draws. The Bun run rejects both a changed EOF test and a reversed step.

```sh
python3 experiments/issue-104/check-new-contracts.py 8217 10218
bun --smol experiments/issue-57-session/build-integer-search.mjs --check 8217 10218
bun --smol experiments/issue-89/sql-recipes.mjs 6102 6114
node experiments/issue-99/sql-input-digests.mjs 6102 6114
bun --smol test js/tests/rosetta-priority-inputs.test.js -t 'SQLite random draws'
```

## Three-valued logic

[The native example](../../../../../../examples/rosetta/trit.py) distinguishes
failure, uncertainty and success when combining pending conditions. A failure
skips later checks. The ordered and balanced representations give the same
six results on each of the nine ordered pairs. The [first implementation](evidence/7687-nested.log.gz)
used a helper called inside two loops. The SQL planner refused nested
calls in that context. The portable example now uses direct comparisons.
The [131 inputs](evidence/7687-probe.log.gz), [native checks](evidence/7687-native.log.gz)
and [fixture tests](evidence/trit-tests.log.gz) passed.

The [small reproducer](evidence/conditional-helper-before.log.gz) isolated
the failure to repeated calls to one conditional integer helper. Each
eager call now gets private argument copies and local variables, with a
shared result slot. The planners allow up to 16 call sites and check the
existing combined execution budget. [All 54 values](evidence/7687-helper-replay.log.gz)
matched when replaying the original helper in SQLite and JavaScript.
The [SQLite tests](evidence/conditional-helper-batch.log.gz) include a
guard against eager evaluation inside short-circuited expressions.

## Line input with random choices

[Line 11](evidence/sql-turns-before.log.gz) identifies the unsupported
line read. The earlier game recipes did not combine input with literal
arrays and a draw per turn. The independent scripts now keep each roll
in one transition or draw directly from a bounded table of text replies.
A saved score and a turn counter select the board position. The [tests](evidence/sql-turns-after.log.gz)
reject an oversized draw, a disabled EOF exit and a stalled counter.
[All fourteen sessions](evidence/turns-native.log.gz) across four games
matched in SQLite and JavaScript. The [digest check](evidence/sql-turns-digests.log.gz)
covers the two new scripts.

```sh
python3 -B experiments/issue-104/check-new-contracts.py 7687
bun --smol experiments/issue-104/probe-modular.mjs 7687
bun --smol experiments/issue-89/sql-recipes.mjs 6102 6114 11500 11933
node experiments/issue-99/sql-input-digests.mjs 11500 11933
```

## Grouped powers

[The first probe](evidence/powers-probe.log.gz) failed on lines 153, 181,
199 and 206 of the two-page run. Translating the three groupings on
page 10021 into each target in isolation reproduces [all four failures](evidence/power-order-before.log.gz).

* The Python 2 reader consumed the first parenthesis as a print call.
  The power operator has its own precedence rule, outside the ordinary
  binary levels that the reader searched.
* The Bash safety check could only establish constant operands one level
  deep. It now checks nested integer powers and rejects unsafe intermediates.
* LLVM materialized the outer literal just before the final load of the
  inner result. The reader now accepts that ordering for two literal
  pushes after checking the instruction sequence and private slot spans.
* SQLite had no portable projection for a power. An integer cast around
  `pow` now retains an exact, bounded integer result. Reading this form
  back checks all intermediate values and the exponent range 0 through 32.
  Bare real calls and truncating casts remain unsupported.

[The two contracts](evidence/powers-after.log.gz) pass independent input
and readback checks. The [focused suite](evidence/powers-suite.log.gz)
includes 200 Node tests, four native Python examples and SQLite comparisons.
Run `UT_VERBOSE=1 node experiments/issue-104/power-readback.mjs` to inspect
instructions if LLVM readback differs again.

## Exact sequences

The [Engel solver](../../../../../../examples/rosetta/engel.py) reads
each input as a decimal fraction. A binary64 conversion changes later
digits. [All six expansions](evidence/engel-native.log.gz) invert to the
original inputs, including the 231, 150 and 185 digits in the longer
cases. [The portable cases](evidence/engel-probe.log.gz) use two limbs
to avoid overflowing 32-bit sums. See [native checks](evidence/engel-suite.log.gz).

Page 20290 gives a leading zero while its reference
[OEIS A266201](https://oeis.org/A266201) starts at the seed. The
[example](../../../../../../examples/rosetta/goodstein.py) demonstrates
both. The first diagonal in [the local run](evidence/goodstein-native.log.gz)
matches all 17 entries of the [published table](https://oeis.org/A266201/b266201.txt).
The [native tests](evidence/goodstein-suite.log.gz) check the large term
independently. The [portable comparison](evidence/goodstein-probe.log.gz)
uses one algorithm that reinterprets digits and another that borrows in
the polynomial before evaluation. It covers the first ten terms for
seeds 0 to 7 and the remaining required diagonal through 10.

## Egyptian fractions

The [example](../../../../../../examples/rosetta/egyptian.py) for page
10075 finds the longest expansion and the largest final denominator
independently. In denominator order, the first record holders through
99 are 44/53 and 8/97. Through 999 they are 641/796 and 36/457. The
[full run](evidence/egypt-native.log.gz) prints every term, including
the 2,847-digit final denominator for 36/457.

The [portable cases](../../../../../../examples/rosetta/integer-search/exact-arithmetic.md#greedy-egyptian-fractions-10075)
use seven base-10,000 words per denominator for the three sample inputs.
This lets a fixed-width target retain all 25 digits of the final term of
5/121. [Input checks](evidence/egypt-probe.log.gz) cover 131 sources and
twelve translation directions among Python, JavaScript, Rust and Go.
The longer record search runs independently in Python. The first
[scheduling check](evidence/egypt-budget.log.gz) exceeded the algebra
group's estimate. Redistributing the cases kept every example scheduled
exactly once and [passed the original budget](evidence/egypt-checks.log.gz).
