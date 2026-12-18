# Rosetta Code task contracts

The file name is the MediaWiki page ID from the [pinned task catalog](../../docs/case-studies/issue-57/data/task-catalog.jsonl). Each JSON file records the task revision, an independently written `source` in JavaScript, and `runs` containing expected `stdout`. A run can also have `input` for standard input, `args` for command-line arguments, `files` for input files, and `written` for expected file contents.

For tasks that specify numeric results without a display format, a run can set `stdoutFormat` to `decimal-lines`. Each output line must contain the exact expected decimal value followed by a line break. The comparison accepts decimal and scientific notation, optional surrounding spaces or tabs, and either LF or CRLF. Other runs compare standard output byte for byte.

The `files` and `written` keys may name relative paths such as `samples/input.txt`. The runner creates parent directories for input files inside the per-run working directory. File values can be UTF-8 strings or objects with a single `base64` field for exact bytes. Use standard Base64 with padding where required, such as `{"base64":"/w=="}` for a single `0xff` byte.

Run `node experiments/issue-57-session/native-runner-io.mjs` to check stdin, arguments and relative files in the Bash, PHP, Java, C, C++, Go, Perl, R, Fortran, Swift and Kotlin runners.

`sources` maps each other language or edition identifier to a separately written solution. Each engine must read it, preserve its ontology in a translation to JavaScript, and reproduce the expected observations. Executable reference sources also run in their native toolchains with the same observations.

`binaries` maps `wasm` and `jvm-class` to arrays of Base64-encoded inputs, one per run. WebAssembly modules export `main` and use the repository's WebAssembly host. JVM fixtures contain the entry point class `Main`. The verifier runs the original bytes with their native runtimes before checking each engine's translation against the same observations. The _Empty program_ WebAssembly fixture exports an empty `main` and its JVM fixture was compiled with `javac --release 8 -g:none` from `public class Main { public static void main(String[] args) {} }`.

The SQL runner uses a fresh in-memory SQLite database and headerless list
output for each observation. The File input/output contract uses the shell's
`readfile` and `writefile` functions. Each temporary table holds one path or
BLOB so an earlier read survives a later overwrite. A failed operation
violates a `NOT NULL` constraint.

Integer comparison and Palindrome detection use recursive SQL queries.
Each row selects the next statement and updates one variable, emits a line
or returns a result. Each call to a one-line helper is a separate scalar
query. The translator rejects calls inside loops because SQLite can reuse
an uncorrelated subquery's result. The runner loads
[the stream extension](../../common-library/sqlite_io.c) and uses `.read`
to leave standard input available. The extension counts Unicode scalars
and UTF-16 code units separately, and keeps embedded zeros.

Run the SQLite observations and check the translations in both directions
with the following commands. Supply the Rust executable in place of `-`
for the stream and file experiments and append its path to each probe to
check both engines.

```sh
ROSETTA_FILE_IO_TARGET=sql bun experiments/issue-57-session/verify-file-input-output.mjs -
bun experiments/issue-57-session/standard-input.mjs - sql
bun scripts/check-rosetta.mjs probe-text 469 sql
bun scripts/check-rosetta.mjs probe-text 1541 sql
```

Run `node scripts/check-rosetta.mjs inventory` to see one progress bar for the pinned catalog. Only contracts with current revisions and all required fixtures fill the bar. The counts separate missing files, stale revisions and incomplete current contracts. Use `ROSETTA_VERBOSE=1` to list each page ID, title, status and reason. The GitHub Actions inventory summary includes the same list even when the gate fails.

When the inventory passes, `verify` updates one terminal line as each task finishes. The final bar counts only tasks that passed every check. Each shard lists its results in the Actions summary. A task with multiple failed checks counts once, and the log retains each error.

Fixture coverage measures readiness for execution. `node scripts/check-rosetta.mjs verify target/debug/universal-translator` checks behavior and runs each engine's own ontology equivalence checker when all contracts are present. See the [case study](../../docs/case-studies/issue-57/README.md) for the current gaps and reproductions.

Run `node scripts/check-rosetta.mjs verify target/debug/universal-translator 1/64` to check the first of 64 verification shards. Indices start at 1. Each shard checks the full pinned inventory before running both engines and the native tools for the tasks assigned to it. CI runs all shards after the inventory and native translation jobs pass. The shards share the Rust executable built from the same workflow revision.

Run `node scripts/check-rosetta.mjs probe 96 python` to diagnose one task and target. Pass comma-separated targets to check multiple sources and reuse the binary observations. Append the path to the Rust CLI to probe both engines. A probe reports missing textual and binary fixtures alongside any translation, ontology or runtime errors. The full CI gate always uses the complete inventory.

The verifier compares editions and their defaults using both engines' JSON language listings. Explicit Python editions use `python2.7`, `python3.5`, `python3.12` and `python3.13` on PATH. Lua 5.1 uses `lua5.1`, JavaScript ES5 uses Node 0.10 as `node-es5`, and PHP 5 uses `php5`. Each interpreter adapter checks its version before running the first program. C# 5 uses the .NET SDK with `LangVersion` set to `5`. Scala 2.9 uses `scalac-2.9` and `scala-2.9`. Its compiler wrapper reports `-version` on stdout. The _Hello world/Text_ contract exercises all four Python editions, Lua 5.1, JavaScript ES5, PHP 5, C# 5 and Scala 2.9 in the Rust and JavaScript CLI check. The [runtime installer](../../experiments/issue-57-session/install-legacy-runtimes.sh) extracts pinned Linux x86-64 tools and Python standard-library packages into a user-owned directory. The complete CI verifier uses the same installer.

## Controlled-language fixtures

Each of the 71 controlled profiles has its own greeting and accepts a zero-byte empty program. The experiment checks vocabulary, recursive ontology equivalence and JavaScript execution for both the independent source and the generated round trip.

```sh
bun experiments/issue-57-session/rosetta-controlled-text.mjs
```

Append the path to the built Rust translator to include both engines.

## Hello world/Text binary fixtures

The WebAssembly program initializes two overlapping data segments. The second writes the exclamation mark, and `main` prints the resulting text from exported memory. The independent JVM program writes the same line using `System.out.println`. Build the fixtures with WABT and a JDK, then run the same probe that CI uses. [WebAssembly source](hello-world/hello.wat) · [JVM source](hello-world/Main.java)

```sh
mkdir -p .cache/rosetta-hello-world
wat2wasm examples/rosetta/hello-world/hello.wat -o .cache/rosetta-hello-world/hello.wasm
javac --release 8 -g:none -d .cache/rosetta-hello-world examples/rosetta/hello-world/Main.java
node examples/programs/run-wasm.mjs .cache/rosetta-hello-world/hello.wasm
java -cp .cache/rosetta-hello-world Main
bun scripts/check-rosetta.mjs probe 19 python target/debug/universal-translator
```

## String length

The contract uses UTF-8 for the byte count. It prints the Unicode code point count followed by the UTF-8 byte count for `møøse`, seven non-BMP letters, a decomposed name with combining characters, and the empty string. The focused check runs the independently authored sources where available and observes generated programs and recursive read-back in both engines.

```sh
LUA=lua5.3 bun experiments/issue-57-session/string-length.mjs target/debug/universal-translator
```

Pass comma-separated targets after the Rust executable to run a subset, such as `java,swift`. The task inventory also requires independent programs for the remaining textual identifiers. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420285)

The Bash source uses `C.UTF-8` inside one command substitution for the scalar count and `C` inside another for the byte count. Run the Bash selection under either parent locale on a system where both locales are installed. [Bash source](string-length/length.sh)

Use the `lean,zig` selection with Lean 4 and Zig 0.17.1. The native probes also check a leading byte-order mark and an embedded NUL. The Zig probe mixes byte escapes and literal Unicode in the same string. [Lean source](string-length/length.lean) · [Zig source](string-length/length.zig)

Use the `matlab` selection with GNU Octave. The independent program converts each input to UTF-8 before counting its bytes and then counts the bytes that begin scalar values. The native boundary probe includes an embedded NUL followed by two ASCII digits. [MATLAB/Octave source](string-length/length.m)

Use `csharp,csharp@5,vb,scala,scala@2.9,groovy` for the JVM and .NET sources. Install the pinned Scala 2.9 wrappers with `experiments/issue-57-session/install-legacy-runtimes.sh` and add their `bin` directory to `PATH` when selecting that edition.

Use the `controlled` selection to check all 71 controlled language profiles. Rebuild the standalone inputs from each profile's print syntax with `node experiments/issue-57-session/build-controlled-string-length.mjs`.

Use the `sql` selection with SQLite 3.41 or later. The independent script counts text scalars and divides the hexadecimal length by two for the byte count. The native boundary probe also checks consecutive NUL bytes within a string. [SQLite source](string-length/length.sql)

Use `java@1.4` with the archived Java 1.4 tools from the [runtime installer](../../experiments/issue-57-session/install-legacy-runtimes.sh). The independent source counts scalar starts by mapping UTF-8 bytes to Latin-1 code units and removing continuation bytes. The native probes check the VM specification version, class-file major version 48, rejection of Java 5 syntax, and text input and output. [Java 1.4 source](string-length/java-1.4/Main.java) · [Native probe](../../experiments/issue-57-session/java-14-native.mjs)

The machine probe exercises Unicode scalar, UTF-8 byte and UTF-16 code unit lengths natively in NASM, GNU assembly, AArch64, LLVM, CIL, JVM and WAT. The independent WAT source uses the text-handle host functions and stores the byte count before printing the scalar count. [WAT source](string-length/host-length.wat)

The independent LLVM source prints lengths using a private `%lld\n` format constant. The reader resolves the format by its contents. Run `bun scripts/check-rosetta.mjs probe 832 llvm target/debug/universal-translator` to check the native source, generated program and both translators. [LLVM source](string-length/length.ll)

```sh
bun experiments/issue-57-session/string-length-machine.mjs target/debug/universal-translator
```

The WebAssembly binary counts UTF-8 bytes and the leading bytes of Unicode scalars in linear memory. The Java class uses the standard String methods for both counts. Rebuild the binaries and verify native execution and translations to JavaScript, Python and TypeScript with the following commands. [Sources and binaries](string-length/)

```sh
wat2wasm examples/rosetta/string-length/length.wat -o examples/rosetta/string-length/length.wasm
javac --release 8 -g:none -d examples/rosetta/string-length examples/rosetta/string-length/Main.java
bun experiments/issue-57-session/string-length-binaries.mjs target/debug/universal-translator
```

## Factorial

The reference recurses and the standalone Java and WebAssembly programs use
loops. The expected observations cover `0!`, `1!`, `5!` and `10!`. The binary
fixtures in `1331.json` come from the Java and WAT sources below.

```sh
mkdir -p .cache/rosetta-factorial
javac --release 8 -g:none -d .cache/rosetta-factorial examples/rosetta/factorial/Main.java
wat2wasm examples/rosetta/factorial/factorial.wat -o .cache/rosetta-factorial/factorial.wasm
java -cp .cache/rosetta-factorial Main
node examples/programs/run-wasm.mjs .cache/rosetta-factorial/factorial.wasm
LUA=lua5.3 node scripts/check-rosetta.mjs probe 1331 javascript,c,cpp,go,java,lua,python,ruby,rust,typescript,wat
```

Compile `examples/programs/binary/IntegerProducts.java` with `javac --release 8 -g:none`
and run `node experiments/issue-57-session/jvm-private-calls.mjs` for the signed
product regression. Pass the built Rust translator as the last argument to
either probe to compare both engines.

The native arithmetic CI group verifies 33 additional independently authored
and edition-compatible implementations, including Ada, both C# editions,
GameMaker, Lean, Rocq and Zig. Their product loops use the same four inputs
as the reference. The candidate builder reproduces the pinned programs in
`1331.json`. [Candidate builder](../../experiments/issue-57-session/factorial-candidates/build.py)

The independent SQLite query carries the remaining factor and accumulated
product for each input row. It prints terminal products in input order. The
same task probe verifies the generated SQLite query and its recursive
read-back in both engines. [SQLite source](factorial/factorial.sql)

The independent machine programs test the same product in AArch64 assembly,
GNU and NASM x86-64 assembly, LLVM IR, CIL and Jasmin. The pinned contract now
verifies 122 of 123 textual targets and both binary formats in both engines.
Swift 1 still needs native execution. [Machine sources](factorial/)

All 71 controlled profiles have an independent iterative version. It
accumulates the product of factors from 2 through the input and starts with
one, so zero and one exercise the empty range. Use the same profile list for
the FizzBuzz verification below.

```sh
profiles=$(bun --eval 'import {naturalLanguageIds} from "./js/src/natural/catalog.js"; console.log(naturalLanguageIds().join(","));')
bun experiments/issue-57-session/build-controlled-arithmetic.mjs --check
bun scripts/check-rosetta.mjs probe 1331 "$profiles" target/debug/universal-translator
```

## Sum of squares

The five input vectors exercise an empty vector, a negative singleton, integers, fractions and mixed values with zero. The pinned references cover 114 of the 123 textual targets and both binary formats. The native group checks standalone and generated programs on their runtimes and compares their recursive ontologies. The controlled-language group checks the 71 profiles through both translators. [Embedded native sources](780.json) · [Sources and binaries](sum-of-squares/)

```sh
cargo build --locked --bin universal-translator
bash scripts/check-cross-language.sh rosetta-sum-of-squares
bash scripts/check-cross-language.sh controlled-sum-of-squares
```

Compile the pinned JVM fixture with `javac --release 8 -g:none -d examples/rosetta/sum-of-squares examples/rosetta/sum-of-squares/Main.java`. Run `node experiments/issue-57-session/jvm-private-calls.mjs` to compare the class with generated JavaScript and Python and check read-back. Pass the built Rust translator as the last argument to include both engines.

Assemble the independent byte-memory program with `wat2wasm examples/rosetta/sum-of-squares/sum-of-squares-binary.wat -o examples/rosetta/sum-of-squares/sum-of-squares.wasm`. The unaligned binary64 loads read from the same memory that the integer store updates. Run `WAT2WASM=wat2wasm node experiments/issue-16-wasm-binary.mjs` to verify the binary and the separate text fixture. Set `WASM_RUST_TRANSLATOR` to the built Rust translator to include both engines.

Run `node examples/printing/verify-reals.mjs cpp d r matlab --require-all` to compare generated binary64 output with JavaScript, including negative zero and the fixed-to-exponent formatting boundaries. The native R and Octave formatters each have a reproducible 866-sample probe. [R probe](../../experiments/issue-57-session/r-real-printing.mjs) · [Octave probe](../../experiments/issue-57-session/octave-real-printing.mjs)

## Loops/While

The contract starts at 1,024 and prints each integer before dividing by two.
It ends after printing one. The standalone JVM and WebAssembly sources use
their integer division instructions. Build and verify both binary fixtures
with the following commands.

```sh
mkdir -p .cache/rosetta-loops-while
javac --release 8 -g:none -d .cache/rosetta-loops-while examples/rosetta/loops-while/Main.java
wat2wasm examples/rosetta/loops-while/loops-while.wat -o .cache/rosetta-loops-while/loops-while.wasm
java -cp .cache/rosetta-loops-while Main
node examples/programs/run-wasm.mjs .cache/rosetta-loops-while/loops-while.wasm
LUA=lua5.3 node scripts/check-rosetta.mjs probe 1172 javascript,bash,c,cpp,fortran,go,java,lua,perl,php,python,ruby,rust,typescript,wat
sqlite3 -batch :memory: < examples/rosetta/loops-while/loops-while.sql
bun scripts/check-rosetta.mjs probe 1172 sql target/debug/universal-translator
```

Run the controlled-language probe with both engines after building the CLI.
The fixture builder uses each profile's own vocabulary and an independently
chosen loop condition equivalent to `remaining >= 1`.

```sh
node experiments/issue-57-session/build-controlled-loops-while.mjs --check
profiles=$(bun --eval 'import { naturalLanguageIds } from "./js/src/natural/catalog.js"; console.log(naturalLanguageIds().join(","));')
bun scripts/check-rosetta.mjs probe 1172 "$profiles" target/debug/universal-translator
```

The separate `IntegerQuotients` class exercises both signs, the signed minimum
divided by negative one and a quotient that truncates to zero. The
`IntegerDivideByZero` class prints a line before the arithmetic failure. Build
both with `javac --release 8 -g:none` from `examples/programs/binary` and run
`node --test js/tests/jvm-class.test.js` to check binary read-back and execution.

## Loops/Do-while

The [pinned task](https://rosettacode.org/wiki/Special:PermanentLink/419876)
starts at zero, increments and prints before testing divisibility by six,
and produces one through six. The independent Java and WebAssembly binaries
use a conditional backedge after printing. The source probe also checks
one-statement JavaScript bodies, nested loops and a condition that prints
when evaluated.

```sh
mkdir -p .cache/rosetta-do-while
javac --release 8 -g:none -d .cache/rosetta-do-while examples/rosetta/loops-do-while/Main.java
wat2wasm examples/rosetta/loops-do-while/count.wat -o .cache/rosetta-do-while/count.wasm
java -cp .cache/rosetta-do-while Main
node examples/programs/run-wasm.mjs .cache/rosetta-do-while/count.wasm
bun experiments/issue-57-session/do-while.mjs target/debug/universal-translator
```

The WebAssembly text round-trip preserves the short-circuit guard as an
integer comparison. The other textual profiles are open.

## Loops/Continue

The loop prints the numbers 1 through 10, separated by commas, with a line
break after 5 and 10. The branch for each line break explicitly continues
the counting loop so it skips the trailing separator. Both engines verify
generated and independently written sources for 122 textual targets, including
all 71 controlled profiles. Both also read the independent JVM and WebAssembly
binaries. The Java compiler
turns continue into a jump to the counter update. The WebAssembly source
increments at the top and branches back from inside the conditional.
The WebAssembly text checks also translate the task from JavaScript and
read the generated WAT back to the same loop and output operations. The
portable JavaScript fixture writes each ordinary number and its separator
together so the reference has the same output groups as the machine code.
Independent task fixtures also verify the GNU assembler profiles for AArch64
and x86-64, NASM, CIL, JVM assembly, and LLVM IR.
The Bash, D, Fortran, Go, Groovy, Julia, Kotlin, Nim, Pascal, PHP, R, and Swift
programs come from the pinned revision. The Fortran source wraps the fragment
in a main program. PHP has an opening tag so it can run as a native script.
The D reader preserves a fresh value copy of the range iterator on each
iteration. The Dart and Objective-C sources use counted loops.
The Perl fixture uses an explicit lexical iterator. The MATLAB and Octave
fixture writes the task's exact separators and line breaks with `fprintf`.
The Zig fixture writes the same separators and uses the current Zig writer
and an integer range. The Zig regression also covers `while` loops whose
update runs after a restart.
The Visual Basic fixture rewrites the pinned `Else` as `Continue For` and
the nested regression checks both `For` and `While` transfers.
Lua and Scala use the pinned conditional branches in both their current
and historical runtimes. The Scala fixture wraps the loop in a main method.
The Ada fixture uses a conditional branch and unpadded integer output.
The Lean fixture uses the native `continue` inside a `do` block. A second
probe verifies while-loop restarts and exits in both languages.
The GameMaker script buffers one line and calls `show_debug_message` before
restarting the loop. Both engines match bounded output loops that flush their
final line and retain any source buffer with other uses.
The Rocq task places the output with a separator in the alternate branch.
Either branch then returns to the counting action without exiting the loop.
The SQLite fixture groups ordered counters up to each multiple of five and
selects the completed line at each multiple. The reader checks the group
boundaries, ascending order, and final flush before reconstructing the loop.
Swift 1 still requires a runnable Swift 1 toolchain.
Ten edition targets also run their own checked sources. The Go reader
allows continue through an expressionless switch and break in a
nested loop. A break from the switch itself still requires its own lowering.
The controlled sources write the number before testing its remainder. The
branch writes a newline and uses each profile's evaluation sentence with a
quoted loop operation. Dedicated wording can be defined in the profile.
Both engines check the controlled programs by reading them back to the
recursive ontology and running the resulting JavaScript.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/418313) · [Sources](loops-continue/)

```sh
bun experiments/issue-57-session/loop-control-probe.mjs target/debug/universal-translator
bun experiments/issue-57-session/fortran-pascal-loop-control.mjs target/debug/universal-translator
bun experiments/issue-57-session/script-loop-transfers.mjs target/debug/universal-translator
bun experiments/issue-57-session/zig-loop-transfers.mjs target/debug/universal-translator
bun experiments/issue-57-session/vb-loop-transfers.mjs target/debug/universal-translator
bun experiments/issue-57-session/conditional-loop-restart.mjs target/debug/universal-translator
bun experiments/issue-57-session/gml-loop-transfers.mjs target/debug/universal-translator
bun experiments/issue-57-session/sqlite-periodic-lines.mjs target/debug/universal-translator
bun experiments/issue-57-session/wasm-loop-continue.mjs target/debug/universal-translator
bash scripts/check-cross-language.sh rosetta-loop-control
bash scripts/check-cross-language.sh rosetta-loop-continue
bash scripts/check-cross-language.sh controlled-loop-control
mkdir -p .cache/rosetta-loops-continue
javac --release 8 -g:none -d .cache/rosetta-loops-continue examples/rosetta/loops-continue/Main.java
wat2wasm examples/rosetta/loops-continue/list.wat -o .cache/rosetta-loops-continue/list.wasm
```

## Loops/Break

The loop draws and prints an integer from 0 through 19. If that first
draw is 10, it exits immediately. Otherwise it prints a second fresh
draw and goes back to the first step, even if the second draw was 10.
The native runners replay `[10]` and `[0, 10, 19, 0, 10]` through the
language's random operation. They fail on an extra call or an unused
draw, including calls with no visible output. The same fixtures check
the independent source, the generated program, and the JavaScript
read-back in both engines. The controlled fixtures name the second draw
before printing it. Both engines translate and read back each profile,
then replay the draws in the resulting JavaScript.
Ruby uses `rand(20)`. Lua uses `math.random(0, 19)` because the
single-argument form starts at 1. The Lua source runs on both Lua 5.1 and
Lua 5.3.
The WebAssembly source calls the bounded random host import and branches
out of the loop after the first draw equals 10. WABT assembles the binary
pinned in the contract. The probe also assembles and runs both engines'
generated WAT and checks their binary readers.
The Jasmin source calls `MachineHostIO.random_below(J)J`. The JVM replay
driver injects the draws into that host method while a native JVM runs the
assembled class. The probe checks the pinned class and the classes
assembled from both engines' generated Jasmin.
The NASM, GNU x86-64, GNU AArch64 and LLVM IR sources call the native
`ut_host_random_below` function. The native replay driver checks each requested
bound and fails if a program draws too often or stops before using its tape.
It records each draw before returning to the program so the launcher can
check consumption even when the program skips its exit handlers.
The LLVM readers also verify that a draw is consumed once and immediately,
so recovering the expression preserves when the draw occurs.
The CIL fixture calls `MachineHostIO::random_below(int64)`. A .NET startup
hook supplies the tape while the fixture's original entry point runs.
The C, C++ and Objective-C sources use a shared bounded helper. Its default
implementation uses rejection sampling. The replay build links the same
native fixture driver used by the assembly and LLVM IR sources.
PHP and PHP 5 use the same source. The native interpreter prepends the
replay driver, which counts draws even when the program exits explicitly.
Java and Java 1.4 use `Random.nextInt(bound)`. The replay driver injects
the fixture into the helper and records every draw for verification after
the JVM exits.
C#, C# 5 and Visual Basic use `System.Random.Next(bound)`. A .NET
startup hook supplies the replay instance before the program runs.
Go uses the standard `math/rand.Intn` function. The replay build
binds it to the tape and verifies exact consumption after program exit.
Perl uses `int(rand(limit))` with a preloaded binding for replay. R uses
`sample.int(limit, 1L) - 1L` with a replay binding in its startup profile.
Both launch the program with its original arguments, verify the number of
draws after exit, and report invalid draws even if the program catches them.
Kotlin uses `Random.nextInt(bound)`. The Java replay driver installs the
tape before invoking Kotlin's compiled `main` and checks each draw after exit.
Groovy uses the same Java random operation. The Groovy launcher loads the
script and the Java replay driver injects the tape before invoking its entry
point with the original arguments.
Scala 3 and Scala 2.9 use `Random.nextInt(bound)`. The replay driver injects
the tape into the Scala object before calling `main`. Each loop owns the
`Breaks` instance that handles its exit.
Julia draws from `0:(bound - 1)` with `rand`. Its replay driver substitutes
the fixture draw function when Julia loads the program's random binding.
Dart binds the standard library's `Random.nextInt` method. The replay launcher
substitutes the fixture function and calls the program with its original arguments.
Modern Swift uses `Int.random(in: 0..<limit)`. The replay build selects a
fixture implementation at compile time. Swift 1 uses Darwin's
`arc4random_uniform` and an edition-specific replay driver. Both drivers
record each draw to detect an unexpected bound, exhaustion and unused draws.
Nim uses `rand(state, limit - 1)` with a local random generator. D uses
`uniform(0L, limit)`. Their replay builds link the same fixture driver as C.
Bash combines three `RANDOM` expansions and rejects values outside the largest
multiple of the bound. The replay driver records draws outside the shell so
command substitutions share the same tape.
Rust seeds SplitMix64 once and uses rejection sampling to draw within the
requested bound. The replay build selects the fixture implementation with
`rustc --cfg ut_replay_random` and links the compiled replay driver.
Fortran uses `random_number` and rejection sampling. Compile with
`gfortran -cpp -std=f2018`. The replay build selects the fixture
implementation with `-DUT_REPLAY_RANDOM` and links the compiled driver.
Free Pascal seeds its native generator with `System.Randomize` and uses
power-of-two draws with rejection sampling. The replay build selects the
fixture implementation with `-dUT_REPLAY_RANDOM` and links the C driver.
Ada uses `Ada.Numerics.Discrete_Random` and initializes its generator on the
first draw. Build the ordinary program with
`gnatmake -gnat2022 -gnateDUT_REPLAY_RANDOM=False main.adb`. The replay build
sets the symbol to `True` and links the C driver.
Zig uses `std.Random.IoSource` and `intRangeLessThan` to draw from the
requested interval. Use `zig run draw_until_ten.zig` for the ordinary program.
The replay build imports the original source from a root module that supplies
the C driver binding.
The MATLAB-dialect program runs in GNU Octave and converts `randi`'s
one-based result to a zero-based draw. For replay, the launcher adds a driver
package to Octave's function search path and verifies the recorded calls.
Lean uses `IO.getRandomBytes` and rejection sampling. Use
`lean --run draw_until_ten.lean` for the ordinary program. The replay launcher
passes the tape and verifies the calls recorded by the same source.
The GameMaker program uses `irandom(limit - 1)` with the pinned OpenGML
headless runner. In replay mode it reads ten decimal characters per draw
and records each call for the launcher.
The Rocq program extracts its actions to OCaml and uses
`Random.State.int64` for the requested interval. The native launcher stages
the Rocq action prelude and checks the draw tape after running the extracted
program. The focused probe requires Rocq 9 and `ocamlfind`.
SQLite emits an ordered recursive query. Its phase column distinguishes the
draw that can stop the loop from the draw that only prints another value.
The [SQLite extension](../../common-library/sqlite_random.c) registers the
bounded draw as a non-deterministic function. Build and load it with the
commands below. The verifier can link the same native replay driver used by C.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/419994) ·
[Sources](loops-break/) · [Contract](2206.json)

```sh
mkdir -p .cache/rosetta-loops-break
gcc -std=c11 -shared -fPIC common-library/sqlite_random.c -o .cache/rosetta-loops-break/ut_random.so
sqlite3 -batch -bail -noheader -cmd '.load .cache/rosetta-loops-break/ut_random.so sqlite3_ut_random_init' :memory: < examples/rosetta/loops-break/draw_until_ten.sql
bun experiments/issue-57-session/loops-break-random.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-wasm.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-jvm.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-native-machine.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-cil.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-c-family.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-php.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-java.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-dotnet.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-go.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-perl-r.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-kotlin.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-groovy.mjs target/debug/universal-translator
bun experiments/issue-57-session/scala-loop-exits.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-scala.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-julia.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-dart.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-swift.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-nim-d.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-bash.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-rust.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-fortran.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-pascal.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-ada.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-zig.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-matlab.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-lean.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-gml.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-rocq.mjs target/debug/universal-translator
bun experiments/issue-57-session/loops-break-sql.mjs target/debug/universal-translator
LUA=lua5.3 bun scripts/check-rosetta.mjs probe-text 2206 javascript,javascript@es5,lua,lua@5.1,python,python@2,python@3.5,python@3.12,python@3.13,ruby,typescript target/debug/universal-translator
bash scripts/check-cross-language.sh rosetta-loop-break
bash scripts/check-cross-language.sh controlled-loop-control
```

## Loops/For

Each of the five lines has one more asterisk than the previous line. The outer
loop selects the width and the inner loop prints one asterisk per iteration.
The Bash source exercises prefix increments and decrements. The Java and WAT
sources produce the binaries stored in the contract.
The Zig source uses nested integer ranges, including a discarded inner
capture. The assembly sources use the translator host's text data convention.

```sh
mkdir -p .cache/rosetta-loops-for
javac --release 8 -g:none -d .cache/rosetta-loops-for examples/rosetta/loops-for/Main.java
wat2wasm examples/rosetta/loops-for/loops-for.wat -o .cache/rosetta-loops-for/loops-for.wasm
java -cp .cache/rosetta-loops-for Main
node examples/programs/run-wasm.mjs .cache/rosetta-loops-for/loops-for.wasm
LUA=lua5.3 node scripts/check-rosetta.mjs probe 1170 javascript,bash,c,cpp,go,java,lua,perl,php,python,r,ruby,rust,typescript,wat
```

Both translators have verified 122 textual targets and two binary inputs.
Swift 1 still needs native execution. GameMaker builds each line
in its inner loop and writes it once at the end. SQLite enumerates widths
and constructs one ordered terminal row per width. The focused native and
controlled probes below also run in cross-language CI.

```sh
bun scripts/check-rosetta.mjs probe 1170 arm64,cil,dart,gas,gml,jvm,kotlin,lean,llvm,nasm,rocq,sql,zig target/debug/universal-translator
bun experiments/issue-57-session/sqlite-for-output.mjs target/debug/universal-translator
node experiments/issue-57-session/build-controlled-loops-for.mjs --check
profiles=$(bun --eval 'import { naturalLanguageIds } from "./js/src/natural/catalog.js"; console.log(naturalLanguageIds().join(","));')
bun scripts/check-rosetta.mjs probe 1170 "$profiles" target/debug/universal-translator
```

## Loops/Downward for

The program prints the integers from 10 down to 0, including both endpoints.
The independent Ada and Free Pascal sources use `reverse` and `downto`,
respectively. Nim uses `system.countdown`, Rust reverses an inclusive range,
and Visual Basic uses `Step -1`. The readers preserve the literal lower
bound and handle empty descending ranges. The Java class and WebAssembly
module come from the standalone Java and WAT sources.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420055) ·
[Binary source programs](loops-downward/)

Both translators verify 51 formal targets, 71 controlled profiles and two
binary formats. Swift 1 still requires a native toolchain. The focused
commands check the binary fixture and run the formal and controlled
probes using the same native runtimes as cross-language CI.

```sh
node experiments/issue-57-session/build-loops-downward.mjs --check
node experiments/issue-57-session/build-controlled-arithmetic.mjs --check
bash scripts/check-cross-language.sh rosetta-countdown
bash scripts/check-cross-language.sh controlled-loops
```

To regenerate the fixture, run the two builders in the same order without
`--check`. The first builder uses Java's `javac --release 8` and WABT's
`wat2wasm`. Set `JAVAC` or `WAT2WASM` to select an installed executable.

## Sum of first n cubes

The program prints the fifty prefix sums for terms 0 through 49. The
reference adds each cube to its running sum. The independent programs
accumulate a triangular number and square it. The fixture computes its
expected output directly from the triangular-number formula.
[Pinned draft task](https://rosettacode.org/wiki/Special:PermanentLink/420674) ·
[Standalone programs](sum-first-cubes/)

The cross-language group checks the generated and independent translations,
native execution and recursive read-back, including both binary formats.

```sh
bash scripts/check-cross-language.sh rosetta-cubes
node experiments/issue-57-session/build-controlled-arithmetic.mjs --check
```

To regenerate the fixture, run `build-sum-first-cubes.mjs` and then
`build-controlled-arithmetic.mjs` from `experiments/issue-57-session/`
without `--check`. The first builder uses `javac` and `wat2wasm`.

## Hello world/Newline omission

The contract expects exactly `Goodbye, World!` with no trailing newline.
It checks generated output and independent implementations, including a Java
class file and WebAssembly module. The Ada program writes to the explicit
`GNAT.IO.Standard_Output` stream. The SQLite shell sets an empty row separator,
and the headless GameMaker program writes to the inherited stdout pipe.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/415862) ·
[Standalone programs](hello-no-newline/)

```sh
bash scripts/check-cross-language.sh rosetta-newline-omission
node experiments/issue-57-session/build-hello-no-newline.mjs --check
```

Run the builder without `--check` to regenerate the contract with `javac`
and `wat2wasm`.

## Hello world/Standard error

The contract expects empty stdout and `Goodbye, World!` followed by one LF
on stderr. The task leaves the line ending open. The fixture uses LF so the
observer compares both streams byte for byte. The independent sources exercise
line and fragment writes through the target runtimes. All 71 controlled profiles
use their existing evaluation phrase with the quoted `__stderr_line__`
operation. The mixed-stream experiment also checks a fragment containing
Unicode and literal Rust format braces. Its native probes cover stream
arguments in C, Go, Julia, Lua, Objective-C, PHP, Python and Ruby and stream
insertion in C++. The WebAssembly input calls the host's `print_error_text`
import. The JVM text and class fixtures use `System.err`. The binary builder
assembles the independent WAT source and compiles the independent Java source
in the contract. Ada uses `GNAT.IO.Standard_Error`, Bash redirects `printf` to
descriptor 2, and MATLAB passes file identifier 2 to `fprintf`. Fortran uses
the intrinsic `error_unit`, and Pascal uses the qualified `System.StdErr`.
CIL calls `Console.Error`, Lean uses `IO.eprintln`, and Zig uses
`std.debug.print`. Perl packs UTF-8 bytes for `STDERR`, R passes its
stderr connection to `cat`, and Swift writes through Foundation's error
file handle. OpenGML uses guarded writes to `/dev/stderr`, and SQLite uses
`.output stderr` for scalar output. Rocq extracts the host module's stderr
actions to the OCaml stderr stream. LLVM IR, NASM, GNU x86-64 assembly and
AArch64 pass a static byte range to the native host, preserving embedded NUL
bytes. The dialect experiment checks an unterminated stdout fragment and both
stderr forms with Unicode, quoting, a percent sign and a literal backslash.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/413243) ·
[Contract](1623.json)

```sh
bun scripts/check-rosetta.mjs probe-text 1623 javascript,python,rust target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 1623 wat,jvm target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 1623 cil,lean,zig target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 1623 perl,r,swift target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 1623 gml,sql target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 1623 arm64,gas,llvm,nasm,rocq target/debug/universal-translator
bun experiments/issue-57-session/build-standard-error-machine.mjs --check
bun experiments/issue-57-session/standard-error.mjs target/debug/universal-translator javascript,python,rust
bun experiments/issue-57-session/standard-error-dialects.mjs target/debug/universal-translator ada,bash,matlab,gml,sql
bun experiments/issue-57-session/standard-error.mjs target/debug/universal-translator fortran,pascal,rocq
bun experiments/issue-57-session/standard-error.mjs target/debug/universal-translator arm64,gas,llvm,nasm --nul
```

## Loops/For with a specified step

The contract runs one loop with stride 3 across zero and another with stride 5
that reaches its inclusive upper bound. The independent Python source uses
exclusive bounds. Both Lua editions use native numeric loops with inclusive
limits. The Java and WAT sources each call a reusable progression procedure
for both inputs. The 71 controlled profiles use their own loop instructions
with either a localized step phrase or the quoted `range` operation.
Both translators verify 51 formal targets, all 71 controlled profiles and
both binaries. Fortran uses explicit DO strides. Julia uses native
`first:step:last` ranges, as does MATLAB/Octave for signed 32-bit integer
controls. Kotlin applies `step` to closed ranges, and both
Scala editions apply `by` to native ranges. Swift uses the standard library's
`Swift.stride` sequence, Ruby uses the `step` iteration method, Rust uses the
`step_by` iterator adapter, and R uses `base::seq.int` for signed integer steps. Assembly, LLVM IR,
CIL and Jasmin independently implement the progressions with integer
comparisons and cursor updates. Both translators check native behavior and
recursive read-back for those sources. Ada, GameMaker, Lean, Nim, Pascal,
Perl, Rocq, Visual Basic and Zig use explicit loops with a scalar cursor.
SQLite uses two separately ordered recursive queries. Swift 1 still needs
verification with its native runtime.
The native Python regression also checks evaluation order, empty ranges, a
zero-step error and reassignment of a loop variable. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420056)

Both translators also lower Python's explicit signed literal ranges directly
to all seven machine dialects. The machine cursor is separate from the loop
variable, so assignment in the body leaves the iteration sequence intact.
The focused regression covers nesting, empty ranges, reassignment, explicit
unit strides and short ranges at both safe-integer boundaries.
It also assembles the WebAssembly output from each writer and checks recursive
read-back and native output through both binary readers.

```sh
mkdir -p .cache/rosetta-loops-for-step
javac --release 8 -g:none -d .cache/rosetta-loops-for-step examples/rosetta/loops-for-step/Main.java
wat2wasm examples/rosetta/loops-for-step/progression.wat -o .cache/rosetta-loops-for-step/progression.wasm
java -cp .cache/rosetta-loops-for-step Main
node examples/programs/run-wasm.mjs .cache/rosetta-loops-for-step/progression.wasm
formal=ada,arm64,bash,c,cil,cpp,csharp,csharp@5,d,dart,fortran,gas,gml,go,groovy,java,java@1.4,javascript,javascript@es5,julia,jvm,kotlin,lean,llvm,lua,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php,php@5,python,python@2,python@3.12,python@3.13,python@3.5,r,rocq,ruby,rust,scala,scala@2.9,sql,swift,typescript,vb,wat,zig
bun scripts/check-rosetta.mjs probe 2331 "$formal" target/debug/universal-translator
bun experiments/issue-57-session/machine-stepped-range-binaries.mjs target/debug/universal-translator
bun experiments/issue-57-session/fortran-stepped-do.mjs target/debug/universal-translator
bun experiments/issue-57-session/julia-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/kotlin-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/scala-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/swift-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/ruby-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/rust-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/matlab-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/r-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/machine-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/lua-stepped-range.mjs target/debug/universal-translator
profiles=$(bun --eval 'import { naturalLanguageIds } from "./js/src/natural/catalog.js"; console.log(naturalLanguageIds().join(","));')
bun experiments/issue-57-session/build-controlled-arithmetic.mjs --check
bun scripts/check-rosetta.mjs probe 2331 "$profiles" target/debug/universal-translator
PYTHON=python3 bun experiments/issue-57-session/python-stepped-range.mjs --natural
```

## Loops/Foreach

Revision 420035 asks for traversal in collection order and use of a foreach
construct where the language has one. The contract checks `7`, `-4`, `7`, and
`0` in that order. The JVM fixture uses Java's enhanced `for` loop. The WAT
fixture traverses four signed words in linear memory and widens each to the
`i64` print import. [Java source](loops-foreach/Main.java) · [WAT source](loops-foreach/loops-foreach.wat)

```sh
mkdir -p .cache/rosetta-loops-foreach
javac --release 8 -g:none -d .cache/rosetta-loops-foreach examples/rosetta/loops-foreach/Main.java
wat2wasm examples/rosetta/loops-foreach/loops-foreach.wat -o .cache/rosetta-loops-foreach/loops-foreach.wasm
java -cp .cache/rosetta-loops-foreach Main
node examples/programs/run-wasm.mjs .cache/rosetta-loops-foreach/loops-foreach.wasm
LUA=lua5.3 UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 1173 javascript,c,cpp,go,java,lua,lua@5.1,perl,php,python,r,ruby,rust,typescript target/debug/universal-translator
```

## Independent LLVM fixtures

_Hello world/Text_ declares `puts` and passes it a private string constant. _Empty program_ defines `main` without external declarations. The UTF-8 regression uses an explicit entry label and a string with bytes after the first NUL. The reader lifts the bytes before NUL to text and preserves the newline added by `puts`.

```sh
lli examples/rosetta/hello-world/hello.ll
lli experiments/issue-57-session/llvm-puts-unicode.ll
UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 19 llvm target/debug/universal-translator
UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 96 llvm target/debug/universal-translator
```

## Independent GNU assembly fixtures

_Hello world/Text_ passes a read-only string to `puts` using the System V x86-64 ABI. _Empty program_ returns zero from a function without any data declarations. The UTF-8 regression uses `.asciz` with an embedded NUL.

```sh
mkdir -p .cache/rosetta-gas
gcc -o .cache/rosetta-gas/hello examples/rosetta/hello-world/hello.s
.cache/rosetta-gas/hello
gcc -o .cache/rosetta-gas/unicode experiments/issue-57-session/gas-puts-unicode.s
.cache/rosetta-gas/unicode | od -An -tx1
UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 19 gas target/debug/universal-translator
UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 96 gas target/debug/universal-translator
```

## Independent NASM fixtures

The greeting and empty program each define a System V entry point. The greeting passes a read-only `db` string to libc `puts` through the procedure linkage table. The focused experiment verifies UTF-8, mixed quoted and numeric byte fields, and NUL termination. [Greeting source](hello-world/hello.asm) · [Empty source](empty/empty.asm)

```sh
node experiments/issue-57-session/nasm-puts.mjs
node scripts/check-rosetta.mjs probe 19 nasm
node scripts/check-rosetta.mjs probe 96 nasm
```

Pass the built Rust translator as the last argument to verify both engines.

## Independent AArch64 assembly fixtures

The greeting uses the AArch64 frame record to preserve the link register across
calls to libc `puts`. It loads a read-only string with matching `adrp` and
`:lo12:` relocations. The empty program returns zero as a leaf function. The
separate experiment exercises two strings, including UTF-8 bytes followed by a
NUL and a suffix that `puts` must omit. [Greeting source](hello-world/hello.arm64) · [Empty source](empty/empty.arm64)

```sh
node experiments/issue-57-session/arm64-puts.mjs
node scripts/check-rosetta.mjs probe 19 arm64
node scripts/check-rosetta.mjs probe 96 arm64
```

On other architectures the runner uses `aarch64-linux-gnu-gcc` and
`qemu-aarch64`. Set `ARM64_CC` and `ARM64_RUN` for alternative tools. Pass
the built Rust translator as the last argument to verify both engines.

## Independent Jasmin fixtures

Jasmin assembles the greeting and empty classes under the `examples` package.
The greeting uses the JVM's `PrintStream.println(String)` method. The native
runner launches each declared class by name. The Unicode experiment uses
`ldc_w` for a string containing an uppercase hexadecimal escape and a surrogate
pair. [Greeting source](hello-world/Greeting.j) · [Empty source](empty/Empty.j)

```sh
node experiments/issue-57-session/jasmin-println.mjs
node scripts/check-rosetta.mjs probe 19 jvm
node scripts/check-rosetta.mjs probe 96 jvm
```

Install the `jasmin` command or set `JASMIN_CLASSPATH` for `jasmin.Main`. Pass the
built Rust translator as the last argument to verify both engines.

## Independent WebAssembly text fixtures

The _Hello world/Text_ module exports an anonymous entry point and calls the text and newline imports by their local names. Its second data segment overwrites a byte in the first. _Empty program_ exports an empty function and declares no memory. The UTF-8 regression reads one range across two segments and includes an embedded NUL.

```sh
node examples/programs/run-wasm.mjs examples/rosetta/hello-world/hello.wat
node examples/programs/run-wasm.mjs experiments/issue-57-session/wat-static-memory.wat | od -An -tx1
UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 19 wat target/debug/universal-translator
UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 96 wat target/debug/universal-translator
```

## Independent CIL, Lean and Lua fixtures

The CIL greeting calls `System.Console.WriteLine(string)` directly. The Lean
entry points use single `IO Unit` actions for output and for the empty
program. The default Lua edition has its own greeting and empty script.
[CIL greeting](hello-world/Greeting.il) · [CIL empty program](empty/Empty.il)

```sh
LUA=lua5.4 bun scripts/check-rosetta.mjs probe 19 cil,lean,lua
LUA=lua5.4 bun scripts/check-rosetta.mjs probe 96 cil,lean,lua
```

Set `ILASM` and `LEAN` if their executables are outside `PATH`. Append the
path to a built Rust translator to include both engines.

## Independent Rocq fixtures

Rocq evaluates a literal string for each task. The greeting includes its line ending in the literal. The empty program evaluates an empty string. A second fixture checks doubled quotes, backslashes, UTF-8, multiple evaluations and a result without a final newline.

```sh
node experiments/issue-57-session/rocq-literal-output.mjs
node scripts/check-rosetta.mjs probe 19 rocq
node scripts/check-rosetta.mjs probe 96 rocq
```

Append the path to the built Rust translator to include both engines.

## Independent Objective-C fixtures

The independent Objective-C greeting imports the inherited C standard I/O header with `#import` and calls `puts`. The empty program returns zero from `main`. With GCC's Objective-C front end installed, run `node scripts/check-rosetta.mjs probe 19 objc` and `node scripts/check-rosetta.mjs probe 96 objc`. Set `OBJC_CC=clang` to use Clang.

The greeting and empty-program contracts also include independent Ada, D, Groovy, Nim, Pascal, Scala 3 and Zig sources. The Pascal greeting uses lower-case `writeln`. The Scala source uses `extends App` and the Zig greeting sends a named message through the standard output writer.

```sh
node scripts/check-rosetta.mjs probe 19 ada,d,groovy,nim,pascal,scala,zig
node scripts/check-rosetta.mjs probe 96 ada,d,groovy,nim,pascal,scala,zig
```

The Dart greeting prints a named constant. The Julia and MATLAB/Octave greetings print a string from a top-level statement. The MATLAB/Octave fixtures run under GNU Octave. Set `OCTAVE` if its executable is outside `PATH`.

```sh
node scripts/check-rosetta.mjs probe 19 dart,julia,matlab
node scripts/check-rosetta.mjs probe 96 dart,julia,matlab
```

The SQL greeting selects a literal. Its SQLite runner writes the single column as a line in headerless list mode. The supplementary probe checks quotation, Unicode, tabs, embedded line breaks and an empty string.

```sh
node scripts/check-rosetta.mjs probe 19 sql
node experiments/issue-57-session/sqlite-literal-output.mjs
```

The GameMaker greeting calls `show_debug_message` in a standalone script. Install the pinned Linux OpenGML command-line runner with SCons, a C++ compiler, pkg-config and libffi development files. The regression checks exact UTF-8 output and unsuccessful exit on an interpreter error with piped input.

```sh
bash scripts/install-opengml.sh .cache/rosetta-opengml
export PATH="$PWD/.cache/rosetta-opengml:$PATH"
node scripts/check-rosetta.mjs probe 19 gml
node scripts/check-rosetta.mjs probe 96 gml
node experiments/issue-57-session/opengml-headless.mjs
```

## 100 doors binary fixtures

Build the two inputs in `564.json` using Clang and its WebAssembly linker, and a JDK with Java 8 bytecode support. The C program uses the repository's WebAssembly print host. Both programs independently toggle doors and print the open ones. [WebAssembly source](100-doors/doors.c) · [JVM source](100-doors/Main.java)

```sh
mkdir -p .cache/rosetta-100-doors
clang --target=wasm32 -Os -nostdlib -Wl,--no-entry -Wl,--strip-all \
  examples/rosetta/100-doors/doors.c -o .cache/rosetta-100-doors/doors.wasm
javac --release 8 -g:none -d .cache/rosetta-100-doors examples/rosetta/100-doors/Main.java
node experiments/issue-57-100-doors.mjs --native-binaries
node experiments/issue-57-session/100-doors-array-initializers.mjs
node scripts/check-rosetta.mjs probe 564 python
```

The experiment runs the pinned binary bytes in Node's WebAssembly runtime and in Java. The probe also lowers both binaries to the recursive ontology and checks that the generated programs print the same ten door numbers. The independent Python input uses a stepped range. Run `node experiments/issue-57-session/ecmascript-stepped-range.mjs` to check its generated JavaScript and TypeScript output and recursive read-back.

Run `node experiments/issue-16-wasm-binary.mjs` to assemble and verify the separate [integer widths fixture](../programs/binary/wasm-integer-widths.wat) in WebAssembly, JavaScript and Python. It exercises typed locals and both widths of the integer print host import. Set `WASM_RUST_TRANSLATOR` to the built Rust translator to include both engines.

The same experiment verifies [structured WebAssembly control](../programs/binary/wasm-structured-control.wat). The fixture uses nested empty-signature loops, conditional block exits and a single-pass loop. Both generated programs preserve the recursive conditions, loop bodies and printed values.

An independent Java program exercises the JVM reader's straight-line primitive arrays, including zero initialization, aliasing, writes, reads and length. Rebuild its class with `javac --release 8 -g:none -d examples/programs/binary examples/programs/binary/PrimitiveArrays.java` and run `node experiments/issue-57-session/jvm-primitive-arrays.mjs`. Pass the built Rust translator as an argument to run both engines. [Java fixture](../programs/binary/PrimitiveArrays.java)

The [independent Rust program](100-doors/doors.rs) uses a fixed array initialized with `[0; 101]`. The [independent C program](100-doors/native.c) uses `int opened[101] = {0}` and relies on zero initialization of the remaining elements. The focused experiment checks both translation directions and native output against the ten squares in the contract. Pass the built Rust translator as an argument to run these checks with both engines.

The [independent Fortran program](100-doors/doors.f90) toggles each door once per divisor. It uses a single-line logical `IF` to guard the toggle and another to guard printing. This probe uses GNU Fortran to check native output in both translation directions and verifies recursive ontology read-back. Append the path to the built Rust translator to include both engines.

```sh
node experiments/issue-57-session/100-doors-fortran.mjs
```

The independent C++, Go, Java, Kotlin, PHP, Ruby, Swift and TypeScript programs calculate the ten squares directly. A door is toggled once per divisor, so it remains open exactly when one divisor is paired with itself. This experiment runs the independent sources, checks their recursive ontology through JavaScript, and runs target programs generated from the reference simulation. Append the path to the built Rust translator to include both engines.

```sh
node experiments/issue-57-session/100-doors-squares.mjs
```

The contract also verifies 26 more textual targets with both translators. The additional programs cover Ada, Bash, C#, D, Dart, Groovy, Julia, Lua, MATLAB, Nim, Objective-C, Pascal, Perl, R, Scala, Visual Basic and Zig, including applicable legacy editions and separate checks for Java 1.4, PHP 5 and all four pinned Python editions. The `rosetta-loops` CI job runs the same native and recursive checks with the pinned toolchains and both binary fixtures. ECMAScript 5 also runs on the pinned Node.js 0.10 runtime. Both translators raise the full literal fill loop generated by the ECMAScript 5 writer back to a filled array.

AArch64 assembly, CIL, GameMaker, GNU assembly, Jasmin, Lean, LLVM IR, NASM, Rocq, SQLite and WebAssembly text each have an independent program and pass the same contract. SQLite executes the generated simulation using a recursive query that updates a JSON array and scans it in index order. This brings coverage to 122 of 123 textual targets plus the binary fixtures. Swift 1 still needs native execution.

The 71 controlled-language fixtures track one door's state at a time. They
toggle that state once for each pass number that divides the door number and
print the door number if it is open after all applicable passes.

```sh
profiles=$(bun --eval 'import { naturalLanguageIds } from "./js/src/natural/catalog.js"; console.log(naturalLanguageIds().join(","));')
bun scripts/check-rosetta.mjs probe 564 "$profiles" target/debug/universal-translator
```

## Greatest common divisor

The contract checks nine pairs, covering reversed operands, mixed and negative signs, zero in either position, consecutive Fibonacci numbers, and a larger common factor. The JavaScript reference uses repeated subtraction. Fifty independent native programs and 71 controlled profiles implement Euclidean division. The experiment checks native output, generated translations and recursive ontology read-back. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420262)

```sh
bun experiments/issue-57-session/greatest-common-divisor.mjs target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 790 java,java@1.4,wat target/debug/universal-translator
bun experiments/issue-57-session/probe-gcd-native-candidates.mjs cpp,fortran,r target/debug/universal-translator
bun experiments/issue-57-session/probe-gcd-native-candidates.mjs ada,bash,scala@2.9 target/debug/universal-translator
bun experiments/issue-57-session/probe-gcd-native-candidates.mjs pascal,lean,jvm,matlab target/debug/universal-translator
bun experiments/issue-57-session/probe-gcd-native-candidates.mjs llvm,zig target/debug/universal-translator
bun experiments/issue-57-session/probe-gcd-native-candidates.mjs cil target/debug/universal-translator
bun experiments/issue-57-session/probe-gcd-native-candidates.mjs nasm,gas,arm64 target/debug/universal-translator
OGM=/path/to/ogm bun experiments/issue-57-session/probe-gcd-native-candidates.mjs gml,rocq target/debug/universal-translator
bun experiments/issue-57-session/sqlite-recursive-query.mjs target/debug/universal-translator
```

The independent SQLite query carries the two operands through simultaneous updates, emits the ordered terminal rows and applies `abs` to the final divisor. The verification also runs the recursive SQL generated from the JavaScript subtraction algorithm. [SQLite source](greatest-common-divisor/gcd.sql)

Use the [runtime installer](../../experiments/issue-57-session/install-legacy-runtimes.sh) for Java 1.4. Rebuild the JVM class and WebAssembly binary using the independently written inputs, then run either command to check both binaries as well as the selected sources. [Java source](greatest-common-divisor/Main.java) · [WebAssembly text](greatest-common-divisor/gcd.wat)

```sh
javac --release 8 -g:none -d examples/rosetta/greatest-common-divisor examples/rosetta/greatest-common-divisor/Main.java
wat2wasm examples/rosetta/greatest-common-divisor/gcd.wat -o examples/rosetta/greatest-common-divisor/gcd.wasm
```

All 71 controlled profiles have an independent Euclidean division loop. The fixture builder uses the checked-in grammar phrases and lexicon identifiers. Each engine reads the independent prose and its own generated translation through the recursive ontology, then lowers both to JavaScript for execution against the same nine expected results.

```sh
bun experiments/issue-57-session/build-controlled-greatest-common-divisor.mjs --check
bun experiments/issue-57-session/greatest-common-divisor.mjs target/debug/universal-translator controlled
```

## Fibonacci sequence

The contract verifies terms 0, 1, 2, 7, 12, 20 and 40 in 122 of 123 textual targets and both binary formats. The JavaScript reference advances a pair in ascending index order. Python uses recursion, and the standalone Java and WebAssembly programs count down. Java uses signed 32-bit integers, which hold every result in the fixture. Another 25 native sources advance two terms at a time and select the result by the remaining parity. Six machine dialects also advance two terms at a time and select the result arithmetically. The controlled sources carry the successive pair through an independent countdown. The independent SQLite query carries paired terms in recursive rows. Swift 1 still needs native execution. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420295) · [Sources and binaries](fibonacci/)

```sh
mkdir -p .cache/rosetta-fibonacci
javac --release 8 -g:none -d .cache/rosetta-fibonacci examples/rosetta/fibonacci/Main.java
wat2wasm examples/rosetta/fibonacci/fibonacci.wat -o .cache/rosetta-fibonacci/fibonacci.wasm
cmp .cache/rosetta-fibonacci/Main.class examples/rosetta/fibonacci/Main.class
cmp .cache/rosetta-fibonacci/fibonacci.wasm examples/rosetta/fibonacci/fibonacci.wasm
python3 experiments/issue-57-session/fibonacci-candidates.py --check
bun experiments/issue-57-session/fibonacci.mjs target/debug/universal-translator
bash scripts/check-cross-language.sh controlled-arithmetic
```

Set `ROSETTA_VERBOSE=1` to print the name and outcome of each verification stage. Use the [pinned runtime installer](../../experiments/issue-57-session/install-legacy-runtimes.sh) for the standalone edition checks.

## Sum digits of an integer

The contract verifies the four examples in bases 10 and 16, plus zero in base 7, a 31-bit value in base 2 and a three-digit value in base 36. Both engines exercise the JavaScript reference and six independent textual sources. The Java class and WebAssembly module are independently built. Ruby explicitly uses floor division, and TypeScript subtracts the current digit before dividing. The WebAssembly loop tests its exit with a conditional branch to the surrounding block and repeats with an unconditional backedge. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420382) · [Sources and binaries](sum-digits/)

```sh
mkdir -p .cache/rosetta-sum-digits
javac --release 8 -g:none -d .cache/rosetta-sum-digits examples/rosetta/sum-digits/Main.java
wat2wasm examples/rosetta/sum-digits/sum.wat -o .cache/rosetta-sum-digits/sum.wasm
cmp .cache/rosetta-sum-digits/Main.class examples/rosetta/sum-digits/Main.class
cmp .cache/rosetta-sum-digits/sum.wasm examples/rosetta/sum-digits/sum.wasm
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs probe 8845 javascript,c,java,python,ruby,typescript,wat target/debug/universal-translator
bun experiments/issue-57-session/wasm-pretested-loop.mjs target/debug/universal-translator
```

## Integer comparison

The reference reads two signed decimal integers in the JavaScript safe range on separate lines. The eight cases include CRLF, a final line without a newline, explicit signs, leading zeroes, values whose numeric and lexical orders differ, adjacent safe integers and crossings of both 32-bit limits. The digit accumulator and the bindings receiving it need 64-bit integers in C++, C#, Java and Kotlin. The WebAssembly program gets each digit by counting the smaller characters in the ASCII digit table. The independent JVM program strips signs and leading zeroes, then compares digit counts and digits. Other independent sources use positional weights from right to left or scan forward in a loop. The [fixture builder](../../experiments/issue-57-session/build-input-programs.mjs) uses a syntax table and Unicode primitives independently of the translator. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/418199) · [Sources](integer-comparison/)

```sh
mkdir -p .cache/rosetta-integer-comparison
wat2wasm examples/rosetta/integer-comparison/compare.wat -o .cache/rosetta-integer-comparison/compare.wasm
cmp .cache/rosetta-integer-comparison/compare.wasm examples/rosetta/integer-comparison/compare.wasm
javac --release 11 -g:none -d .cache/rosetta-integer-comparison common-library/MachineHostIO.java examples/rosetta/integer-comparison/IntegerComparison.java
bun experiments/issue-57-session/build-input-programs.mjs --check
bun experiments/issue-57-session/standard-input.mjs - fortran,pascal
bash scripts/check-cross-language.sh rosetta-integer-comparison
bun experiments/issue-57-session/integer-comparison-wasm.mjs target/debug/universal-translator
bun experiments/issue-57-session/integer-comparison-jvm.mjs target/debug/universal-translator
```

## Palindrome detection

The program reads one line and prints `yes` or `no` for an exact comparison of Unicode scalars. Eight cases exercise empty and one-character input, odd and even lengths, supplementary characters, embedded NUL, case sensitivity, and an unnormalized combining sequence. The independent Python source scans from both ends and the Ruby source scans every position and returns its final expression. The WebAssembly and Jasmin sources count unequal pairs. The independent JVM class carries two signed indices and records whether any pair differs. The additional sources scan inward from both ends and count mismatches. Fortran and Pascal compare UTF-8 bytes in scalar order and retain embedded NUL and trailing spaces. The native probe checks the supplied formal inputs in both engines, including the two binary formats. Some textual profiles and the optional inexact comparison remain open. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420273) · [Sources](palindrome/)

```sh
mkdir -p .cache/rosetta-palindrome
wat2wasm examples/rosetta/palindrome/compare.wat -o .cache/rosetta-palindrome/compare.wasm
cmp .cache/rosetta-palindrome/compare.wasm examples/rosetta/palindrome/compare.wasm
javac --release 11 -g:none -d .cache/rosetta-palindrome common-library/MachineHostIO.java examples/rosetta/palindrome/Palindrome.java
bash scripts/check-cross-language.sh rosetta-palindrome
```

## FizzBuzz

The [pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420294) prints the numbers 1 through 100 with substitutions for multiples of 3, 5 and 15. The expected output in `563.json` follows a fixed 15-number cycle. The Java class contains nested conditions that share a forward join. The WebAssembly program uses nested conditions in a loop that checks its continuation after each iteration. [Java source](fizzbuzz/Main.java) · [WAT source](fizzbuzz/fizzbuzz.wat) · [Python source](fizzbuzz/fizzbuzz.py)

```sh
mkdir -p .cache/rosetta-fizzbuzz
javac --release 8 -g:none -d .cache/rosetta-fizzbuzz examples/rosetta/fizzbuzz/Main.java
wat2wasm examples/rosetta/fizzbuzz/fizzbuzz.wat -o .cache/rosetta-fizzbuzz/fizzbuzz.wasm
cmp .cache/rosetta-fizzbuzz/Main.class examples/rosetta/fizzbuzz/Main.class
cmp .cache/rosetta-fizzbuzz/fizzbuzz.wasm examples/rosetta/fizzbuzz/fizzbuzz.wasm
node scripts/check-rosetta.mjs probe 563 javascript,java,perl,python,ruby,wat
```

Append the built Rust translator to include both engines. The [binary control regression](../programs/binary/wasm-i64-conditions.wat) verifies signed and unsigned 64-bit comparisons on exactly representable operands, an `if` without `else`, and 32-bit signed remainder with negative operands and the minimum 32-bit dividend. Run `node experiments/issue-16-wasm-binary.mjs` to compare native execution and recursive read-back.

The expanded probe covers 23 targets, including explicit JavaScript, Lua, PHP and Python editions. It uses the same archived interpreter setup as the greeting probe. Each forward and return translation has its own recursive ontology comparison. That preserves the C and C++ integer remainder model when the return translation adds JavaScript's signed-zero conversion.

The 71 controlled versions compute the remainders for 3 and 5 separately
and check both before selecting a substitution.

```sh
bun scripts/check-rosetta.mjs probe 563 "$profiles" target/debug/universal-translator
```

The independent Go program uses an expressionless switch. The native regression checks the order of observable case tests and the fallback when the default appears before a case. Append the built Rust translator to include both engines. [Go source](fizzbuzz/fizzbuzz.go)

```sh
node experiments/issue-57-session/go-switch.mjs
LUA=lua5.3 node scripts/check-rosetta.mjs probe 563 \
  javascript,javascript@es5,typescript,bash,c,cpp,fortran,go,java,lua,lua@5.1,perl,php,php@5,python,python@2,python@3.5,python@3.12,python@3.13,r,ruby,rust,wat
```

The contract verifies 122 of 123 textual targets and both binary formats in
JavaScript and Rust. Swift 1 still needs native execution. The independent
SQLite implementation checks the multiples of five first.
Both translators lower the canonical counting loop to ordered
SQLite rows with conditional text and integer values. The native regression also
checks empty ranges and a remainder evaluated only on the selected branch.
[SQLite source](fizzbuzz/fizzbuzz.sql)

```sh
bun scripts/check-rosetta.mjs probe 563 \
  ada,arm64,cil,csharp,csharp@5,d,dart,gas,gml,groovy,java@1.4,julia,jvm,kotlin,lean,llvm,matlab,nasm,nim,objc,pascal,rocq,scala,scala@2.9,sql,swift,vb,zig \
  target/debug/universal-translator
bun experiments/issue-57-session/sqlite-conditional-range.mjs target/debug/universal-translator
```

The independent machine sources use the individual remainders for three and
five. The assembly sources refer to named read-only strings. Both AArch64
readers verify that the two parts of the string address refer to the same
symbol. [Machine sources](fizzbuzz)

## Leap year and Even or odd

The leap-year contract exercises the Gregorian rule at ordinary years and century boundaries. The parity contract includes zero, negative and positive operands, and both endpoints of the signed 32-bit range. Each has independently authored Java and WebAssembly sources with binary fixtures, and the Python source exercises a different control flow. [Pinned Leap year](https://rosettacode.org/wiki/Special:PermanentLink/420268) · [Pinned Even or odd](https://rosettacode.org/wiki/Special:PermanentLink/420419)

```sh
export LUA=lua5.3
node scripts/check-rosetta.mjs probe 5330 javascript,c,go,java,lua,python,ruby,rust,typescript,wat
node scripts/check-rosetta.mjs probe 8088 javascript,c,go,java,lua,python,ruby,rust,typescript,wat
```

The probe runs the native inputs, generated translations and recursive ontology read-back. Append the path to the built Rust translator to include both engines. Rebuild the JVM inputs with `javac --release 8 -g:none` and the WebAssembly inputs with `wat2wasm`. [Leap year sources](leap-year) · [Even or odd sources](even-or-odd)

## Repeat a string binary fixtures

The [pinned task](https://rosettacode.org/wiki/Special:PermanentLink/418530) asks for `ha` repeated five times and optionally a single-character repetition. The contract uses the existing JavaScript loop and independent Python multiplication. The C program fills a WebAssembly buffer and Java builds the string with `StringBuilder`. [WebAssembly source](repeat-a-string/repeat.c) · [JVM source](repeat-a-string/Main.java)

```sh
mkdir -p .cache/rosetta-repeat
clang --target=wasm32 -Os -fno-unroll-loops -nostdlib -Wl,--no-entry -Wl,--strip-all \
  examples/rosetta/repeat-a-string/repeat.c -o .cache/rosetta-repeat/repeat.wasm
javac --release 8 -g:none -d .cache/rosetta-repeat examples/rosetta/repeat-a-string/Main.java
node examples/programs/run-wasm.mjs .cache/rosetta-repeat/repeat.wasm
java -cp .cache/rosetta-repeat Main
node experiments/issue-57-session/repeat-a-string-binaries.mjs
bun scripts/check-rosetta.mjs probe 2710 python
```

Both binaries, the Python source and the Java source print the expected lines natively. The binary experiment checks output from both original formats against the generated JavaScript, Python and TypeScript and verifies recursive ontology read-back. Append the path to the built Rust translator to include both engines. The Java source reader recognizes the postfix decrement in the condition and reaches the `StringBuilder` declaration. The contract still lacks independent sources for 120 identifiers.

## File input/output

Run `node experiments/issue-57-session/build-byte-copies.mjs --check` to verify the independent byte-copy programs, including Fortran, Pascal, Java 1.4, NASM, GNU assembly, ARM64, LLVM, CIL and JVM sources. Each passes the read result directly to the writer. Both CI file groups compile the common library alongside the program when required, including Java 1.4.

The contract reads `input.txt` as bytes and writes the same contents to `output.txt`. The runs copy UTF-8 data with a BOM, CRLF, a blank line and a NUL, create an empty file, and overwrite an existing file with all 256 byte values. Java has an independent source program using `Files.readAllBytes` and `Files.write`. The independent WebAssembly text source reads into a mutable integer array and writes from that array. The native runners resolve common-library modules beside the source and keep input and output in a separate working directory. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420389) · [WebAssembly binary source](file-input-output/copy.c) · [WebAssembly text](file-input-output/copy.wat) · [Java and JVM source](file-input-output/Main.java)

```sh
mkdir -p .cache/rosetta-file-io
clang --target=wasm32 -Os -nostdlib -Wl,--no-entry -Wl,--strip-all \
  examples/rosetta/file-input-output/copy.c -o .cache/rosetta-file-io/copy.wasm
javac --release 8 -g:none -d .cache/rosetta-file-io examples/rosetta/file-input-output/Main.java
javac --release 8 -d examples/programs/binary examples/programs/binary/JvmFileBytes.java
wat2wasm experiments/issue-57-session/wasm-host-io.wat -o .cache/rosetta-file-io/wasm-host-io.wasm
wat2wasm examples/programs/binary/wasm-file-bytes.wat -o examples/programs/binary/wasm-file-bytes.wasm
LUA=lua5.3 UT_JS_RUNTIME=bun bun experiments/issue-57-session/verify-file-input-output.mjs
LUA=lua5.3 UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 16 javascript,typescript,python,ruby,rust,java,lua,lua@5.1,php,php@5,cpp,wat
ROSETTA_FILE_IO_TARGET=cpp LUA=lua5.3 UT_JS_RUNTIME=bun bun experiments/issue-57-session/verify-file-input-output.mjs target/debug/universal-translator
ROSETTA_FILE_IO_TARGET=nim LUA=lua5.3 UT_JS_RUNTIME=bun bun experiments/issue-57-session/verify-file-input-output.mjs target/debug/universal-translator
ROSETTA_FILE_IO_TARGET=d LUA=lua5.3 UT_JS_RUNTIME=bun bun experiments/issue-57-session/verify-file-input-output.mjs target/debug/universal-translator
ROSETTA_FILE_IO_TARGET=dart LUA=lua5.3 UT_JS_RUNTIME=bun bun experiments/issue-57-session/verify-file-input-output.mjs target/debug/universal-translator
ROSETTA_FILE_IO_TARGET=julia LUA=lua5.3 UT_JS_RUNTIME=bun bun experiments/issue-57-session/verify-file-input-output.mjs target/debug/universal-translator
UT_JS_RUNTIME=bun bun scripts/check-rosetta.mjs probe 16 python@2,python@3.5,python@3.12,python@3.13 target/debug/universal-translator
```

The experiment compares the pinned WebAssembly and JVM inputs with generated JavaScript, TypeScript, Python (including 2.7, 3.5, 3.12 and 3.13), Rust, Java, Lua 5.1, Lua, PHP 5, PHP, C++, Nim, D, Dart, Ruby and WebAssembly text. It checks native behavior and recursive ontology read-back. Set `ROSETTA_FILE_IO_TARGET` to run the file-copy and binary translation probes for one native target. Separate binary fixtures check that later writes preserve earlier byte snapshots, truncate existing files, and handle empty data. The WebAssembly tests cover native stdin, ordered file effects, indexed byte edits, byte literals and rejection of values outside the byte range. The Lua cases cover CRLF, empty lines, NUL bytes and EOF on Lua 5.3 and 5.1.

Each of the 71 controlled natural profiles has a source that reads the input directly inside the write operation. The experiment evaluates each independent source through JavaScript and checks the resulting files. It also checks the generated natural source and its read-back against the original JavaScript program. The contract covers 91 textual identifiers and still lacks independent sources for 32 identifiers.

### Additional controlled programs

The [independent template programs](../../experiments/issue-57-session/build-controlled-tasks.mjs)
cover Integer comparison, Loops/Foreach, Loops/Do-while, Palindrome detection,
Repeat a string, Leap year, Even or odd and Sum digits of an integer. Rebuild
with the first command below without `--check`. The second command checks the
pinned revision, both directions of recursive equivalence and exact output on
all inputs in 71 profiles. Each distinct emitted JavaScript program and input
runs once per task. Profiles without a collection loop use an indexed scan.
Use `-` for the JavaScript engine alone or append page IDs to focus the run.

```sh
bun experiments/issue-57-session/build-controlled-tasks.mjs --check
bun experiments/issue-57-session/verify-controlled-tasks.mjs target/debug/universal-translator
```

### Quarter square multiplication

[Page 22873, revision 422831](https://rosettacode.org/wiki/Special:PermanentLink/422831)
uses unsigned 8-bit operands only. Negative operands are outside this example.
The [JavaScript implementation](quarter-square/product.js) builds the 511
entries from `Q(n) = Q(n − 2) + n − 1` for `n ≥ 2`. The [Python](quarter-square/product.py),
[Ruby](quarter-square/product.rb) and controlled programs accumulate successive
increments. The controlled programs alternate between increasing the step and
keeping it constant. The lookup subtracts the entry for the absolute difference
from the entry for the sum. Only the demonstration multiplies directly. It
prints ten rows of operands, lookup result and direct product, with repeatable
draws during verification. The JavaScript regression tests every unsigned byte
pair. The controlled group above includes this task. The machine sources
use the alternating increments too. The builder assembles the separate
[WebAssembly module](quarter-square/product.wat) with WABT and compiles
[Main.java](quarter-square/Main.java) with `javac --release 11`. The full
probe checks replay of the same twenty draws through both binary formats.
The [SQLite program](quarter-square/product.sql) builds the table with
alternating increments. It materializes one draw per recursive step, joins
adjacent pairs by ordinal and reads the sum and difference entries. The
writer uses the two-seed recurrence. Both rely on the same bounded draw
extension as Loops/Break.

```sh
node experiments/issue-57-session/build-quarter-square.mjs --check
bun test js/tests/quarter-square.test.js
bun scripts/check-rosetta.mjs probe 22873 javascript,python,ruby,wat,jvm target/debug/universal-translator
```

### Swift 1

The edition runner requires a `swiftc-1` executable on PATH reporting Swift 1.x.
It checks both version output streams before invoking the compiler. A current
Swift compiler cannot provide this edition. The twenty programs in the
[fixture builder](../../experiments/issue-57-session/swift-1.mjs) exercise Swift
1 line and fragment output, empty input, branches, functions, ranges, arrays, Swift 1.2 Unicode view counts, Darwin standard
error and bounded random draws. The first
probe below checks the ontology and recovered JavaScript. Only the second
command exercises the Swift 1 runtime. The historical toolchain is unavailable
in the Linux development and hosted environments, so native verification
remains open even for tasks with a source for every target.

```sh
bun experiments/issue-57-session/swift-1.mjs --check target/debug/universal-translator
bun scripts/check-rosetta.mjs probe-text 19 swift@1 target/debug/universal-translator
```

## Terminal control

The [seven terminal programs](../../experiments/issue-57-session/build-terminal-programs.mjs)
use the output statements of the independent greeting programs. They emit
VT control sequences for clearing the screen, moving the cursor, hiding and
showing it, inverse video and six foreground colours. The bell uses BEL and
the extended character is U+00A3 encoded as UTF-8. Each line ends with LF.
SQLite uses a restricted octal-byte form of `.print` to avoid list-mode
escaping. The check compares exact bytes without changing the operator's
terminal or depending on its fonts, palette or bell configuration.

With a JDK and WABT installed, regenerate with the first command by
omitting `--check`. The second command checks the two-way ontology and
JavaScript behavior of every source. Pass `-` for JavaScript alone.
The last command also runs the specified native targets and both binary
inputs for the cursor-positioning program.

```sh
bun experiments/issue-57-session/build-terminal-programs.mjs --check
bun experiments/issue-57-session/audit-contracts.mjs target/debug/universal-translator 5908 5909 5994 6076 6077 6078 7753
bun scripts/check-rosetta.mjs probe 5909 javascript,python,ruby,c,sql,wat,arm64 target/debug/universal-translator
```

With no page IDs the audit covers all checked-in contracts, exits nonzero
for gaps and reports the affected target IDs. Use `ROSETTA_VERBOSE=1` for
individual failures. Only run this script on reviewed repository fixtures.

## Integer searches

The 157 contracts in [the integer search directory](integer-search)
are registered in [tasks.mjs](integer-search/tasks.mjs). They compare a JavaScript reference
with a different Python solution and expected rows. The independent solutions
use integer assignments, bounded searches and decimal output. The fixture
builder renders this small Python subset directly using separate templates
for the individual languages, without invoking the translator under test.
It compiles Java with `javac --release 8 -g:none` and WebAssembly with WABT.

Page 13667 enumerates the 69 values below 100,000 whose decimal and
hexadecimal digits form the same set. Both searches include zero.

Page 11548 prints each four-square solution as the seven digits abcdefg,
ordered by b, c, d and f. Eight rows use digits 1–7 and four use 3–9.
The last line counts all 2,860 solutions allowing repeated digits 0–9.

Pages 774 and 6224 list combinations in lexicographic order, one index
per line, then their count. The doughnut indices denote iced, jam and
plain in order from zero. The ten-type case prints only the count, 220.
Page 321 uses selection and insertion sorts because the portable integer
subset lacks a sorting primitive. Page 11446 prints the length of each
result and its zero-based indices, including two distinct equal values
and two empty results where a single element cannot be reused.

Page 13343 treats identical coins at different indices as distinct. Each
wallet prints the size of one valid selection, its zero-based index and
value pairs, then the ordered and unordered counts. The first matching
subset in ascending mask order breaks ties. A binary counter and a split
search agree with a dynamic program that inserts each new coin into every
position. Only the 100-value coin exceeds the largest goal on its own.

Page 9691 prints the length followed by each element of a longest strictly
increasing subsequence for both specified lists. Ties use the earliest
index sequence. A depth-first traversal and a descending subset search
with prefix pruning agree with a suffix-length dynamic program.
The longest stack has six entries and fits in a signed 32-bit integer.

Page 10466 counts deficient, perfect and abundant integers through 20,000.
The divisor sieve checks sums computed from prime powers of odd parts.

Page 10462 prints each number from 1 to 10, its proper divisor count
and those divisors. The last two rows identify the first maximum through
20,000 and its proper divisor count. An exhaustive sieve checks the search
and supplies the first hundred values of the tau function for page 13315.
Page 10798 builds 64 Thue–Morse terms by parity and by descending through
complemented halves. Page 12024 traverses decimal prefixes up to 13 and 105.
Page 11653 checks the Damm state in both directions for nine inputs,
including all adjacent swaps of 5724.

The array scans encode short integer arrays as digits in different bases.
Page 148 keeps the first copy of each repeated value. Page 748 reads the
same array in opposite directions and checks both reductions. Page 612
compares inclusive and half-open binary searches on eleven keys, including
both endpoints and misses. A hit prints 1 followed by its zero-based index,
and a miss prints 0. Page 515 compares a running maximum with exhaustive
interval sums and prints the winning length and elements. An all-negative
input must yield length zero.

The eighteen sorting examples use one to seven values from 0 through 7.
Each list fits in a signed 32-bit integer. JavaScript addresses octal digits
from the low end and Python addresses decimal digits from the high end.
The length is independent of the stored value so zeros survive at either end.
Quicksort, circle sort and stooge sort keep pending intervals on explicit
stacks. Cycle sort counts ranks, and strand sort merges nondecreasing runs.
Permutation sort uses a four-value example to bound the factorial search
across runtimes. JavaScript uses Heap’s algorithm and Python walks through
lexicographic predecessors.
The tests compare both implementations against a numeric sort for six more
inputs, including all-equal values, duplicates, zeros and reverse order.

For 13974 the output starts with constants for orders 3 through 22 and
order 1003, the order explicitly named in the task. The next 20 rows give
the smallest order exceeding each threshold from 10¹ through 10²⁰.
For positive order n and threshold T, n(n²+1) > 2T exactly when
n² ≥ floor(2T/n). Both programs reuse the last failing order for the next
search. The JavaScript program bisects up to 6,000,000 and streams the
digits through two divisions by n. The Python program tries descending
powers of two and compares the quotient and the square in base 1,000,000.
This keeps intermediates within signed 32-bit range. The expected rows use
arbitrary precision to check both neighbors of each threshold.

For 13996, both programs count primes until they reach index 10,001.
The reference visits integers congruent to 1 or 5 modulo 6. The second
program starts after the eleven primes through 31 and rotates the eight
gaps between residues coprime to 30. It screens small divisors before
entering the trial division loop. In the independent SQL fixture, a
temporary can be substituted only if the next assignment consumes it
exactly once. The measurement below counts actual SQLite rows and
control transfers for this finite query.

```sh
node experiments/issue-57-session/measure-integer-rows.mjs 13996
```

Page 13431 compares repeated scans with a set of bits for the positive
integers. A bias preserves zero and negative input values. Pages 13446
and 13447 count how many distinct lists contain each value, once by
scanning the integer range and once by selecting successive minima.
Page 13485 compares a three-element block rotation with three single
rotations. Page 13948 reads three rows or five columns and collects the
minima in two blocks before displaying them. Each input fits in signed
32-bit locals, including packed duplicates and the sign bias.

The coprime triplets on page 13603 stop when no unused integer below
50 is coprime to both predecessors. The two programs use different bit
sets and compare a Euclidean GCD with separate divisor tests. Page
13729 visits the given matrix by rows and by columns. The inputs for
14056 and 14125 are packed into groups of three or four integers. The
reference counts occurrences of successive squares or primes. The
independent search extracts each successive minimum before testing it,
preserving both copies of 36 on page 14056.

Page 14097 takes the middle six digits of a twelve-digit square, padded
on the left with zeroes. Splitting the seed into two three-digit parts
keeps all arithmetic within 32 signed bits on every target. A string
slice of the full square checks the five values from seed 675248.

The matrix programs emit one integer per cell in row order. The display
helper accepts that stream from any target, checks the shape and aligns
the rows without supplying any cell values. Pages 1305 and 1311 generate
the 5-by-5 zig-zag and spiral examples. Pages 10032 and 11027 produce
magic squares of orders five and eight. The tests check the full set of
entries and every row, column and long diagonal. Page 13765 measures
the distance from the closest side in a 10-by-10 grid. The two diagonals,
border and mosaic on pages 14166, 14170 and 14172 use 9-by-9 text grids
so the central cell is shared by the diagonals.

```sh
jq -r '.source' examples/rosetta/1311.json | node | node examples/rosetta/display-matrix.mjs 1311
jq -r '.sources.python' examples/rosetta/10032.json | python3 | node examples/rosetta/display-matrix.mjs 10032
```

Page 13787 minimizes the number of coins for 988. Greedy change and a
bounded enumeration both give 11. A shortest-path calculation checks the
answer for the specified denominations. Page 13952 computes each column
maximum and prints the least prime at or above it, including 43 itself.

For page 13854, digit sums rule out 8 and 9 as the largest digit with
or without zero. Searching down from the largest remaining permutations
gives 7652413 and 76540231. The second answer covers the optional variant.
One program counts digits in decimal. The other sums powers of two and
requires as many set bits as digits, so duplicate digits cannot carry.
A descending permutation search with sieved divisors checks both.

For page 14140, a composite n divides the repunit of length n − 1
exactly when 10 raised to n − 1 is 1 modulo 9n. The reference uses
squaring and the independent program concatenates blocks of ones modulo n.
Compare the first ten hits with exact BigInt repunits up to n = 4141.
The largest squared residue is below 2³¹.

Pages 13722, 13734 and 13748 include both the requested lists and the
counts below one million. The searches enumerate decimal patterns before
trial division. A separate sieve tests every integer below one million and
filters decimal strings to check ordering, uniqueness and the final counts.

Page 14026 asks for every gap among sums of distinct positive squares.
Suppose the first n squares generate all values in [a, b], where n ≥ 3
and the interval contains at least (n + 1)² integers. Using the next
square gives a second interval shifted by (n + 1)². These intervals
overlap or touch. Their union has length at least 2(n + 1)² ≥ (n + 2)².
By induction it eventually covers every integer from a onward.

Both searches start with three squares. When a sum k is missing, they
include another square and retry k unless the next square exceeds k.
In that case all larger squares are also too large and k is a genuine
gap. Previous successes remain valid when a square is added. A long
enough run proves termination without an assumed last gap. JavaScript
updates a subset sum by flipping bits. Python tests higher squares
against the eight sums of 1, 4 and 9. An independent set union finds
the same 31 gaps, ending at 128.

For 13806, a permutation of decimal digits preserves the residue modulo
nine. Comparing n and 2n restricts the search to multiples of nine.
The width of 6n gives the upper bound for each digit count. Digit
removal and base-seven frequency counts agree on 142857. For 13965,
seven digits cannot work because 7 × 9⁵ < 10⁶, and the bound on powers
grows more slowly thereafter. Both searches enumerate six-digit
multisets with leading zeros and exclude one. The six matches sum to 443839. For 18177, the searches subtract or add a number made of ones
and exclude zero digits. They find 1, 36, 3136, 24336 and 118336.

Run the following checks from the repository root.

```sh
node experiments/issue-57-session/build-integer-search.mjs --check
bun test js/tests/rosetta-integer-search.test.js
bash scripts/check-cross-language.sh rosetta-integer-search
bash scripts/check-cross-language.sh rosetta-prime-sequences
bash scripts/check-cross-language.sh rosetta-number-theory
bash scripts/check-cross-language.sh rosetta-digit-searches
bash scripts/check-cross-language.sh rosetta-divisibility
bash scripts/check-cross-language.sh rosetta-prime-pairs
bash scripts/check-cross-language.sh rosetta-recursive-sorts
bash scripts/check-cross-language.sh rosetta-sorting
bash scripts/check-cross-language.sh rosetta-collections
bash scripts/check-cross-language.sh rosetta-matrices
bash scripts/check-cross-language.sh rosetta-modular
bash scripts/check-cross-language.sh rosetta-decimal
bash scripts/check-cross-language.sh rosetta-prime-patterns
bash scripts/check-cross-language.sh rosetta-numeric-puzzles
bash scripts/check-cross-language.sh rosetta-recurrences
bash scripts/check-cross-language.sh rosetta-constrained
bash scripts/check-cross-language.sh rosetta-representations
bash scripts/check-cross-language.sh rosetta-prime-digits
bash scripts/check-cross-language.sh rosetta-divisor-counts
```

Page 1341 tests perfection on 1 through 40, 496 and 8128 using paired
factors and proper divisors. Page 2407 defines named halving, doubling,
evenness and product functions. The independent multiplication exchanges
the operands and compares a doubled half with the starting value.

Page 11638 prints 25 Leonardo numbers with initial values 1, 1 and
increment 1, then 25 with 0, 1 and increment 0. Page 11641 prints all
14 assignments of police, sanitation and fire numbers as successive triples.
Page 12659 checks the four ISBN-13 examples in order, splitting them into
four and nine digits or six and seven digits for 32-bit arithmetic.

Page 13424 prints the 87 strange numbers strictly between 100 and 500,
then counts ten-digit ones beginning with 1. Reflecting each digit `d`
to `9 - d` preserves adjacency, so five counters suffice. One program
counts possible suffixes and the other counts prefixes. An independent
ten-counter recurrence checks the result without reflecting digits.

Page 13963 finds the largest prime factor of 600851475143 by long
division in two blocks. The two programs use different radices and
trial divisors. Page 13972 prints x and y after solving the simultaneous
equations by eliminating y or x respectively.

Page 1357 prints the first 22 non-squares, then the number of verified
indices below a million. Rounding the square root gives `k` for exactly
`k² - k + 1 ≤ n ≤ k² + k`. Adding `k` maps this interval onto the gap
between consecutive squares. Both programs check the endpoints of every
interval, clipping the last at 999,999. One works forward from indices,
the other backward from the gaps.

Page 2034 finds the first eight happy numbers by recognizing the cycle
through 4 or reducing to a single digit. Pages 6685 and 9502 each print
15 Catalan numbers. The former compares the recurrence to direct binomial
coefficients. The latter subtracts adjacent entries in even rows of
Pascal's triangle. Its independent program uses addition for each new
row, storing only columns 1 through 14. A convolution checks both outputs.

Page 6828 prints least common multiples in row-major order for all ordered
pairs of multiples of three from −18 through 18. The two programs use
Euclid's algorithm and a search over multiples. An exhaustive search from
one checks each nonzero pair.

Page 8848 prints persistence and digital root in the example order. The
12-digit example uses two six-digit blocks, retaining every digit while
keeping intermediate values in the signed 32-bit range. Page 10091 prints
persistence and multiplicative digital root for the four examples, then
the first five integers for each root, preceded by that root. The
independent search for root 1 steps through repunits. The reference and
expected-value calculation both search all intervening numbers.

Pages 14197 and 14210 visit the 511 nonempty subsets of digits 1 to 9
in binary mask order. Strict order forces any zero to an endpoint, which
either gives a leading zero or a multiple of ten. Both searches use
trial division. A separate oracle extends strings and checks prime factors.

Page 13559 prints the 14 tested numbers, each followed by 1 for prime or
0 for composite. A one-digit substring must be 2, 3, 5 or 7. A longer
prime can end only in 3 or 7 among those four digits. Equal adjacent
digits create multiples of eleven. This leaves six pairs to test. Only
23, 37, 53 and 73 are prime. Their four overlapping triples are 237, 373,
537 and 737. Only 373 survives and its suffix 73 cannot be its prefix 37. That rules out any four-digit or longer solution. The zero flags
identify the five rejected candidates 27, 57, 237, 537 and 737.

Page 14189 prints six triples in order of increasing sum. Each consists
of the prime count, composite count and equal sum. The two programs
advance different streams. A sieve and a map of prefix sums give the
expected intersections. The binary regression EqualSums.class is the
decoded Java fixture with an inner loop ending directly at the outer header.

Page 18188 checks each half-area below 500 by bounding the two shortest
edges. The independent program factors the half-area plus the shortest
edge squared. Exhaustive cuboid enumeration checks the 16 missing areas.
Page 18579 prints the first 50 forbidden numbers and the inclusive counts
through 500, 5,000, 50,000 and 500,000. It uses the three-square theorem
and verifies the initial list against sums of three actual squares.

Pages 12167, 12307, 12315 and 13316 compare prime exponents with counts
of complementary divisor pairs. A sieve supplies an independent check.
An odd divisor count requires a square, so the two minimum searches
can skip non-squares on alternate terms. Only 12307 requires increasing
terms. Page 12308 counts prime factors with multiplicity through 120.

Pages 12380, 13057 and 13280 enumerate the same digits by two methods.
The JavaScript program decodes indices in bijective base four. The
independent program carries across runs of sevens in decimal. The oracle
extends prefixes, sieves primes and sums digit strings. A sum of 13
allows at most six digits. Page 13594 prints consecutive triples of
length, last prime and sum. Page 18503 prints four members per pair of
twins, and 20695 prints both members of each qualifying pair. Their
even square sum `4k²` requires a center of `2k²`. A value of k coprime
to three makes the upper member a multiple of three. The independent
program only has to test trial factors of the form `6m ± 1`.

Page 11427 uses `0^0 = 1`. Page 13499 checks the first square in each
decimal prefix interval, including one-digit squares. The cutoff on
13689 is decimal 500. The three-base palindromes on 13695 include zero,
and the independent program mirrors hexadecimal digits before checking
the other two bases.

The Bash commands require the tested Rust executable and native toolchains.
Pass one or more page IDs after `--check` to rebuild only those contracts.
For page 12044 the requested sequence starts at the first positive square
that is not a cube. Page 14085 includes zero, whose square ends in zero.
For 13490 the Python solution skips positive even roots because their cube
plus two is an even number greater than two. The reference checks every
positive root below 200. The expected rows use a sieve. The fixture for the
JVM branch regression is the decoded class from that task.

For the prime sequences the oracle uses a sieve and the programs use trial
division. Cousin primes appear as pairs on consecutive lines. Page 13839
prints the one-based position, prime and cumulative sum in that order.
For page 13720, an integer with a prime number of divisors greater than two
must be a prime power whose exponent plus one is prime. The expected rows
use that identity for the requested range below 1,000. Page 13833 checks
the product of the unique triple with perimeter 1,000 using Euclid’s formula.

The divisibility cases use string operations, a sieve and divisor sets to
derive expected rows. Page 13504 prints the optional total after the primes.
Page 13596 reports coprimality as 1 or 0 in the five pairs' original order.
The Python solution tries every possible common divisor while JavaScript
uses Euclid's algorithm. For 13567 the two programs use direct remainders
and a sum of quotients respectively. The oracle sums the digits of the
binary and ternary strings.

The prime pair cases include palindromes among the reversible primes on
page 13502 and zero in the digit sum search on 13591. On 13586 only the
first prime must be less than 500. The next prime after 499 is 503. On
13780 both primes must be below 100. Each result occupies three lines
with the two primes followed by their sum minus one. For 13751 each ordered
pair and its concatenation also occupy three lines. This preserves different
ways to split the same prime. Page 13587 prints the three members of each
triple while 13622 prints the number that generates it.

The reference searches stop checking a triple as soon as one member is
composite. The Python searches skip candidates with a middle term divisible
by three. Both versions must stay within the SQLite transition limit. Run
`ROSETTA_VERBOSE=1 bun experiments/issue-57-session/trace-sqlite-flow.mjs 13587 13622 13751`
to inspect both the JavaScript control flow and the independent SQLite input.

### Positional arithmetic

Run `bun experiments/issue-57-session/build-integer-search.mjs --check 12740 14144 21575`
to regenerate the sources and compare the binaries.

- Page 12740 checks all eight required inputs, including repeated zeros and
  cases without a successor. Exhaustive permutations verify the two searches
  that find a pivot and rebuild its suffix.
- Page 14144 checks the first 18 Disarium numbers, starting at zero.
  Both programs stop on a count. A separate decimal string calculation
  checks every candidate through 2,499, including the eighteenth at 2,427.
- Page 21575 prints 15 Bernoulli rows in order, one coefficient per line.
  Row n starts at zero-based offset n(n+1)/2 and ends with 2ⁿ. Adjacent
  parent sums check both binomial implementations.

The optional 22-digit permutation and the Disarium extension to 20 results
are outside these fixtures.
