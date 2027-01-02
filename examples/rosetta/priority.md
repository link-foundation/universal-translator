# Four-language task inputs

See the [generation and verification commands](more-examples.md#four-language-functions).
Each row records the behavior checked by programs in Python, JavaScript, Rust and Go.
The inventory counts a task as populated once it has every required source,
binary and run. Translation and native behavior are checked separately.

The 48 optional native priority jobs use [measured seconds per page](../../scripts/rosetta-priority-seconds.json)
to distribute slow probes across runners. A new page starts at 50 seconds.
To refresh the estimates, concatenate successful priority job logs from one
run in job order, keeping the timestamps, and pipe the result through
[`priority-timings.mjs`](../../experiments/issue-56/priority-timings.mjs)
with Node. The unsharded command still visits every page.

## Controlled input checks

Run `bun experiments/issue-89/priority-inputs.mjs elixir 245 1917` to
translate two independent callback examples and check their behavior.
Omit the page numbers for all controlled inputs. Set `UT_RUST` to the Rust
CLI path to check both engines. The original 569 pages in the controlled manifest
passed JavaScript and Rust readback for Ada, Agda, Blood, Crystal, Elixir, Kova, Lean, MATLAB, Rattle,
Rocq and Zig.
Set `UT_TRANSLATION_ONLY=1` to reproduce routine CI. This checks translation
and readback without executing the independent or generated programs.
The optional native workflow also compares observable behavior.
The [profile list](priority/readback-profiles.mjs) identifies unavailable
inputs. On page 6667 the Ada bindings encode each letter as a hexadecimal
code point so the compiler distinguishes `dog`, `Dog` and `DOG`. MATLAB uses
the same encoding for Δ on page 7361. The JavaScript readback tests check
both spelling and output. These examples preserve the bindings without
requiring the target to accept the original spelling.
The three proof languages support all ten character input examples.
The independent recipes express
base conversion with arithmetic and scalar access on Lean, Rocq and Agda.
For callback types outside Agda's unary integer interface, the recipe
compiler shares the same function dispatch as Blood and Kova. On page
1917 the Blood and Kova programs capture known function identities by
value and compose the resulting functions again.

Native checks run separately. Run
`bun experiments/issue-89/rocq-recipes.mjs --native` for a compiled
text-list example on page 377 in addition to the focused readbacks. With Elixir installed, run
`bun experiments/issue-89/elixir-recipes.mjs --native` for callback and
control flow examples and `bun experiments/issue-89/elixir-runtime.mjs`
for Unicode input, filesystem operations and numeric conversions.

Run `bun experiments/issue-89/path-recipes.mjs lean --native` to execute
15 filesystem examples, both as independent inputs and as translations of
the JavaScript fixtures. Substitute `rocq`, `agda`, `bash`, `blood`, `kova`,
`elixir` or `rattle` for `lean` to check the same observations. The Agda runner needs GHC and the Agda
standard library. Bash uses GNU realpath and stat, plus Python 3 for rename
and shrink-only truncation. Omit `--native` to check both readbacks alone.

## SQLite scripts

Run `bun experiments/issue-89/priority-inputs.mjs sql` for the 297 reviewed
SQLite recipes and 428 runs. They include argument handling, early returns,
recursive queries, Unicode line scanners, indexed text arrays and appends.
Run `bun experiments/issue-89/sql-recipes.mjs 6833` for five [redirected
input cases](6833.json). Each call counts one line in Unicode scalars,
ignoring CR only when followed by LF. EOF can finish a final partial line.
Run `bun experiments/issue-89/sql-recipes.mjs 6102 6114` to replay eight
sessions of [Guess the number](6102.json) and [Guess the number with feedback](6114.json).
Each session draws one target and scans characters up to a newline or EOF.
The [board game](11500.json) and [random replies](11933.json) read one
line per round. Run `bun experiments/issue-89/sql-recipes.mjs 11500 11933`
to verify the six transcripts, including invalid commands, automatic
moves and EOF. The board uses integer positions and the replies use a
bounded random index into a text array.
Run `bun experiments/issue-89/sql-recipes.mjs 6683 7117 14165 20589`
to check 16 file scans. The independent recipes [parse settings](6683.json),
[append missing keys](7117.json), [flush the final paragraph](14165.json)
and [count letters in dictionary entries](20589.json).
For the seven scalar-only literal text helpers, run
`bun experiments/issue-89/sql-recipes.mjs 2758 5321 9295 10203 11844 11893 13886`.
The recipes check each loop against the supplied arguments, including
[Soundex](2758.json) letter lookups, [range expansion](5321.json) and
[Unicode delimiter searches](11844.json).
Run `bun experiments/issue-89/sql-recipes.mjs 9625 10165 12027` to check
three helpers with local integer arrays. [Sparkline](9625.json) reads
tab-separated numbers, [Move-to-front](10165.json) also handles an empty
word and [Burrows–Wheeler](12027.json) iterates over Unicode scalars.
Run `bun experiments/issue-89/sql-recipes.mjs 7853 7988 8194` to verify the
immutable digit tables in [Parse an IP Address](7853.json), the reverse
traversal in [Truth table](7988.json) and the empty stack check in the
[shunting-yard parser](8194.json).
Run `bun experiments/issue-89/sql-recipes.mjs 10529` to check
[Validate International Securities Identification Number](10529.json).
The query counts one or two appended digits per symbol and scans only the
written prefix in reverse, including codes with an odd number of digits.
[Make directory path](10265.json) accumulates each prefix one character
at a time, including repeated paths and a Unicode name.
[Walk a directory](252.json) tests suffixes on regular files and excludes
symbolic links. Run `bun experiments/issue-89/sql-recipes.mjs 252 10265`
to execute these eight cases in SQLite and JavaScript.
[Replace text](6122.json) and [remove lines](7424.json) exercise a separate
SQLite query per file. Run `bun experiments/issue-89/sql-recipes.mjs 6122 7424`
to check replacement counts, early returns and the resulting file contents.
[Truncate a file](7456.json) uses the SQLite path extension and verifies
that an equal or larger size, a negative size and a missing file leave the
filesystem unchanged. A successful call shortens the file in bytes.
[Maximum concurrent licenses](1404.json) scans a UTF-8 log twice.
[CSV data manipulation](9630.json) checks that a header exists before
reading it and writes the row sums back to the file. Both examples use
`ut_read_file_lines`, which recognizes LF and CRLF and retains bare CR.
Seven word filters pass the current line to a predicate before reading again.
[The substring filter](13296.json) visits Unicode slices in reverse order.
[The vowel counter](13412.json) uses five independent counters per word.
[Huffman coding](1952.json) indexes a growing sequence of Unicode scalars.
The selector checks the candidate index before it reads the weight.
[Block comments](6124.json) compares delimiters after each cursor advance.
[Reversed words](10065.json) counts the scalars actually appended from a
slice before deciding whether to insert a space.
The number-spelling example prepends words from a 68-entry table. The
Mayan calendar converts individual integers to strings before joining dates.
A bounded in-order traversal keeps pending right branches on a stack.
The tests check argument permutations and distinct separators between children.
Mutually recursive integer calls use one lookup table per function. The
planner checks for cycles and schedules the required entries in dependency
order. Counted input loops read each record inside the loop. A closed loop
can accumulate fragments until a final newline. The flow planner checks the
text and step limits before the writer projects the completed line.
For increasing calls such as [Van Eck sequence](12412.json), the planner
checks the bounds of each original call before sharing a scratch table and
resuming the loop. The independent input checks subscripts against the
current request even when a later request needs more space.
[Input loop](955.json) counts words while consuming a single UTF-8 scalar
at a time. The empty string marks EOF, so an embedded zero byte remains
a character. [Copy stdin](12142.json) uses `ut_write` without a newline
while [reading character by character](9350.json) uses `ut_emit` to add
one newline per character.
Whole-file output uses `ut_emit` to retain embedded NULs, Unicode and final
line endings. A missing file fails before the script writes anything.
[Reverse line output](13766.json) splits the file as bytes after CRLF
normalization. It preserves empty and unterminated lines and emits nothing
for an empty file.
Each source comes from the controlled recipe. The check runs the SQLite
script and its JavaScript readback against the pinned observations.
It requires the SQLite CLI, its development headers and a C compiler.

## Additional typed inputs

The [reviewed pages](priority/verified-recipes.mjs) use the Python recipe
trees and shared type inference. Run the commands below to verify every
reviewed source in one profile or just the given pages. Set `UT_RUST` to
the Rust translator executable to check both readers. The default checks the
JavaScript reader and runs both the translated and native programs.

```sh
node experiments/issue-89/priority-inputs.mjs bash
node experiments/issue-89/priority-inputs.mjs bash 250 403 423 889 2330 7194 7921 10848 11503
node experiments/issue-89/priority-inputs.mjs llvm
node experiments/issue-89/priority-inputs.mjs arm64
node experiments/issue-89/priority-inputs.mjs gas
node experiments/issue-89/priority-inputs.mjs nasm
node experiments/issue-89/priority-inputs.mjs jvm
node experiments/issue-89/priority-inputs.mjs cil
```

The typed manifest records `wide: true` when intermediate results require
more than 32 bits. The choice is part of the digest. For example, the
shuffle on [8804](8804.json) multiplies the previous state by 48271 before
taking the remainder. A 32-bit product can make the next index negative.
The [largest-number task](9408.json) requires wide array elements as well.
The JVM inputs check that an array position fits an Int before indexing.

```sh
bun experiments/issue-89/typed-candidates.mjs --wide 8804 9408 --native=c --native=cpp --native=java --native=kotlin
```

The [typed input manifest](priority/typed-inputs.jsonl) includes 38 further
pages checked against the pinned observations in native C, Java and Fortran
and through JavaScript readback of all 19 inputs. Page [252](252.json)
uses standard-width directory operations. The other 37 use wide integers.
In [the knapsack example](3859.json), even an individual stock line can
exceed the signed 32-bit range. For example, 36 units at 559,939,500 each
are worth 20,157,822,000. With narrow arithmetic the C program reported a
total weight of 10 instead of 150. Pages [9987](9987.json) and
[13947](13947.json) need room to advance past the ninth decimal place.

```sh
bun experiments/issue-89/typed-candidates.mjs 252 --native=c --native=java --native=fortran
bun experiments/issue-89/typed-candidates.mjs --wide 3859 9987 13947 --native=c --native=java --native=fortran
```

Eleven more pages replay bounded random draws across the 19 typed inputs.
On [page 11933](11933.json), Pascal stores each draw before indexing the
array. The C++ helper links to the same replay function as C. The following
command checks all 19 JavaScript readbacks and four native implementations.

```sh
bun experiments/issue-89/typed-candidates.mjs 2023 6102 6114 6715 7373 8934 8935 9651 10323 11500 11933 --native=c --native=cpp --native=java --native=fortran
```

The square searches on [12373](12373.json) and [18416](18416.json)
need wide products even though each digit indexes just 12 symbols. The
Java and Kotlin inputs check the conversion to a scalar index. Both C#
editions use a helper accepting a 64-bit index. The second command checks
that a parsed index of 4,294,967,297 cannot wrap to the second character.

```sh
bun experiments/issue-89/typed-candidates.mjs --wide 12373 18416 --native=c --native=cpp --native=java --native=kotlin --native=csharp --native=csharp@5 --native=fortran
node experiments/issue-99/wide-text.mjs
```

Seventeen further pages use wide arithmetic. On [7760](7760.json) the
product must stay wide while the random bound is a positive 32-bit
integer. On [8170](8170.json) a copied byte can enter wider calculations
without changing the file library buffer. On [7991](7991.json),
[10921](10921.json) and [12993](12993.json) Kotlin widens Unicode
helper results before array sizing and comparisons.

```sh
bun experiments/issue-89/typed-candidates.mjs --wide 800 7760 7991 8170 9508 10646 10673 10743 10921 11801 12699 12993 13099 13672 18204 18212 18874 --native=c --native=cpp --native=java --native=fortran
bun experiments/issue-89/typed-candidates.mjs --wide 7760 8170 --native=kotlin --native=csharp --native=csharp@5
bun experiments/issue-89/kotlin-inputs.mjs 800 7991 9508 10646 10673 10743 10921 11801 12699 12993 13099 13672 18204 18212 18874
```

Thirteen more tasks reuse local names in independent functions or loops.
On [1035](1035.json), a counter initialized by a Unicode helper needs
room for wide arithmetic. The byte buffers on [1598](1598.json) keep
their original element width. On [10265](10265.json), expanding the
same procedure twice must preserve both paths and their loop counters.

```sh
bun experiments/issue-89/typed-candidates.mjs --wide 1035 6783 7300 8193 8946 10095 11535 12999 14308 18335 18733 --native=c --native=cpp --native=java --native=fortran
bun experiments/issue-89/typed-candidates.mjs 1598 10265 --native=c --native=cpp --native=java --native=fortran
bun experiments/issue-89/kotlin-inputs.mjs 1035 1598 6783 7300 8193 8946 10095 10265 11535 12999 14308 18335 18733
```

For local arrays that grow conditionally, [10529](10529.json) appends
one or two digits per character. Page [11603](11603.json) also needs a
wide accumulator for a four-byte input. All byte writers must reject
out-of-range values before converting to a byte.

```sh
bun experiments/issue-89/typed-recipes.mjs 722 1194 1440 1447 1548 1557 1982 2635 4709 7117 8047 9573 10529 10591 11603 11717 20594
bun experiments/issue-89/typed-candidates.mjs 722 1194 1440 1447 1548 1557 1982 2635 4709 7117 8047 9573 10529 10591 11717 20594 --native=c --native=cpp --native=java --native=fortran
bun experiments/issue-89/typed-candidates.mjs --wide 11603 --native=c --native=cpp --native=java --native=fortran --native=csharp --native=csharp@5
bun experiments/issue-89/kotlin-inputs.mjs 722 1194 1440 1447 1548 1557 1982 2635 4709 7117 8047 9573 10529 10591 11603 11717 20594
```

The typed manifest covers all 570 controlled recipes. On [326](326.json)
the directory walk calls itself only for subdirectories and skips symlinks.
Keep those calls in a named function and bind the result in Nim.

```sh
bun experiments/issue-89/typed-candidates.mjs 326 --native=c --native=cpp --native=java --native=fortran
bun experiments/issue-89/kotlin-inputs.mjs 326
node experiments/issue-99/independent.mjs 326
```

Page [9984](9984.json) reads the original argument vector inside its sole
entry call. This keeps empty arguments and whitespace intact in Bash.

The 500 reviewed Bash inputs include file operations, numeric array results and
functions that return more than one value. Run
`bun experiments/issue-89/bash-recipes.mjs` to check appends of binary
data, numbers and text containing spaces and shell metacharacters.
Pages [6667](6667.json) and
[7361](7361.json) use scoped aliases for names outside Bash’s identifier syntax.
Page [7921](7921.json) checks both elements after two function calls.
Copying only `$REPLY` used to lose the second value before destructuring.
The emitters now copy all elements with `("${REPLY[@]}")`.

The [biorhythm](13030.json), [Bézier curve](18733.json) and
[CORDIC](18874.json) inputs exercise real arithmetic. The integer cases
include digit searches, repeated array updates and sequence generators.
Run the following command to compare both the native Bash programs and
their JavaScript readbacks with the pinned observations. Set `UT_RUST`
to a Rust CLI executable to check its readbacks too.

```sh
node experiments/issue-89/priority-inputs.mjs bash \
  9987 12509 12523 12655 12667 12756 12819 13005 13030 13066 13279 \
  13947 14395 18733 18874 21042
```

The 481 assembled Jasmin inputs are tested separately in
`js/tests/rosetta-jvm.test.js`. The Jasmin and IL inputs share the same recipe tree, control flow and stack
operations as the native assembly profiles. Each uses its own calling
conventions and array instructions. The managed inputs cover integer words, real literal output,
text handles and vectors. They require Jasmin and Java or ILAsm and .NET.
Specify `JASMIN_CLASSPATH` (Jasmin and Java CUP) or `ILASM` when needed.
For repeated local checks, `UT_MACHINE_HOST_DIR` can point to the compiled
common library classes for Java or to a directory with `MachineHostIO.dll`
and the matching `Program.runtimeconfig.json` for .NET. Each observation
still starts a fresh process with isolated fixture files.

The GAS and NASM commands use GCC on x86-64 Linux. Install NASM for the
Intel syntax inputs. To check these profiles on a different Linux architecture
with `priority-inputs.mjs`, set `X86_SYSROOT` to a sysroot containing
`usr/include` and `usr/lib/x86_64-linux-gnu`. This uses Clang, LLD and
`qemu-x86_64` (override with `QEMU_X86_64`). ARM64 uses GCC on AArch64 Linux. Other Linux hosts need
`aarch64-linux-gnu-gcc`, static AArch64 libc and `qemu-aarch64`. Use
`ARM64_CC` and `ARM64_RUN` to override the cross compiler and emulator.

Explicit page numbers can also screen new candidates from the typed manifest.
Run `bun experiments/issue-89/machine-candidates.mjs 377 783` to identify
rendering or readback errors across the seven machine profiles without running
any candidate. Review the generated code and execution before adding page numbers. Regenerate
the shared digests with `node experiments/issue-89/rosetta-inputs.mjs --write`
and omit `--write` to verify them.

The seven machine profiles lower integer radix operations through the same
ordinary procedures as the proof languages. Page [1658](1658.json) checks
binary, octal, decimal and hexadecimal output. Page [2221](2221.json) parses
signed digits, including the largest safe integer and the first overflow.
Page [6131](6131.json) prints
positive and negative binary64 constants through the target runtime.
Run `bun experiments/issue-89/wasm-stack-candidates.mjs 1658 2221 6131` to check
the text and binary WebAssembly inputs and their observed behavior.

## WebAssembly inputs

The [manifest](priority/wasm-inputs.jsonl) contains 149 structured modules
and 384 modules compiled from the shared machine control flow. Each entry
binds the task revision, recipe, WAT and assembled bytes. Rebuild with
`node experiments/issue-89/build-wasm-inputs.mjs`. Check the bytes, native
observations and both input formats with `bun test js/tests/rosetta-wasm.test.js`.
Set `WASM_RUST_TRANSLATOR` to the Rust CLI path to test both readers.

## Controlled inputs

After adding or editing any priority page, rebuild the [sentence recipes](priority/controlled.jsonl)
and review their changes alongside the Python source. Run from the repository root
with Python 3.12 or later and Bun.

```sh
bun experiments/issue-57-session/build-controlled-priority.mjs
bun experiments/issue-57-session/build-controlled-priority.mjs --check
python3 experiments/issue-57-session/controlled-python.py 439 | bun experiments/issue-57-session/probe-controlled-priority.mjs english show
python3 experiments/issue-57-session/controlled-python.py 439 | bun experiments/issue-57-session/probe-controlled-priority.mjs all both
```

The fixture builder reads the independently written Python program with Python's
`ast` module. It chooses templates and fills their slots using each controlled
profile's vocabulary. It never calls a production translator or consults the
JavaScript reference to write the sentences. The examples share algorithms with
their Python inputs. Review the assumptions behind private local names, integer
division, rectangular arrays and explicit closure state when adding new idioms.
The builder rejects unsupported syntax. A revision and two digests pin the
Python input and the complete ordered set of rendered texts for each page.

The priority jobs read the independent sentences, translate the JavaScript
program into each controlled language and read those sentences back too.
Both engines compare meaning and execute the JavaScript results against the
page's runs. A matching digest verifies reproducibility alone. Each task
still needs the remaining formal profiles and both binary formats.

## TypeScript and ES5 inputs

The same recipes also generate [TypeScript and ES5 inputs](priority/ecmascript.mjs).
The fixture writer uses the task's Python expressions, the shared runtime
operations and the common library. It has no access to the JavaScript
reference or the expected output. Both profiles have their own native checks
and both translators read each input back into JavaScript.

Use the controlled builder above to regenerate the combined digest. To inspect
or execute a single case, run these commands with TypeScript support and
`node-es5` (Node 0.10) available. Omit the page ID to check every priority page.

```sh
python3 experiments/issue-57-session/controlled-python.py 10225 | bun experiments/issue-57-session/probe-ecmascript.mjs all show
python3 experiments/issue-57-session/controlled-python.py 10225 | bun experiments/issue-57-session/probe-ecmascript.mjs all all
```

The fixture subset uses truncation for integer quotients where the operands
give the same result as Python's floor division. Check negative operands
before adding further cases. Array fills use scalar values. ES5 emits a
loop to initialize each element. Unicode order must use the explicit scalar
comparison helper. Page 10225 distinguishes U+E000 from U+1F34F, whose UTF-16
code units would sort in the opposite order.

## Lua inputs

The [Lua fixture writer](priority/lua.mjs) renders both editions from the
independent recipes. It uses one-based table indices for the dense arrays,
distinguishes text concatenation from numeric addition and snapshots variable
loop bounds and strides. The variable strides in the sieve examples are
positive. On Lua 5.1, integer formatting handles negative zero and preserves
the digits of large exact integers. The Unicode binding on page 7361 uses
an ASCII escape because Lua identifiers cannot portably spell that name.

Use `lua5.4` and `lua5.1` with matching development headers for the common
library. For nonstandard installations set `LUA54_INCLUDE_DIR` and
`LUA51_INCLUDE_DIR`. Run from the repository root with Python 3.12 or later.

```sh
python3 experiments/issue-57-session/controlled-python.py 14351 | bun experiments/issue-57-session/probe-lua.mjs all show
python3 experiments/issue-57-session/controlled-python.py 3847 18712 14351 | LUA=lua5.4 bun experiments/issue-57-session/probe-lua.mjs all all
```

## Ruby inputs

The [Ruby fixtures](priority/ruby.mjs) use explicit newlines with `print`,
escape literal interpolation markers and distinguish method references from
lambdas. Real division promotes the numerator before division. Loop controls
for dynamic stepped ranges are evaluated once, with separate comparisons for
increasing and decreasing strides.

```sh
python3 experiments/issue-57-session/controlled-python.py 796 1392 | bun experiments/issue-57-session/probe-ruby.mjs ruby show
python3 experiments/issue-57-session/controlled-python.py | bun experiments/issue-57-session/probe-ruby.mjs ruby all
```

## PHP inputs

Both [PHP editions](priority/php.mjs) use explicit captures, array appends
and the PHP common library for file operations. PHP 5 uses `array(...)`,
an integer cast for nonnegative floor division and `call_user_func` for
returned functions. To fit the PHP 5 memory budget, the [sieve recipes](priority/paired-flags.mjs)
store adjacent flags in the low two bits of each integer. They check
the old bit before marking a composite again. The native runner caps
memory at 768 MiB for PHP 5 and 192 MiB for current PHP. Use the archived
`php5` CLI from [the runtime installer](../../experiments/issue-57-session/install-legacy-runtimes.sh).

```sh
python3 experiments/issue-57-session/controlled-python.py 1917 8307 | bun experiments/issue-57-session/probe-php.mjs all show
python3 experiments/issue-57-session/controlled-python.py | bun experiments/issue-57-session/probe-php.mjs all all
```

## Perl inputs

The [Perl port](priority/perl.mjs) unpacks function parameters from `@_`,
uses array references and writes Boolean literals as `!(!0)` or `!(!1)`.
It escapes both interpolation sigils and selects UTF-8 for non-ASCII
programs. Text comparisons use the scalar helper so that `"01"` and `"1"`
remain distinct. To inspect the reverse loop and rerun the native and
JavaScript round-trip checks, run

```sh
python3 experiments/issue-57-session/controlled-python.py 1548 | bun experiments/issue-57-session/probe-perl.mjs perl show
python3 experiments/issue-57-session/controlled-python.py | bun experiments/issue-57-session/probe-perl.mjs perl all
```

## R inputs

The [R port](priority/r.mjs) forces arguments in order and converts Python
ranges into loops with an exclusive bound. This preserves empty ranges and
uses double counters for large products. Decimal literals pass directly to
`cat`. The integer helper keeps large counts in decimal notation. R stores
text containing NUL as raw bytes, so programs that read text use the
common library's byte-aware comparison and output routines.

```sh
python3 experiments/issue-57-session/controlled-python.py 955 5191 6131 | bun experiments/issue-57-session/probe-r.mjs r show
python3 experiments/issue-57-session/controlled-python.py | bun experiments/issue-57-session/probe-r.mjs r all
```

## Julia inputs

The [Julia port](priority/julia.mjs) puts the executable statements in
`main` so that counters updated inside loops belong to the same local scope.
Array access adds one to the Python index. A stepped range with literal
bounds uses an inclusive stop adjusted for the sign of the stride. Other
stepped loops snapshot the limit and stride before entering the loop.
The native probe uses the Julia executable on PATH and disables startup
files. The readback probe checks the translation into JavaScript and
executes it against the same observations.

```sh
python3 experiments/issue-57-session/controlled-python.py 439 | bun experiments/issue-57-session/probe-julia.mjs julia show
bun experiments/issue-57-session/probe-julia.mjs julia all < examples/rosetta/priority/controlled.jsonl
```

## Python editions

Rebuild [edition edits](priority/python-editions.jsonl) when changing a
priority page. Use Python 3.12 or later for generation. To run all native
checks, put `python2.7`, `python3.5`, `python3.12` and `python3.13` on PATH.

```sh
python3 experiments/issue-57-session/build-python-editions.py
python3 experiments/issue-57-session/build-python-editions.py --check
bun experiments/issue-57-session/probe-python-editions.mjs all
```

Python 3.12 and 3.13 run the original Python program. For Python 3.5 the
builder replaces formatted literals with concatenations and removes digit
separators. For 2.7 it also makes captured state explicit, uses byte-string
helpers for Unicode operations and spells identifiers in ASCII. Page 7361
therefore exercises an escaped name on 2.7. Its original Unicode name
remains in the three Python 3 programs. The edits address UTF-8 bytes in
the preceding version. Checks pin the revision and the source of each
step. No JavaScript program, expected result or translator output is used
to build them.

The probe checks each interpreter's version and behavior and compares
the meaning and output of the translation into JavaScript. Append page
numbers to check a subset. The priority jobs also check the reverse
direction and run both translation engines.

## Compile-time calculation and Code Golf

Run `bun --smol experiments/issue-89/compile-and-golf.mjs` with Python 3
available to check the task requirements beyond the shared output runs.

[Compile-time calculation](3157.json) uses a product of ten integer
literals. The probe checks that Bun with syntax minification enabled emits
only a call that prints the folded constant. It also inspects the compiled
Python instructions for the value of `math.factorial(10)` and checks that
no multiplication remains. These checks depend on the compiler and its
settings. JavaScript does not require this optimization, and this example
does not establish folding for loops, arbitrary calls or runtime inputs.
The other profiles check the numerical result only.

[Code Golf](14052.json) checks the exact nine bytes with no trailing
newline. The shared inputs use literals. The probe also runs two compact
Bun programs with empty environments and no input, one with a string and
one using only numeric bytes for the message. It reports their source
sizes without claiming a minimum. The numeric variant uses Bun and Buffer
APIs outside the shared translation cases.

## Programs

| Page                | Required behavior and input choices                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [3157](3157.json)   | Compute 10! from literal factors. Check constant folding with the separate Bun and Python probe.                                                                                            |
| [14052](14052.json) | Emit Code Golf without a newline. Check the literal-free Bun variant separately.                                                                                                            |
| [657](657.json)     | Return a boolean by trial division. Print 1 or 0 for each result, including negative inputs, zero, one, two, squares of primes and a product of distinct primes.                            |
| [1216](1216.json)   | Find the greatest element of a nonempty collection of runtime length. Include a singleton, negative values, ties and both endpoints.                                                        |
| [1390](1390.json)   | Compute the Ackermann function on nonnegative arguments through (3, 2). The expected rows for levels 0 through 3 are n+1, n+2, 2n+3 and 2^(n+3)−3.                                          |
| [1975](1975.json)   | Alternate Hofstadter female and male terms for indices 0 through 11. Two mutually recursive functions must reproduce a bottom-up table.                                                     |
| [7959](7959.json)   | Generate the first ten Figure-Figure R terms. Count every occurrence in the first 40 R and 960 S terms. Exactly 1,000 integers from 1 through 1,000 must occur once.                        |
| [7961](7961.json)   | Build Hofstadter Q iteratively for each argument. Show the first ten terms, term 1,000 and all 49,798 declines through term 100,000. The largest call starts with an empty cache.           |
| [9920](9920.json)   | Compute the greatest downward path sum of the four-row and eighteen-row triangles, plus a case where choosing the larger child greedily misses the best path. Each call owns a fresh array. |
| [11503](11503.json) | Count the water retained by each of the seven bar charts, an empty chart and a pit with a zero floor. Horizontal strips check the vertical scans.                                           |
| [14340](14340.json) | Compute the Sudan function on five small tuples, exercising both base cases and nested recursion. The closed form for level one checks the higher-level results.                            |
| [5982](5982.json)   | Match a prefix, a substring and a suffix, including an empty pattern and patterns longer than the input. The JavaScript program passes text through a shared helper.                        |
| [7241](7241.json)   | Strip a given set of characters from a string, including duplicates, empty sets and supplementary Unicode scalars.                                                                          |
| [7293](7293.json)   | Count disjoint occurrences. Advance by the full width of a match and define the count of an empty pattern as zero.                                                                          |
| [10225](10225.json) | Test equality and strict lexicographic order, including empty and singleton lists, duplicates, prefixes and non-BMP characters.                                                             |
| [10451](10451.json) | Build Stern–Brocot terms in pairs. Print the first 15 terms, first positions of 1 through 10 and 100, and the number of coprime neighbours among the first 1,000 terms.                     |
| [10475](10475.json) | Compute integer areas with Heron’s formula. Count primitive triangles with sides up to 200, sort by area, perimeter and largest side, and show the first ten and all with area 210.         |
| [11872](11872.json) | Start at 42, double the index whenever it is prime and advance by one on every iteration. Print 42 indexed primes with comma groups. Include small inputs and a grouping boundary.          |
| [21269](21269.json) | Enumerate all up-down permutations of sizes one through five. Compare the exact decimal counts through size 30 against an independent split at the maximum.                                 |
| [10522](10522.json) | Find a longest common contiguous substring, including supplementary characters and disjoint inputs.                                                                                         |
| [13641](13641.json) | Return a longest substring without repeated Unicode scalars, including ties, spaces and an empty input.                                                                                     |
| [10558](10558.json) | Longest common prefix of a list, including empty lists, exact matches and emoji.                                                                                                            |
| [12980](12980.json) | Longest common suffix, reading each word from its own end.                                                                                                                                  |
| [13055](13055.json) | Longest palindromic substring, selecting the first occurrence for equal lengths.                                                                                                            |
| [6587](6587.json)   | Levenshtein distance using unit insertion, deletion and replacement costs.                                                                                                                  |
| [13607](13607.json) | Find characters occurring once across the entire list and order them by Unicode scalar value.                                                                                               |
| [13614](13614.json) | Find characters occurring exactly once in every string, checking each frequency independently.                                                                                              |
| [9549](9549.json)   | Identify the shortest repeating unit, allowing a truncated final repetition after two full copies.                                                                                          |
| [14323](14323.json) | Use Knuth–Morris–Pratt to return the first scalar position of a match or −1 on failure.                                                                                                     |
| [1203](1203.json)   | Reconstruct a longest common subsequence. Advance in the second input when two continuations have equal lengths.                                                                            |
| [10409](10409.json) | Reverse the full phrase, each word or the order of the words.                                                                                                                               |
| [22666](22666.json) | Compute unrestricted Damerau–Levenshtein distance, including the two edits from CA to ABC.                                                                                                  |
| [14321](14321.json) | Search right to left with Boyer–Moore, checking both bad character and matching suffix shifts.                                                                                              |
| [2469](2469.json)   | Extract a fixed range, tail, prefix or region starting at a character or substring match.                                                                                                   |
| [6120](6120.json)   | Strip comments from each line. Keep whitespace before the first marker, as the specification permits.                                                                                       |
| [20283](20283.json) | Generate Lyndon words using Duval’s algorithm and check them against exhaustive rotation comparisons on small alphabets.                                                                    |
| [9740](9740.json)   | Append an exclamation mark to text, including an empty string, whitespace and supplementary characters.                                                                                     |
| [423](423.json)     | Copy text by value. Rust builds an independent owned buffer.                                                                                                                                |
| [7375](7375.json)   | Test both emptiness and its inverse. Spaces count as content.                                                                                                                               |
| [424](424.json)     | Increment a string of decimal digits, preserving leading zeros and carrying across arbitrary runs of nines.                                                                                 |
| [3160](3160.json)   | Recognize all 26 English letters regardless of ASCII case.                                                                                                                                  |
| [10065](10065.json) | Reverse words on each of ten 40-column lines, including blank lines.                                                                                                                        |
| [21333](21333.json) | Count distinct characters that occur twice in the current word and never in any other word.                                                                                                 |
| [11633](11633.json) | Find dictionary boundaries by working backwards. Prefer the earliest dictionary entry that allows a complete segmentation.                                                                  |
| [13953](13953.json) | Rank strings by descending Unicode scalar length, retaining the original order of ties.                                                                                                     |
| [13979](13979.json) | Join the decimal digits at corresponding positions of three lists.                                                                                                                          |
| [12639](12639.json) | Collapse adjacent equal characters. Report both the original and the shortened text with lengths.                                                                                           |
| [12643](12643.json) | Squeeze only the chosen character and preserve all other runs.                                                                                                                              |
| [1454](1454.json)   | Convert between a printable ASCII character and its decimal code.                                                                                                                           |
| [12615](12615.json) | Report the first repeated printable ASCII character, its two one-based positions and its hexadecimal code.                                                                                  |
| [12617](12617.json) | Report the first printable ASCII character that differs from the initial character, including its position and hexadecimal code.                                                            |
| [3171](3171.json)   | Interpolate the argument into a nursery rhyme, including a phrase and a supplementary character.                                                                                            |
| [10223](10223.json) | Tokenize escaped fields, preserving empty fields and distinguishing separators from escaped separators.                                                                                     |
| [8617](8617.json)   | Wrap words greedily at several widths. Keep long words intact and count Unicode scalars.                                                                                                    |
| [14027](14027.json) | Convert camel and snake case with ASCII case rules. Preserve non-ASCII characters.                                                                                                          |
| [1141](1141.json)   | Encode Roman numerals with subtractive pairs for values from 1 through 3,999.                                                                                                               |
| [6990](6990.json)   | Decode canonical Roman numerals in the same range.                                                                                                                                          |
| [7385](7385.json)   | Render nonnegative integers as binary digits, including zero.                                                                                                                               |
| [402](402.json)     | Print five zero-padded digits and three fractional digits from exact integer thousandths in the range 0 to 99,999,999.                                                                      |
| [13967](13967.json) | Classify each sentence using its punctuation. Include an unterminated final sentence.                                                                                                       |
| [1990](1990.json)   | Check both run-length encoding and decompression against an independent oracle.                                                                                                             |
| [2337](2337.json)   | Sort by building a max heap and removing its root. Check the full order, including negative numbers and repeated keys.                                                                      |
| [889](889.json)     | Merge adjacent runs from the bottom up, taking the left element first on ties.                                                                                                              |
| [10147](10147.json) | Reorder selected list elements while preserving unmatched positions. Consume each requested occurrence at most once.                                                                        |
| [20632](20632.json) | Classify contiguous decreases with positive drops and test values at the group boundaries.                                                                                                  |
| [12412](12412.json) | Report the first ten and the last ten of the first thousand terms of Van Eck’s sequence.                                                                                                    |
| [14395](14395.json) | Generate the Klarner–Rado sequence and check its first hundred terms, then terms 1,000 and 10,000.                                                                                          |
| [12037](12037.json) | Generate Recamán’s sequence and find the first repeated value within a given bound.                                                                                                         |
| [5320](5320.json)   | Compress runs of three or more consecutive signed integers into inclusive ranges.                                                                                                           |
| [5321](5321.json)   | Expand the corresponding ranges, distinguishing a minus sign from a range separator.                                                                                                        |
| [10834](10834.json) | Display signed linear combinations, omitting zero terms and unit coefficients.                                                                                                              |
| [9408](9408.json)   | Order nonnegative integers to maximize their concatenation within the exact integer range of JavaScript.                                                                                    |
| [18628](18628.json) | Update the inventory sequence as each new count is added, including counts from the current row.                                                                                            |
| [377](377.json)     | Split text on commas and join the tokens with dots, retaining empty fields and Unicode text.                                                                                                |
| [4334](4334.json)   | Find the common directory prefix on complete path components using a caller-supplied separator.                                                                                             |
| [9292](9292.json)   | Reconstruct a shortest common supersequence. Prefer the second input when two continuations have equal lengths.                                                                             |
| [11320](11320.json) | Sort dotted object identifiers by numeric component, including components too large for machine integers.                                                                                   |
| [6436](6436.json)   | Shuffle characters to minimize unchanged positions. Check the optimum against the most frequent character’s multiplicity.                                                                   |
| [10271](10271.json) | Match literal extensions with ASCII case folding, including multipart suffixes such as tar.bz2.                                                                                             |
| [10666](10666.json) | Break elapsed seconds into weeks, days, hours, minutes and seconds, omitting zero components.                                                                                               |
| [11844](11844.json) | Extract text between delimiters and preserve adjacent whitespace, testing both forms of the ambiguous third example.                                                                        |
| [20275](20275.json) | Factor text into Lyndon words in Duval’s left-to-right order, including repeated factors and decreasing input.                                                                              |
| [9741](9741.json)   | Prepend a literal to a string by assignment and as an expression.                                                                                                                           |
| [11753](11753.json) | Find the shortest distinguishing prefix width for each row, including empty and Unicode controls.                                                                                           |
| [11752](11752.json) | Expand command words using upper-case letters to mark the minimum prefix.                                                                                                                   |
| [11751](11751.json) | Expand command words with explicit prefix lengths and reject unknown or overly short tokens.                                                                                                |
| [11907](11907.json) | Minimize the scalar multiplication count for a chain of matrices and reconstruct a complete optimal parenthesization.                                                                       |
| [9524](9524.json)   | Align strings at minimum edit cost, preferring substitution, deletion and insertion in that order on ties.                                                                                  |
| [11965](11965.json) | Generate Kolakoski prefixes using different symbol cycles. Check the lengths of complete runs.                                                                                              |
| [20278](20278.json) | Generate Sturmian words by comparing grid crossings. Check bounded irrational prefixes against an independent floor calculation.                                                            |
| [13556](13556.json) | Find integers whose binary digits consist of two identical blocks.                                                                                                                          |
| [11937](11937.json) | Count stones matching a case-sensitive collection of jewels.                                                                                                                                |
| [5859](5859.json)   | Find every index with equal sums on the left and right.                                                                                                                                     |
| [18956](18956.json) | Decorate values with sort keys and preserve input order among ties.                                                                                                                         |
| [8727](8727.json)   | Generate Fibonacci sequences with a variable number of preceding terms.                                                                                                                     |
| [13483](13483.json) | Generate the Padovan family of recurrence sequences.                                                                                                                                        |
| [1090](1090.json)   | Draw Sierpinski carpet rows using ternary coordinates.                                                                                                                                      |
| [250](250.json)     | Generate ordered Tower of Hanoi moves recursively.                                                                                                                                          |
| [1018](1018.json)   | Render the beer countdown with singular and empty cases.                                                                                                                                    |
| [9835](9835.json)   | Generate the cumulative verses of The Twelve Days of Christmas.                                                                                                                             |
| [6183](6183.json)   | Read CSV and escape the resulting HTML table cells.                                                                                                                                         |
| [1450](1450.json)   | Align columns in left, right and center modes.                                                                                                                                              |
| [21712](21712.json) | Rotate initial consonants and preserve word boundaries for Pig Latin.                                                                                                                       |
| [14162](14162.json) | Score exact letters before allocating remaining duplicate matches.                                                                                                                          |
| [1035](1035.json)   | Convert between positional numeral systems in both directions.                                                                                                                              |
| [13804](13804.json) | Count distinct powers without losing integer precision.                                                                                                                                     |
| [10079](10079.json) | Group digit runs with recursive defaults, delimiters and preserved surrounding text.                                                                                                        |
| [18712](18712.json) | Find undulating numbers in bases ten and seven.                                                                                                                                             |
| [12252](12252.json) | Enumerate English number names that contain no letter e.                                                                                                                                    |
| [14176](14176.json) | Test consecutive digit products, list values below 100 and find the maximum. Count every digit length and the combined total.                                                               |
| [18523](18523.json) | Render ASCII controls by name.                                                                                                                                                              |
| [11893](11893.json) | Build rhyming verses with special handling of initial consonants.                                                                                                                           |
| [14298](14298.json) | Transliterate English text with Greek letters.                                                                                                                                              |
| [13563](13563.json) | Collect distinct decimal palindromes.                                                                                                                                                       |
| [12579](12579.json) | Count elapsed days across leap years and century boundaries.                                                                                                                                |
| [12118](12118.json) | Eliminate possible birthdays using the remaining months and days.                                                                                                                           |
| [6763](6763.json)   | Build an HTML table with headers and numbered rows.                                                                                                                                         |
| [10230](10230.json) | Compare rankings under different rules for ties.                                                                                                                                            |
| [1535](1535.json)   | Select the highest ranks per group.                                                                                                                                                         |
| [13300](13300.json) | Merge and aggregate data with shared keys.                                                                                                                                                  |
| [13010](13010.json) | Sort the children of every node in an outline.                                                                                                                                              |
| [2564](2564.json)   | Flatten nested lists in traversal order.                                                                                                                                                    |
| [9041](9041.json)   | Convert permutations to and from lexicographic ranks.                                                                                                                                       |
| [7029](7029.json)   | Enumerate and count derangements with exact decimal output for order 20.                                                                                                                    |
| [7988](7988.json)   | Evaluate postfix expressions for every row of a truth table.                                                                                                                                |
| [13091](13091.json) | Merge, split and remove ranges at interval boundaries.                                                                                                                                      |
| [6730](6730.json)   | Split by ordered delimiters, recording matched text and character positions.                                                                                                                |
| [9746](9746.json)   | Format word lists of different lengths with commas and a final conjunction.                                                                                                                 |
| [18559](18559.json) | Count overlapping character groups.                                                                                                                                                         |
| [10551](10551.json) | Apply a variable list of divisibility and word rules in order.                                                                                                                              |
| [13886](13886.json) | Conjugate regular Latin verbs in the present active.                                                                                                                                        |
| [9861](9861.json)   | Check whether letter blocks can form a word without reuse.                                                                                                                                  |
| [10165](10165.json) | Encode and decode a symbol stream by moving the last symbol to the front.                                                                                                                   |
| [6797](6797.json)   | Convert between binary and Gray code.                                                                                                                                                       |
| [11571](11571.json) | Check the Chinese zodiac cycle including Han labels.                                                                                                                                        |
| [2758](2758.json)   | Encode ASCII names with Soundex.                                                                                                                                                            |
| [10921](10921.json) | Compare spellings using Jaro similarity.                                                                                                                                                    |
| [12993](12993.json) | Check Jaro-Winkler distances to six decimal places on a small dictionary.                                                                                                                   |
| [9571](9571.json)   | Read English number names.                                                                                                                                                                  |
| [8196](8196.json)   | Convert postfix expressions to infix notation.                                                                                                                                              |
| [8194](8194.json)   | Trace operators and output in the shunting-yard algorithm.                                                                                                                                  |
| [1396](1396.json)   | Spell English cardinal numbers, including negative values.                                                                                                                                  |
| [11743](11743.json) | Convert cardinal values into English ordinal names.                                                                                                                                         |
| [11767](11767.json) | Follow the letter counts in Four is magic.                                                                                                                                                  |
| [401](401.json)     | Convert ASCII letters between upper and lower case.                                                                                                                                         |
| [117](117.json)     | Recognize signed decimal numerals under a shared grammar.                                                                                                                                   |
| [8971](8971.json)   | Substitute gendered English words from a finite lexicon with a possessive heuristic.                                                                                                        |
| [9814](9814.json)   | Rank five-card hands across card spellings and up to two jokers.                                                                                                                            |
| [12027](12027.json) | Transform and restore text with the Burrows–Wheeler transform, reserving `$` for termination.                                                                                               |
| [14299](14299.json) | Look up periodic table positions by atomic number.                                                                                                                                          |
| [12606](12606.json) | Calculate table spans for an outline with four-space indentation.                                                                                                                           |
| [13386](13386.json) | Count sample values in intervals with supplied boundaries.                                                                                                                                  |
| [6636](6636.json)   | Apply every column of the printer troubleshooting decision table.                                                                                                                           |
| [21012](21012.json) | Evaluate lunar sums, products, factorials, even numbers and squares through the first decrease.                                                                                             |
| [18606](18606.json) | Group anagrams of English cardinal numbers from 0 to 1,000.                                                                                                                                 |
| [7713](7713.json)   | Find disjoint pairs of rearranged labels in each of the two supplied lists.                                                                                                                 |
| [8353](8353.json)   | Fill a Hidato grid with consecutive neighbors in any of eight directions.                                                                                                                   |
| [10175](10175.json) | Connect Numbrix clues by orthogonal steps.                                                                                                                                                  |
| [10179](10179.json) | Extend a constrained knight’s tour through the supplied cells.                                                                                                                              |
| [10176](10176.json) | Solve the Hopido board using its two allowed jump distances.                                                                                                                                |
| [7183](7183.json)   | Visit each square of the board exactly once with knight moves.                                                                                                                              |
| [3787](3787.json)   | Select items once to maximize value under the weight limit.                                                                                                                                 |
| [3791](3791.json)   | Respect per-item stock limits and reconstruct the bounded knapsack selection.                                                                                                               |
| [3859](3859.json)   | Solve the supplied continuous knapsack using exact 100 g units. An independent greedy calculation checks the optimum.                                                                       |
| [13943](13943.json) | Maximize the product of adjacent entries in all four grid directions.                                                                                                                       |
| [10078](10078.json) | Enumerate legal block placements for the given row clues.                                                                                                                                   |
| [2401](2401.json)   | Complete the supplied Sudoku by iterative search.                                                                                                                                           |
| [6441](6441.json)   | Generate a connected maze by seeded depth-first traversal.                                                                                                                                  |
| [6449](6449.json)   | Recover a path through a supplied maze and check the distance.                                                                                                                              |
| [11535](11535.json) | Compare A\* traversal with a shortest-path reference on weighted grids, unreachable targets and the eight puzzle.                                                                           |
| [6124](6124.json)   | Remove delimited block comments using the supplied delimiters.                                                                                                                              |
| [9625](9625.json)   | Scale decimal values into Unicode sparkline bars.                                                                                                                                           |
| [5428](5428.json)   | Check matching stability and identify blocking pairs after a partner exchange.                                                                                                              |
| [18433](18433.json) | Solve SEND + MORE = MONEY using distinct digits and nonzero leading digits.                                                                                                                 |
| [10580](10580.json) | Find the number of perfect out-shuffles that restore decks up to 10,000 cards.                                                                                                              |
| [11579](11579.json) | Find strongly connected components by Tarjan’s algorithm.                                                                                                                                   |
| [11581](11581.json) | Find strongly connected components by Kosaraju’s algorithm.                                                                                                                                 |
| [21051](21051.json) | Verify Gabow’s partition against mutual reachability.                                                                                                                                       |
| [18171](18171.json) | Calculate the boustrophedon transform of integer sequences.                                                                                                                                 |
| [18610](18610.json) | Check the binomial transform and its inverse.                                                                                                                                               |
| [20284](20284.json) | Generate Euclidean rhythms for the supplied beat and pulse counts.                                                                                                                          |
| [20575](20575.json) | Test for balanced counts of a, b and c in each supplied string.                                                                                                                             |
| [2998](2998.json)   | Align decimal digits in a stem-and-leaf plot.                                                                                                                                               |
| [12964](12964.json) | Stabilize an Abelian sandpile and verify its identity.                                                                                                                                      |
| [2311](2311.json)   | Order VHDL dependencies and reject cycles.                                                                                                                                                  |
| [5919](5919.json)   | Determine a build order for the selected target and its prerequisites.                                                                                                                      |
| [552](552.json)     | Multiply positive, zero and negative arguments.                                                                                                                                             |
| [1180](1180.json)   | Exit an indefinite loop after printing ten integers with separators.                                                                                                                        |
| [1595](1595.json)   | Check string concatenation leaves the original binding unchanged.                                                                                                                           |
| [10805](10805.json) | Read the length of a string array.                                                                                                                                                          |
| [6667](6667.json)   | Distinguish three dog names stored under case-sensitive identifiers.                                                                                                                        |
| [7361](7361.json)   | Read and update Greek identifiers with distinct case.                                                                                                                                       |
| [10143](10143.json) | Generate Chess960 starting ranks from eleven seeds. Independently check all 960 ranks can be reached.                                                                                       |
| [10882](10882.json) | Generate seeded chess positions in FEN placement notation. Check the rules for placing pieces and reachability of counts from 2 through 32.                                                 |
| [10359](10359.json) | Search a triangular board for peg jumps between selected starting and ending holes. Replay every move against the occupied holes.                                                           |
| [9677](9677.json)   | Estimate crossing probabilities on a 10×10 bond grid for eleven wall probabilities, including both boundary walls. Compare 100 seeded trials per probability with flood fill.               |
| [9679](9679.json)   | Check filled-site crossings on a 15×15 grid over eleven probabilities with 100 seeded trials each.                                                                                          |
| [9683](9683.json)   | Compare measured mean run densities with p(1−p) for three sizes from 10 to 1,000, five probabilities and 100 trials per pair.                                                               |
| [7530](7530.json)   | Exercise warmup and wraparound in the 55-cell xpat2 subtractive generator.                                                                                                                  |
| [8804](8804.json)   | Shuffle and partition red, white and blue flags. Include a reversed sorted input and print the initial and final sequences and order check.                                                 |
| [7984](7984.json)   | Compare the final 100×100 Langton ant board and three smaller boards after exit with a sparse simulation.                                                                                   |
| [8892](8892.json)   | Compare leaves of prefix-encoded binary trees in lockstep.                                                                                                                                  |
| [1952](1952.json)   | Build stable Huffman tables for the sample sentence, Unicode, a single symbol and empty text.                                                                                               |
| [12398](12398.json) | Generate two random Latin squares of order five and two smaller examples using one draw per cell.                                                                                           |
| [12448](12448.json) | Print all four reduced Latin squares of order four and enumerate up to order six with 9,408 reduced forms and 812,851,200 total.                                                            |
| [13998](13998.json) | Solve two 7×8 domino puzzles. Check each pair of arrows for adjacency, complete coverage and 28 distinct tiles. The optional count of all solutions is outside this check.                  |
| [1456](1456.json)   | Compare target and observed probabilities as exact fractions over one million weighted selections.                                                                                          |
| [8314](8314.json)   | Turn six LF-delimited text samples into XHTML paragraphs with escaped text and line breaks.                                                                                                 |
| [8192](8192.json)   | Enumerate assignments satisfying all 15 clues. Print the unique solution, the German zebra owner and all five households.                                                                   |
| [9712](9712.json)   | Apply Vogel’s method to the 4×5 allocation costing £3,100 and two smaller plans. Check balanced row and column sums.                                                                        |
| [19517](19517.json) | Shuffle 81 distinct Set cards and identify every matching triple by index in deals of three, twelve and fifteen cards.                                                                      |
| [9242](9242.json)   | Find and check Set puzzles with four sets among nine cards and six among twelve.                                                                                                            |
| [1778](1778.json)   | Compare long products of digit arrays with arbitrary-precision integers, including the square of 2⁶⁴.                                                                                       |
| [11612](11612.json) | Check fourth Kronecker powers of Vicsek, carpet and H tiles against block substitution.                                                                                                     |
| [10589](10589.json) | Eliminate possibilities after each sum and product clue. Recover 4 and 13 and test other bounds.                                                                                            |
| [6651](6651.json)   | Compare mean differences for 92,378 permutation assignments and report exact percentages.                                                                                                   |
| [13455](13455.json) | Generate two histograms of a V-shaped distribution, with 10,000 draws each in 11 and 20 bins.                                                                                               |
| [9167](9167.json)   | Compare simulated and analytic lengths to the first repeat for sizes 1 through 20 over 10,000 trials each.                                                                                  |
| [12623](12623.json) | Compare random searches with permutation cycles for 100, 10 and 2 prisoners over 3,000 trials.                                                                                              |
| [12290](12290.json) | Verify peaceful queen armies of four on 5×5 and nine on 8×8, a 3×3 example and an impossible 2×2 board. Larger stretch cases remain outside this check.                                     |
| [13032](13032.json) | Enumerate all ordered triples and quadruples of non-transitive dice, including rotations.                                                                                                   |
| [9685](9685.json)   | Estimate mean cluster density at p=0.5 over five trials each for sizes 10, 15, 100 and 1,000. Check against flood fill. The optional plot is outside this check.                            |
| [12485](12485.json) | Compute unsigned Stirling numbers of the first kind for rows 1 through 12 and the exact row maximum at 100.                                                                                 |
| [12486](12486.json) | Compute Stirling numbers of the second kind for rows 1 through 12 and the exact row maximum at 100.                                                                                         |
| [12487](12487.json) | Compute unsigned Lah numbers for rows 1 through 12 and the exact row maximum at 100.                                                                                                        |
| [12442](12442.json) | Check Bell numbers 0 through 15, 49 and 50 against binomial sums.                                                                                                                           |
| [13569](13569.json) | Find the least nonnegative exponent whose power of six contains each decimal fragment from 0 through 21. Check the full powers using BigInt.                                                |
| [13582](13582.json) | Find the smallest positive k such that k raised to k contains each decimal fragment from 0 through 50. Check each full power using BigInt.                                                  |
| [13947](13947.json) | Enumerate all three- through nine-digit numbers equal to the sum of their digits raised to the number of digits.                                                                            |
| [9987](9987.json)   | List the first 25 decimal narcissistic numbers starting with zero and check the single-term case.                                                                                           |
| [12270](12270.json) | Check Mian–Chowla terms 1 through 30 and 91 through 100 using distinct positive pairwise differences.                                                                                       |
| [13279](13279.json) | Check Ulam terms 1, 2, 3, 7, 10, 50, 100 and 500 using a two-pointer search for unique sums.                                                                                                |
| [14397](14397.json) | Compute the first 32 Riordan numbers and bound digit counts at indices 999, 1000, 9999 and 10000. Compare with exact counts from Motzkin numbers.                                           |
| [13099](13099.json) | Verify exact partition counts at 0, 1, 2, 4, 10, 100, 1000 and 6666 by series division using Jacobi’s identity.                                                                             |
| [9508](9508.json)   | Check the first 25 partition rows grouped by largest part against counts by number of parts. Compute G at 23, 123, 1234 and 12345 exactly.                                                  |
| [13653](13653.json) | Generate 1, 2 and 10 terms of Sylvester’s sequence and sum their reciprocals as exact fractions.                                                                                            |
| [18429](18429.json) | Compute simplex numbers for indices 0 through 30 in dimensions 2, 3, 4 and 12. Verify 12 inverse results truncated to millionths using exact integer bounds.                                |
| [3967](3967.json)   | Check Hofstadter–Conway ratio maxima on dyadic intervals from [2, 4] through 2²⁰ and find the last index with ratio at least 0.55.                                                          |
| [13068](13068.json) | Find the first 200 positive integers with equal decimal rises and falls and select the ten-millionth using suffix counts.                                                                   |
| [18409](18409.json) | Count all 20,457 decimal polydivisible numbers including zero by length. Report the largest and both pandigital sets using digits 1–9 and 0–9.                                              |
| [12798](12798.json) | List esthetic numbers at one-based ranks 4b through 6b in each base b from 2 through 16 and in decimal ranges 1000–9999 and 100000000–130000000.                                            |
| [12735](12735.json) | Find the first 30 and 100 Yellowstone terms. Compare the Euclidean search with explicit common-factor tests.                                                                                |
| [12040](12040.json) | List ten EKG terms for starts 2, 5, 7, 9 and 10. Identify convergence for starts 5 and 7 by comparing their previous terms and sets of used values.                                         |
| [14289](14289.json) | List the first 100 arithmetic numbers. Find terms 1000 and 10000 and count composites through each requested rank.                                                                          |
| [18201](18201.json) | Check proper-divisor products against cubes for the first 50 matches and ranks 500, 5000 and 50000, counting unity first.                                                                   |
| [12164](12164.json) | Find the first 20 perfect totient numbers. Check the iterated totient sums against prime-factor calculations.                                                                               |
| [12630](12630.json) | List the first 30 gapful numbers and the first 15 and 10 starting at one million and one billion respectively.                                                                              |
| [12635](12635.json) | For each final digit 1 through 9, list palindromic gapful numbers at ranks 1–20, 86–100 and 991–1000.                                                                                       |
| [12756](12756.json) | Find the smallest multiple written with decimal digits 0 and 1 for all 34 inputs, including the stretch cases through 4878.                                                                 |
| [10285](10285.json) | Count chains of squared decimal digits reaching 89 below powers of ten with exponents 1, 2, 6 and 8. Check by counting digit multisets.                                                     |
| [13299](13299.json) | Generate the first 20 Calkin–Wilf fractions and find the positions of 9/4, 83116/51639, 1 and 1/5.                                                                                          |
| [12254](12254.json) | List fusc numbers at indices 0 through 60 and the first occurrence of each decimal length through index 65535, with comma grouping.                                                         |
| [12667](12667.json) | Find shortest paths to one from 1 through 10 and worst cases through 2000 and 20000 using divisors 2 and 3 with subtractors 1 and 2 separately.                                             |
| [3965](3965.json)   | Check complete hailstone trajectories for 1 and 27 and identify the longest trajectory starting below 100000.                                                                               |
| [10013](10013.json) | List Ludic numbers at ranks 1–25 and 2000–2005, count terms through 1000 and find every triplet below 250.                                                                                  |
| [12509](12509.json) | List the first 50 humble numbers and count each decimal length from 1 through 9 by merging multiples of 2, 3, 5 and 7.                                                                      |
| [14006](14006.json) | Find the largest gap between adjacent primes below 100 and one million.                                                                                                                     |
| [14015](14015.json) | List every adjacent prime pair below one million whose gap is a perfect square greater than 36.                                                                                             |
| [13555](13555.json) | Find the earliest longest runs of consecutive primes below one million with strictly increasing and strictly decreasing gaps.                                                               |
| [12982](12982.json) | Count twin prime pairs strictly below seven bounds, including 5 through 8 and 100000.                                                                                                       |
| [12339](12339.json) | Report the first group, last group and count for six ordered patterns of consecutive prime gaps below one million.                                                                          |
| [12095](12095.json) | Count prime groups of size 2 through 5 spaced six apart below 1000035. List the last five groups per size and the last ten primes with no neighbor six away.                                |
| [13498](13498.json) | List Erdős primes below 2500 and verify rank 7875 below one million. Count 2 to agree with the specified rank, excluding only prime remainders.                                             |
| [18189](18189.json) | Find the first 50 de Polignac numbers including unity and check ranks 1000 and 10000 by marking prime-plus-power sums.                                                                      |
| [10055](10055.json) | List the first 20 emirps and those from 7700 through 8000, then find the ten-thousandth.                                                                                                    |
| [18173](18173.json) | List the first 50 Honaker primes and their one-based positions, comparing the decimal digit sums of each prime and its index.                                                               |
| [18397](18397.json) | Show the first 30 consecutive prime pairs with identical digit counts and the total through each power of ten from one thousand to ten million.                                             |
| [12038](12038.json) | List long primes through 500 and count them through each doubling to 64,000. Check the halfway remainder using decimal long division and compare with three remainder-based sources.        |
| [13749](13749.json) | List Wilson order and prime pairs by increasing prime and decreasing order from 11 to 1, followed by the total, for primes below 18 and 11,000.                                             |
| [18410](18410.json) | Find the largest prime anagram group below each power of ten from 1000 to one million. Compare counts and extrema with sorted digit groups.                                                 |
| [18063](18063.json) | Expand Pritchard wheels through 150. Check smaller limits including prime squares and partial wheels.                                                                                       |
| [18527](18527.json) | Find the longest consecutive run of primes with prime sum for term bounds 10, 100 and 200. Allow sums above the term bound.                                                                 |
| [13844](13844.json) | Check the first 100 Ramanujan primes and ranks 1000 and 10000 against changes in the count of primes in (x/2, x].                                                                           |
| [18653](18653.json) | Order the first 100 Eisenstein primes by norm and coordinates, using exact complex values in the basis 1, ω. Check against products of nonunits.                                            |
| [11108](11108.json) | Find all Smith numbers below 10000 and check the example 166 by summing the digits of repeated prime factors.                                                                               |
| [14127](14127.json) | List the first 30 Ruth–Aaron pairs by their starting values for both distinct prime divisors and prime factors with multiplicity.                                                           |
| [18388](18388.json) | List all sphenic numbers below 1000 and all consecutive sphenic triples below 10000. Check against products of three distinct primes.                                                       |
| [14182](14182.json) | List the first 50 Duffinian numbers and first 15 Duffinian triples by comparing each composite with its divisor sum.                                                                        |
| [12802](12802.json) | Find magnanimous numbers at ranks 1–45 and 241–250 by testing every decimal split, including splits with a leading zero on the right.                                                       |
| [18492](18492.json) | List Calmo numbers below 1000 with at least one triple of nontrivial divisors. Test each successive group of three for a prime sum.                                                         |
| [12479](12479.json) | Find all factorions in bases 9 through 11 and those through 1499999 in base 12. Verify counts and values by enumerating achievable factorial sums.                                          |
| [18693](18693.json) | List the first 50 Jordan–Pólya numbers and find the largest below 100 million. Verify the ordered merge against a set of products of factorials.                                            |
| [21357](21357.json) | Find the first three-letter and two-letter subsequences of each of six words whose pairwise character code differences are prime.                                                           |
| [21361](21361.json) | Count distinct subsequences of two or more letters with pairwise prime differences. Include repeated letters and empty input.                                                               |
| [12990](12990.json) | Suggest completions from a local English dictionary by normalized Levenshtein similarity, with percentages rounded to two decimal places.                                                   |
| [9295](9295.json)   | Check equality, inequality and order by Unicode scalar value before and after ASCII case folding. Include numeric strings, prefixes and non-ASCII text.                                     |
| [9670](9670.json)   | Build the lowercase ASCII alphabet from three pangrams by sorted insertion. Report incomplete input.                                                                                        |
| [10038](10038.json) | Extract ordered uppercase and lowercase Latin alphabets from mixed-case pangrams by comparing Unicode scalars.                                                                              |
| [10508](10508.json) | Find words that share phone keypad sequences in four local word lists embedded as data URLs. Count collisions and retain long sequences.                                                    |
| [20173](20173.json) | Encode and decode GSTrans byte strings across all 256 byte values using integer lists. Check paired quotes and invalid or incomplete escapes.                                               |
| [18312](18312.json) | Convert CSV records to TSV with doubled backslashes and malformed tails. Pass individual scalars in a list with an empty element representing NUL.                                          |
| [18844](18844.json) | Match the last letter of each English number name to the next name’s first letter. Show the first 50, ranks 1000 and 10000 and final digit counts at both ranks.                            |
| [21041](21041.json) | Count fractional digits of e by value through 4,000 places. Compare a five-digit spigot with exact bounds from rational partial sums.                                                       |
| [9653](9653.json)   | Tabulate Fibonacci word lengths and entropy in bits per symbol to four decimal places through rank 37, using symbol counts under concatenation.                                             |
| [12373](12373.json) | Find the first perfect square containing every digit in bases 2 through 12, allowing repetitions. Print each square in its own base.                                                        |
| [18416](18416.json) | List root and square pairs followed by the count in bases 2 through 12. Each square must contain every nonzero digit once and no zero.                                                      |
| [10060](10060.json) | Find the first six common binary and ternary palindromes including zero. Compare mirrored ternary prefixes with an independent binary generator.                                            |
| [13690](13690.json) | Show 50 decimal cyclops numbers in each of four categories. Include zero in the ordinary sequence and check prime, blind prime and palindromic prime variants.                              |
| [10070](10070.json) | Print Farey fractions for orders 1 through 11 and count them at each hundred through 1000. Check by sorting reduced fractions and summing totients.                                         |
| [14383](14383.json) | List the first 40 pan-base nonprime strings and the first 20 odd ones. Count through 1000 excluding 1 and show odd and even percentages.                                                    |
| [10310](10310.json) | Count digit-square chains reaching 89 for lengths 1, 2, 7, 8, 11 and 14. Compare weighted combinations with repetition against sums over ordered positions.                                 |
| [14143](14143.json) | Find the first 50 generalized Curzon numbers for each even base from 2 through 10. Compare repeated multiplication against exact powers.                                                    |
| [12478](12478.json) | Find the first 20 ordinary, odd and prime Brazilian numbers. Verify repeated digits by generating multiples of repunits.                                                                    |
| [12002](12002.json) | List square-free integers from 1 through 145 and from one trillion through one trillion plus 145. Count through each power of ten from 100 to one million.                                  |
| [10067](10067.json) | Compute left factorials for 0–10 and by tens through 110. Bound decimal lengths by thousands through 10,000 and verify by exact factorial sums.                                             |
| [13492](13492.json) | Show superfactorials, hyperfactorials and alternating factorials through 9 and exponential factorials through 4. Invert factorials through 10! and reject 119.                              |
| [13808](13808.json) | Compute steps to 1, peak and first peak index for Juggler sequences starting at 20–39. Use base-100 arithmetic for cubes and verify with exact integer square roots.                        |
| [13672](13672.json) | Average the zero-digit proportions of factorials through 6, 25, 100, 1000 and 10000. Use four-digit groups and check rounding to eight places.                                              |
| [14103](14103.json) | Generate the first 20 Cullen and Woodall numbers by doubling the power of two at each step and applying opposite offsets.                                                                   |
| [12364](12364.json) | Report odd abundant numbers and proper divisor sums for the first 25, the 1000th and the first above one billion.                                                                           |
| [13458](13458.json) | Compare 64 Padovan terms with a fixed-point floor formula. Show the first ten L-system strings and verify the first 32 lengths.                                                             |
| [5780](5780.json)   | Find the largest left- and right-truncatable primes below one million. Include smaller strict limits and exclude digits equal to zero.                                                      |
| [12819](12819.json) | List the first 19 circular primes using only the smallest rotation in each class. The shared fixed-width implementation omits larger repunits.                                              |
| [12655](12655.json) | Find the first 35 and the 600th composite that cannot become prime by replacing one decimal digit. Include replacements that introduce a leading zero.                                      |
| [7255](7255.json)   | Show every decimal Kaprekar number below 10000 and test smaller binary and base-17 ranges. Permit zero-padded suffixes but reject all-zero parts.                                           |
| [10467](10467.json) | Classify aliquot sequences for all required seeds plus 95. Retain the first repeated term and stop after 16 terms or above the specified value limit.                                       |
| [18275](18275.json) | Find positive even numbers missing from sums of two twin primes through 5000 and 10000. Check both conventions for 1 and allow a prime to be used twice.                                    |
| [12738](12738.json) | Report counts and the first and last five k-powerful numbers through 10^k for k from 2 through 10. Compare sorted product sets with independent choices of prime exponents.                 |
| [21042](21042.json) | Find the first 25 and first 50 consecutive pairs with equal divisor sums. Keep the previous sum at block boundaries.                                                                        |
| [11549](11549.json) | Show all signed expressions for 100 and check the missing target 211. Include the most common nonnegative sum, its frequency, the lowest missing positive sum and the ten highest.          |
| [12523](12523.json) | Cancel a shared digit in proper fractions with two, three or four digits per side. Show up to twelve examples and totals by digit for each width.                                           |
| [9856](9856.json)   | Compute the subtotal, tax and total in exact cents for the four-quadrillion-item bill. Check half-cent rounding, zero quantities and tax rates of zero and 100 percent.                     |
| [8195](8195.json)   | Show each RPN token and the resulting stack in exact fractions. Use unsigned integer literals, nonzero divisors and nonnegative integer exponents.                                          |
| [8009](8009.json)   | Count ASCII word tokens including keywords in Python and JavaScript snippets without comments or strings. Select the ten most frequent with ties in first-seen order.                       |
| [12495](12495.json) | Find the first 50 Pierpont primes of each kind with a shared merge. The 250th terms require larger integers.                                                                                |
| [18181](18181.json) | Report n, the least nonnegative exponent m and the prime n × 2^m + 1 through n = 45. The optional ranges exceed fixed width at n = 47.                                                      |
| [3001](3001.json)   | Parse and execute all five Markov rulesets. Include tabs, comments, Unicode, leftmost match and deletion. Inputs use valid rules and terminating runs.                                      |
| [10775](10775.json) | Classify starts from 1 through 10000 after 500 reverse additions. Print seed count and list, related count and palindromic candidates. Verify joins against full paths.                     |
| [12513](12513.json) | Show the first 25 N-smooth numbers for primes through 29, three from term 3000 for 3 through 29, and twenty from term 30000 for 503, 509 and 521.                                           |
| [13066](13066.json) | Find the first 50 self numbers and confirm term 100000000 by counting overlaps between shifted blocks. The optional Mersenne case is outside this decimal range.                            |
| [7671](7671.json)   | Find every longest summarize-and-say orbit for positive seeds below one million. Show its length and each distinct term for every winning permutation.                                      |
| [12282](12282.json) | Show the first 25 weird numbers. Check that the proper divisor sum exceeds n and that no subset sums to n.                                                                                  |
| [12489](12489.json) | Find the first 220 Zumkeller numbers and the first 40 odd ones. The optional search excluding odd multiples of five exceeds the 20000 bound.                                                |
| [12163](12163.json) | Tabulate totients through 25 and count primes through successive powers of ten up to 100000.                                                                                                |
| [12316](12316.json) | Compute the first fifteen terms of the sequence whose nth term is the nth positive integer with n divisors. Check the 20-digit term exactly.                                                |
| [7936](7936.json)   | Read and pretty-print nested S-expressions with signed integers, decimals of up to 14 digits, symbols and unescaped quoted atoms.                                                           |
| [7991](7991.json)   | Compute a × (b − c) in balanced ternary. Check signed conversions and detect decimal results outside the safe integer range.                                                                |
| [12132](12132.json) | Render decimal and binary suffixes with exact half-up rounding, including boundary values and a googol.                                                                                     |
| [12125](12125.json) | Expand six lines of named and stacked numerical suffixes and multifactorials, including 0!.                                                                                                 |
| [10006](10006.json) | List the first 25 positive integers expressible as a sum of two positive cubes in at least two ways. Include every pair for each integer.                                                   |
| [9850](9850.json)   | Compute Hickerson numbers for n from 1 through 18 in base 1000 with 48 decimal digits of working precision. Compare 12 decimal places against logarithm bounds.                             |
| [439](439.json)     | Read two positive dimensions on separate lines, allocate independent rows, store their sum in the last cell and read it and the top cell in its column. Include single rows and columns.    |
| [4486](4486.json)   | Sum two signed integers on one line. Cover multiple spaces, both endpoints, explicit plus signs and a final line without a newline.                                                         |
| [9809](9809.json)   | Read the row count and print one sum for each pair. The zero-count case produces no output.                                                                                                 |
| [9863](9863.json)   | Pass each counted input line to an output function. Preserve spaces, empty lines, non-BMP characters and combining marks.                                                                   |
| [14232](14232.json) | Initializing once finds equal neighbors at 2 and 5. Resetting on every iteration gives a blank line. Python reassigns the local without a separate loop scope.                              |
| [5191](5191.json)   | Load a UTF-8 file into one string and print it. Preserve CRLF, blank lines, a final newline, combining marks, NUL and non-BMP characters.                                                   |
| [10848](10848.json) | Create a UTF-8 file and replace a longer file with shorter and empty strings. Check the exact bytes, including NUL and CRLF.                                                                |
| [5351](5351.json)   | Trace both functions for all four pairs of Boolean arguments. Check which calls short-circuit and print both results as bits.                                                               |
| [2437](2437.json)   | Set and retrieve a value in three slots. Append the saved value and a literal to growable storage, then read both values and the final length.                                              |
| [10463](10463.json) | All eight amicable pairs below 20,000, in increasing order. Exclude perfect numbers and pairs for which the higher member reaches the exclusive bound.                                      |
| [11585](11585.json) | Check all six supplied CUSIPs, plus correct and incorrect codes containing the special symbols and a zero check digit.                                                                      |
| [7423](7423.json)   | Read and store line seven, counting blank lines. Report missing, empty and oversized lines separately. Store at most 16 Unicode scalars, excluding the LF or CRLF terminator.               |
| [7826](7826.json)   | Count occurrences of each ASCII letter in a UTF-8 file. Combine uppercase and lowercase, then print all 26 counts in alphabetical order.                                                    |
| [14253](14253.json) | Count Goldbach pairs through 2,000 and at 1,000,000. Pipe results through [render-comet.mjs](priority/render-comet.mjs) for the table and scatter plot.                                     |
| [13970](13970.json) | Sum primes strictly below the bound. Check either side of 2 and 11, then use an odd sieve to get 142913828922 below two million.                                                            |
| [18674](18674.json) | Give radicals for 1 to 50, 99999, 499999 and 999999, then the distribution by zero through seven factors. Count primes and higher powers separately.                                        |
| [20085](20085.json) | Encode and decode byte packets with a final delimiter, including runs of 253–255 bytes. A nonzero marker swaps its header code with zero. Reject overruns and embedded delimiters.          |
| [8013](8013.json)   | Echo the first word and recursively reverse the second, alternating to the final period. Consume and emit one character per operation, with each pending letter held in a separate call.    |
| [955](955.json)     | Count words on a stream of unknown length. Words are separated by spaces, tabs, CR and LF. Include the last word even if there is no final line ending.                                     |
| [2323](2323.json)   | Read a string and a signed decimal integer on separate lines. Preserve spaces in the string and print the numeric value of 75000, including input with a plus sign and leading zero.        |
| [2190](2190.json)   | Select a numbered phrase. Redisplay the complete menu for each malformed or out-of-range answer. Check an empty list, end of input, all four phrases and CRLF.                              |
| [6833](6833.json)   | Read one line per call from a redirected file and print its length in Unicode scalars, excluding LF or CRLF. Count a final bare CR and skip no blank lines.                                 |
| [9350](9350.json)   | Read a redirected UTF-8 file one character at a time until EOF. Print each scalar on its own line, including NUL, combining marks, CR and LF.                                               |
| [272](272.json)     | Classify a negative integer, zero and a positive integer with a chain of branches. [Conditional forms](#conditional-forms)                                                                  |
| [2312](2312.json)   | Assign a new value using a function parameter, then refer to the unchanged original value. [Bindings](#bindings)                                                                            |
| [2330](2330.json)   | Print both Boolean values and their negations as bits. [Conditions](#conditions)                                                                                                            |
| [634](634.json)     | Show a scalar, a quoted word, literal backslashes, two lines and a substituted value. [String literals](#string-literals)                                                                   |
| [403](403.json)     | List process arguments, excluding the program name. Check no arguments, a quoted multiword value, an empty argument, Unicode, punctuation and option-like arguments after `--`.             |
| [7581](7581.json)   | Parse short flags, grouped flags, attached and separate values and positional arguments. Respect `--` and diagnose unknown flags and missing values.                                        |
| [451](451.json)     | Ignore apparent print calls inside leading, trailing and multiline comments. [Comment forms](#comment-forms)                                                                                |
| [7032](7032.json)   | Preserve indentation and blank lines in a text block. [Multiline text](#multiline-text)                                                                                                     |
| [7414](7414.json)   | Start a console program by running a main procedure. [Starting a program](#starting-a-program)                                                                                              |
| [12142](12142.json) | Copy UTF-8 input to standard output one scalar at a time, including NUL, blank lines, bare CR and no final newline.                                                                         |
| [10203](10203.json) | Separate the last digit-led house number from the street with a bar. Keep an attached rd or zw and its unit together. Assume an empty number for Laan ’40-’45.                              |
| [2051](2051.json)   | Advance a valid English EST timestamp by 12 hours and report UTC. Check every month, noon and midnight, year rollover and the Gregorian leap-year rules.                                    |
| [2023](2023.json)   | Select uniformly among 3,024 permutations of four distinct nonzero digits. Print bulls and cows for each valid guess, reject malformed lines, and stop on a win or EOF.                     |
| [5090](5090.json)   | Guess the first remaining permutation. Accept a line containing bulls and cows separated by a space. Filter all later guesses by the complete score history and report inconsistent scores. |
| [6102](6102.json)   | Replay a single draw from 1 through 10 and prompt until success, including retries, EOF and both endpoints.                                                                                 |
| [6114](6114.json)   | Give feedback on each guess. Accept only the decimal spellings 1 through 10, handle CRLF, and distinguish blank input from EOF.                                                             |
| [6116](6116.json)   | Guess a number from 1 through 100 by binary search. Scores high, low and equal describe the computer's guess. An unknown score repeats the guess.                                           |
| [6175](6175.json)   | Print all longest words in nondecreasing character order. Reset earlier ties on finding a longer ordered word.                                                                              |
| [13291](13291.json) | Compare the first positions of a, b and c. Later repetitions cannot repair a wrong first occurrence.                                                                                        |
| [13296](13296.json) | Print words longer than eleven letters containing the substring `the`, even at the start or end.                                                                                            |
| [13339](13339.json) | Alternate vowels and consonants in either order in words longer than nine letters.                                                                                                          |
| [13394](13394.json) | Require more than three e characters and no other vowels.                                                                                                                                   |
| [13399](13399.json) | Match the first three characters to the last three in words longer than five letters.                                                                                                       |
| [13411](13411.json) | Maximize the number of consonants without repeating any, in words longer than ten letters.                                                                                                  |
| [13412](13412.json) | Require exactly one of each vowel in words longer than ten letters.                                                                                                                         |
| [11057](11057.json) | Pack 29 unique words in a 10 by 10 word search. Read the remaining capitals as ROSETTACODE. Print each word with zero-based start and end coordinates.                                      |
| [13269](13269.json) | Split every word of at least six letters into the letters in odd and even positions. Print both parts when both occur in the dictionary.                                                    |
| [13292](13292.json) | Use one-based odd positions, starting with the first letter. Show the source and result for every dictionary match longer than four letters.                                                |
| [13402](13402.json) | Replace every e with i in words longer than five letters. Require an actual change and a dictionary match.                                                                                  |
| [13385](13385.json) | Remove short entries before sliding a window of nine words. Read its diagonal and print each dictionary hit, including repeats.                                                             |
| [13294](13294.json) | Show each pair of words of length twelve or more that differ in exactly one position. Print the earlier entry first.                                                                        |
| [20589](20589.json) | Search both dictionaries for consecutive counts of three given letters. Raise each minimum by one for the larger list and print `<none>` for an empty result.                               |
| [14303](14303.json) | Fold case when testing isograms. Rank by decreasing frequency and length, retaining file order for ties. Include heterograms longer than ten letters last.                                  |
| [13981](13981.json) | Show words of at least four hexadecimal letters by increasing digital root, then those with at least four distinct letters by decreasing value. Print both totals.                          |
| [6122](6122.json)   | Replace all occurrences in three files, including adjacent matches. Check the counts and the resulting bytes.                                                                               |
| [7424](7424.json)   | Delete a range of records by filename, first line and count. Reject incomplete ranges without modifying the file. Count empty lines and preserve existing line endings.                     |
| [13766](13766.json) | Display the five records in reverse order. Preserve indentation and the one-space line. Include empty input and a final line without a separator.                                           |
| [1404](1404.json)   | Scan license records in order and print the highest simultaneous usage and every time it was reached. Cover tied timestamps and replacement of a previous peak.                             |
| [6683](6683.json)   | Read case-insensitive options, presence flags and comma-separated family members. Preserve case, embedded spaces and Unicode in values.                                                     |
| [7117](7117.json)   | Rewrite configuration entries. Keep the first occurrence and hash comments, normalize keys, drop controls and check repeated updates.                                                       |
| [8068](8068.json)   | Move the resolved original to a fresh .backup sibling and write new text. Preserve symbolic links, binary bytes and empty originals.                                                        |
| [8307](8307.json)   | Identify empty directories. Count a subdirectory, hidden file or dangling symbolic link as an entry.                                                                                        |
| [10192](10192.json) | List all immediate entries in the working directory in Unicode scalar order. Include the two supplied examples, hidden files and a dangling link.                                           |
| [252](252.json)     | Print matching basenames in one directory using a case-sensitive suffix. Skip symbolic links and subdirectories.                                                                            |
| [326](326.json)     | Walk a directory tree depth first. Print the path of each regular file matching a supplied suffix and skip symlinks.                                                                        |
| [11404](11404.json) | Traverse an argument directory once. Count regular files by number of decimal digits in their byte size. Print occupied bins, including bin 0 for empty files.                              |
| [11682](11682.json) | Search for positive Pythagorean quadruples through 2,200. List every missing hypotenuse on one line.                                                                                        |
| [8305](8305.json)   | Recover a zero-weight nonempty subset of 31 words, with repeated weights, opposite limits and an impossible case.                                                                           |
| [3847](3847.json)   | Solve both published convolution systems and check leading and trailing zeros, rational coefficients and singular kernels.                                                                  |
| [11933](11933.json) | Answer one question per line with a random reply. Replay all 20 faces and check blank lines, Unicode and EOF.                                                                               |
| [7373](7373.json)   | Predict the next move from previous choices in both rock-paper-scissors and the five-weapon variant. Replay rejected draws, invalid weapons, quit and EOF.                                  |
| [14386](14386.json) | Find eight Erdős–Nicolas numbers with prefix lengths through 1,600,000. Check a perfect number and the first overshoot.                                                                     |
| [21122](21122.json) | Start at one and exclude all prime subset sums. Check eight terms for unrestricted, odd and even additions. [Time ten terms](no-prime-sums.mjs).                                            |
| [4426](4426.json)   | Reverse a requested prefix of the nine digits until sorted. Compare each board and score for two transcripts, including a one-digit move, CRLF and early EOF.                               |
| [13100](13100.json) | For sizes 1 through 9, search every stack by increasing prefix-flip distance. Show each maximum, a witness stack and the greedy sort count for that stack.                                  |
| [14139](14139.json) | For every composite base from 2 through 36, find the first ten Rhonda numbers in decimal. Count prime factors with multiplicity and check the digit products with an independent sieve.     |
| [10673](10673.json) | Print the first ten primorials, then certify their decimal lengths at each power-of-ten index from 10 through one million. Check each certificate against a complete integer product.       |
| [11417](11417.json) | Convert both ways from 22 September 1792 to 31 December 1805. Encode year, month and day in decimal. Month 13 counts complementary days. Reject invalid or out-of-range dates with zero.    |
| [5187](5187.json)   | List Easter, Ascension, Pentecost, Trinity and Corpus Christi or All Saints’ Sunday as month × 100 + day. Show computus/calendar, the 1582 switch and both Orthodox date conventions.       |
| [5331](5331.json)   | Convert a valid Gregorian year, month and day to a weekday, day of season and YOLD. Exclude St. Tib’s Day from both cycles. Check every season boundary and century leap years.             |
| [12206](12206.json) | Convert Gregorian year, month and day to Calendar Round, night lord and Long Count under GMT 584283. Check all seven examples, leap days, seatings and both 50-year boundaries.             |
| [13786](13786.json) | Sieve the indices i + j + 2ij for all 1 ≤ i ≤ j, including composite strides. Show the first 100 and millionth odd primes. Cross-check with Eratosthenes.                                   |
| [12055](12055.json) | Add one through three to reach exactly 21. The human starts and may quit. Show running totals, invalid entries and both winners.                                                            |
| [12312](12312.json) | Play 12-token Nim against a human. Reject invalid moves, always answer with the complement to four and announce the winner.                                                                 |
| [10323](10323.json) | Play Penney’s game in both orders. Check computer counterplay, random first choices, overlapping tosses, invalid replies and cumulative scores.                                             |
| [8934](8934.json)   | Play two-person Pig. A one loses only the pending points. Check banking, either winner, invalid actions, quit and EOF.                                                                      |
| [8935](8935.json)   | Compare Pig players holding at 15 or 20, or to win. Alternate the first player in six games. Print the opening game, winners and totals.                                                    |
| [245](245.json)     | Pass two different named functions to a caller that invokes each twice, on positive and negative inputs.                                                                                    |
| [1917](1917.json)   | Compose square and increment both ways, then pass both resulting closures to a third composition.                                                                                           |
| [10163](10163.json) | Call one procedure three times and a different one once. Observe all four lines in order.                                                                                                   |
| [10529](10529.json) | Check ISIN structure and expanded decimal Luhn parity. Exercise all seven published cases, invalid sizes and symbols, and both parity lengths.                                              |
| [13823](13823.json) | Generate and validate decimal Verhoeff check digits. Trace the permutation row, input digit, permuted value, old accumulator and new accumulator for 236 and 12345.                         |
| [11500](11500.json) | Play Snakes and Ladders against the computer. Player 1 controls the die with r, player 2 rolls automatically. Land exactly on 30 to win.                                                    |
| [9651](9651.json)   | Play a 3×3 bit-flipping game. Five random switches reach all legal starts. Reject invalid moves, count accepted moves and show the goal and board after each flip.                          |
| [13590](13590.json) | Ask for at most 14 comparisons to order seven colours. Test rainbow order, reverse, length, ties, invalid input and EOF.                                                                    |
| [475](475.json)     | Distinguish files from directories, including missing and zero-length files and the unusual Unicode name from the task.                                                                     |
| [476](476.json)     | Create an empty output file and an empty directory at both locations.                                                                                                                       |
| [477](477.json)     | Report the number of bytes, including zero, binary data and multibyte Unicode text.                                                                                                         |
| [478](478.json)     | Remove a file and an empty directory in each location while retaining a neighboring file.                                                                                                   |
| [479](479.json)     | Rename files and populated directories. Verify contents at the destination and absence at the source.                                                                                       |
| [7456](7456.json)   | Shorten binary files in place. Preserve all prefix bytes and reject negative, equal or increasing lengths and absent files.                                                                 |
| [10265](10265.json) | Create missing parent directories in order and accept existing directories, repeated calls and a Unicode leaf name.                                                                         |
| [7796](7796.json)   | Write two user records, append a third in one buffer, then reopen the file to print the last entry. Check all fields and separators.                                                        |
| [7993](7993.json)   | Track books in books.tsv. Use add YYYY-MM-DD CATEGORY TITLE with single-line fields without tabs. Use latest, categories or all to query by date. Resolve ties by insertion order.          |
| [9630](9630.json)   | Add a SUM column to a simple unquoted CSV file and check every output byte. Include signed integer cells, CRLF, a single column and empty input.                                            |
| [14165](14165.json) | Print only paragraphs containing SystemError after a traceback header. Strip log prefixes from the header and preserve subsequent lines.                                                    |
| [10608](10608.json) | Return the last period and the ASCII letters and digits that follow it. Reject an empty suffix, punctuation and non-ASCII characters.                                                       |
| [13289](13289.json) | Select words whose letters all have prime ASCII codes. Include both letter cases in small tests.                                                                                            |
| [8931](8931.json)   | Count distinct pairs of reversed words, skipping palindromes. Print the first five pairs and the total.                                                                                     |
| [12469](12469.json) | Print each complete rotation cycle of words longer than two letters, starting with the smallest. Stop at the first return, including for periodic words.                                    |
| [1392](1392.json)   | Find every largest anagram group, preserving dictionary order. Require at least two words.                                                                                                  |
| [7030](7030.json)   | Find the longest pair of anagrams with no matching position. Choose the first pair in dictionary order among ties.                                                                          |
| [14324](14324.json) | Generate one two-word phrase per solvable seed. Maximize the shorter word, allow repeated words and break ties in file order.                                                               |
| [13666](13666.json) | Find the shortest single-letter ladders from boy to man, girl to lady, john to jane and child to adult. Check disconnected endpoints and missing words.                                     |
| [14308](14308.json) | Find case-sensitive anadromes longer than six characters in words.txt. Compare the 17 distinct pairs in file order.                                                                         |
| [9163](9163.json)   | Test both spelling rules on unixdict and weight each feature by word frequency in the British National Corpus.                                                                              |
| [12953](12953.json) | Solve the K-centered word wheel. Find all best nine-letter grids, counting each anagram and respecting tile multiplicity. Print sorted tiles, center and score for each tie.                |
| [21050](21050.json) | Find the first 100 lengths that cannot be measured by contiguous previous intervals and compute the thousandth. [Checks](#sequence-checks)                                                  |
| [14184](14184.json) | List Achilles and strong Achilles numbers and totals by digit length. [Checks](#sequence-checks)                                                                                            |
| [21351](21351.json) | List the first 50 happy primes and locate the first crossings of the requested ratios. [Checks](#sequence-checks)                                                                           |
| [2501](2501.json)   | Use only five-sided rolls to simulate a seven-sided die. Reject four of 25 pairs. Check one million accepted rolls.                                                                         |
| [2502](2502.json)   | Check histograms for five- and seven-sided generator objects. Compare the same rolls with a permissive and an exact tolerance on the maximum minus the minimum count.                       |
| [7760](7760.json)   | Choose a line with one-pass reservoir sampling. Check 1,000,000 ten-line trials and shorter one- and three-line cases.                                                                      |
| [6715](6715.json)   | For each N from 3 to 6, count zeroes and ones in 24 biased and 24 debiased samples. Discard equal pairs and keep the first bit of each unequal pair.                                        |
| [1598](1598.json)   | Pack the specified 13 bits as 57 50 hexadecimal and read them back. Compress seven-bit ASCII and verify the restored data, including zero and partial bytes.                                |
| [8170](8170.json)   | Compute the reflected CRC-32 of the quick brown fox sentence, 123456789, an empty file and binary input. Compare unsigned decimal checksums with zlib.                                      |
| [1304](1304.json)   | Append all eleven specified SEDOL check digits. Reject incorrect lengths, vowels, lowercase letters and punctuation.                                                                        |
| [9701](9701.json)   | Encode the pinned Rosetta Code icon in Base64, plus all byte values, an empty file and both padding lengths. Compare output files byte for byte.                                            |
| [12173](12173.json) | Decode each canonical Base64 file from page 9701 and check the complete original bytes, including 15,086 bytes in the icon.                                                                 |

### File extensions

Run `bun experiments/issue-57-session/path-extensions.mjs` to compare the
[standard library examples](../../experiments/issue-57-session/path-extensions.mjs)
against the task. The first three libraries include the period. Rust returns
an optional extension without it. The table shows an empty cell for an empty
result or an absent extension. All four accept punctuation that page 10608
excludes. Only Go includes the leading period of the hidden file.

| Operation                          | `.desktop` | `file.txt_backup` | `file.` | `file.3DS` |
| ---------------------------------- | ---------- | ----------------- | ------- | ---------- |
| Task                               | `.desktop` |                   |         | `.3DS`     |
| JavaScript `path.extname(path)`    |            | `.txt_backup`     | `.`     | `.3DS`     |
| Python `os.path.splitext(path)[1]` |            | `.txt_backup`     | `.`     | `.3DS`     |
| Go `filepath.Ext(path)`            | `.desktop` | `.txt_backup`     | `.`     | `.3DS`     |
| Rust `Path::new(path).extension()` |            | `txt_backup`      |         | `3DS`      |

### Comment forms

JavaScript, Go and Rust accept `//` through the end of the line and
`/* ... */` across lines. Rust permits nested block comments. Python uses
`#` through the end of the line. A Python docstring is a string expression
and can be read through `__doc__`. Rust documentation comments and Go
compiler directives also carry information. The programs use ordinary
comments containing print calls so that any accidental execution changes
the output.

### Multiline text

These four languages can express the task's multiline text directly with
delimiters. JavaScript uses backtick templates and evaluates substitutions.
Python uses triple quotes. Go uses backticks for raw strings and Rust can
use `r#"..."#`. The examples preserve two leading spaces, a blank line and
the absence of a line break before the closing delimiter. Printing adds
the final line break. None requires a shell or a separate delimiter word.

### Starting a program

Run a script in the console with `node program.js` or `python3 program.py`.
Both examples define a function called `main` and call it at file scope.
Neither runtime invokes a function based on its name alone. Go starts
`func main()` in `package main` when you run `go run program.go`.
Rust starts `fn main()` in a binary crate. Run `rustc program.rs`, then
`./program` on Unix. Each program prints `started` once and exits.

### Conditional forms

The examples use a three-way sign test. These are other choices available
in the source languages, independent of which constructs translate.

- JavaScript offers `if`, `else if`, `else`, `switch` with fallthrough,
  and the conditional expression `test ? a : b`.
- Python uses `if`, `elif`, `else`, the expression `a if test else b`,
  and structural pattern matching with `match` and guarded `case` clauses.
- Rust offers `if` expressions with `else if` and `else`, pattern tests
  with `if let`, and exhaustive `match` expressions with guards.
- Go has `if` with optional initialization, `else if`, `else`, expression
  and type switches, and `select` for channel operations. A switch may
  omit its expression to branch on successive Boolean cases.

### Bindings

Each example names a string and an integer, saves the integer, then
reassigns the counter. Advancing the saved value in a function leaves
the caller's binding at 4. In JavaScript, `let` and `const` introduce
block-scoped bindings. Python assignment binds a name, and a function
has its own local scope. Both languages type values dynamically. Go
infers types in short declarations with `:=` and uses `=` to reassign.
Rust's `let mut` permits reassignment and the example specifies `i64`.
Go and Rust copy the integer when passing it to the function.

### Conditions

JavaScript, Rust and Go use `true` and `false`. Python uses `True` and
`False`. Go and Rust require Boolean conditions. In Python, zero, empty
containers, empty strings and `None` test false. A class can customize
truth testing with `__bool__` or `__len__`. In JavaScript, zero (including
`-0` and `0n`), `NaN`, the empty string, `null` and `undefined` also test
false. Empty arrays and ordinary JavaScript objects test true.

### String literals

- JavaScript uses single and double quotes for ordinary strings, including
  single characters. Backticks allow multiple lines and `${expression}`.
  The `String.raw` tag preserves backslashes in the literal segments.
- Python also represents a character as a string. Either quote style
  supports the raw `r` or formatted `f` prefix. Triple quotes span lines.
  Only formatted strings substitute expressions between braces.
- Rust distinguishes a single-quoted `char` from a double-quoted string.
  Raw strings can surround the quotes with matching hashes. Both forms
  allow newlines. Formatting macros interpret braces in the format string.
- Go's `'π'` is a rune constant with numeric value 960. The string `"π"`
  prints the character directly. Backticks preserve backslashes and permit
  newlines. Neither quote style expands variables. The example uses
  `fmt.Sprintf` for substitution.

These languages use multiline literals in place of a separate shell-style
here-document delimiter.

### Unix dictionary tasks

Each program reads a dictionary of nonempty lowercase entries. The five vowels are a, e, i, o and u. The small cases cover empty files, CRLF, a final line without a newline, both sides of length thresholds, multiple matches and near misses.

Page 11057 takes the first 27 distinct three-letter words and two distinct four-letter words in dictionary order. The grid alternates forward and backward horizontal placements. The position of each message letter cycles across the first nine rows, with two gaps on the last row. Each solution lists the word followed by the initial column and row and the final column and row. An insufficient dictionary produces no output.

Pages 13269, 13292, 13402, 13385 and 13294 read all lines from the sorted file. The first four use binary search for membership. The last compares pairs of the same length after filtering by length. The verifier uses a set for membership and compares the complete ordered output, so two words yielding the same result still produce two rows. Append page numbers to the command below to check a subset.

Page 9163 tests “I before E except after C” twice. It counts words in unixdict, then weights the three-field rows of the British National Corpus by their integer frequency. The verifier checks the original file before converting Latin-1 to UTF-8. Each word contributes once per feature, even if it matches several times. The first two output lines per file show supporting and opposing counts and a flag for support strictly greater than twice the opposition. The third flag requires both clauses to pass.

Page 14308 reads the unsorted, case-sensitive words.txt file from dwyl/english-words. Report each pair in the order its second spelling first appears. Skip repeated entries, palindromes and words with six or fewer characters.

Page 20589 also uses [words_alpha.txt](https://github.com/dwyl/english-words/blob/20f5cc9b3f0ccc8ce45d814c532b7c2031bba31c/words_alpha.txt). Each of the six output lines contains all matches in file order or the literal `<none>`. In each file the queries use abc, the and cio, respectively. Their minimum counts are 1, 1, 2 in unixdict and 2, 2, 3 in words_alpha.

For the full check, use unixdict.txt from the [pinned Semordnilap task](https://rosettacode.org/wiki/Special:PermanentLink/417610). The [archived word list](https://web.archive.org/web/20180611003215id_/http://www.puzzlers.org/pub/wordlists/unixdict.txt) and the pinned mirror below have identical SHA-256 digests. The verifier checks the digest before computing expected results independently of the submitted programs. It compares all matching entries in order on all direct translation paths. Use `-` in place of the compiled translator to check only the JavaScript engine.

```sh
curl -fsSL https://raw.githubusercontent.com/thundergnat/rc-run/b055b009fc6329aeef77c71b37b4385279d3fc05/rc/resources/unixdict.txt -o .cache/unixdict.txt --create-dirs
export UT_WORDS_ALPHA=.cache/words_alpha.txt
export UT_BNC=.cache/bnc.txt
export UT_WORDS=.cache/words.txt
curl -fsSL https://raw.githubusercontent.com/dwyl/english-words/20f5cc9b3f0ccc8ce45d814c532b7c2031bba31c/words_alpha.txt -o "$UT_WORDS_ALPHA"
curl -fsSL https://raw.githubusercontent.com/dwyl/english-words/20f5cc9b3f0ccc8ce45d814c532b7c2031bba31c/words.txt -o "$UT_WORDS"
curl -fsSL https://ucrel.lancs.ac.uk/bncfreq/lists/1_2_all_freq.txt -o "$UT_BNC"
bun experiments/issue-57-session/dictionary.mjs target/debug/universal-translator .cache/unixdict.txt
```

CI runs `rosetta-unixdict` and `rosetta-words` separately from the shorter
scalar tests. To reproduce one job, pass the path to its primary dictionary
in place of `.cache/unixdict.txt` and append `--file unixdict.txt` or
`--file words.txt`. Only the unixdict group needs the supplementary BNC and
words_alpha files. The unfiltered command above still checks both groups.

### Maximum licenses in use

For page 1404 the four small examples run on every replay. The native
file I/O job also reads all 10,000 records from the task's pinned mirror.
The log contains 5,000 checkouts and 5,000 returns. The maximum is 99 at
08:39:34 and 08:40:40 on October 3, 2008. Use the timestamps in the log
as written, including ties. To repeat the full test, run the following
commands, replacing the Rust executable with `-` for JavaScript only.

```sh
curl -fsSL https://raw.githubusercontent.com/thundergnat/rc/fdad784144a8a799ab8a9c7cfb421d0b32c45ad4/resouces/mlijobs.zip -o .cache/mlijobs.zip
echo "f43a3e5e90660b44f8a5613fbcd47441fb309640d5d3d1dcf7cfc343248a936a  .cache/mlijobs.zip" | sha256sum --check
unzip -p .cache/mlijobs.zip mlijobs.txt > .cache/mlijobs.txt
UT_MLIJOBS=.cache/mlijobs.txt bun experiments/issue-57-session/priority-probes.mjs target/debug/universal-translator 1404
```

### Search in paragraph text

Page 14165 selects paragraphs with a traceback header followed by
`SystemError`. A match before the header or in a neighboring paragraph
does not qualify. The small runs include CRLF, multiple empty lines,
a single-line log entry, Unicode prefixes and an unterminated last line.

To repeat the full comparison, fetch only revision 417606 into the
ignored cache. The probe checks the digest and extracts just the sample
input and expected four paragraphs, leaving the published programs unused.

```sh
node experiments/issue-57-session/cache-pinned-revisions.mjs 14165
UT_TRACEBACK_SAMPLE=1 bun experiments/issue-57-session/priority-probes.mjs target/debug/universal-translator 14165
```

## Appending a record

[Page 7796](7796.json) works on a relative `passwd` in a temporary directory.
After closing the initial two-record file, each program constructs the whole
third record including LF, opens in append mode, writes, closes and reads back.
The file assertion checks all three records even if the last line looks correct.

| Language   | In memory                          | On disk      | I/O API                        | Automatic append | Concurrent writers             |
| ---------- | ---------------------------------- | ------------ | ------------------------------ | ---------------- | ------------------------------ |
| JavaScript | Named string and number parameters | UTF-8 passwd | `fs.appendFileSync`            | Yes              | Per write on local POSIX files |
| Python     | Text and integer arguments         | UTF-8 passwd | `open(path, "ab")`             | Yes              | Per write on local POSIX files |
| Rust       | String slices and signed IDs       | UTF-8 passwd | `OpenOptions::append(true)`    | Yes              | Per write on local POSIX files |
| Go         | Strings and integers               | UTF-8 passwd | `os.OpenFile` with `O_APPEND`  | Yes              | Per write on local POSIX files |
| Fortran    | Text fields and IDs                | UTF-8 passwd | C `fopen` with `ab`            | Yes              | Per write on local POSIX files |
| SQLite     | Text and integer columns           | UTF-8 passwd | `ut_append_file` via C `fopen` | Yes              | Per write on local POSIX files |

Colon separates the seven fields. Comma separates the five GECOS values.
Native append selects the end at each system write, avoiding a race between
seeking and writing. A runtime may split a record across writes, and NFS
may simulate append. When whole records must stay together, serialize all
writers through one owner or use a lock honored by every producer. The
[local two-process check](../../experiments/issue-57-session/append-record.mjs)
compares all 128 short records without assuming an ordering between processes.

## Testing paths

Pages 475–479 take an absolute root with its trailing separator as their
first argument. They exercise the same operations in the current directory
and under that root. The [runner](../programs/io-fixtures.mjs) supplies
a fresh temporary root to each invocation. It verifies files and directories
independently of the program output. The tests never modify the host root.

Page 7456 uses the native truncate operation on an open handle after
checking its length. The two-argument routines print 1 for success and 0
for errors. A failed operation must leave the existing fixture unchanged.
An absent input must remain absent. Page 10265 implements parent creation
by walking the slash-separated path and making each prefix in turn.

Pages 8307 and 10192 count hidden names and dangling links as directory
entries. The listing uses Unicode code point order. Page 8068 resolves
the existing file before making its backup. The fixtures start with no
`.backup` file and verify that every intermediate link survives.

Pages 252 and 326 select regular files by literal, case-sensitive suffix.
The walks skip symbolic links to avoid revisiting directories. Page 11404
uses the same traversal policy. Its first bin counts empty files and each
subsequent bin counts files with that many decimal digits in their byte size.

## Sequence checks

- [Prime numbers of measurement](21050.json) searches contiguous intervals with
  two pointers. The last case prints the first 100 lengths and the 1,000th.
- [Achilles numbers](14184.json) rejects singleton prime factors and perfect
  powers. The final row contains the first 50 terms, the first 20 whose totients
  also qualify, and counts by digit length from two to five.
- [Happy primes](21351.json) checks the first 50 primes reaching one by summing
  squared digits. The triples after the slash give the denominator, one-based
  happy number index and value at the first ratio at or below each threshold
  from 1/2 through 1/12. The comparison uses integers.

Run `node experiments/issue-57-session/sequence-reference.mjs` to verify these
answers with a set of tick distances, a square-times-cube enumeration and
a digit-cycle search respectively.

## Additional comparisons

| Page                | Required behavior and input choices                                                                                                                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [7461](7461.json)   | Build ten independent closures over zero-based indices in a mutable loop. Call them in reverse order after the loop and invoke index five again. Each result must be the square of the original index.                                                                                                           |
| [7434](7434.json)   | Capture a nullary return, combine fixed arguments and invoke a function passed as a value inside a nested expression. A user subroutine calls the standard output routine. Arguments pass by value in JS and Go, by object sharing in Python and by value or move in Rust. Partial application can use closures. |
| [22236](22236.json) | Use the higher-order form of argument unpacking. Invoke the supplied binary function once with both members of the argument list. Change the operation and reverse the operands to expose argument order.                                                                                                        |
| [7921](7921.json)   | Return a sum and difference together. Unpack both values from a single call, then repeat with a negative input. Use array destructuring in JavaScript, tuple packing in Python and Rust, and a multiple result signature in Go.                                                                                  |
| [1219](1219.json)   | Print arguments on separate lines for three, zero and one arguments and a list built at runtime. Rust uses the variadic vec! macro and passes the resulting vector.                                                                                                                                              |
| [2301](2301.json)   | Reorder three named fields. Omit units using a Python keyword default, a JavaScript destructuring default or Go zero initialization. The Rust struct literal supplies all fields.                                                                                                                                |
| [1667](1667.json)   | Interpret binary, octal, decimal and hexadecimal literals. Include alternate prefixes, Go’s leading zero, digit separators and Rust i64 and usize suffixes.                                                                                                                                                      |
| [6131](6131.json)   | Read leading and trailing decimal points, signed exponents, separated digits, Go hexadecimal mantissas and binary exponents, and Rust f64 suffixes. Eight exactly representable fractions exercise native formatting and translation.                                                                            |
| [1658](1658.json)   | Format 0 through 17, −255, 511 and 65535 using built-in binary, octal, decimal and hexadecimal conversion.                                                                                                                                                                                                       |
| [2208](2208.json)   | Check the row order from a stable sort by city and country. Detect reversed ties and out-of-order keys.                                                                                                                                                                                                          |
| [2221](2221.json)   | Parse signed text in bases 2, 8, 10, 16, 19 and 36. Detect explicit prefixes with base zero. Reject trailing junk, invalid digits, invalid bases and unsafe values.                                                                                                                                              |
| [504](504.json)     | Read two signed integers, one per line. Print sum, difference, product, quotient toward zero, dividend-signed remainder, exact power and both divmod components. Use nonzero divisors and exact integer intermediates.                                                                                           |
| [722](722.json)     | Interpret all eight tape instructions. Use 30,000 circular byte cells, balanced loops and zero at EOF. Compare binary input and output including 0, 128 and 255.                                                                                                                                                 |
| [10591](10591.json) | Load signed decimal SUBLEQ words separately from binary input. Run the self-modifying greeting and byte echo with EOF at −1. Check positive, negative and zero results.                                                                                                                                          |
| [1548](1548.json)   | Write RGB rasters as binary P6 with a decimal header. Use one byte per sample for maxima through 255 and two bytes in big-endian order for larger maxima.                                                                                                                                                        |
| [1557](1557.json)   | Read one valid binary P6 image, apply the grayscale weights from page 1556 and reuse the page 1548 writer. Exercise comments, header whitespace, raster whitespace and 16-bit samples.                                                                                                                           |
| [1982](1982.json)   | Compare unsigned byte strings, test emptiness, append and change a copy, extract the interior, expand or delete every NUL, and join. Verify the untouched original separately.                                                                                                                                   |
| [1440](1440.json)   | Report YYYYMMDD, valid count, sum and exact mean in thousandths per record and for the file. Count consecutive invalid measurements across records. Report NA for empty means.                                                                                                                                   |
| [1447](1447.json)   | Check YYYY-MM-DD fields and 24 signed measurement/flag pairs separated by spaces or tabs. Accept up to three fractional places. Print each duplicate date once and count malformed and fully working records.                                                                                                    |
| [2392](2392.json)   | Interpret HQ9+ case-insensitively. Preserve the entire source for Q, reuse the 99 verses on page 1018 and store program output in a file. Show the final accumulator separately.                                                                                                                                 |
| [1194](1194.json)   | Execute Core SNUSP on ASCII rectangles with space padding. Test both entry positions, mirrors, skips, a countdown loop and binary streams. Use a circular tape of 30,000 byte cells and read zero at EOF.                                                                                                        |
| [11603](11603.json) | Encode a scalar as UTF-8 and independently decode a sequence to a character in UTF-32BE. Reject non-scalars, overlong forms, truncation, extra bytes and bad continuations with an empty result.                                                                                                                 |
| [20594](20594.json) | Unescape a UTF-8 JSON string body, including UTF-16 pairs. Show bytes in before.bin and after.bin. A single FF byte signals malformed input, distinct from any UTF-8 result.                                                                                                                                     |
| [7194](7194.json)   | Import the common library in JavaScript and Python, declare a Rust module and compile two files in one Go package. Invoke both file operations and check the exact bytes copied.                                                                                                                                 |
| [13668](13668.json) | Replace exact whole lines `#include "name.inc"` and `include!("name.inc");` with the contents of existing adjacent files. Accept lowercase ASCII stems and leave nested directives intact.                                                                                                                       |
| [12646](12646.json) | Decode the ten UPC-A scans in either direction. Check both quiet zones, all three guards, the digit patterns and the weighted checksum. Preserve leading zeros.                                                                                                                                                  |
| [19223](19223.json) | Enumerate decimal digit sums of powers for bases 2 through 603 and exponents 2 through 100. Show the first 20 bases and the first ten with at least three solutions in the search interval. Include a range with no solutions.                                                                                   |
| [14351](14351.json) | Classify positive integers below one million in bases 10 and 11. For wasteful, equidigital and frugal numbers, print the first 50, rank 10,000 and the count. Check base 2 through 32 too.                                                                                                                       |
| [8047](8047.json)   | Read a story up to a blank line. Prompt once per distinct field and reuse the answer literally. Keep empty or unmatched brackets, adjacent fields and Unicode text.                                                                                                                                              |
| [9399](9399.json)   | Validate the fictitious GB IBAN with and without spaces. Check its GB layout and modulo 97, every single-position mutation and malformed fields with recomputed check digits.                                                                                                                                    |
| [7853](7853.json)   | Parse well-formed IPv4 and IPv6 endpoints, including compressed and mixed forms. Emit the address space, unsigned hexadecimal number and port or a dash.                                                                                                                                                         |
| [2635](2635.json)   | Read Wireworld rows from input.txt. Display twelve simultaneous generations as a looping SVG with 300 ms frames. Cover ragged rows, blank lines, diagonal neighbors, crowding and non-wrapping edges.                                                                                                            |
| [4709](4709.json)   | Index command-line text files once. Search for all exact terms on each input line. Check duplicate words, repeated terms, missing terms, empty files, whitespace and Unicode.                                                                                                                                    |
| [12088](12088.json) | Print the first 35 safe and 40 unsafe primes. Count both below one and ten million. Include 2 among the unsafe primes.                                                                                                                                                                                           |
| [12161](12161.json) | Print the first 36 strong and 37 weak primes. Compare each interior prime with the average of both neighbors. Count both categories below one and ten million.                                                                                                                                                   |
| [11037](11037.json) | Count adjacent last-digit transitions through the first ten thousand and million primes. Print exact relative frequencies in digit order.                                                                                                                                                                        |
| [14009](14009.json) | Compare first occurrences of adjacent even gaps and print the first two pairs exceeding each power of ten from 10 through one million.                                                                                                                                                                           |
| [13774](13774.json) | Evaluate the Legendre recurrence over distinct floor quotients for every power of ten through one billion and at small boundary values.                                                                                                                                                                          |
| [12717](12717.json) | Raise the Fibonacci matrix to ten exponents from 10 through 2⁶⁴ in binary. Display the first and last 20 digits, printing short numbers once.                                                                                                                                                                    |
| [12699](12699.json) | Find powers of two beginning with 12 and 123 through rank 678910. Independently bound the number of preceding hits by sums of floors.                                                                                                                                                                            |
| [9753](9753.json)   | Thin the specified 32 by 10 binary raster until both Zhang-Suen phases stabilize. Check simultaneous deletions, borders, a singleton, diagonal branches and a hole.                                                                                                                                              |
| [18669](18669.json) | Enumerate products of two distinct primes congruent to 3 modulo 4. Check the first 50 Blum integers, ranks 26828 and 100000 through 400000 by 100000, then final digit percentages in order 1, 3, 7, 9.                                                                                                          |
| [6821](6821.json)   | Box all 33 degree readings to the nearest of 32 compass points, retaining fractional digits and wrapping to north.                                                                                                                                                                                               |
| [783](783.json)     | Parse valid infix expressions with unsigned integer literals and binary operators into explicit trees. Evaluate the nodes in a second pass and print reduced fractions.                                                                                                                                          |
| [1606](1606.json)   | Build an XML document from parallel lists. Preserve all five predefined entities, attribute whitespace, newlines and supplementary characters, and check the sample and empty lists.                                                                                                                             |
| [9105](9105.json)   | Compute the maximum number of top-card prefix reversals for every deck size from one through ten. Assign unknown cards on demand and compare against all starting permutations.                                                                                                                                  |
| [18182](18182.json) | Rank the pinned task and draft titles for all four misspellings by Sørensen–Dice coefficient. Include the query, each exact ratio and the five closest titles. Test repeated pairs, case, punctuation, tabs and ties.                                                                                            |
| [21766](21766.json) | Sort all three historical tables by era and year without changing column spacing. Check tied years, digits in titles, CRLF and both final newline choices.                                                                                                                                                       |
| [14304](14304.json) | Check all eight autograms with the specified punctuation modes. Test letter and punctuation claims, alternate capitalization, an empty sentence, and the seventh sentence with punctuation ignored.                                                                                                              |
| [18762](18762.json) | List primes with preceding and following tetraprime pairs below 100000. At 100000, one million and ten million, count matches, pairs with a factor of seven and the minimum, median and maximum prime gaps per side and in the union.                                                                            |
| [9984](9984.json)   | Select lucky and even lucky numbers by rank or value on the command line. Check both first twenties, both ranges from 6000 through 6100 and both 10000th numbers. Exercise mixed case, the comma placeholder, an empty range and rejected inputs.                                                                |
| [6760](6760.json)   | Compute the lower Cholesky factor of both sample matrices, a fractional scalar, a symmetric Pascal matrix and a tridiagonal matrix. Check the product with its transpose and print every entry to five decimal places.                                                                                           |
| [6783](6783.json)   | Return L, U and P using partial pivoting. Verify PA = LU for both examples and four cases with negative and zero pivots, a singular matrix and a zero column. Print each block in row order.                                                                                                                     |
| [7300](7300.json)   | Use Householder reflections to factor the example and a zero-leading pivot. Solve least squares by back substitution for the published quadratic and two noisy data sets. Verify orthogonality, reconstruction and residuals.                                                                                    |
| [18335](18335.json) | Compute full U, Σ and V by one-sided Jacobi rotations for arbitrary positive dimensions. Verify orthogonality and reconstruction on the sample and six more matrices, including wide, tall, rank-deficient, repeated-value, zero and dense cases.                                                                |
| [5873](5873.json)   | Build 32 rows of sine, cosine and tangent values in steps of 0.05. Use Thiele reciprocal differences and a continued fraction for each inverse. Recover π three ways, check the first row and interpolate six further points.                                                                                    |
| [10577](10577.json) | Search for five distinct bases strictly between 0 and 250 using ordered pairs of fifth powers. Check both the first counterexample and upper bounds that exclude it.                                                                                                                                             |
| [18874](18874.json) | Compute cosines by decimal CORDIC rotations. Compare ten decimal places at −9, 0, 1.5 and 6 radians, three quadrant boundaries and two smaller angles.                                                                                                                                                           |
| [13005](13005.json) | Generate two three-term recurrences for MRG32k3a. Compare the first five results, both boundary seeds and five exact counts from 100,000 draws.                                                                                                                                                                  |
| [12998](12998.json) | Generate Xorshift\* using shifts of 12, 25 and 27 bits and the upper half of the 64-bit product. Check the sample, 100,000 draws and both nonzero seed boundaries.                                                                                                                                               |
| [12999](12999.json) | Generate PCG32 with independent initial state and stream, including zero and all-ones inputs. Check the published five outputs and five counts over 100,000 draws.                                                                                                                                               |
| [13007](13007.json) | Generate SplitMix64 and print every unsigned digit. Check the sample, 100,000 draws, zero and all-ones seeds, and the seed that first produces zero.                                                                                                                                                             |
| [18733](18733.json) | Bracket and bisect all four Bézier intersections. Check the full interval, each half and an empty section against the two exact quadratics.                                                                                                                                                                      |
| [18723](18723.json) | Apply Steffensen’s method with Aitken acceleration at eleven seeds from 0 to 1, plus a loose tolerance giving a spurious answer and a one-step limit. Check both coordinates and the implicit residual.                                                                                                          |
| [18450](18450.json) | Sum 1,000 reciprocal cubes, 158 Markov terms and 20 Wedeniwski terms. Compare the first 100 fractional digits with direct factorial fractions and check three shorter sums.                                                                                                                                      |
| [18212](18212.json) | Calculate the Meissel–Mertens constant with Möbius inversion through 48 and check three shorter sums. Compare twelve fractional digits against independent zeta sums with Euler–Maclaurin tails.                                                                                                                 |
| [12451](12451.json) | Convert the twelve angles from every scale to degrees, gradians, mils and radians. Check signed normalization, exact turns and fractional turns against signed remainders at eight decimal places.                                                                                                               |
| [8193](8193.json)   | Check BNA to LAX at both published radii and in reverse, the antimeridian, a quarter circle, coincident points, antipodes and a near-antipode. Compare haversine distances with a vector calculation.                                                                                                            |
| [796](796.json)     | Compare left, right, midpoint, trapezoid and composite Simpson estimates for the cubic, reciprocal and both million-panel linear integrals. Also check one panel, reversed limits and zero width.                                                                                                                |
| [800](800.json)     | Write equal-length real arrays as tab-separated columns in `filename` at three and five significant digits. Also check overwriting both files, zero, signs, carry into scientific notation, exponent padding, fixed small fractions and trailing zeros with distinct precisions.                                 |
| [8946](8946.json)   | Integrate exposed semicircles to six decimal places on the 25 reference disks and eight analytic cases. Splitting at intersections costs cubic time and linear scratch space. It avoids the grid error of point counting, at the cost of more geometry and sensitivity to nearly tangent boundaries.             |
| [12288](12288.json) | Parse pipe-separated positive decimal resistor edges. Eliminate internal nodes by star-mesh conversion. Check the two grids, ten-resistor network, Wheatstone example, parallel edges, reversed terminals, identical terminals, an open circuit and a balanced bridge.                                           |
| [12274](12274.json) | Reduce postfix networks with positive ohms, 0 for series and −1 for parallel. Display the tree with resistance, voltage, current (volts divided by ohms, as in the example) and power at each node. Verify the 18 V example, branching on both sides, zero supply and a single resistor.                         |
| [12768](12768.json) | Measure Fibonacci periods modulo the squares of primes below 15 and the first powers of primes below 180. Combine prime-power periods by least common multiple for each modulus 1 through 180. Independently iterate the original modulus to verify every result.                                                |
| [11266](11266.json) | Compute integer roots from decimal limbs, including adjacent fifth powers, huge exponents and all 2,001 digits of the square root of twice 10 to the power 4,000.                                                                                                                                                |
| [12337](12337.json) | Compute Ramanujan’s constant and the other three near integers for the largest Heegner numbers. Check 36 fractional places against two independent precision settings.                                                                                                                                           |
| [9573](9573.json)   | Solve English two-denomination problems with totals, ratios, differences and counts. Check unique nonnegative solutions and reject inconsistent or ambiguous facts.                                                                                                                                              |
| [11717](11717.json) | Rank the N most frequent ASCII words in a UTF-8 file. See [Les Misérables results](../../docs/case-studies/issue-57/december-21-more.md#word-frequency). Fold case, split on nonletters and order ties by first occurrence.                                                                                      |
| [18204](18204.json) | Evaluate the chi-squared density, cumulative probability and upper tail for degrees 1 through 5. Derive the statistic and degrees of freedom from the flight-delay table. See the [density plot](../../docs/case-studies/issue-57/december-21-more.md#chi-squared-distribution).                                 |
| [10095](10095.json) | Simulate Newtonian gravitation in three dimensions with G = 1. Show nine coordinates followed by nine velocities after each of 24 steps of 0.005. Compare two systems with a centered difference recurrence and check momentum and center of mass.                                                               |
| [11801](11801.json) | Correct all 50 p-values by the Benjamini–Hochberg method. Preserve input order and check ties, zero, one and a singleton.                                                                                                                                                                                        |
| [10743](10743.json) | Compute ten Chebyshev coefficients for cosine on [0, 1] with a full constant term. Check symmetry on [−1, 1], a shifted interval and a single node.                                                                                                                                                              |
| [10646](10646.json) | Compute two-sided Welch p-values by summing incomplete beta series. Check unequal variances, unequal sample sizes, reversed samples, a constant group and equal or nearly equal means.                                                                                                                           |
| [3849](3849.json)   | Solve for both three-dimensional factors of a discrete convolution using row-major tensor coordinates. Check a leading zero and fractional coefficients.                                                                                                                                                         |
| [5466](5466.json)   | Find a circle tangent to three given circles. Positive input radii request external tangency and negative radii request internal tangency. Select the larger positive solution. Include collinear centers, a linear equation and no solution.                                                                    |
| [12591](12591.json) | Find the first ten super-d numbers for each digit from 2 through 6. Check decimal runs across three-digit blocks against an independent big-integer search.                                                                                                                                                      |
| [13705](13705.json) | Enumerate all co-winners for lengths 1 through 5 in bases 2 through 36, reporting each string, count and every qualifying radix. Use final-digit order and lexicographic order within ties on that digit.                                                                                                        |
| [14225](14225.json) | Assign the first 200 primes to Erdős–Selfridge categories in order. Segment the first million primes and report each category, minimum, maximum and count.                                                                                                                                                       |
| [2257](2257.json)   | All four use a stateful function (closure). Update population deviation for one sample at a time. Interleave two independent streams, including the eight-value demonstration ending at 2, constant values, decimals and large offsets.                                                                          |
| [2262](2262.json)   | Create two closures with independent sliding windows. Average the available samples through the first full period, then discard the oldest. Include period one, different periods, negative values and short streams.                                                                                            |
| [6296](6296.json)   | Advance two power generators from base zero, retaining their positions across calls to a third generator. Exclude cubes from squares, skip 20 results and print ten. Check the first ten, the reverse filter and fourth powers too.                                                                              |
| [10062](10062.json) | The candidate in `successor` increases without a preset bound from one past the previous prime. Report the first 20, primes in 100–150, the count in 7,700–8,000 and the 10,000th prime. Test inclusive and empty intervals.                                                                                     |
| [12268](12268.json) | Sum the nontrivial divisors at 1 through 37. Use the zero values to sieve six prime counts through 10,000,000. Check even and odd perfect candidates through 35,000,000 against the sum and print thousands separators.                                                                                          |
| [14117](14117.json) | Find the first 20 composites with no single-digit prime divisor whose prime factors all occur in the decimal digits. Include the first 10 and the stretch set, plus bounds on either side of the first match.                                                                                                    |
| [12619](12619.json) | Generate 15 Lucas-like terms for each coefficient from 0 to 9. Divide successive terms and report the first repeated rounded value and its iteration at 32 decimal places, plus 256 places for the golden ratio. Verify the rounding interval against the quadratic root.                                        |
| [10656](10656.json) | Traverse Knuth's power tree and multiply the indicated powers as exact decimals. Check 2 raised to powers 0 through 17, 3 to 191, 1.1 to 81 and the chain for 43. Include both signs, a subunit result, zero and a 20-digit base.                                                                                |
| [13030](13030.json) | Calculate the three historical biorhythm sinusoids for ten Gregorian date pairs. Check zero days, quarter cycles and both leap and non-leap centuries.                                                                                                                                                           |
| [13592](13592.json) | Integrate relative air mass along a ray at sea level and 13,700 m, every five degrees from zenith to horizon. Compare all 38 observations with quadrature over altitude.                                                                                                                                         |
| [10052](10052.json) | Compute the distance between two strings from their k most frequent characters. Resolve ties by first occurrence and include empty inputs and Unicode.                                                                                                                                                           |
| [10826](10826.json) | Find the first record by name, population threshold or initial. Return the matching index, city or population with two decimal places, or report a missing match.                                                                                                                                                |
| [20396](20396.json) | Rewrite seven L-systems in parallel by generation and interpret the resulting words. Include symbol deletion and symbols with no rule.                                                                                                                                                                           |

## L-system

[Page 20396](20396.json) runs seven [rewriting systems](priority/l-system.mjs).
Each input supplies an axiom, rules, generation count and a table of operations.
The driver assigns one integer to each distinct symbol, including Ω, and
packs each replacement between consecutive offsets. An empty interval
deletes the symbol. A missing rule copies it. The workspace size is bounded
by the initial word length times the maximum rule width raised to the
generation count.

Each implementation reads a complete generation before publishing the next
one. Python keeps the word in reverse order. The interpreter starts at
zero and increments, decrements or doubles the register in word order.
For example, five steps from I give MIMMIMIM. With M for increment and
I for double, the final value is 19. The [test](../../js/tests/rosetta-l-system.test.js)
also evaluates the unencoded strings directly.
