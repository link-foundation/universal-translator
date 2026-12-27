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

## Typed powers and signed remainder

The [hosted inventory for 01417dcea](https://github.com/link-foundation/universal-translator/actions/runs/52122056644/job/161168964530) reports zero failures in 7,925 eligible round trips at line 306. Starting from JavaScript with `node scripts/parity/operators.mjs --from=javascript --summary` passed 7,923. The two C++ shift signatures have a restricted source grammar. These runs cover one representative input per signature. Other source and target pairs, boundary values and native execution require separate evidence.

- The grammar selects native exponentiation and grouping. The ontology supplies library spellings. Readers reject wrong arity and shadowed bindings. The integer fallback computes by squaring on a typed tree shared between the two engines. It receives already evaluated arguments and avoids an unused last square. Run `node experiments/issue-89/integer-power.mjs` to compare the stored tree with its executable definition.
- Floor modulo can have the opposite sign from the required remainder. A real remainder helper now keeps the dividend sign and avoids cancellation for small negative values. Integer helper inference excludes real remainders.
- Run `bun test js/tests/{library-power,native-power,machine-power,real-numbers,operator-inventory}.test.js` and `cargo test --locked --test integer_arithmetic typed_operators_across_registered_profiles`. The two inventory tests use the same scalar samples and derive the signatures from the shared ontology. The Rust command runs within the hosted test suite.
- C, C++, Java, Go and Swift translations of `(-2) ** 3`, `9 ** 0.5`, `2.5 ** 3` and `2 ** 0` printed −8, 3, 15.625 and 1 respectively. The Java and Swift real printers retained the fractional part in `3.0`. Native checks also covered Lean, Rocq and seven machine backends. These finite checks leave overflow and domain boundaries open.
