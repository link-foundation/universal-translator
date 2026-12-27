# UT-16.7 operator inventory

Run from the repository root. The first command writes one JSON object per typed signature. The second selects an explicit source edition and suppresses JSON output. Both print a summary to stderr and exit unsuccessfully on any gap.

```sh
node scripts/parity/operators.mjs > operators.jsonl
node scripts/parity/operators.mjs --from=python@2 divide --summary
node js/tests/operator-inventory.test.js
```

The JavaScript inventory reads unary and binary operators, operand sorts, result sorts and surface restrictions from the shared ontology. Its 22 operators currently yield 59 signatures. Numeric sorts expand to ordered integer and real combinations. Polymorphic comparisons use like scalar types. C++ shift forms use integers and stay within their declared surface. Positive finite operands keep this probe independent of overflow and zero-divisor policies.

By default each registered profile, including explicit editions and controlled natural languages, writes a typed declaration and print statement and reads the result back. For a directed matrix, run one shard per source using `--from=<profile>`. Each shard checks the generated source first, then feeds its parsed program and source identifier to every applicable target writer. Operator names can narrow either run. The default run alone supplies no evidence of pairwise execution.

Each row records `operator`, ordered `operands`, result `type`, optional `from`, and target lists. A profile in `passed` retained the program structure, operand types and result type. The ordinary meaning comparison ignores type annotations, so the inventory checks these separately. The `failures` list identifies the profile, stage and reason, including explicit refusals. A failed source records the failure once and marks destinations as `blocked`. Profiles outside the declared surface appear in `excluded`.

## Focused results

- Python 2 truncating integer division passed structural readback in all 139 destination profiles.
- Boolean `not` had 5 gaps in 139 profiles, including Bash recovering a number for the boolean initializer. After the named negation changes, the probe passed for all 139 profiles.
- Before the fix, `concatenate` had 139 gaps in 139 profiles. JavaScript wrote an undefined operator spelling. Lua recovered an interpolation, the ordinary source reader representation for a text join.
- After both engines began typing external joins as text and applying the existing text constructor, 138 of 139 profiles passed the JavaScript probe. SQL refused the program. The check compares the canonical ordered interpolation, including both operand types and the result type. A regression reverses the parts and requires a meaning failure.
- Extending SQLite scripts to join ordered text literals and previously declared text bindings brought the JavaScript `concatenate` probe to 139 passes in 139 profiles. The two engines share a `SELECT` pattern with the existing concatenation separator and 32-part bound. A native SQLite test checks repeated names, embedded quotes, Unicode, and literal operator characters. Both reader tests reject a missing binding.

The full JavaScript pass recorded 1,269 failures in 7,925 eligible round trips on `538ec8cff`. CI now runs this inventory with the program checks and reports the first failure per signature. A gap may concern the surrounding declaration or print operation. These checks cannot establish native validity, equivalence of alternate lowerings, evaluation order, or boundary behavior. They cover ontology operators in generated scalar programs. Independent handwritten sources, overloaded forms, SQL-specific nodes, Rust engine parity and runtime comparisons remain open.
