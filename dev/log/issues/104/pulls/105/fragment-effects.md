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

## Reading the module back

Before the change the JavaScript reader typed `new Map()` as an integer
call, lost the association with `map.set` and dropped both module imports
when writing Rust. The [JavaScript](../../../../../../js/src/formal/rust-maps.js)
and [Rust](../../../../../../rust/src/formal/common_library/rust_maps.rs)
readers now identify a native constructor and a standalone update to its
binding in the same block. They invert the local namespace and named
imports emitted for `mod helper;` and `use crate::helper::greet;`.
They leave other receivers and calls with a used result alone. JavaScript
`set` returns the map and Rust `insert` returns the previous value.

The script and function each declare a map. Only the function inserts
a value, so Rust infers the types there. The unused script binding takes
the existing empty-map default `BTreeMap<String, i64>`. Both constructors
write native BTreeMaps. This supports the observed insertion. JavaScript
does not retain the original Rust container name or explicit generic
arguments, and an ordered map would iterate differently from a JavaScript
Map. The checks cover neither iteration nor general module resolution.

The JavaScript translator recovered identical JavaScript after the second
Rust translation. I compiled the returned program with standalone rustc,
supplying `pub fn greet() {}` in a temporary `helper.rs` because the report
did not include that file. The binary exited successfully with no output.
The compiler warned about the unused import, outer map and helper function.

## Evidence and limits

- The original Python definition and one explicit call survive. The Rust
  module example produces two maps, an import and a map update. The
  [JS](../../../../../../js/tests/context-fragments.test.js) and
  [Rust](../../../../../../rust/tests/context_fragments.rs) tests also cover
  separate imports, constructors, calls and operands.
- [Mutation selections](../../../../../../js/tests/argument-passing.test.js)
  now have to recover normalized JavaScript from Rust. A call selected alone
  has no function signature from which to infer a borrow. In the complete
  program the generated Rust borrows the vector mutably. I compiled the
  generated program with standalone rustc in both context-dependent and
  same-effect modes. Both runs printed `first = 0`.
- Node passed 66 tests including the 40 demo programs. Bun passed 123
  tests including all selectable functions, statements
  and expressions through Python and Rust. These runs exercised the
  JavaScript translator. They do not establish native execution equivalence
  for every demo. The [Rust job](evidence/164873742070.log.gz)
  later passed mutable arguments on line 16459, import and binding
  recovery on line 16695 and the fragment cases on lines 16945–16955.

```sh
node --max-old-space-size=192 experiments/issue-104/effects79.mjs
node --max-old-space-size=192 --test --test-concurrency=1 js/tests/{context-fragments,argument-passing,demo-editor}.test.js
bun --smol test js/tests/{context-fragments,collection-targets,demo-fragments,source-layout}.test.js
```

## Every demo selection

The [picker](../../../../../../examples/universal-app/src/examples.js)
walks nested expressions as well as top-level statements. Its
[generated inputs](../../../../../../examples/programs/fragments/demo-inputs.jsonl)
include all 40 programs, even the ones without functions.
The [JavaScript test](../../../../../../js/tests/demo-fragments.test.js)
uses the picker directly. The [Rust test](../../../../../../rust/tests/context_fragments.rs)
reads the same inputs without a browser. Both check a nonempty translation,
a stable second translation in each target and recovery of normalized
JavaScript. A free reference in bubble sort uses `pass_` in Python.
The enclosing declaration that would restore the spelling `pass` is
absent from the selection. Both tests allow this escape only in that demo.

| Kind | Selections | Distinct inputs |
| --- | ---: | ---: |
| Function | 18 | 18 |
| Statement | 263 | 244 |
| Expression | 791 | 378 |

The [native job](evidence/164901614183.log.gz) ran the complete programs
at `39657e76e`. The [runner](../../../../../../examples/programs/verify-native.mjs)
uses the original JavaScript to compute stdout and, for file fixtures,
written files. Lines 2200–3649 record all 80 default comparisons with
Python and Rust passing. Lines 5363–6461 record 76 common-library passes
and four skips. At that revision neither target supplied real printing for
`real-array.js` or `temperature-conversion.js`. The job subsequently failed
on the separate Swift 1 regex checks. Isolated expressions can depend on
undeclared variables and are checked for translation only.

```sh
python3 experiments/issue-104/demo-evidence.py
bun examples/programs/fragments/write-fragments.mjs --check
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/{argument-passing,context-fragments,demo-editor,demo-fragments}.test.js
cargo test -j 1 --test context_fragments every_selectable_demo_fragment
```

## Real values in the common library

The [initial readback check](evidence/library-real-before.log.gz) refused
both programs for all 33 targets. The [native check](evidence/library-native-before.log.gz)
skipped both programs in Python and Rust. The shared API only needs
`write_text` for this case. Both translators now use the target's numeric
conversion before that call and recover the numeric expression on input.

An [intermediate version](evidence/library-real-probe2.log.gz) exposed
the Pascal terminator after `uses`, handling of single interpolations in
Bash and the Java and C++ conversions. The [native C++ comparison](evidence/library-native-probe3.log.gz)
also caught a precision problem that a readback cannot detect.
`std::to_string` printed `99.500000` for `99.5`. The generated call now
uses the existing real printer.

The [second readback](evidence/library-real-after.log.gz) matched the
ordinary translation in all 66 cases. The [native rerun](evidence/library-native-after.log.gz)
ran both programs in ten targets, including the four skipped cases.
The [164 tests](evidence/library-real-suite2.log.gz) check library calls,
real printing and the updated ontology. Set `UT_LIBRARY_TRACE=cpp` on
the first command to inspect the generated program and both readbacks.

```sh
bun --smol experiments/issue-104/library-real.mjs
NATIVE_DEBUG=1 bun --smol examples/programs/verify-native.mjs --jobs=1 --common-library --require-all --tasks=temperature-conversion,real-array c cpp bash python rust java javascript perl ruby php
bun --smol test js/tests/{common-library,ontology,real-printing}.test.js
```
