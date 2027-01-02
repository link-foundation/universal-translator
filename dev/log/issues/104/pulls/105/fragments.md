# Python and Rust fragment readback for issue 79

[Issue 79](https://github.com/link-foundation/universal-translator/issues/79)
asks for independent translations of programs and their parts. The app draws
from 40 JavaScript files. The old fragment test stopped after checking that
the Python output was nonempty and did not contain an untranslated marker.
Two selections failed when the Python reader tried to read that output.

| Selection | Diagnosis | Change in both translators |
| --- | --- | --- |
| The loop variable `pass` in bubble sort | The enclosing declaration normally escapes the keyword as `pass_`. Selecting the variable on its own omitted the declaration and emitted Python's empty statement. | Escape reserved names in Python fragments, keeping the builtin `print` available. The expression `pass + 1` becomes `pass_ + 1`. |
| The counting loop in palindrome detection | The fragment writer retained the scalar helpers, then copied a second `ut_scalar_at` definition because its parameter matched the loop variable `index`. The duplicate lacked its runtime marker and the reader failed on the slice. | Python binds variables inline. Omit the search for separate declarations above the fragment and keep the verified helper once. |
| Map insertion in associative array creation | Trimming the surrounding program dropped `from common_library import map_set`. The remaining call parsed as an unrelated free function. Reading the Python back into Python alone did not detect this loss. | Keep the generated Python binding. The regression translates the call and its arguments back into JavaScript and checks that the original import and mutation survive. |

Comparing each translated fragment with its normalized JavaScript after
a round trip exposed three further problems.

- In 53 Python selections, including `number % 15`, the writer dropped
  generated integer arithmetic definitions. The Python reader accepted
  the unbound calls. Both writers now keep the functions that implement
  truncating division and remainder in Python.
- In 64 Rust selections from eight demos the writer dropped the common
  library imports. Keeping both the module and its use declaration lets
  the reader recover operations on maps, queues, stacks, files and inputs.
  The Rust regression also checks that `map_set` receives `&mut colors`.
- The palindrome loop copied a partial duplicate of the Rust scalar helper.
  Rust declares variables inline too, so it uses the same fix as Python.

## Verification

Run the focused tests from the repository root.

```sh
node --test --test-concurrency=1 js/tests/{demo-editor,demo-fragments,fragments,context-fragments,argument-passing}.test.js
cargo test --test fragments fragment_
```

The initial Node run passed 171 tests. The [fragment suite](../../../../../../js/tests/demo-fragments.test.js)
enumerates every selectable part without random retries. All 18 functions, 263 statements and
791 expressions preserve their emitted Python and Rust on readback through
the JavaScript implementation. Both routes also recover normalized
JavaScript. The comparison accepts the escaped spelling `pass_` for the
bubble sort loop variable, which occurs free in three selections. The [editor suite](../../../../../../js/tests/demo-editor.test.js)
checks the 40 whole programs through both panes and compares normalized
JavaScript after translation back from Python. These checks do not establish
execution equivalence or coverage of other target languages.

The [Rust regressions](../../../../../../rust/tests/fragments.rs) passed
`rustfmt --edition 2024 --check` and [ran successfully](evidence/164873742070.log.gz)
on lines 16945–16948 and 16954–16955 at `d53a7fdf2`.

## Argument effects and the original report

The [replay](../../../../../../experiments/issue-81/reproduce.mjs) reads the
[archived report](../../../79/pulls/82/issue-79.json) directly. On this
branch the original Python definition and call both survive. The malformed
example yields an equality test and two console calls, a best-effort
interpretation. The Rust example produces separate maps and a call to
`map.set("key", "value")`. The original JavaScript example yields
`zero_first(&mut values)` and reads `values[0]` afterwards.

Three variations exposed further problems. Reading generated Rust back
into JavaScript alone missed invalid Rust types and use after a move.

| Variation | Diagnostic before the change | Result from the JS translator |
| --- | --- | --- |
| Select an indexed writer and two forwarding functions without a top-level call | All three Meta parameters defaulted to integer. The writer emitted `items[0] = 0` on an `i64`. | Inferred array constraints travel back through direct calls. The three parameters become mutable references and Rust forwards them without cloning. |
| Pass both a named array and a literal to the same writer | The second argument was `&mut [8]` where the parameter required `&mut Vec<i64>`. | The second call borrows `&mut vec![8]`. |
| Give the array a second name and call the writer through that alias | `let mut alias: Vec<i64> = numbers;` moved the vector before a later read of `numbers[0]`. | For a direct single-array call in JavaScript or TypeScript the analysis follows local aliases back to the owner and emits `reset(&mut numbers)`. |

The [JS tests](../../../../../../js/tests/argument-passing.test.js) and
[Rust tests](../../../../../../rust/tests/argument_passing.rs) also check
that captured and reassigned bindings remain in Meta. Those checks do not
establish a Rust ownership strategy for arbitrary escaping aliases or two
arguments borrowing the same array in one call.

```sh
node experiments/issue-81/reproduce.mjs
node --test --test-concurrency=1 js/tests/{argument-passing,context-fragments,pointer-examples,array-growth,array-results,rosetta-array-bindings,demo-fragments}.test.js
```

The expanded argument and fragment run passed 223 Node tests. ESLint and
rustfmt passed for the changed implementation and test files. Rust builds
and execution of the new generated Rust cases remain unverified.
