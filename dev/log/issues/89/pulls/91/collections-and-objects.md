# Collections and object dispatch

The registries in [collection-targets.json](../../../../../../data/collection-targets.json) and [object-targets.json](../../../../../../data/object-targets.json) select the adapters used by both engines. Registry tests translate six collection programs and two object programs and compare their meanings after reading back the target. The object tests also exercise all seven instruction writers, execute the WebAssembly examples, and reject a changed class tag.

## Verification

The JavaScript suite below passed 204 tests after the scalar adapter changes.

```sh
node --test --test-concurrency=1 js/tests/{*scalar*,collection-targets,object-targets,ontology-values,definitions}.test.js
```

Native runs of the four primary collection examples plus classes and polymorphism matched their expected output on Bash, C, Fortran, Lean and Rocq. Lean also passed the empty collections and text stack branch examples. Rocq ran through OCaml extraction. Node ran the six generated ES5 programs using the CommonJS library. This verifies behavior on a current Node runtime. Historical engine compatibility remains untested.

## Limits

The portable class representation covers constructor field assignments, integer state and fixed method arities. Mutable borrows in Blood and Kova follow the call graph. Their syntax follows the [Blood language reference](https://github.com/anomalyco/blood/blob/b3ebca22b9fb68690d0e086d212c880662d2ac09/skills/blood/references/language.md) and [Kova ownership rules](https://github.com/kovalang-org/kova/blob/02a96db37f2ae367be080dff5baa1c7a18dcbebb/docs/ownership.md). Native compilers for these two profiles, Crystal, Elixir and Rattle were unavailable during these checks. Registry tests verify round trips only. Rust test coverage lives in rust/tests/common_library.rs.
