# Issue 18 plan

Objective: implement the architecture redesign and the Rosetta Code coverage
the issue keeps in
[PR 19](https://github.com/link-foundation/universal-translator/pull/19),
verify each step in both engines, and carry everything non-essential in
issues with explicit blockers. The
[requirements inventory](REQUIREMENTS.md) maps each requirement to its
evidence.

## Order of work in this pull request

1. Collect the evidence: the issue, every issue and pull request of the
   repository, the inherited requirement inventories, and the prior art
   ([RESEARCH.md](RESEARCH.md)).
2. Inventory the meta language as the code produces it
   (`experiments/issue-18-kind-fields.mjs`) and write it as the ontology
   (`data/ontology/concepts.lino`), with a validator in both engines and a
   test that every term the example programs use is defined.
3. Derive the capabilities a program needs from its typed meta program
   (`termsOf`), declare per target what a writer does not express
   (`data/ontology/support.lino`), and refuse with the declared reason.
   Thread the declined pairs through the golden writer, the native check,
   the tests of both engines and the requirements check.
4. Probe candidate Rosetta Code programs for the blocked categories
   (`experiments/issue-18-probe-*.mjs`), add `temperature-conversion` and
   `repeat-a-string`, and fix what the probes found in the readers and
   writers (Ruby and PHP `""`, Go `fmt.Sprintf`, natural reals).
5. Verify: `npm run check`, `npm test`, `cargo test`, the golden checks,
   the native check for the new tasks, and `check-requirements.mjs`.
6. Document (this directory), update the coverage tracker, file the
   follow-up issues, and finish the pull request.

## Verification policy

- A translation counts only when the written program reads back to the same
  meta program and runs natively with the expected output.
- A refusal counts only when it is declared in `support.lino` with a reason
  and the same pair is refused by both engines.
- Both engines change together; a golden is written by the JavaScript engine
  and checked by both.
- The checks that run in CI are the evidence; a local run is a preview.

## Follow-up issues

| Issue                                                                    | Label       | Carries                                                                         | Blocked by                                            |
| ------------------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [#20](https://github.com/link-foundation/universal-translator/issues/20) | enhancement | Function values, closures, higher-order functions                               | Targets without first-class functions need a lowering |
| [#21](https://github.com/link-foundation/universal-translator/issues/21) | enhancement | Records, maps, stacks and queues in whole programs                              | Declared reasons for targets without records          |
| [#22](https://github.com/link-foundation/universal-translator/issues/22) | enhancement | Real numbers in machine targets, Bash and Rocq; real-typed arrays               | #23 printing contract                                 |
| [#23](https://github.com/link-foundation/universal-translator/issues/23) | bug         | Shortest round-trip printing of reals in Fortran, Pascal, Ada, Lean             | Ada real literal spelling                             |
| [#24](https://github.com/link-foundation/universal-translator/issues/24) | enhancement | Text built outside a print in C, Objective-C, Pascal, Fortran, Ada, Zig         | Buffer capacity strategy in C and Objective-C         |
| [#25](https://github.com/link-foundation/universal-translator/issues/25) | bug         | Rust writer spells a text built at run time as `&str`                           | None                                                  |
| [#26](https://github.com/link-foundation/universal-translator/issues/26) | enhancement | Text length, indexing, characters and comparison in every target                | UTF-8 decoding in C and machine preludes              |
| [#27](https://github.com/link-foundation/universal-translator/issues/27) | enhancement | Reading input, files and command-line arguments                                 | System calls in machine targets; IO in Lean and Rocq  |
| [#28](https://github.com/link-foundation/universal-translator/issues/28) | enhancement | Resolve library members by the ontology instead of refusing unknown ones        | #26, #21                                              |
| [#29](https://github.com/link-foundation/universal-translator/issues/29) | enhancement | Declare every remaining refusal in `support.lino` (queries, records, entry)     | None                                                  |
| [#30](https://github.com/link-foundation/universal-translator/issues/30) | enhancement | Classes, objects, threads and networking through the common library             | #21, #20                                              |
| [#31](https://github.com/link-foundation/universal-translator/issues/31) | enhancement | Translate full programming-language grammars into the grammar and ontology data | Per-grammar license review; hand-written parsers stay |
| [#32](https://github.com/link-foundation/universal-translator/issues/32) | enhancement | Translate the JavaScript engine to Rust with the translator itself              | #20, #21, #28; modules, imports, exceptions           |
| [#33](https://github.com/link-foundation/universal-translator/issues/33) | enhancement | Keep multi-language repositories in sync with a parity contract                 | #32 for derived modules                               |
| [#34](https://github.com/link-foundation/universal-translator/issues/34) | enhancement | Shorten the native check: one compiler process per program takes two thirds     | A package per file, or a job per target group         |
