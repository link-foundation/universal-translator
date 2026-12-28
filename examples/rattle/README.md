# Native Rattle contracts

The identity library pairs a total function and its postcondition in
[`src/lib.rt`](identity/src/lib.rt) with a reflexivity proof in
[`proofs/Lib.antt`](identity/proofs/Lib.antt). The proof module name follows the
crate name. Keep both trees together. The example uses the
[pinned Rattle dependency](../../data/grammars/scalar/keyword-sources.json).

From the repository root on Linux x86-64, use the compiler to check the
interface and intermediate representation.

```sh
bash scripts/with-rattle.sh node scripts/rattle-project.mjs check examples/rattle/identity
```

This catches a return type mismatch such as replacing the final `x` with
`true`. It leaves the postcondition unchecked. For the proof, run the
following on a runner with enough memory for Rattle's logic and theorem
stages.

```sh
bash scripts/with-rattle.sh node scripts/rattle-project.mjs verify examples/rattle/identity
```

The driver takes one freestanding crate with either `src/lib.rt` or
`src/main.rt`. Supply an optional crate name after the directory if the
two differ. It passes specifications, lemmas, implementation proofs and
loop invariants from `specs/`, `lemmas/` and `proofs/` to the compiler.
Library verification ends with typing and executable verification ends
with a verdict. Any failed stage stops verification. Neither command runs
the program. To use an existing installation, put `rattle` on PATH and set
`RATTLE_LIBRARY` to the matching checkout's `rattle/library`.

The offline grammar checks syntax only. The local compiler accepted the
example through MIR. A memory-limited proof attempt stopped in the logic
stage, so the example's proof is still unverified. The native workflow
runs the verification command only when explicitly selected.
