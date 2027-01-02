# Rosetta input generation and native worker time

## Prime triangle, page 14224

At revision 417556, the [task](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Prime-triangle/00-TASK.txt)
asks for prime sums along a permutation with fixed endpoints. The example
enumerates rows lazily. A second traversal caches counts by the last
vertex and the set of unused entries. [Three native checks](evidence/triangle-native.log.gz)
compare all rows through size 9 with exhaustive permutations, check
the endpoints and primality through size 20 and compare counts against
[OEIS A036440](https://oeis.org/A036440/b036440.txt). Size 1 is undefined
in this task.

The [portable case](../../../../../../examples/rosetta/14224.json)
fits each row into nine decimal digits. Its [generation log](evidence/triangle-build.log.gz)
covers 123 textual profiles. The [probe](evidence/triangle-probe.log.gz)
checks 131 independent sources and all twelve directions among JavaScript,
Python, Rust and Go with the JavaScript engine. The
[scheduler checks](evidence/triangle-checks.log.gz) confirm regeneration
and inclusion in CI. The native matrix must still check the generated code.

## A shared process hid fifteen results

On January 2, [shard 49](https://github.com/link-foundation/universal-translator/actions/runs/53248752183/job/164909868893)
reported sixteen `ETIMEDOUT` errors at 05:45:39 UTC. [Lines 449–465](evidence/164909868893.log.gz)
show a single checked process failed for page 13005. That batch included
a SQL translation with a 100,000-iteration histogram. Once any array
was initialized, Rust cloned and rewrote even scalar expressions on
every simulated step. The same execution proof runs during generation
and equivalence checking.

The Rust planner now records which steps actually read an element or
length when checking the tree. It borrows scalar expressions and still
resolves every indexed read against the current values. One unoptimized
planning pass on the same lowered tree fell from
[6.90 seconds](evidence/flow-speed-before.log.gz) to
[1.80 seconds](evidence/flow-speed-after.log.gz). Both agreed with
JavaScript on the column names, 49 steps and grouping. The
[vector regression](evidence/flow-test.log.gz) checks a valid read and
an out-of-range read of the same expression. The [SQLite execution](evidence/flow-13005.log.gz)
matched stdout. The complete hosted Rust invocation needs another run
to establish its time, since the old process reported no per-target times.

Each SQL direction in a mixed task now has its own process budget.
The [reproduction](evidence/batch-sql-before.log.gz) failed all three
directions in a mock batch. [After isolation](evidence/batch-sql-after.log.gz)
the failed SQL request stays visible and both neighbors are checked.
The time limit and simulation limits are unchanged.

## One Bash worker outlasted the other three

At 05:09 UTC the [paired native job](https://github.com/link-foundation/universal-translator/actions/runs/53248752183/job/164909868090)
started four workers. [Lines 3958, 4834 and 4989–4990](evidence/164909868090.log.gz)
show Bash starting last, SQLite finishing at 05:22:49 and the job
stopping at 05:32:30. Only 321 of 500 Bash inputs had finished.
There was one serial queue per language. The final three workers had no
work once the other languages finished.

The [new work list](evidence/priority-native-tasks.log.gz) sends up to
16 reviewed Bash page IDs per process, matching the existing readback
batch. The same worker limit applies. The scheduling test
[failed before](evidence/priority-tasks-before.log.gz) and
[passed after](evidence/priority-tasks-after.log.gz). It compares all
500 IDs in order, checks other profiles and preserves the cheaper
translation-only run. [Two local inputs](evidence/priority-two-bash.log.gz)
passed JavaScript readback and native Bash. A hosted run with both
engines is still required.

## Reproduction

```sh
node --test js/tests/rosetta-prime-triangle.test.js
bun --smol experiments/issue-104/probe-modular.mjs 14224
python3 experiments/issue-104/sql-plans.py --flow
python3 experiments/issue-104/sql-plans.py --test
bun --smol experiments/issue-104/sql-translation.mjs 13005
node --test --test-name-pattern='timed-out SQLite|reviewed Bash page' js/tests/{rosetta-progress,rust-gates}.test.js
UT_PRIORITY_GROUP=native UT_TRANSLATION_ONLY='' bash scripts/check-priority-inputs.sh --list-tasks
```

## Stable sorting, pages 344 and 2208

Both [native examples](../../../../../../examples/rosetta/more-examples.md#sorting-with-a-callback-and-stable-keys)
use library sorting with a custom callback. JavaScript string ordering
compares UTF-16 code units. The [initial test](evidence/sort-before.log.gz)
put a supplementary character before U+E000. Comparing code points
in the callback now agrees with Python. The [three tests](evidence/sort-after.log.gz)
cover equal words under case conversion, decreasing lengths and stability
by either column. [Bun output](evidence/sort-javascript.log.gz) matches
[Python output](evidence/sort-python.log.gz).

For task 2208 the [fixture generator](../../../../../../examples/rosetta/priority/sort-stability.mjs)
observes JavaScript's built-in sort. Four programs check whether row
indices are in stable order. The three negative controls break the city
tie, the country tie or the order of distinct keys. A finite sample
cannot establish a language guarantee. The [sort examples](../../../../../../examples/rosetta/more-examples.md#sorting-with-a-callback-and-stable-keys)
link the specifications. Task 344 still needs portable callback support.

The [SQL translator](evidence/stable-regression-before.log.gz) and the
[independent SQL generator](evidence/stable-recipe-before.log.gz) both
assumed every array held words. The dictionary now ranks only the text
columns. Numeric indices keep their values, and a row outside the text
array fails validation. The [regression](evidence/stable-regression.log.gz)
and [SQLite comparison](evidence/stable-sql-final.log.gz) passed. The
[131 independent readbacks](evidence/stable-inputs-final.log.gz),
[12 directions and four native sources](evidence/stable-native-final.log.gz),
[eight additional native inputs](evidence/stable-machine-final.log.gz)
and [JVM and WebAssembly checks](evidence/stable-focused.log.gz) passed.
The hosted Rust translator still needs to run these cases.

```sh
bun --smol test js/tests/rosetta-sorting.test.js js/tests/sqlite-lifetimes.test.js
node experiments/issue-104/priority-digests.mjs 2208
node experiments/issue-99/independent.mjs 2208
bun --smol experiments/issue-57-session/priority-probes.mjs - 2208
bun --smol experiments/issue-104/sql-translation.mjs 2208 10225 13300
```
