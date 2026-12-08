# Typed array parameters

## Ada

Both writers declared an inferred array parameter as `Long_Long_Integer`
and then used array attributes and indexing on it. Both readers also lacked
type mappings for `Integer_Array` and `Real_Array`. They now preserve the
element type in the subprogram heading and resolve parenthesized indexing
against the lexical binding. GNAT accepts the resulting unconstrained array
formal parameters with the bounds of each caller's array.

The independent Ada program walks its vectors backwards and uses the native
`Float_IO` output procedure. The native reference and both generated versions
agree for all five vectors, including bounds `0 .. -1` for the empty vector.
Both engines check recursive read-back in each direction and still pass the
WebAssembly and JVM binary references. The contract covers 104 textual targets.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-ada.log.gz)

Inline arguments exposed a separate writer failure. Both emitters now use
qualified numeric aggregates with explicit zero-based indices. An empty
argument uses the contextual type and the null range `[0 .. -1 => <>]`.
GNAT treats a bare empty aggregate of an unconstrained `Long_Long_Integer`
index type as an attempt to take the predecessor of the minimum value.
Both readers recover the emitted aggregates as portable array literals and
reject named indices that would change the zero-based layout. The regression
covers empty, singleton, multi-element real and integer arguments. GNAT
printed `9.25`, `7`, `0` and `8` for both engines, and both readers checked
recursive equivalence. The native collections verifier runs this case when
GNAT is installed.

Run the isolated tests and the native task probe from the repository root.

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'Ada unconstrained'
bun test js/tests/real-numbers.test.js --test-name-pattern 'zero-based Ada'
cargo test --locked --test real_numbers round_trips_ada_unconstrained_array_parameters_and_their_lengths
cargo test --locked --test real_numbers round_trips_zero_based_ada_array_literals_passed_to_subprograms
bun scripts/check-rosetta.mjs probe 780 ada target/debug/universal-translator
```

## Free Pascal

The writer produced an open array formal parameter. Both readers stopped at
`of` because their parameter grammar consumed a single type name. Both engines
now write and read `const Vector: array of Double` or `array of Int64` with the
element type available to length and index operations. Ordinary open-array
value parameters copy their elements at the call boundary. The reader reports
that copy form as unsupported until the ontology can preserve its semantics.
[Free Pascal reference](https://www.freepascal.org/docs-html/ref/refsu68.html)

The standalone program uses a backward traversal and Free Pascal's `WriteLn`.
It passes all five vectors, including a zero-length dynamic array. Both engines
check native execution and recursive read-back in each direction and pass the
WebAssembly and JVM binary references. The contract covers 105 textual targets.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-pascal.log.gz)

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'Pascal open array'
cargo test --locked --test real_numbers round_trips_pascal_open_array_parameters_and_empty_real_vectors
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 pascal target/debug/universal-translator
```

## Zig

Both writers declared array parameters as `i64`. Changing the signature alone
then failed at native compilation because the fixed-length array literals did
not coerce to slices. Both engines now write read-only `[]const i64` and
`[]const f64` parameters, pass named arrays as full slices, and take the
address of inline literals. The readers recognize these views of the complete
array. The regression exercises rejected writes and partial slices because
those need distinct representations. [Zig slice reference](https://ziglang.org/documentation/master/#Slices)

The independent Zig program sums the vectors backwards. Both translators pass
native execution and recursive read-back for the five vectors in both
directions. The WebAssembly and JVM references also pass, bringing the
contract to 106 textual targets and two binary formats.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-zig.log.gz)

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'Zig.*slice'
cargo test --locked --test real_numbers zig_
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 zig target/debug/universal-translator
```

## GNU Octave

The old output used an indexed range for each traversal. The readers
recovered that range as a counting loop because the function parameter
carried no native type annotation. A MATLAB or Octave `for` reads columns.
Both writers now reshape a vector to one row so each iteration yields a
scalar. The readers recover the vector traversal from that shape. The
regression also rejects a reshape with two rows, which would yield columns
with two elements. [GNU Octave loop reference](https://docs.octave.org/latest/The-for-Statement.html)

The former `%g` format shortened the mixed-vector result from `17.828125`
to `17.8281`. The shared routine tests decimal candidates from one to
seventeen significant digits, including adjacent values when binary64
rounding boundaries are uneven. It matches JavaScript on 866 fixed and
seeded binary64 samples. GNU Octave executes the standalone source and
the output of both translators. Both translators check recursive
read-back in both directions and the WebAssembly and JVM binary references.
The contract covers 107 textual targets. [Before and after logs](data/2026-12-07-continuation/sum-of-squares-octave.log.gz)

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern Octave
cargo test --locked --test real_numbers octave
bun experiments/issue-57-session/octave-real-printing.mjs
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 matlab target/debug/universal-translator
```

## Perl

The old writers declared a local array with `@` and passed the unrelated
`$` binding when calling a function. Both engines now pass scalar array
references and dereference them for traversal, indexing and length. The
readers also preserve previously emitted array lists, including singleton
lists that Perl interprets in list context.

The independent Perl program sums the coordinates with a separate
multiplication. Both translators check native execution and recursive
read-back in both directions for all five vectors. The WebAssembly and JVM
references pass as well, bringing the contract to 108 textual targets and
both binary formats. This verification covers read-only traversal and
indexed element updates. Mutation through a Perl loop alias and general
shortest binary64 output remain open. [Before and after logs](data/2026-12-07-continuation/sum-of-squares-perl.log.gz)

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'Perl references'
cargo test --locked --test real_numbers round_trips_perl_array_references_with_length_iteration_and_element_updates
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 perl target/debug/universal-translator
```

## C and Objective-C

The shared prefix parser took the last token of `const double values[]`
as the parameter name. It now reads `values` as a numeric array parameter
and keeps an explicit count as a separate argument. The independent
program passes one array with counts of zero, one and three. Native C and
Objective-C and the JavaScript read-back from both engines produce the
same three totals. Both readers also preserve the same recursive tree on
read-back.

The writers now spell typed parameters as `double values[]` or `int
values[]`. The generated C and Objective-C versions both compile and
match the independent program for the same three counts. The readers
reject `sizeof values` because a C array parameter adjusts to a pointer.
[Reader evidence](data/2026-12-07-continuation/c-array-parameter.log.gz)
[Writer evidence](data/2026-12-07-continuation/c-array-parameter-writer.log.gz)

Numeric literals passed directly to a C or Objective-C function previously
produced a bare brace initializer, which is invalid in an argument. Both
writers use typed C11 compound literals. The readers recover the array and
apply C's truncation rules to integer elements. Both native compilers and
both recursive read-back checks passed with named and inline arrays.
[Compound literal evidence](data/2026-12-07-continuation/c-array-compound.log.gz)

When a function reads a parameter's logical length, both writers now pass
one companion integer per numeric array. Named local arrays supply their
extent through the ratio of array size to element size. Calls that forward a
parameter pass its companion length. Inline empty arrays use one physical
element and a count of zero. Both readers validate these forms and recover
the original parameters, calls and length operations. The C and Objective-C
native tests cover forwarded parameters, multiple arrays, inline empties
and element mutation after a call.
[Hosted Bun regression](https://github.com/link-foundation/universal-translator/actions/runs/48125883116/job/147689424311)
[Hosted Rust regression](https://github.com/link-foundation/universal-translator/actions/runs/48125883116/job/147689424269)
[Verification log](data/2026-12-07-continuation/c-array-logical-length.log.gz)

The named empty vector in Sum of squares exposed a separate C11 failure.
The writers declared `double empty[0]`, which GCC rejects in strict mode.
For a numeric array with a constant zero fill length, the writers reserve
one storage element and subtract it when evaluating the logical length.
Both readers validate that calculation and recover the original zero-length
array and length operations. The independent C and Objective-C sources and
both engines' generated programs passed all five native contract runs and
recursive read-back. Sum of squares now covers 110 textual targets and two
binary formats.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-c-objc.log.gz)

```sh
cc -std=c11 -Wall -Werror -pedantic-errors experiments/issue-57-session/c-array-parameter.c -o /tmp/ut-array-parameter
/tmp/ut-array-parameter
bun test js/tests/real-numbers.test.js js/tests/identifiers.test.js
cargo test --locked --test real_numbers --test identifiers
bun scripts/check-rosetta.mjs probe 780 c,objc target/debug/universal-translator
```

## Fortran

GNU Fortran rejected the generated dummy arguments because `VALUE`
conflicts with `ALLOCATABLE`. Both emitters now use rank-one assumed-shape
dummy arguments for numeric arrays. Named local arrays stay allocatable,
including an empty vector assigned from a zero-length `spread` expression.
The readers recover numeric element types from `dimension(:)` or a `(:)`
declarator and resolve single subscripts against those declarations.

The independent Fortran program traverses its vectors backwards with
`do while` and uses native `g0` output. The Rosetta probe checks all five
vectors against the same numeric expectations, including generated native
execution and recursive read-back for both translators. The collections
fixture also exercises an integer array parameter indexed without a length
query.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-fortran.log.gz)

```sh
mkdir -p .cache/fortran-array-trace
node experiments/issue-57-session/trace-fortran-arrays.mjs .cache/fortran-array-trace
bun test js/tests/real-numbers.test.js --test-name-pattern 'Fortran assumed-shape'
cargo test --locked --test real_numbers round_trips_fortran_assumed_shape_numeric_array_parameters
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 fortran target/debug/universal-translator
```

## Machine targets

The Ada inline-array regression exposed inconsistent capability reports
for machine targets. The ontology now reports numeric array parameters
where the writer lacks a calling convention for them. The WebAssembly
writer uses the callee's element type for an empty inline literal. It
previously treated an empty literal as an integer array and refused to
pass it to a real array parameter. The regression exercises both types,
including an empty real array, in the same native and recursive checks.
[Failing Bun check](https://github.com/link-foundation/universal-translator/actions/runs/48122793335/job/147678317119)
[Failing Rust check](https://github.com/link-foundation/universal-translator/actions/runs/48122793335/job/147678316578)
[Verification log](data/2026-12-07-continuation/machine-array-parameter.log.gz)

## LLVM

The numeric array parameter capability check refused LLVM even though the
writer already stored array addresses in pointer slots and accessed lengths
through the allocation header. Both lowerers now use that convention for
numeric array parameters. Their readers recover integer arrays from pointer
parameter slots and use the existing type annotation for real arrays because
an LLVM `ptr` carries no element type. An empty literal takes its element
type from the callee.

The independent LLVM function takes an explicit count and walks backwards.
It uses the shared native real formatter and prints a newline after each
total. `lli` and recursive read-back passed on all five vectors in both
engines, as did the WebAssembly and JVM binary references. The collections
fixture also calls functions with inline integer and real arrays.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-llvm.log.gz)

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'numeric array arguments in machine code'
cargo test --locked --test real_numbers round_trips_numeric_array_arguments_in_machine_code
node experiments/issue-57-session/build-sum-of-squares.mjs --check
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 llvm target/debug/universal-translator
```

## CIL

The CIL writer and reader already used `int64[]` and `float64[]` in managed
method signatures. The numeric array capability check blocked those
parameters before lowering. Both engines now permit them and use the callee's
element type for an empty argument.

The independent CIL program uses `ldlen` and works backwards from the last
coordinate. ILAsm and .NET ran all five vectors and both engines recovered
the program's recursive ontology. Native collection checks also exercise
inline real, empty real and integer array arguments.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-cil.log.gz)

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'numeric array arguments in machine code'
cargo test --locked --test real_numbers round_trips_numeric_array_arguments_in_machine_code
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 cil target/debug/universal-translator
```

## JVM assembly

The JVM places an array reference in one local slot. A `long` or `double`
uses two. Both writers had used two slots for every parameter, and the
readers reversed that layout. The earlier Rust reader collapsed adjacent
slots in the independent method and returned zero for every vector.

Both writers now compute the parameter layout from the JVM descriptors.
The readers recover the same parameter indices and use the physical slot
numbers for locals, including adjacent reference and scalar locals in
independently written code. The regression passes an integer array followed
by an index. The independent program passes a real array followed by a count.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-jvm.log.gz)

The hosted Rust job also reported two needless borrows in the shared array
parameter capability check at lines 10457–10474. The callers now pass the
existing string reference. [Hosted Clippy log](https://github.com/link-foundation/universal-translator/actions/runs/48138028494/job/147735061706)

```sh
bun test js/tests/real-numbers.test.js --test-name-pattern 'numeric array arguments in machine code'
cargo test --locked --test real_numbers round_trips_numeric_array_arguments_in_machine_code
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 780 jvm target/debug/universal-translator
```
