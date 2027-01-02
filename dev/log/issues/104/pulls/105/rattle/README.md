# Rattle checks for issues [104](https://github.com/link-foundation/universal-translator/issues/104) and [88](https://github.com/link-foundation/universal-translator/issues/88)

The [previous audit](../../../../99/pulls/102/rattle-audit.md) covered Rattle's compiler,
libraries, dialect, programs and examples. This pass tests additional source trees
from the [same upstream revision](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests).
All counts in the table are local JavaScript results. A stable translation means the
reader accepts the emitted file and emits the same result again.

| Corpus | Earlier run | After changes |
| --- | --- | --- |
| [Prover](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/prover) | [88/92](prover-before.txt.gz) | [92/92](prover-after.txt.gz) |
| Arrays, alignment, buffer lists, library and runner, including two vendor links | | [402/402](suite.txt.gz) |
| Exploratory scan of the same five trees plus FFI, first programs and language, regular files only | [671/712](more.txt.gz) | [678/712](more-after.txt.gz) |
| FFI, first programs and language from the exploratory scan | [307 stable, 5 rejections](language.txt.gz) | [309 stable, 3 expected rejections out of 312](language-patterns.txt.gz) |
| JavaScript Rattle test suite | [438/438](tests.txt.gz), [441/441](tests-latest.txt.gz) | [444/444](tests-patterns.txt.gz) |

The exploratory scan covered 400 regular files from the 402-file check
and 312 additional files. The [earlier log](more-after.txt.gz) records
34 failures. The latest run repeated just those 312 additional cases.
Each accepted source also retained declaration and comment order.
Two upstream compiler error fixtures now round-trip. The readers preserve
macro calls in patterns in `errors/macros.rt` and assigned strings and empty
argument lists in crate attributes in `errors/target.rt`. They also keep
local bindings and proof tokens inside macro arguments.

The check requires a specific diagnostic in each remaining case under
`language/`. The file `families/errors/declarations.rt` declares the associated
type `Of` twice. A nested function in `local_items/errors/bodies.rt` tries to
capture `x`. The unused module `macros/modules/src/unused.rs` declares
`fn main() -> Missing {}`.

The readers now preserve numbered fields in patterns and constructors,
async closures, finalizers, type macros, pinned receivers and the script
preamble. Associated type bindings such as `Family<Of<u8> = u8>` now
survive readback, including in `language/families/errors/uses.rt`.
Readback does not establish type correctness. The new results cover
JavaScript only. The automated library check exercises both readers.

## Grammar and compiler inputs

The [dependency manifest](../../../../../../../data/grammars/scalar/keyword-sources.json)
pins the compiler release, lexer and parser to the same revision. I downloaded
`keyword.rt` and `parser/types.rt` again and checked both SHA-256 values.
Running [the importer](../../../../../../../scripts/scalar-keywords.mjs) on
those inputs reproduced `rattle.keywords` (310 bytes) and
`rattle-clauses.ebnf` (167 bytes) byte for byte. This imports the reserved
words and contract clause heads. The remaining grammar and bindings are
maintained in this repository.

## What changed

1. Four prover sources exposed assumptions about declaration scope and names.
   Both readers now keep ghost imports inside modules and associated item lists,
   retain repeated macro invocations and recognize local function qualifiers.
   A lower-case record constructor such as `closure { byte }` can share a name
   with its function. The parser still treats the braces after an `if`
   condition as a block.
2. The additional library and array tests exposed lost constant defaults,
   shifts mistaken for generic delimiters, and discarded arithmetic results
   emitted as named, typed locals. Both readers preserve the constant
   expressions, operator tokens and wildcard bindings.
3. The [native log](native.txt) records the pinned prebuilt compiler digest
   and revision. Under QEMU, the translated Even constructor, the lower-case
   record test and upstream `levels/block` all passed interface and MIR checks.
   Replacing the constructor's byte with `true` made MIR reject it.
   The other five translated upstream packages need core or standard library
   artifacts. The hosted check builds them. The complete Stack example comes
   from `programs/by_hand/slots`, including its specification and proof trees.

The [hosted compiler run](https://github.com/link-foundation/universal-translator/actions/runs/53215886983/job/164795106396)
verified Even and the upstream labeled block against their AnTT proofs.
The other five additions passed interface and MIR checks only. See the
[relevant job lines](hosted.txt). That job did not run an example program.

## Executable methods

The [upstream shift example](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/language/rival_impls/unseen/app/src/main.rs#L19)
uses a compound shift assignment in a free function. Inside a method, the
reader consumed the shift as a binary operator and then failed at the equals
sign. Both readers now recognize contiguous `<<=` and `>>=` as updates.
The paired regression preserves a `requires` clause and both writes through
`&mut self`. It rejects separated operators and writes through `&self`.
An inline `prove!` selects the general statement reader. Previously that
path accepted `self.value <<= n` through a shared receiver. Both readers
now inspect the parsed assignment targets in that path, including nested
branches, tuple assignments and indexed fields. They check `&self`,
`self: &Self` and `self: Pin<&Self>` while preserving stores through a
separate mutable parameter. The compiler still checks aliasing and
mutability of references returned by calls.

The [focused JavaScript run](method-shifts.txt.gz) passed 140 tests with
`node --test --test-concurrency=1 js/tests/rattle-{prover,values}.test.js`.
The [receiver regression run](receiver-tests.txt.gz) added the examples suite
and passed 270 JavaScript tests. The [upstream subset](receiver-audit.txt.gz)
repeated the 312-file check below with files matching
`&self|Pin<&Self>|self: &Self` plus the three negative controls. All 88
selected sources round-tripped and all three diagnostics matched.
These local runs did not compile the methods or run the Rust tests.

## Runtime and proof controls

The [local execution log](runtime.txt) records the archive digests, revision,
compiler results and program exit codes. Rattle built two executables,
one from the original claims library and driver and one from their translations.
Both exited 42. The driver requires `checked` to preserve −7, 0 and 42.
These builds use `--unproved`. They test behavior independently of the
proofs. The local run used no Cargo build.

I also tried standalone builds of two files from the pinned language tests.
Both versions of [erased_runs](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/language/erased_runs/src/main.rt)
exited 0. Both versions of [lexical](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/language/lexical/src/main.rt)
failed to compile at `&str` without the library dependencies.

The [compiler workflow script](../../../../../../../scripts/check-rattle-contracts.sh)
verifies the translated `claims` library with the original AnTT proof.
It also copies the translated project and replaces the proof of the first
signed equality with `omega`. The checker must reject that goal in
`claims/proofs/Lib.antt`. The expected diagnostic comes from
[an earlier native failure](../../../../99/pulls/102/README.md#signed-rattle-proofs).
The [setup tests](../../../../../../../js/tests/native-setup-scripts.test.js)
simulate the command results and require the script to fail for an
unexpectedly accepted proof, an unrelated failure or a wrong exit status.
The local run did not load the AnTT libraries. The
[hosted run at e481e718e](https://github.com/link-foundation/universal-translator/actions/runs/53221777910)
confirmed that the translated claims program exited 42 under QEMU and
that the verifier rejected the deliberately invalid proof.

## Proof inputs and executable verdicts

The [nested comments investigation](nesting.md) distinguishes the Rattle
and AnTT scanners. A separate [regression](../evidence/preamble-before.log.gz)
caught a script header being compared as a block comment. The corpus
check now compares the preamble verbatim before tokenizing. The [rerun](../evidence/levels-final.log.gz)
accepted all 309 positive files and matched all three negative diagnostics.

Pass `--executable <new-file>` to `node scripts/rattle-project.mjs verify <project>`
for an executable verdict. The project must be a binary. The wrapper
checks dependencies first and refuses to overwrite an existing path.
The [test](../evidence/verdict-after.log.gz) includes a failed verdict
that leaves a partial file inside the temporary directory. The harness
uses the expected status of 7 from the upstream
[claim](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/programs/levels/claim/BUILD.bazel)
and [app](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/programs/levels/app/BUILD.bazel)
targets. The latter needs a verified `inherits` crate.

The [first lists attempt](../evidence/164837099093.log.gz) failed at
lines 316 and 322 of the log. The generic and dynamic `Fn` references
both require core. Passing a compiled interface suffices only for MIR.
The harness supplies `--dependency "$RATTLE_LIBRARY/core"`, checks its
types and passes the sliced theorem to a verdict. Only the pinned core
directory gets the compiler's library privileges. The four module
exclusions match [core's build file](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/library/core/BUILD.bazel).
The [42 setup and project tests](../evidence/rattle-core-after.log.gz)
check arguments and failure propagation with stubs.

The [hosted core run](../evidence/164843396532.log.gz) lines 326–331
verified the block, claim, app and lists. Claim and app both exited 7
from the verifier's executable output. The core and lists check took
11 minutes 49 seconds. Line 488 shows cancellation during the subsequent
dialect checks, 20 minutes after job setup. The workflow now runs
`RATTLE_SUITE=contracts`, `core` and `dialect` independently under the
same 20-minute limit, with `fail-fast` disabled. By default the local
script runs all three. Set `RATTLE_VERBOSE=1` to print compiler stages.

The core suite checks `lists` and `limits` as independent libraries
before requesting an executable verdict for `doubled`. Each
`--verify-library` takes the same dependency inputs. Only the explicit
`--dependency` providers can contribute interfaces or proofs to a
later check. A failed library prevents export. The [61 tests](../evidence/rattle-split-final.log.gz)
include this failure mode and check that the provider runs only once.

## Entry points, proofs and diagnostics

The first [split run](https://github.com/link-foundation/universal-translator/actions/runs/53233567164)
completed all three jobs. The [contracts log](../evidence/164852082226.log.gz)
at lines 365–368 distinguishes execution of the unproved probes from the
invalid proof rejected by the compiler. The verified claim and app each
returned 7 (404 and 416). In the [core log](../evidence/164852082051.log.gz)
at lines 293–314, lists and limits passed and the verified doubled binary
returned 7. The [translated libraries](../evidence/164852082242.log.gz)
through std reached MIR. This last check makes no claim about a theorem
for each library.

The [next 78 sources](../evidence/rattle-78.log.gz) include the remaining
three vendor links from the first-program and language trees, plus
configuration, expansion, panic and generator inputs. The [initial scan](../evidence/rattle-rest-before.log.gz)
failed on assignment through a reference receiver and a trailing assignment
in a unit method. A by-value receiver of type `&mut u8` may update the
referent even when the binding cannot be reassigned. Both readers now
distinguish these cases and preserve the declared return types of main.

The [entry point job](../evidence/164864667865.log.gz) verified an aliased
return type and ran the result with exit status 7. Line 405 then reported
an unknown `abort` in unit. Both unit and never rely on the
[core prelude](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/library/core/src/prelude.rt#L21).
They now share the core provider with doubled. Each binary receives its
own theorem and verdict. In the [core run](../evidence/164871834118.log.gz)
at `d53a7fdf2`, lines 312 and 316 record both verdicts. Lines 321–323
confirm five checks, doubled returning 7 and unit returning 0. That run
stopped at the verdict for never. The [contract run](../evidence/164871834058.log.gz)
also verified claim, app and alias, each returning 7. The
[project tests](../evidence/rattle-siblings-after.log.gz) verify that a
failed sibling prevents export of earlier executables.

The expanded harness checks the immediate abort in never against the
SIGILL exit status in the upstream test definitions. It also requests
binaries for [nine translated programs](../evidence/language-translations.log.gz)
which need only core. See the [failing harness test](../evidence/rattle-language-before.log.gz)
and [updated checks](../evidence/rattle-language-after.log.gz).

The [first scan of errors](../evidence/rattle-errors-before.log.gz)
used 281 regular files. The [pinned run](../evidence/rattle-errors-pinned.log.gz)
adds the five Rust links after checking their exact destinations. Both
readers now preserve local imports, mutable parameters, labeled constant
expressions, inherited level parameters, open ranges, wildcard patterns,
move blocks and proof names. A trailing comma in a function pointer
parameter list is optional. In a singleton tuple it determines the type.
An overbroad move check broke translation to JavaScript for
[procedure pointers](../evidence/164866554233.log.gz) at line 3635 and
[page 1917](../evidence/164866554299.log.gz) at line 12484. The fix keeps
ordinary returned functions portable. See the [547 tests](../evidence/portable-closure-after.log.gz)
and [page replay](../evidence/portable-1917-after.log.gz).

The JavaScript reader emitted stable translations for 273 of 286 error
fixtures. The other 13 require exact reader diagnostics. That run predates the union change below. Keep these separate from
upstream negative compiler checks. A source with a type error or failed
proof can survive a parse and write cycle. Set `UT_RATTLE_TRACE=1` to
trace the reader on a failing source.

The [pinned reader check](../evidence/pinned-errors-next.log.gz) requires
the exact five vendor link destinations. The compiler check runs in
each source directory, checks status 1 and compares the complete stderr
with the upstream snapshot. For translations it compares the ordered
error messages separately because formatting changes source positions.
The [local tests](../evidence/rattle-error-tests.log.gz) include a change
to a diagnostic and an unexpected success.

## Union declarations

The [failure](../evidence/rattle-union-before.log.gz) stopped at a public
union. The grammar lacked a declaration for overlapping fields. The two
readers now distinguish unions from structs, preserve the field list and
reject unit, tuple and empty union bodies. Editing the field through
the ontology changes the printed declaration. The pinned compiler
rejects unions, so the native test compares both diagnostics before and
after translation. A successful reader check alone cannot establish
compiler support.

[The JavaScript run](../evidence/rattle-union-errors.log.gz) retained 274
of 286 sources and matched the other 12 reader errors. The [item tests](../evidence/rattle-union-after.log.gz),
[grammar conversion](../evidence/rattle-union-grammar-check.log.gz)
and [parity inventory](../evidence/parity-fourteen.log.gz) passed locally.

## Preserving compiler errors

Running the pinned compiler on both versions revealed [seven discrepancies](../evidence/164884434144.log.gz)
that a second translation alone missed. Three invalid programs compiled.
Line 1060 shows a top-level format macro moved into main. Lines 1198
and 1240 show a trailing comma turned a proof clause into a trait bound.
The readers now preserve item position and the original boundary before
an ambiguous body.

Four other programs still failed but gave different errors. Lines 1017,
1028, 1037 and 1117 cover a comparison chain, discarded branch values,
an unresolved format capture and a dereference after a block. The
[regression cases](../../../../../../../js/tests/rattle-diagnostics.test.js)
exercise these distinctions alongside grouped expressions and statement
blocks. [The local run](../evidence/rattle-diagnostics-suite.log.gz)
passed 469 tests. The [reader inventory](../evidence/rattle-diagnostics-corpus.log.gz)
still counts 274 stable translations and 12 expected reader errors.

In the same run, [core lines 367–380](../evidence/164884434368.log.gz)
show the proof and execution results for the translated binaries.
The abort in never produced status 132, unsafe_bounds returned 1 and
wide returned 7. The harness checks each exit independently.

[The next compiler comparison](../evidence/164890102213.log.gz) matched
all seven cases on lines 1016, 1027, 1036, 1059, 1116, 1197 and 1239.
Lines 1284–1285 record the totals. The [contract binaries](../evidence/164890102273.log.gz)
returned 7 for claim, app and alias. The [core binaries](../evidence/164890101957.log.gz)
produced the expected exit codes on lines 367–378.

## Standalone statements

Keeping top-level macros in item position caused a second failure.
The [scalar test](../evidence/164890961596.log.gz) on line 13766 could
no longer read back a standalone `println!("{}", 47);` as Python.
The [picker test](../evidence/164890961703.log.gz) on line 3197 found
no Statement example on the locked Rattle page. The fragment reader had
accepted a crate made entirely of macro items before trying a function
body. Both readers now retry bare portable invocations in statement
position. Crate attributes, other declarations, qualified macro names
and whole-file translation retain the item reading.

The [browser reproduction](../../../../../../../experiments/issue-104/demo-rattle.mjs)
uses the app's picker, translator and language list with one forced
incomplete draw. Compare [before](examples-before.png) and
[after](examples-after.png). All [three failures](../evidence/macro-before.log.gz)
[passed](../evidence/macro-after.log.gz) alongside the [470 Rattle tests](../evidence/rattle-fragment-suite.log.gz).
[The pinned JavaScript run](../evidence/rattle-fragment-corpus.log.gz)
retains the same 274 translations and 12 expected errors.

## Checking the language programs

At `39657e76e`, the [contract run](../evidence/164900885581.log.gz)
rejected an invalid omega proof on line 347 and ran three binaries with
successful verdicts on lines 383, 395 and 402. The [core run](../evidence/164900885626.log.gz)
on lines 385–397 includes nine language programs whose own proofs
passed. Separately the [JavaScript dialect run](../evidence/164900885427.log.gz)
recorded 274 stable translations and 12 expected rejections at lines
1293–1294.

Readback alone missed a changed exit status. A freestanding macro using
`builtin # line` returned [4 before translation and 5 after it](../evidence/position-orig.log.gz).
Formatting moved the call. Both engines now keep the original layout
when a position macro can observe it and the typed translation otherwise
agrees. Run `bash experiments/issue-104/rattle-position.sh` to check
[both results are 4](../evidence/position-fixed.log.gz).

The [language runner](../../../../../../../scripts/check-rattle-language.mjs)
reads the upstream [program_test expectations](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/defs.bzl#L117-L155).
The [extracted rules](../evidence/rattle-programs.json.gz) describe 195
crates. Of the 157 programs, 152 have interpreter checks and five disable
interpretation. Fifty name a file for byte-for-byte output comparison.
The rest require empty output. The runner checks every program's executable
with the upstream 8 MiB stack, a 1 GiB virtual memory ceiling and no core
dumps. Two cases expect SIGTRAP. The compiler builds these binaries with
`--unproved`. Only the separate theorem and verdict runs establish proofs.

| Observation | Cause and regression |
| --- | --- |
| [Staging](../evidence/164906514817.log.gz) lines 314–321 | A quote and comment opener in a script launcher reached the macro scanner. Both engines now skip the preamble. Set `RATTLE_VERBOSE=1` to see each staged path and compiler step. |
| [37 programs passed](../evidence/164907446123.log.gz). The first compiler error is on line 493. | Library interface export needs a layout for each direct provider. MIR only needs those layouts for cross-crate constants. The fixture checks both argument lists. |
| [156 passed](../evidence/164908212388.log.gz). Lines 558–565 show the failure on `generic_statics`. | The reader lost the parentheses around `(black_box(&TABLE).bytes)` and the compiler looked up a method on `&Table`. The paired regressions check simple names and call receivers with and without grouping. [Before](../evidence/field-before.log.gz) and [after](../evidence/field-after.log.gz). |
| [Four executable regressions](../evidence/rattle-exe-before.log.gz) | An interpreter result could pass while the executable returned a different status, output or signal. [129 runner and workflow tests](../evidence/rattle-exe-ci.log.gz) passed. The [freestanding program](../evidence/rattle-free-exe.log.gz) passed MIR and native execution under emulation. |

The [local tests](../evidence/rattle-field-suite.log.gz) passed 476 cases
after the field change, including [the pinned dialect comparison](../evidence/rattle-field-corpus.log.gz)
as a separate run. [Staging](../evidence/stage-field.log.gz) checks source
availability and translation only. The local emulated compiler
[could not compile core](../evidence/interpreter-small.log.gz) within the
memory limit. Use the hosted Linux runs for the full suite.

## Reproduction

From the repository root, use the pinned checkout and the tested Rust CLI
for both readers. The library group stages the vendor links at their
original paths. The compiler check uses the prebuilt Rattle binary on Linux
x86-64 and needs memory for AnTT and the dependency interfaces.

```sh
node --test --test-concurrency=1 js/tests/rattle-*.test.js
UT_RUST=/path/to/universal-translator bash scripts/check-rattle-dialect.sh library
bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
RATTLE_SUITE=language bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
UT_RUST=/path/to/universal-translator RATTLE_SUITE=language bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
```

To run only the claims executable checks, set `RATTLE` to the absolute
path of the pinned binary. The upstream standalone checks below use
`tests` for the pinned checkout's `rattle/tests` directory. The last pair
of builds should report the same failure at `&str`.

```bash
bash scripts/check-rattle-contracts.sh --runtime-only
work=$(mktemp -d)
for name in erased_runs lexical; do
  src="$tests/language/$name/src/main.rt"
  node bin/universal-translator.js translate rattle rattle "$src" --all-or-nothing >"$work/$name.rt"
  for file in "$src" "$work/$name.rt"; do
    "$RATTLE" build --unproved --threads 1 --crate-name "$name" --output "$work/probe" "$name=$file" && "$work/probe"
    echo "$name returned $?"
  done
done
```

The early claims run needed an extra copy of the executable name.
QEMU 10.0.13 accepts the normal argument list. For the later local
position and freestanding runs, use the bounded wrapper below.
Native Linux x86-64 with AVX2 needs no adapter.

```bash
export QEMU_X86_64=/path/to/qemu-x86_64
export RATTLE_QEMU="$PWD/experiments/issue-104/qemu-rattle.sh"
bash experiments/issue-104/rattle-position.sh
FREESTANDING=1 node experiments/issue-104/rattle-language.mjs erased_runs
```

For the 312-file check, set `tests` to the pinned checkout's `rattle/tests`
directory and leave `UT_RUST` unset for the JavaScript-only run.

```sh
mapfile -t paths < <(cd "$tests" && find ffi first_programs language -type f \( -name '*.rs' -o -name '*.rt' \))
node experiments/issue-89/rattle-dialect.mjs "$tests" --include-rs --language "${paths[@]}"
```

## Proofs for language examples

The [pinned rules](../evidence/rattle-with-proofs.json.gz) enable proofs for
95 of the 157 binaries. The other 62 turn proofs off upstream. The
[proof runner](../../../../../../../scripts/rattle-language-proofs.mjs)
builds dependencies in order. It requires a nonempty interface and layout
for each library, checks contracts and theorems, then runs the executable
produced by each verdict against the upstream status, signal and stdout.
The [upstream proof rules](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/bazel/proofs.bzl)
also give the standard libraries explicit exceptions. The log lists those
modules so a successful library check cannot imply that every module was
proved.

The [dry run](../evidence/rattle-graph-dry.log.gz) translated the inputs
and passed a mock compiler through 28 interfaces, 28 contract sets, 123
theorems, 28 library typing checks and 95 verdicts. The [runner tests](../evidence/rattle-verdict-after.log.gz)
include negative cases for absent outputs, invalid exits and unrelated
dependencies. The [workflow tests](../evidence/rattle-workflows-full.log.gz)
passed 78 checks. These results cover orchestration. Actual verification
requires the [hosted compiler run](https://github.com/link-foundation/universal-translator/actions/runs/53257376961).
The local container has 1.94 GiB and the pinned rules budget several GiB
per theorem.

Run these commands separately in a checkout with the native toolchain.
The second command requires a built Rust CLI.

```sh
RATTLE_SUITE=proofs RATTLE_VERBOSE=1 bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
UT_RUST="$PWD/target/debug/universal-translator" RATTLE_SUITE=proofs RATTLE_VERBOSE=1 bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
```

The [upstream first-attempt requirement](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/defs.bzl#L125-L134)
also applies when the optimizer could retry a verdict. Omitting
`--no-fallback` allowed that retry. Two [new checks failed](../evidence/optimizer-before.log.gz)
before the runner began supplying the bodies of every reachable crate
and requiring the first attempt to succeed. All [37 project checks](../evidence/optimizer-after.log.gz)
then passed. The [updated dry run](../evidence/optimizer-graph.log.gz)
uses 123 body files. With the actual pinned compiler under emulation,
the translated `erased_runs` program produced [415 bytes of optimizer
input and 169 bytes of exports](../evidence/rattle-optimizer-check.log.gz).
This checks the compiler interface independently of the proof result.

## Executables, baseline and optimizer variants

The [first rerun](../evidence/164910434897.log.gz) passed all 157 programs
at `df6f8ebb1`, including the previously failing field call on line 576.
The [expanded rerun](../evidence/164912169298.log.gz) at `b77795256` passed
157 native executables and 152 MIR checks. Line 610 records the same
exit code and 25 bytes of output for both forms of `generic_statics`.
These checks use the JavaScript translator and unproved builds.

The [pinned rules](../evidence/variants.json.gz) also request a baseline
for every program and both whole-program and per-crate optimization for
27 programs. Of those 27, 19 have proofs enabled. Each variant follows
its program's proof setting. The [mock run](../evidence/variants-graph.log.gz)
covered 228 verdict invocations across 95 programs, counting default and
baseline for each and two optimized variants for the 19. It cannot verify
a theorem. The [40 runner tests](../evidence/variants-after.log.gz)
exercise argument selection and failure handling.

The [initial compiler probe](../evidence/variants-compiler.log.gz) failed
because the optimizer reserves 9 GiB of virtual address space. A
[bounded run](../evidence/variants-small.log.gz) measured resident memory
separately and stopped on excess use. All three executables returned
zero. Peak sampled compiler use stayed under 58 MiB on this small input.
Run the following on Linux with the pinned compiler and source checkout.
Set `RATTLE_QEMU` if the x86-64 compiler requires emulation.

```sh
python3 experiments/issue-104/rattle-variants.py "$RATTLE_LIBRARY/.."
```

These measurements do not establish that proofs fit locally. The
[upstream memory measurements](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/bazel/proofs.bzl#L41-L57)
give 7,900 MB for a large library theorem alone. The proof job must run
on a larger runner.

## Standard library inputs

At `a6fe2c19a` the [hosted compiler](../evidence/164975825754.log.gz)
checked 123 theorems, 28 libraries and 228 executable verdicts. These
cover 95 default, 95 baseline and 19 each of the two optimized builds.
The [language run](../evidence/164940603871.log.gz) also checked 152
interpreter outcomes, 157 default executables and 78 extra unproved
builds. The [dialect check](../evidence/164940603726.log.gz) reports
12 expected rejections and 274 stable translations on lines 1303–1304.

Those numbers cover translated test programs. The shared staging
function returned the original source path for each standard library.
The separate dialect check translated standard interfaces but did not
supply them to the executable or theorem checks. The [regression](../evidence/libstage-before.log.gz)
at lines 189, 203 and 216 caught the original `core/src/lib.rt` path
in the staged inputs, native compiler and proof runner.

Both runners now pass the selected translator to the crate translator.
This retains the vendor link checks and copies AnTT files unchanged.
Every consumer gets interfaces and layouts from the staged library.
The theorem step reads that same library and its staged proof inputs.
The upstream logic, expected results, disabled proofs and module
exclusions remain independent of translation.

Run `node --test js/tests/rattle-project.test.js` for the [41 tests](../evidence/libstage-updated.log.gz).
With the pinned source path in `RATTLE_LIBRARY`, run
`RATTLE_VERBOSE=1 node experiments/issue-104/rattle-language.mjs --stage`.
The [local staging check](../evidence/libstage-corpus.log.gz) records all
nine standard libraries and 195 crates. The [follow-up run](https://github.com/link-foundation/universal-translator/actions/runs/53277378632)
uses the pinned native compiler on those inputs.

### Proof goals and trait objects

With all nine standard libraries translated, the [JavaScript language run](../evidence/164991923388.log.gz)
still matched 152 interpreter results, 157 default executables and 78
additional builds. The [proof job](../evidence/164992715753.log.gz)
reported 112 errors on line 2308. Line 456 names the missing
`row_of` return goal. Line 734 points into `Stepping.antt`, where a
local reference no longer denoted the expected value.

Both readers inserted explicit returns into the arms of a final
conditional. This split a single return goal. Wrapping a final unsafe
block in a return also introduced a temporary and shifted local slots.
Both readers now keep the tail value of the arm or block and retain any
explicit early return. Run `node --test js/tests/rattle-prover.test.js`
to reproduce the [two failures](../evidence/proof-tail-before.log.gz)
on the old reader. The [staging check](../evidence/proof-tail-corpus.log.gz)
covers the changed syntax in 195 crates.

The focused workflow now checks both translators. Its [first Rust
failure](../evidence/53278717449.log.gz) on lines 15309–15316 was in
`tests/language/hidden/app/src/branches.rt`. The generic Rust formatter
removed every space from a fixed array element. The compiler looked up
`dynParent` instead of the trait `Parent`. The [isolated regression](../evidence/dyn-rust-BEFORE.log.gz)
reproduces that exact output. The [fixed formatter](../evidence/dyn-rust-after.log.gz)
keeps adjacent words separate for fixed arrays and mutable slices.
Both Rattle emitters use the structured type writer for trait objects.
The JavaScript output previously had an additional space after `&`,
which the [compiler accepted](../evidence/165000384834.log.gz) on line
951. Both tests now require `[&dyn Parent; 2]` on a second translation.
Run `bun --smol test js/tests/rattle-examples.test.js` and
`cargo test -j 1 --test rattle_library preserves_trait_object_names`.
The [494 passing JavaScript tests](../evidence/dyn-suite.log.gz) and
[parity inventory](../evidence/dyn-inventory.log.gz) cover translation.
The native workflow checks the compiled programs and proof verdicts.

At `2a100c463`, [the language job](../evidence/165004656030.log.gz)
ran the translated `hidden/app` with exit status 0 in all four builds
(lines 955, 958, 1004 and 1050). The [core job](../evidence/165004656006.log.gz)
checked core, lists and limits and ran 12 verified programs (lines 303–377).
The trap in `never` on lines 366–367 is the expected exit status 132.
These jobs are separate from the proof graph over translated standard
libraries in the two engine jobs.

### Assignments at the return site

The [JavaScript job](../evidence/165002684629.log.gz) at `bebe3242a`
reported a different assignment in the translated slice proof. The
[Rust job](../evidence/165002684577.log.gz) stopped earlier on the
trait name (line 1584). At `2a100c463` the [JavaScript proof](../evidence/165012142213.log.gz)
on lines 458–687 and the [Rust proof](../evidence/165012142268.log.gz)
on lines 2432–2661 both reported 15 errors. The first points to
`Sequences/Slice/Functions.antt:527`. The proof expected the result
in a specific place. Introducing an explicit return changed the
assignment and the local references used by the proof.

The [regression](../evidence/tails-test-before.log.gz) shows the extra
return on a final record literal in `from_ref` and a call in `from_mut`.
Both readers now distinguish a tail value from an explicit return.
The writer also keeps the grouping around a block used as a factor
so that multiplication cannot be read as a dereference.

Across nine libraries the [original translation](../evidence/tails-before.log.gz)
added 1,425 returns and changed the counts in 401 of 812 modules.
The [new translation](../evidence/tails-after.log.gz) matches all 812
counts. This diagnostic can miss compensating changes in one module.
The [495 JavaScript tests](../evidence/tails-tests.log.gz) check specific
expressions and the [staging run](../evidence/tails-stage.log.gz)
prepares 195 crates including 157 programs. Only the compiler and prover
can establish the corresponding execution and proof results.

```sh
# Point RATTLE_LIBRARY at src/rattle/library in the pinned checkout.
RATTLE_VERBOSE=1 node experiments/issue-104/rattle-tails.mjs
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/rattle*.test.js
RATTLE_VERBOSE=1 node experiments/issue-104/rattle-language.mjs --stage
```

At `080514125`, the [language job](../evidence/165016121938.log.gz)
staged all nine libraries and matched 152 interpreter outcomes and
235 native executions (lines 517–1657). These executions used unproved
builds. The [core job](../evidence/165016121760.log.gz) verified and
ran twelve programs (lines 383–396). The [dialect](../evidence/165016121553.log.gz)
and [contract](../evidence/165016121755.log.gz) jobs also passed.

### First programs

[The upstream suite](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/first_programs)
sets exact stdout for 26 programs. Six end in a panic. The prior dialect
check only tested reading and writing. The [two regressions](../evidence/first-programs-before.log.gz)
expose the missing vendor path and the distinction between panic
(`SIGILL`, 132) and overflow (`SIGTRAP`, 133). Both yield an aborted MIR
outcome. An executable must match the specific shell status and the
complete output before termination. A passing safety verdict on these
programs alone says nothing about their output.

The [adapter](../../../../../../../scripts/rattle-language-inputs.py)
reads those [pinned rules](../evidence/first-programs.json.gz) along with
`tests/language`. The [staging log](../evidence/first-programs-stage.log.gz)
covers 221 crates including 183 programs. The [Node](../evidence/first-programs-node.log.gz)
and [Bun](../evidence/first-programs-after.log.gz) tests cover the new
outcomes and refuse a substituted vendor link. The [dry run](../evidence/first-programs-proof.log.gz)
counts 149 theorem requests and 280 executable verdict requests across
121 proof-enabled binaries and their variants. It uses a mock compiler.

```sh
node --test js/tests/rattle-project.test.js
node experiments/issue-104/proof-graph.mjs
RATTLE_SUITE=language-proofs RATTLE_VERBOSE=1 bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
```
