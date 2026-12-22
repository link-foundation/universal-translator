# Verification of cubes, streams and sum of squares

[Previous section](PLAN.md)

The Sum of first n cubes draft has an independent triangular-number solution
in 122 textual targets and both binary formats. Both translators agree with
the 50-term reference, which is checked against the closed form. The native
probes cover generated output and recursive read-back of independent sources.
[Fixture instructions](../../examples/rosetta/README.md#sum-of-first-n-cubes)

Hello world/Newline omission covers 122 textual targets and both binary
formats. Both engines match exact stdout, including Ada, OpenGML, SQLite,
the repaired assembly fixtures and all 71 controlled profiles. The inventory
still identifies Swift 1 native verification as missing from this contract.
[Fixture instructions](../../examples/rosetta/README.md#hello-worldnewline-omission) ·
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/hello-no-newline.log.gz)

Hello world/Standard error now requires an empty stdout and exact stderr. Its
47 formal sources and editions pass native execution in both engines. All 71
controlled profiles have independent textual sources using their evaluation
phrase and both translators preserve the output channel. The independent
WebAssembly and JVM text and binary sources pass native and recursive
verification in both engines. Ada, Bash and MATLAB also pass mixed-stream
native execution with an unterminated stdout fragment and literal stderr text.
Fortran, Pascal, CIL, Lean, Zig, Perl, R, Swift, OpenGML, SQLite and Rocq pass the
pinned and mixed-stream probes. The gate identifies five missing textual fixtures.
The hosted controlled-loop comparisons
now split into two groups after the four tasks exceeded one job's time budget.
[Fixture instructions](../../examples/rosetta/README.md#hello-worldstandard-error)

Sum of squares now has 100 textual fixtures and two binary formats. The native
group checks 29 targets and the binaries. The controlled-language group checks
71 profiles. Keep the 23 missing textual targets in the inventory until each
has equivalent native and recursive verification in both engines.
[Fixture instructions](../../examples/rosetta/README.md#sum-of-squares)

D joins the Sum of squares contract after both translators preserved decimal
output and binary64 arithmetic. The independent program uses reverse traversal
and the portable formatter. The native probe verifies all five vectors and
both directions with both engines. The task has 101 textual fixtures and two
binary formats. [D binary64 evidence](../../docs/case-studies/issue-57/README.md#d-binary64-operands-and-decimal-output)

R joins the Sum of squares contract after both translators preserved shortest
decimal output and read-back through `cat`. The formatter matches JavaScript
on 866 binary64 samples. R and both binaries pass the native and recursive
probes in both engines, bringing the task to 102 textual fixtures.
[R binary64 evidence](../../docs/case-studies/issue-57/README.md#r-shortest-decimal-output)

The OpenGML installer now verifies that both zero-length constructors report
zero and can grow on assignment. Sum of squares still needs exact decimal
output before GML can count toward the contract.
[OpenGML evidence](../../docs/case-studies/issue-57/README.md#opengml-zero-length-arrays)

Both Visual Basic readers preserve typed array parameters and zero-length
allocations. Native .NET and recursive read-back passed all five vectors in
both engines, bringing Sum of squares to 103 textual targets.
[Visual Basic regression](../../docs/case-studies/issue-57/README.md#visual-basic-net-array-parameters)

The Ada writers now emit unconstrained array parameters alongside their type
declarations. Both readers preserve real and integer array parameters and
recover the indexed loop. The Ada native verification brings the task to 104
textual targets. [Ada regression](../../docs/case-studies/issue-57/array-parameters.md#ada)

Free Pascal now preserves read-only open numeric array parameters. The
standalone backward traversal and both emitted programs pass the five native
reference vectors. Both engines recover the array element type and recursive
loop. Sum of squares covers 105 textual targets and two binary formats.
[Free Pascal regression](../../docs/case-studies/issue-57/array-parameters.md#free-pascal)

Both Zig translators handle read-only numeric slices sourced from named
arrays or inline literals. The independent program sums the vectors in
reverse. Native execution and recursive read-back passed both directions
in both engines, bringing Sum of squares to 106 textual targets.
[Zig regression](../../docs/case-studies/issue-57/array-parameters.md#zig)

Both Octave translators preserve scalar traversal of a row or column
vector and emit shortest round-tripping decimal output. The 866-value
binary64 experiment and native verification pass. Sum of squares covers
107 textual targets and two binary formats.
[Octave regression](../../docs/case-studies/issue-57/array-parameters.md#gnu-octave)

The Perl writers pass array references and both readers recover the reference
operations and legacy lists. Perl passed the five native Sum of squares
vectors and recursive read-back in both engines, bringing the task to 108
textual targets and two binary formats.
[Perl regression](../../docs/case-studies/issue-57/array-parameters.md#perl)

C and Objective-C now write the shortest round-tripping real output through
an independent text buffer per format argument. Both engines preserve direct
output and stored interpolations on read-back. Native formatters match 32,000
binary64 samples per target. Both targets still require typed array parameters
for Sum of squares. [C and Objective-C evidence](../../docs/case-studies/issue-57/README.md#c-and-objective-c-shortest-decimal-output)

Both Ada engines preserve inline integer and real array arguments. The
native example covers zero-based indexing, iteration and a zero-length
aggregate with explicit bounds. GNAT and recursive equivalence passed for
both emitted programs. [Ada regressions](../../docs/case-studies/issue-57/array-parameters.md#ada)

The C and Objective-C readers now preserve numeric array declarators and
explicit counts. The independent program ran natively and after recursive
read-back in both engines with three different counts for the same array.
Both native writers now handle the explicit-count form. Implicit length
requires a native representation that carries the logical length.
[C and Objective-C regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Both engines report the numeric array parameter restriction for machine
targets where no calling convention is available. WebAssembly preserves
the element type of empty literals passed to real array parameters and
round-trips the shared Ada regression program.
[Machine target regression](../../docs/case-studies/issue-57/array-parameters.md#machine-targets)

Both C-family writers now emit typed compound literals for inline numeric
array arguments. C and Objective-C native execution and recursive read-back
passed with both engines for the counted array example.
[Compound literal regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Both C and Objective-C writers now pass companion lengths when functions
read the length of a numeric array parameter. The regression covers native
execution and read-back in both engines, forwarded lengths, element
mutation and validation failures for fabricated counts. The identifier
tests that failed in hosted CI pass locally. Named empty arrays still block
the full Sum of squares contract in these targets.
[Logical length regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Both C and Objective-C writers now preserve the logical length of a named
numeric array whose fill length is zero. GCC rejected the emitted `[0]`
bound in strict C11 mode. The translators reserve one storage element and
recover the logical bound during read-back. Native and recursive probes
passed for the two independent programs and both translators' output.
Sum of squares covers 110 textual targets and both binary formats.
[Named empty array regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Fortran now emits rank-one assumed-shape numeric array parameters and reads
their subscripts against declared bindings. The independent program traverses
the five vectors backwards. Sum of squares covers 111 textual targets and
both binary formats.
[Fortran evidence](../../docs/case-studies/issue-57/array-parameters.md#fortran)

LLVM now passes typed numeric arrays through the existing allocation header
convention. Both translators ran the five-vector independent LLVM program
and checked recursive read-back in each direction. Sum of squares covers
112 textual targets and both binary formats.
[LLVM evidence](../../docs/case-studies/issue-57/array-parameters.md#llvm)

CIL now passes typed numeric array parameters through existing managed
signatures. The translators and .NET passed the five independent vectors
and inline collection checks. Sum of squares covers 113 textual targets and
both binary formats.
[CIL evidence](../../docs/case-studies/issue-57/array-parameters.md#cil)

JVM assembly now computes local slots from the parameter descriptors and
reads packed locals in independent programs. The previous Rust reader
returned five zeros for the backward traversal that takes an array and a
count. Sum of squares covers 114 textual targets and both binary formats.
[JVM evidence](../../docs/case-studies/issue-57/array-parameters.md#jvm-assembly)

- [x] R10/R15. Check 95 PHP samples against PHP lint and replay 136
      programs with markup boundaries. Of 47 sources, 13 remain incomplete.
- [x] R1–R10. Exercise eight matrix programs, 72 grammar replays, 123
      text profiles and both binaries through JavaScript, and eight native
      profiles per task. At bc0f9013, 144 sets are populated and 1,649 absent.
- [x] R1–R10. Check five integer programs, including 45 grammar inputs,
      123 profiles and both binaries through JavaScript. At b0701042,
      149 sets are populated and 1,644 absent. Verify both engines in CI.
- [x] R1–R10. Verify the 10,001st prime in JavaScript, nine grammars
      and eight native profiles. Measure the recursive query before and
      after optimization. At 5e29f806, 150 sets are populated and 1,643 absent.
- [x] R1–R10. Verify the magic constant task including the stretch through
      10²⁰ in JavaScript, nine grammars and ten native profiles. At 1aabdc57
      151 sets are populated and 1,642 absent. Rust execution remains open.
- [x] R3/R7/R10/R15. Bind the JVM terminals, compare 117 cases with
      Jasmin, fix reserved local names in both writers and reproduce
      the two upstream scanner problems. All 151 JVM inputs round-trip
      at 20d54924. Twelve catalog entries remain incomplete.
- [x] R1–R10. Verify five list programs in 123 textual profiles and both
      binary formats via JavaScript, 40 native probes and 50 grammar
      replays. At 137fbdc9 there are 156 sets and 1,637 missing tasks.
      The two-engine native matrix still needs verification.
- [x] R3/R7/R10/R15. At b187c4cc compare 46 GameMaker syntax cases,
      replay 156 programs and report three upstream findings. The
      catalog has 36 converted entries and 11 incomplete. Keep AST
      verification separate from syntax.
