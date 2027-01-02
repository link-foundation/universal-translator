# Issue 79 fragment effects

The [replay](../../../../../../experiments/issue-104/effects79.mjs) selects
the four examples in [issue 79](https://github.com/link-foundation/universal-translator/issues/79)
from the [archived thread](history/threads.jsonl.gz).
This extends the [demo and ownership audit](fragments.md).

## A valid call lost during recovery

Adding `pritn("before")` and `pritn("after")` around the damaged Python
conditional caused the JavaScript translator to turn all three calls into
console output. Both readers used file-wide evidence.

The [JS](../../../../../../js/src/formal/python-recovery.js) and
[Rust](../../../../../../rust/src/formal/parser/concrete/python_recovery.rs)
readers now consider adjacent letter swaps only when the repaired test has
two branches, each containing a single direct call, and one calls `print`.
An explicit binding prevents that correction. The supplied conditional
still yields `a === b` and two console calls. The surrounding calls
keep their names. An isolated `pritn("Equal")` remains a possible user
call and `a = b` remains assignment. The invalid expression `(a = b)`
alone still fails without a test to establish intent.

## Evidence and limits

- The original Python definition and one explicit call survive. The Rust
  module example produces two maps, an import and a map update. The
  [JS](../../../../../../js/tests/context-fragments.test.js) and
  [Rust](../../../../../../rust/tests/context_fragments.rs) tests also cover
  separate imports, constructors, calls and operands. These checks cover the
  reported direction. JavaScript import and native Map syntax still lose
  information on reverse translation to Rust.
- [Mutation selections](../../../../../../js/tests/argument-passing.test.js)
  now have to recover normalized JavaScript from Rust. A call selected alone
  has no function signature from which to infer a borrow. In the complete
  program the generated Rust borrows the vector mutably. I compiled the
  generated program with standalone rustc in both context-dependent and
  same-effect modes. Both runs printed `first = 0`.
- Node passed 64 tests including the 40 demo programs. Bun passed 24 focused
  tests and 56 demo tests including all selectable functions, statements
  and expressions through Python and Rust. These runs exercised the
  JavaScript translator. They do not establish native execution equivalence
  for every demo. Rust translator tests were formatted but remain unexecuted.

```sh
node --max-old-space-size=192 experiments/issue-104/effects79.mjs
node --max-old-space-size=192 --test --test-concurrency=1 js/tests/{context-fragments,argument-passing,demo-editor}.test.js
bun --smol test js/tests/{context-fragments,argument-passing}.test.js
bun --smol test js/tests/demo-fragments.test.js
```
