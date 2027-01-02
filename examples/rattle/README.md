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

To check the translator's output, run
`bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh`.
This translates the freestanding libraries and exit-status program into
a temporary directory, checks their interfaces and MIR, and verifies the
translated identity, limit, API, claims and Even libraries against their
proof files. It also requests verification of the pinned upstream
[`levels/block`](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/programs/levels/block)
library with its original block invariant and separation proof. The script builds
the pinned core interface once for the upstream checked-arithmetic examples.
Select the manual `rattle` mode in
the release workflow to request the same check on a hosted runner.
This mode neither publishes packages nor executes example programs.

To translate a complete freestanding crate, choose a new directory outside
the input tree. For example, the metrics library declares a private module
and re-exports its public type.

```sh
work=$(mktemp -d)
node scripts/rattle-project.mjs translate examples/rattle/metrics "$work/metrics"
bash scripts/with-rattle.sh node scripts/rattle-project.mjs check "$work/metrics"
```

Translation processes every `.rt` and `.rs` source under `src/` with the
Rattle reader. It keeps other source assets, `BUILD.bazel`, `specs/`,
`lemmas/` and `proofs/` unchanged. A module outside the supported syntax
stops translation and removes the incomplete output. Use `verify` separately
to check the translated program against its proof files.

A crate has exactly one root, either in `src/` or at the top level. For a
flat crate the reader also translates adjacent `.rt` and `.rs` modules. It
skips unrelated directories and expected output files. A binary uses
`main.rt` or `main.rs` and a library uses `lib.rt` or `lib.rs`. Modules keep
their own extensions so that the compiler selects the correct dialect for
each file. Supply an optional crate name after the directory if the
two differ. It passes specifications, lemmas, implementation proofs and
loop invariants from `specs/`, `lemmas/` and `proofs/` to the compiler.
Library verification ends with typing and executable verification ends
with a verdict. Any failed stage stops verification. Neither command runs
the program. To use an existing installation, put `rattle` on PATH and set
`RATTLE_LIBRARY` to the matching checkout's `rattle/library`.

The offline grammar checks syntax only. The [hosted check](https://github.com/link-foundation/universal-translator/actions/runs/52560371469/job/162625741361)
verified the translated identity and limit libraries against their
original proofs. See the [limit proof](limit/proofs/Lib.antt).
The function returns its argument, so the caller's named precondition
`input` establishes the same bound on the result. To check it separately,
run `node scripts/rattle-project.mjs verify examples/rattle/limit`.
See the [additional checks](../../dev/log/issues/104/pulls/105/rattle/README.md)
for the distinction between translation, type checking and proof checking.

The [API crate](api/src/lib.rt) exports functions from both libraries.
Pass source directories in build order to check the entire chain.

```sh
bash scripts/with-rattle.sh node scripts/rattle-project.mjs verify examples/rattle/api \
  --dependency examples/rattle/identity --dependency examples/rattle/limit
```

Each directory name gives the library name. Each later crate can use
every earlier one. Use default crate settings for the dependencies.
`check` builds interfaces and layouts. `verify` additionally checks the
providers' proofs, sends their contracts to consumers, and links the
typed theorems in order for a binary verdict. Both commands remove
temporary files even if a dependency fails.

For a program with precompiled dependencies, supply the compiler interface for each
direct dependency to `check`. For example, with a compiled core interface
in `core.interface`, run

```sh
node scripts/rattle-project.mjs check "$work/quotient" --interface core.interface
```

For constants that depend on a type's layout or call another crate's
constant function, pass the matching layout file with `--codegen-interface`.
Repeat the option for each dependency, as in the pinned compiler's
`const_eval` rules. Both compiler stages receive these files.

This checks the interface and MIR only. To verify proofs, supply
the dependency sources with `--dependency` so the compiler can check
the contracts and theorems in the same run.

## Translate a contract-bearing library

```sh
node bin/universal-translator.js translate rattle rattle examples/rattle/identity/src/lib.rt --all-or-nothing
```

The translator reads the executable body into the same typed program as a
regular scalar function. The `rattle` field records ghost imports, attributes,
function signatures and ordered clauses separately. This lets a caller inspect
the terms through `toMeta` and emit a library without adding an entry point.
The writer refuses a change of signature or a target that would drop AnTT
obligations. Keep the proof files with the translated crate and rerun the
compiler. The browser does not check proofs.

The reader also handles traits, ghost fields, models and nested modules.
It keeps ghost imports in their declaring scope and preserves repeated
macro invocations in associated item lists. Macro expansion and name
resolution require Rattle. Some crates still use unsupported syntax.
Translation of ordinary code to Rattle does not produce a proof of correctness.

## Translate a local claim

[The claims library](claims/src/lib.rt) states a fact after a local binding
and another fact inside a conditional branch. To check the translated crate
with the pinned compiler, run the following from the repository root.

```sh
work=$(mktemp -d)
node scripts/rattle-project.mjs translate examples/rattle/claims "$work/claims"
bash scripts/with-rattle.sh node scripts/rattle-project.mjs verify "$work/claims"
```

Each standalone `prove! { … };` becomes a `RattleProof` on its routine.
Its `term` is the AnTT proposition. Its `after` field records the sequence
of statement terminators and block boundaries since the preceding proof,
starting at the function's opening brace. The writer checks those boundaries
before inserting the claim. The project command carries the
[proof answers](claims/proofs/Lib.antt) into the translated crate.
Verification checks the two local claims and the return paths.

### Struct invariants

[Even](even/src/lib.rt) pairs an unsigned byte with an invariant from
[Rattle's reference](https://github.com/ever-guild/rattle/blob/1.0.0-alpha.2/rattle/docs/REFERENCE.md#invariants-and-models).
The example has no standard library dependency. The reader keeps named
fields with simple type names and braced ghost fields in declaration order.
A `RattleGhostField` carries a proposition and takes no runtime storage.
The writer reconstructs the declaration from its fields. A target that
cannot express the obligation rejects the translation. The compiler's
interface and MIR checks cover the declaration and constructor.
`Even::make` requires a proof of evenness named `input`. Its
[proof file](even/proofs/Lib.antt) uses that argument to establish
the result's invariant. Run the theorem checker separately with
`bash scripts/with-rattle.sh node scripts/rattle-project.mjs verify examples/rattle/even`.

[Block](block/src/lib.rt) shows the same separation for a generic struct.
The reader records each type parameter, nested type arguments and constant
array lengths separately. Try `node bin/universal-translator.js translate rattle rattle examples/rattle/block/src/lib.rt --all-or-nothing` to check the
declaration. The proof refers to the logical length, so changing the array
capacity in the tree leaves the proof text unchanged.

### Traits and implementations

[Counter](model/src/lib.rt) defines a trait with a ghost function. The
trait declares its type with `:` and the implementation supplies its value
with `=`. The constructor promises that the new counter starts at one.
Run `node bin/universal-translator.js translate rattle rattle examples/rattle/model/src/lib.rt --all-or-nothing`
to translate the example.

The tree keeps the initializer separate from the postcondition. Changing
the initializer alone leaves the original obligation in place. The reader
supports trait signatures, typed parameters, borrowed and by-value
receivers, and field and indexed assignments. The compiler accepts the example
through MIR. A separate proof is needed to establish the postcondition.

### Proof parameters and integer widths

In [below](limit/src/lib.rt), the caller provides a logical bound as a
`ghost limit: { ℕ }` parameter. The executable routine has one argument.
The crate sets `#![total]`, `#![never_panics]` and the target architecture.
The reader stores these defaults in order before imports. Individual items
can override defaults with attributes such as `#[partial]`.
Its parameter and result remain `u8` after translation. The signature check
rejects renaming an argument or changing its type under the existing clauses.
Both readers also distinguish `requires*` and `ensures*` from ordinary
preconditions and postconditions, and handle `for` with a quoted binder.
The syntax checks leave memory and other proof obligations to Rattle.

### Borrowed slices

[Readings](readings/src/lib.rt) uses the counting loop from
[the compiler reference](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/docs/REFERENCE.md#L338-L361).
Run `node bin/universal-translator.js translate rattle rattle examples/rattle/readings/src/lib.rt --all-or-nothing`.
The parameter already borrows the slice, so the loop iterates over
`readings` directly. The return type constrains the counter to `usize`.
Translation preserves both inferred and explicit integer widths in the
contracted function. Checking this example with Rattle requires its core
library for slice types and the corresponding AnTT specification for
`specs.above`.

### Mutable method receivers

[Counter.replace](counter/src/lib.rt) takes a typed argument, writes a field
through `&mut self` and returns the field. The constructor uses shorthand
initialization. The unit method `reset` sets the count to zero without a
tail expression. The method `identity` takes `self` by value and returns it,
preserving ownership of the linear counter. The two getters distinguish a
shared borrow of the field from a mutable borrow. Check the translated
crate from the repository root.

```sh
out=$(mktemp -d)
mkdir "$out/src"
node bin/universal-translator.js translate rattle rattle examples/rattle/counter/src/lib.rt --all-or-nothing >"$out/src/lib.rt"
bash scripts/with-rattle.sh node scripts/rattle-project.mjs check "$out" Counter
```

[Stack.pop](stack/src/lib.rt) illustrates why the order of operations
matters. It decrements the length **before** indexing the slots and
calling `take()`. This grammar and round-trip fixture reproduces the
[upstream reference excerpt](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/docs/REFERENCE.md#L261-L282)
with blank lines removed. See its [license](stack/LICENSE) and
[notice](stack/NOTICE). The compiler script translates the
[complete upstream crate](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/programs/by_hand/slots)
with its surrounding definitions, specifications and proofs. It checks
the translated crate through MIR with the core and standard library interfaces.
This step leaves its proof obligations unchecked.

### Generic methods

[Relay](relay/src/lib.rt) defines a generic method on a trait and implements
it on a concrete type. The separate method `pass<T: Keep>` restricts its
argument to implementors of that trait. Translate the complete library with
`node bin/universal-translator.js translate rattle rattle examples/rattle/relay/src/lib.rt --all-or-nothing`.
The result retains the method's own type parameters and the bounds in
their original order.

### Positional fields

[Pair](pair/src/lib.rt) uses a unit marker and a tuple struct. The first
field is public and the second is private. Its constructor calls
`Self(left, right)`. The methods read `self.0` and assign to `self.1`.
Run `bun --smol experiments/issue-89/rattle-grammar.mjs examples/rattle/*/src/lib.rt`
to check the composed grammar on the source and output of each library
and translate each source with the strict JavaScript reader.

### Exit status

[Status](status/src/main.rt) returns a byte from `main`. The ordinary
function and the entry point both return `u8`. Translate the file with
`node bin/universal-translator.js translate rattle rattle examples/rattle/status/src/main.rt --all-or-nothing`.
The writer makes the final call an explicit return and retains the zero
in the helper. The manual compiler check covers the translated program.
