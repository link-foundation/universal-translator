# Typed Rosetta priority fixtures

## Checking both readers

The Rust parity job checks 450 reviewed pages in 19 source profiles, another 119 Fortran programs and 52 JVM classes. That gives 8,721 independent inputs. Reproduce the job with a built Rust CLI from the same revision.

```sh
UT_TRANSLATION_ONLY=1 UT_RUST=target/debug/universal-translator bun experiments/issue-89/typed-recipes.mjs --paired
```

Append `--profile=fortran` to check all 569 Fortran inputs or append page IDs for a smaller selection. Use `ROSETTA_VERBOSE=1` to print the current page. Both engines check translation to JavaScript and equivalence. Remove `UT_TRANSLATION_ONLY=1` in a manual experiment to check the resulting program against the saved observations, including file writes. It shares execution results only within a page when the program and input fixture are identical. Native source execution remains a separate check.

The [Rust job on 75ccabced](https://github.com/link-foundation/universal-translator/actions/runs/52067820091/job/160996181608) spent 100 seconds compiling and 560 seconds testing. Line 14993 records a warning at 504 seconds. The [next build](https://github.com/link-foundation/universal-translator/actions/runs/52070476132/job/161005004622) applied optimization level 1 to the entire development build. Compilation alone took 434 seconds and crossed the 336 second warning. The development profile and its inherited test profile now limit the additional optimization to the regex libraries and JSON parser used in grammar matching and translation batches. The translator and its test executables retain their normal debug settings. CI keeps debug assertions, overflow checks, one build job and the separate 480 and 720 second limits.

The [serial check](https://github.com/link-foundation/universal-translator/actions/runs/52073102487/job/161012902680) completed all 7,670 inputs at log line 15590. The narrower build took 275 seconds and Rust tests took 326 seconds. Checking the typed inputs took another 1,115 seconds, leaving only 80 seconds in the job. Each page has independent input programs and observations, so CI now uses four workers on the same runner. For that revision the round-robin selector gave them 101, 100, 100 and 100 pages, respectively. Those four groups contained 1,932, 1,911, 1,914 and 1,913 inputs. Each worker verifies both readers on every input it receives. A failing worker fails the step.

Local execution is serial. Add `--shard=2/4` to run just the second group. The CLI applies this selection after any explicit page list. The tests in `js/tests/rosetta-typed.test.js` and `js/tests/rust-gates.test.js` previously failed because the script checked the entire selection and CI lacked the four groups. Both suites and the CI budget tests passed under Bun and Node.

## Fixture selection

Of 569 pages in the controlled recipe file, 450 have all typed inputs. All 569
have a verified Fortran input. The typed manifest includes 52 JVM classes. Additional
class files are tracked separately in the independent JVM manifest.

### Checking prospective inputs

Run `bun experiments/issue-89/typed-candidates.mjs --native=java --native=fortran 1392`
manually to check a candidate before pinning it. Set `UT_TRACE=1` for compiler
diagnostics. On page 1392 Java arrays initially contained null values, Kotlin
readback lacked the string array constructor and gfortran rejected a character
assignment to a derived type. The fixture generators now explicitly fill the
slots and store Fortran strings in `ut_key`. A temporary for function results
also avoids a gfortran internal compiler error on pages 1392, 7030 and 14324.
The regression is in `js/tests/rosetta-typed.test.js`.

Fourteen additional pages passed Java and Fortran execution and JavaScript
readback for all 19 profiles. Thirteen of those also passed C and C++ execution.
The larger sieve on page 12088 was excluded from this additional C and C++
probe. Two other candidates (9987 and 13947) printed expected answers in
Java but multiply the last decimal place by ten beyond signed 32-bit range.
They remain outside this set. Readback alone cannot detect integer overflow
in another runtime.

### Array coverage

Five pages (7959, 7961, 12118, 13483, 14395) initialize arrays with a
nonzero seed. The emitter fills each element before the first read.
Another twenty pages pass an empty list to a procedure that expects text.
The compiler propagates that parameter type to the list. See
`js/tests/rosetta-typed-fill.test.js` and the two input manifests.
All 475 new sources passed JavaScript readback and the saved observations.
Native Java, C, Fortran and Visual Basic passed the five seeded cases.
Native C, Objective-C and Fortran passed the twenty text-list cases.
These observations cover only the listed runtimes.

### Independent construction

The fixture compiler reads the independent Python recipe extracted with CPython ast. It propagates argument and return types through calls to a fixed point, then expands expressions, declarations, array operations and control flow using the target grammar. The SHA-256 manifest binds a reviewed set of pages to their Python sources, recipes, generated inputs and optional JVM class bytes. The compiler never reads the reference JavaScript or an engine translation. Runtime helper definitions are shared with the existing independent language fixtures.

I screened the initial numeric candidate programs for 32-bit arithmetic overflow using a separate instrumented Java build with checked addition, subtraction and multiplication. Cases with unverified arithmetic or execution, unsupported operations, unresolved types or failed compilation were left out. The retained pages have no random replay requirements. This check only covers the pinned runs.

For all 401 pages I compared native output against the contract using JDK 25 with javac --release 8 and Roslyn with C# 5 syntax. The C# harness compiled each program under a separate namespace and invoked the entry point. The JVM harness used one class loader per task and private static methods for the class file fixtures. Java 1.4 inputs use the older helper spellings. They ran under a current JVM. I did not test a historical Java 1.4 runtime. For the additional 84 pages, the runner also set up arguments, standard input and temporary files and checked filesystem expectations as applicable. For each retained input the JavaScript engine's ontology check and execution of the translation to JavaScript passed. I did not run the Rust engine locally.

All 401 pages also have C++ inputs. The initial 302 omitted 14 pages needing vector construction outside a declaration, a mutually recursive program on page 1975 and 84 cases using command-line arguments, files or standard input. The C++ fixture compiler names zero-filled vector arguments and return values, declares functions called before their definitions and initializes process arguments for the common library. Explicit local copies on pages 889 and 2337 preserve value semantics when the sorting routines mutate their input.

I checked ontology equivalence and ran the generated JavaScript against the contract for all 401 programs. I also compiled the C++ inputs with `g++ -std=c++17 -O0 -ftrapv -D_GLIBCXX_ASSERTIONS` in batches of up to 25, placing each program in a separate namespace. Each entry point ran in its own process. The driver selects a program through the environment so that process arguments remain intact. The checks cover the pinned runs including their file and stream expectations. Run `node experiments/issue-89/cpp-inputs.mjs 889 1975 2337 403 7796` for a focused sample or omit the page numbers for the whole set.

Audit the JVM and C++ examples from the repository root with the following command.

```sh
node experiments/issue-89/typed-recipes.mjs 11503 10006
```

Omit the ID to audit the entire typed manifest. Set UT_RUST to a built Rust translator to select that engine. Add --native to exercise the native runners. Add --classes-only --javac to regenerate and compare the class bytes with the same compiler version. The retained JVM inputs use javac --release 8 -g:none -proc:none. Common bytecode gaps include constant pool interface calls and unsupported control flow. The fixture verifier treats a changed manifest entry or translation failure as an error.

## Kotlin inputs

All 401 reviewed Java and C# pages also supply independent Kotlin programs. This leaves 166 of the 567 priority drafts without a Kotlin fixture. Page 5187 exposed a native compilation error during the audit. Kotlin parameters are read-only, so reassigned arguments now have a local mutable copy. Literal descending progressions use an inclusive endpoint. The fixture generator expands variable steps into loops with saved bounds and a signed stride. Pages 4426 and 13786 exercise these paths.

I checked the meaning and JavaScript output of all 401 Kotlin inputs, then compiled the programs in batches of at most 50 with kotlinc. Each source had a separate package. Each execution had its own JVM and temporary working directory. The native observations matched the pinned contracts, including standard input, command-line and filesystem cases. Recheck the regression subset with `node experiments/issue-89/kotlin-inputs.mjs 5187 4426 13786`. Omit the IDs to run every Kotlin case.

## Swift inputs and empty ranges

The first native run exposed eight traps on pages 1952, 2337, 9753, 10589, 12615, 12617, 13385 and 14165. For example, the heapsort case starts at index one even when the input is empty. Python skips this loop. Swift traps while constructing `1..<0`. Reading the original Swift code back into JavaScript missed every trap because JavaScript skips that loop too.

The two engines now bind dynamic endpoints once and clamp the upper bound to the lower bound when necessary. Their readers match the entire closure before treating it as an ordinary range. Replacing the maximum with a minimum fails the regression. The independent fixture compiler instead emits a while loop with a private counter. Page 10006 reuses a loop variable, so each iteration binds its own local variable inside the loop.

All 401 selected programs passed the JavaScript engine's equivalence and behavior checks from Swift and Swift 1. The current Swift compiler built the modern inputs in batches of at most 25. Every fixture ran separately with its own process and directory. The historical Swift 1 compiler was unavailable. These inputs bring each Swift edition to 1,041 of the 1,793 pinned pages.

Run `node experiments/issue-89/native-regressions.mjs swiftRanges` for the emitted program and `node experiments/issue-89/swift-inputs.mjs 1952 2337 10006` for the independent programs. Omit the page numbers to check all 401 cases.

## Scala inputs

The two Scala readers accept the same source for these 401 pages. Each profile now has inputs on 1,041 of the 1,793 pinned pages. Mutable parameters use local copies. Each early exit targets a separate `Breaks` instance for its owning loop. The regression for page 1180 checks the binding and the program's output.

I checked equivalence and translated output for both Scala profiles. Scala 2.13.18 compiled the independent programs in batches of up to 50 objects. Each ran in a separate JVM and matched its pinned contract. Page 11037 allocates an array of 7,750,001 Longs. The original 64 MiB heap ran out of room after the first 150 verified programs. The remaining 251 passed with a 128 MiB heap. I did not run a historical Scala 2.9 compiler.

Set `SCALA_CLASSPATH` to the Scala 2 compiler, reflect and library jars. Run `node experiments/issue-89/scala-inputs.mjs 1180 11037` to reproduce the exit and large array checks. Omit the page IDs to check every selected program.

## Groovy inputs and loop scopes

Groovy iterates backwards for a reversed interval. The earlier translation produced three extra values on the empty interval. Both engines now evaluate the bounds once and take the larger endpoint as the exclusive limit. Use `GROOVY_JAR=/path/to/groovy.jar node experiments/issue-89/native-regressions.mjs groovyRanges` to check the emitted program.

The independent inputs use while loops for dynamic intervals. Native execution caught two problems that survived JavaScript readback. Page 2257 passed lists to a method expecting primitive arrays. Page 14386 reused the name of a stepped counter in another loop. The fixture generator now uses typed lists, keeps the counter private and binds the loop variable inside the body.

All 401 independent Groovy programs passed JavaScript readback and execution with Groovy 5.0.4 on JDK 25. The first 350 passed after the list fix. I reran all nine changed inputs from that set with the last 51 programs after the scope fix. Use `GROOVY_JAR=/path/to/groovy.jar node experiments/issue-89/groovy-inputs.mjs 2257 14386` for the regressions. Omit the IDs for all the programs.

## Visual Basic .NET inputs

All 401 Visual Basic programs passed JavaScript readback and ran with .NET SDK 10.0.115. The reader reserves ampersand joins for literal lines. The fixtures convert computed numeric values to text through interpolation and add text operands. Page 250 exercises this in a recursive call. Visual Basic takes an inclusive last array index. Page 11503 passes an empty array through a temporary with upper bound −1.

Run `node experiments/issue-89/typed-readback.mjs vb` to audit the candidate outputs. Run `node experiments/issue-89/vb-inputs.mjs 11503 250 403` to check these cases and command-line arguments with both the JavaScript engine and .NET. Omit the IDs for all the programs. The native runner uses isolated namespaces in batches of up to 50 modules, treats compiler warnings as errors, and invokes a fresh process per fixture. The driver selects a module through an environment variable so that every argument belongs to the program.

## D inputs and array initialization

All 401 D programs passed the JavaScript equivalence and behavior checks and ran with GDC 13.3. The native check compiles up to 24 programs together with overflow traps and bounds checks enabled. Each has its own scope and runs in a separate process with the specified arguments, input and files. Run `node experiments/issue-89/d-inputs.mjs 2257 3849 5873` to check real arrays or omit the page IDs for the full run.

Page 2257, a running standard deviation, produced only zeroes in the initial native run. A D array of doubles starts with NaN. The independent recipe now fills it before use. The same discrepancy appeared in generated D when a function returned a new array directly. The existing loop only initialized declarations. The JavaScript and Rust writers now allocate the array at the return site and apply the loop there. Both readers recognize the temporary binding when it has only the declaration and return as uses.

Run `node experiments/issue-89/native-regressions.mjs dArrayReturns` with `gdc` on the path or set `GDC` to its executable. The before case returned `new double[n]` for a request to fill the array with 0.0. The native regression checks 0.0, 1.5 and 7. The array growth suites check that reading the generated code preserves the original meaning.

## Nim inputs

All 401 Nim programs passed the JavaScript equivalence and behavior checks and ran with Nim 1.6.14. The recipe compiler declares procedures used before their definitions and copies immutable parameters before mutation. It uses Nim sequences for arrays and preserves integer division, remainder and string interpolation. Page 1975 exercises mutual recursion. Page 2337 sorts a copy of its argument.

Run `node experiments/issue-89/nim-inputs.mjs 1975 2337 403 7796` to include command-line arguments and a file append. Omit the page numbers to check all 401 programs. The runner compiles batches of 32 modules with one compiler job and runtime checks enabled. The C++, D, Visual Basic and Nim runners use the same process harness. An environment variable selects the page so each program receives its original arguments.

## Free Pascal inputs

Free Pascal 3.2.2 compiled all 401 programs with range and overflow checks and warnings treated as errors. Both the compiled programs and their JavaScript translations passed the fixtures. The recipe compiler declares named array types, emits forward declarations for mutual recursion and binds non-ASCII literals to UTF8String before concatenation. This last change removed implicit conversions through wide strings on pages 475, 14298 and 18653.

Pages 889 and 2337 exposed a mismatch between the engines' treatment of indexed writes and the behavior of Free Pascal. A dynamic array passed by value shares its elements with the caller. Resizing it with SetLength can detach the parameter. The two translators now propagate indexed writes through calls without treating an append alone as a write to the caller. Before this change the round-trip test lost the reference when reading the Pascal program. Run `node experiments/issue-89/native-regressions.mjs pascalArrayWrites` to check that writing zero into the first element changes the caller's output from 5 to 0.

Run `node experiments/issue-89/pascal-inputs.mjs 475 889 1975 7581 13066` with `fpc` on the path. Omit the page numbers to check all 401. Page 7581 parses command-line switches and uses System.Break to disambiguate the loop exit when units are imported. Page 13066 reuses a loop variable. Private counters keep its lifetime independent of subsequent loops.

## C and Objective-C inputs

Clang 21 compiled and ran all 401 programs in each language with signed overflow traps and warnings treated as errors. Each source also passed translation, equivalence and execution in JavaScript. The previous fifteen profiles retained their original digests when the two new inputs were excluded from the computation.

The first C run passed 395 cases. Page 477 prints a file size, which requires a long long format. Pages 5191, 9350 and 12142 need the library's text output to turn the internal sentinel back into a NUL byte. Pages 9701 and 12173 write binary output from a heap buffer, whose length belongs to its allocation. The generator also tracks array sizes within each function and evaluates array-producing arguments once. Page 10580 repeatedly replaces a deck. Page 18610 returns a reference to the caller's array.

Objective-C initially failed to translate 69 of the 401 programs correctly. Both readers now recognize file buffer lengths and registered command-line arguments in Objective-C. They still reject mixed use of the normalized argument list and the native cursor. The Objective-C header and both translators now support character reads, text appends and filesystem operations. The native stream check appends the first scalar of 🍏tail to A and expects a file of five bytes containing A🍏.

Run the following checks from the repository root. Omit the page numbers to run the entire typed selection. The native runner uses a separate executable for each program and a fresh directory for each observation.

```sh
bun test js/tests/standard-input.test.js js/tests/objpak.test.js js/tests/rosetta-typed.test.js
node experiments/issue-89/native-regressions.mjs objcStreams
node experiments/issue-89/c-inputs.mjs c 477 5191 6760 9701 10580 18610
node experiments/issue-89/c-inputs.mjs objc 403 475 5191 7796 9350 9701
node experiments/issue-89/typed-readback.mjs objc 403 6296 6760 9701
```

## Dynamic JVM allocations

The binary readers refused array lengths computed from a parameter even though both already tracked unknown lengths on array parameters. In the `ArraySizes.class` regression, the first refusal was at byte 319. Both implementations now emit a runtime nonnegative length check before allocating. Known negative constants are still rejected at translation time. Run `bun test js/tests/jvm-class.test.js` and `cargo test --test jvm_real_arithmetic`. The fixture covers integers, booleans and doubles, including zero-sized arrays. A mutated invocation passes a negative length and must stop before printing a second line.

The original probe found 81 dynamic allocation refusals. Clearing that check alone exposed other limitations in most classes. Pages 12412 and 13774 passed both Java and translated JavaScript execution. Run `node experiments/issue-89/typed-recipes.mjs --javac --classes-only --native 12412 13774` to compare recompiled bytes and observations. For screening additional compiled classes, pass a directory with one numbered subdirectory per page to `node experiments/issue-89/jvm-candidates.mjs`. The optional `--add-classes` flag on the typed recipe verifier requires explicit candidate IDs and compiles and verifies them before recording any new digests.

## JVM string concatenation

Java 8 concatenation compiles to temporary StringBuilder objects. The original readers rejected every allocation in a branch and every integer append. In `AppendNumbers.class` the first failure was at byte 645. A temporary builder can now be initialized on every loop iteration, with no local reference allowed to escape that expression. The integer append uses the shared signed decimal conversion. Run `bun test js/tests/jvm-class.test.js js/tests/rosetta-typed.test.js` and `cargo test --test jvm_private_calls`. This change allowed another 32 independent compiled inputs to pass both native and translated behavior checks. These include Towers of Hanoi on page 250, which returns the concatenation of several recursive calls.

## Dart inputs

The same 401 pages have independent Dart programs, bringing the typed selection to 18 profiles. The manifest extension checked all 17 previous sources and the JVM binary digests before recording the new hashes. Dart uses truncating integer division, interpolation, filled lists, top-level functions and an explicit argument registration when the program reads command line arguments.

Run `node experiments/issue-89/typed-readback.mjs dart` for translated JavaScript and `node experiments/issue-89/dart-inputs.mjs` with Dart 3.14.5 for native execution. Both checks passed all 401 pages. The native harness compiles batches of at most 64 separate libraries into a kernel file. It starts a fresh VM in a separate directory for each observation. Page 403 exercises command line arguments, page 504 covers integer division, page 889 checks filled lists and page 1180 checks a partial line. The inventory now has 1,041 Dart inputs out of 1,793 pinned tasks.

## Fortran inputs

The independent constructor consumes the audited Python recipes. The catalog checks the revision and Python digest, then verifies a separate digest for each of the 568 derived Fortran sources. Page 7796 keeps its existing standalone program. A Fortran-only record goes through the same checks on a single-page shard.

Run `node experiments/issue-89/fortran-inputs.mjs 5351 6715 7117 8047` for the targeted native regression checks. The new inputs exposed three problems.

- Fortran can evaluate both operands of a logical expression. On page 5351 that printed an extra line from a function on the right. The recipe now evaluates the right side in a guarded block.
- For page 6715 the compiler needs preprocessing and a controlled stream of draws. The experiment uses the existing native replay driver.
- On page 8047 an array constructor copied deferred-length character descriptors that became invalid as the old array was released. The compiled program printed corrupt names after repeated appends. The common library now transfers each allocation with `move_alloc`. The same operation grows the lines read from disk on page 7117. Generated Fortran passed six Mad Libs runs and five configuration-file runs, including the resulting files.

The last 28 controlled recipes passed native and translated JavaScript observations. Reproduce the main cases with `node experiments/issue-89/fortran-inputs.mjs 2262 6667 6783 7361 10323 11933`. Page 2262 uses a computed allocation length. Page 6783 reuses local names with different types in independent procedures. Pages 6667 and 7361 require case-sensitive or non-ASCII names, so the recipe uses the existing code point encoding. On 10323 and 11933 a bounded draw becomes a single assignment immediately before its use. The recipe leaves short-circuit guards and repeated loop tests intact.

Use `--candidate` with explicit page IDs to print prospective source digests after checking native behavior and translated JavaScript. These manual checks require a native toolchain. Routine pull request checks translate the pinned inputs with both engines.

The first compilation and behavior sweep accepted 303 of 400 generated inputs. On page 889 an eager logical operator could read outside the array. The recipe now checks the left operand before evaluating the subscript. Page 2337 passed a literal array to a procedure that writes through the parameter. The constructor now supplies writable storage. Page 13823 could hang by starting a second output operation while evaluating the first. Calls are evaluated before printing. These are constraints on the independent programs. Their success does not establish general equivalence of the production writer on every input.

Run `node experiments/issue-89/fortran-inputs.mjs` to compile with Fortran 2018, execute the pinned fixtures, and check the Fortran reader, translated JavaScript and resulting files. The original 400 derived cases passed. The standalone input passed separately. The harness only rewrites the manifest with `--write` after a complete successful run.

## Bash input boundaries

The Bash library previously provided only a line reader. A read with a NUL
delimiter and a one-character limit now consumes one Unicode scalar. An empty
successful read represents NUL and an unsuccessful read represents EOF. CR
and LF remain distinct for character reads. The mixed test crosses a 4096-byte
buffer boundary with a supplementary character.

Page 4426 also exposed an integer passed to the scalar comparator in
translated JavaScript. Bash expands the number as decimal text. A sole
expansion in a text operand now reads back as an interpolation in both
engines. The input tests cover 955, 4426, 6833, 8013, 9350 and 12142.

```sh
bun --smol experiments/issue-57-session/character-input.mjs - bash
bun --smol experiments/issue-89/bash-recipes.mjs
bun --smol test js/tests/bash-real.test.js js/tests/standard-input.test.js -t Bash
```

## Filesystem operations in four more profiles

Before adding filesystem bindings, the two cases selected by
`bun test js/tests/standard-input.test.js -t 'path operations|append'`
stopped at the Agda capability check. The readers and emitters now use
the shared operation descriptions to distinguish commands returning no
value from computations that return a size, path, predicate or list.
Agda includes the additional GHC bindings only for programs that need
them. Both readers reject a missing or repeated block. Run
`bun experiments/issue-89/agda-filesystem.mjs` to check a broken symlink,
the order of names on opposite sides of the UTF-16 surrogate range,
UTF-8 byte counts, truncation and cleanup in a temporary directory.

On page 7796 the Bash reader consumed the inner closing brace in a
computed index. On 7993 the writer lifted text reads out of a loop test,
so the test no longer saw the current index. The lexer now follows nested
parameter expansions. A shell group runs lifted commands each time the
condition is evaluated and respects short-circuit evaluation.

The [path check](../../../../../../experiments/issue-89/path-recipes.mjs)
ran all 15 pages and 50 observations per direction in Lean, Rocq, Agda
as well as Bash, Blood, Kova, Elixir and Rattle. It used the JavaScript engine to check both the independent
sources and the emitted programs. The native checks compared output
and file effects in isolated directories. The Rust engine has a separate
check using the CLI selected by `UT_RUST`.

Run `bun --smol experiments/issue-89/path-recipes.mjs blood --native` and
substitute any of the other seven profile names to repeat the comparison.
The harness checks the independent input and the JavaScript translation
natively, then checks their JavaScript readbacks against the same fixtures.

Page 11404 exposed a missing numeric array result type in both readers.
The five imperative scalar profiles now preserve the result type. Blood
needs an explicit signed loop start and types on filled vectors. Kova
uses the entry point's argument binding and places the I/O argument last
in the path helpers. The readers also accept the older spelling. Rattle
borrows paths when the program needs them again.

## SQLite text accumulation

The controlled recipes store arrays of strings as vectors of Unicode
scalars. For a known finite alphabet the flow builder emits a guarded
append for each scalar, preserving characters outside the BMP. A second
text binding can also supply the appended string. Run
`bun experiments/issue-89/sql-recipes.mjs` for all 91 pinned observations
in SQLite and the JavaScript readback. The sixteen additional programs
include an apple emoji on page 423 and variable concatenation on 1090.
Pages 1778, 5859, 13556 and 18063 also check empty-string predicates
on text accumulators. The initial 69 reviewed programs cover 75 runs.

## Indexed text and local arrays

SQLite may evaluate either operand of a conjunction before testing the
other. In page 10078 an index can reach -1 on the last iteration. The
recipe now emits separate control-flow rows around indexed operands and
checks the guard again on each iteration. The readers check local array
initializers on every iteration. A cursor may advance through a read-only
table, but a table written inside the loop cannot feed that cursor.
Pages 6441, 13492 and 13967 exercise these changes. The survey accepted 85
of the 567 controlled programs. The native SQLite and JavaScript checks
passed for all 91 observations, including 16 newly accepted pages.
Page 5320 uses a zero-length vector. The printf form always appends one
last element, so both writers now emit an empty JSON array in that case.

Pages 9850, 10467, 13569 and 18433 fit when the planner uses the actual
closed arguments to size vectors and accounts for live elements per row.
The small-vector regression takes 6,000 iterations and prints 42000.
The same check rejects excessive table sizes, late invalid reads and a
40,000-iteration loop. The survey rejects 30 oversized inputs before
rendering a recipe and excludes them from coverage.

For Bash, run `bun --smol experiments/issue-89/bash-probe.mjs 1535 10230`.
The shell receives a selector for each constant vector and reconstructs
its elements locally, including empty strings. Forwarding functions pass
the selector through. The native and translated observations passed on
25 additional pages, taking the reviewed set to 347. Page 11717 writes
an element by index before appending to the same array. Losing the array
binding on that write made the append fail. Page 13705 is outside
that set because its native execution did not finish during the probe.

### Unicode slices in SQLite

Run `bun --smol experiments/issue-89/sql-recipes.mjs` to check 99
observations on 93 programs. The survey gained pages 424, 6120, 7293,
8617, 9549, 9670, 13641 and 20275 after supporting sliced text in
comparisons, appends and returns. JavaScript and SQLite agreed with the
pinned observations. The four SQLite batches in
`js/tests/rosetta-priority-inputs.test.js` also passed. The focused
`rosetta-sql-slices.test.js` exercises non-ASCII character boundaries.

### Indexed text and conditional results in SQLite

Run `bun --smol experiments/issue-89/sql-text-array.mjs` to exercise
an apostrophe, percent sign, empty string and supplementary character.
The old reader rejected literal text elements. The JavaScript and Rust
flow validators now track the type and size of the elements carried
between rows. They reject mixed arrays, arithmetic on text and invalid
indices. SQLite and the translated JavaScript printed the same eight
lines. The focused JavaScript checks passed 121 cases.

The recipe writer can extract individual words and pack their Unicode
scalars for indexed reads. It sets the nonempty flag after an append
only if a nonempty operand is guaranteed. Changing one action on page
6636 to the empty string exercises this guard. An early return also
needs text storage when both branches return strings. Numeric storage
previously blocked the result even when one branch returned a literal.

`bun --smol experiments/issue-89/sql-recipes.mjs` checked 107 observations
on 101 programs in native SQLite and translated JavaScript, including
pages 5331, 6636, 7385, 9746, 9835, 10666, 10805 and 10834. It also checked
that the remaining 466 controlled programs still fail explicitly.

### Nested returns and boolean observations

The survey previously rejected calls on pages 117, 3160, 9861, 11585 and
20575. Page 8892 exceeded the transition limit and 8804 stopped at a
conditional return. The lowering now preserves which nested branches
returned a scalar or a flag. It can also reuse a predicate when a
sequence of branches prints its value as zero or one.

Run `UT_SQL_TRACE=1 bun --smol experiments/issue-89/sql-survey.mjs` to
separate rendering failures from translation and execution failures.
The seven programs matched their pinned results, bringing the SQLite
suite to 114 runs across 108 programs. The other 459 controlled inputs
still fail explicitly. All five independent SQLite batches passed in
`js/tests/rosetta-priority-inputs.test.js`.

### Nested vector indices

The recursive query validator treated an inner read such as
`order[order[0]]` as an unknown operand. Both readers now resolve
each nested index before checking its parent. The outer read, write
or allocation still needs an integer index. A text element is rejected
even if its storage shares the same representation.

The SQLite action and flow tests passed 122 cases. Running
`UT_SQL_TRACE=1 bun --smol experiments/issue-89/sql-survey.mjs 2998 10882 14162`
now gives three successful comparisons. The five independent readback
batches passed. Native SQLite and translated JavaScript matched all
117 observations across 111 programs. The other 456 controlled inputs
still report errors.

### Stepped ranges

Page 12252 (Eban numbers) exposed a missing `for-stepped` operation.
The SQL renderer captures the stop value once and advances a private
index by a fixed nonzero integer. Assigning to the index or using a
dynamic step remains unsupported. The two tests in
`js/tests/rosetta-sql-ranges.test.js` check both directions and a
changing bound. The five SQL batches and the Bash regression passed.

`bun --smol experiments/issue-89/sql-recipes.mjs` checked 118 observations
on 112 scripts in SQLite and translated JavaScript. The other 455 inputs
still fail the recipe or the reader. Bash now has 348 reviewed inputs
with 637 observations. These checks cover independent reference programs.
They do not establish that both translators can produce those programs.

### Repeated inputs and computed values

The independent SQLite generator now distinguishes an unset value from
an explicitly reset one and follows numeric strings through arithmetic.
Run `bun --smol test js/tests/rosetta-sql-{presence,batches}.test.js`.
Storing a repeated or cycling sequence once, then grouping consecutive
calls, brings the 171 output lines of *Holidays related to Easter* (5187)
within the existing bounds. SQLite and the JavaScript reader passed
119 observations from 113 scripts. Page 12768 still exceeds the row
budget and 14395 exceeds the vector bound. The pinned source counts
are 754 for SQLite and 989 for Bash out of 1,793.
