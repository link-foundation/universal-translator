# Bash readback for pages 796 and 11682

The [partial audit](rosetta-partial.md) identified two failures before native
verification. I ran each page separately with the priority-inputs command
below because the callback error halted rendering of an entire batch.

| Page | Reproduction before the change | Correction |
| --- | --- | --- |
| [796](../../../../../../examples/rosetta/796.json) | The fixture renderer stopped at `Expected integer Bash callbacks of equal arity`. The supplied integration functions take a real and return a real. | Check matching numeric parameter and result types for all alternatives. Route a real invocation through the existing numeric tag dispatcher and save the result before evaluating another operand. |
| [11682](../../../../../../examples/rosetta/11682.json) | Ontology readback at line 181 expected `call var0` and got `binary notEqual`. The Bash reader inferred an integer, so reading the negated test back from JavaScript introduced a comparison with zero. | Both implementations now count a directly returned recursive call as forwarding the result if there is a condition use and a separate base case. A numeric observation or a non-bit numeric return keeps the result an integer. |

The [fixture tests](../../../../../../js/tests/rosetta-priority-inputs.test.js)
exercise the actual controlled rows, compare ontology readback and check the
JavaScript output against the pinned observations. They also reject a
dispatcher with incompatible result types. The [JS](../../../../../../js/tests/integer-arithmetic.test.js)
and [Rust](../../../../../../rust/tests/integer_arithmetic.rs) regressions
distinguish a recursive return from arithmetic involving a recursive call,
a printed result, a non-bit base case and a function with no external call.

## Checks

```sh
UT_TRANSLATION_ONLY=1 node experiments/issue-89/priority-inputs.mjs bash 796 11682
node experiments/issue-104/bash-small.mjs
node --test --test-concurrency=1 --test-name-pattern='Bash|truth tests|forwarded boolean' js/tests/{integer-arithmetic,rosetta-priority-inputs}.test.js
bun test -t 'recursive Bash bit|real Bash callback|same Bash dispatcher' js/tests/{integer-arithmetic,rosetta-priority-inputs}.test.js
```

Both inputs passed translation and readback. Both rendered scripts passed
`bash -n`. Native Bash matched rows 5–7 for 796 and 1–3 for 11682. Node passed 15 focused tests and Bun passed the three new tests.
ESLint and rustfmt passed. The Rust tests were not executed.

Neither page has been added to the reviewed inputs. Both still need an
independent native Bash replay of the remaining rows. Page 796 requests up to six million
iterations with multiple awk invocations per iteration. A syntax check
does not establish that the full run fits the native runner's budget.
