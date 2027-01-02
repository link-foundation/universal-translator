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

## Reproduction

From the repository root, use the pinned checkout and the tested Rust CLI
for both readers. The library group stages the two vendor links at their
original paths. The compiler check uses the prebuilt Rattle binary on Linux
x86-64 and needs memory for AnTT and the dependency interfaces.

```sh
node --test --test-concurrency=1 js/tests/rattle-*.test.js
UT_RUST=/path/to/universal-translator bash scripts/check-rattle-dialect.sh library
bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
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

The local emulator required an extra copy of the executable name before
its first argument. For the claims run I set `RATTLE_QEMU` to a Bash
adapter containing the following command. For the standalone checks I
prefixed each compiler and program invocation with the same adapter and
`-s 67108864 -cpu max`. Native Linux x86-64 with AVX2 needs no adapter.

```bash
exec /path/to/qemu-x86_64 "${@:1:5}" "$5" "${@:6}"
```

For the 312-file check, set `tests` to the pinned checkout's `rattle/tests`
directory and leave `UT_RUST` unset for the JavaScript-only run.

```sh
mapfile -t paths < <(cd "$tests" && find ffi first_programs language -type f \( -name '*.rs' -o -name '*.rt' \))
node experiments/issue-89/rattle-dialect.mjs "$tests" --include-rs --language "${paths[@]}"
```
