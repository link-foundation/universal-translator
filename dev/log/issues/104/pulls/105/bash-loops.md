# Bash loop checks

I selected three fixtures with finite searches and no per-iteration helper
processes. Each command below ran against the entire pinned output, including
the largest input. Times cover fixture preparation, JavaScript readback and
native execution together. The earlier short screen in
[the partial audit](rosetta-partial.md) underestimated how many pages could
finish within the standard runner's budget.

| Page | Workload | Elapsed |
| --- | --- | --- |
| [9677](../../../../../../examples/rosetta/9677.json) | Bond percolation on a 10 by 10 grid | 5.1 s |
| [11549](../../../../../../examples/rosetta/11549.json) | Expression searches for 100 and 211 | 4.8 s |
| [14182](../../../../../../examples/rosetta/14182.json) | Consecutive numbers with divisor constraints | 4.9 s |

```sh
for page in 9677 11549 14182; do
  node --max-old-space-size=192 experiments/issue-89/priority-inputs.mjs bash "$page"
done
```

## Repeated predicates

For branches inside loops the [renderer](../../../../../../examples/rosetta/priority/bash.mjs)
now uses the same direct predicate call as a loop guard. A negated
predicate on [11682](../../../../../../examples/rosetta/11682.json) now reads

```bash
var0 "${var9}"
if (( (!REPLY) )); then
```

This removes one command substitution per iteration. A standalone test can
consume the reply immediately. A compound expression could overwrite it
with another call, so it keeps its existing rendering. All 497 previously
reviewed Bash scripts rendered identically before and after this change.

The [tests](../../../../../../js/tests/rosetta-priority-inputs.test.js)
also cover a positive predicate on [14176](../../../../../../examples/rosetta/14176.json).
Both predicate examples passed JavaScript readback. The bounded native check
for 11682 still covers just its first three rows. Neither predicate example
has a full native result here. Rust execution remains for CI.

```sh
UT_TRANSLATION_ONLY=1 node experiments/issue-89/priority-inputs.mjs bash 11682 14176
node experiments/issue-104/bash-small.mjs
bun --smol test -t 'Bash percolation|standalone Bash predicates|real Bash callback' js/tests/rosetta-priority-inputs.test.js
```
