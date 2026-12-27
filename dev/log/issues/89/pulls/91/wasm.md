# WebAssembly execution and machine targets

The early live runner lacked the Unicode scalar imports used by the generated WAT. After adding those imports, 30 of 40 original JavaScript programs ran successfully. The other ten comprised one scalar character array, four collections, one absolute value and four input or file examples.

The live runner now assembles WAT with WABT and instantiates the binary with WebAssembly. The examples and live runners share Unicode, collection, numeric and boolean operations. The live host uses an isolated copy of the selected fixture and permits writes only to its declared output names. A run with missing input reports which resource it needs.

## Verification

- All 40 original JavaScript examples ran through live WebAssembly. The 36 self-contained examples matched native Node stdout. The four remaining tests checked argument, stdin and file results against fixed expectations, including exact output file contents and missing-input errors.
- A separate pass assembled the 36 self-contained committed WAT files with WABT and ran them through the example CLI's `runWasm` function. All 36 matched Node stdout.
- `node --test --test-concurrency=1 js/tests/{live-wasm,live-execution,grammar,ontology-values,text-operations,machine-dialects}.test.js` passed 399 tests. The definitions suite passed 19 tests and `node examples/programs/write-translations.mjs --check` passed.
- All seven machine text formats round-tripped comparisons, boolean literals and slots. A map with real elements and Unicode keys exercised typed calls, scalar ordering and membership. The tests also cover missing keys, empty collections, invalid storage types and leading BOMs.
- For reverse-a-string, associative-array-creation, associative-array-iteration, queue-definition, stack and library-member-resolution, Clang linked the LLVM and AArch64 outputs with the C host. All 12 runs matched native JavaScript. NASM and GNU-style x86 assembly assembled successfully. Java and C# hosts compiled. A separate real-valued map check printed `true` and `3.5` in both LLVM and AArch64 runs.

## Limits

The host representation supports homogeneous scalar collection elements and text map keys. The demo supplies only its fixture data. General host filesystem and process access remain unavailable in live execution. The binary WebAssembly reader accepts scalar integer collection operations and integer absolute values. Array-returning imports and absolute values encoded as floating-point bits still require WAT for reverse translation. The focused native checks above did not execute x86, CIL or JVM outputs. Rust verification is tracked separately in the pull request.

## Worker and socket follow-up

The seven machine writers now pass named, zero-argument integer workers to a host via a checked dispatch function. The reader validates the branches, callable signatures and tags before reconstructing references. The binary Wasm reader recognizes the paired empty blocks and early returns in that dispatcher. To regenerate the binary fixture, run `wat2wasm examples/programs/translated/concurrent-computing/concurrent-computing.wat -o examples/programs/binary/wasm-workers.wasm`.

- The CLI starts each Wasm worker in a separate worker thread with private memory and no access to host calls. The browser demo computes the same closed callback eagerly in its sandbox and retains the integer until join. Browser execution verifies the values and provides no parallelism for these callbacks.
- Wasm TCP operations use in-memory loopback endpoints scoped to one run. Native POSIX and JVM runners use actual sockets. Both programs ran on LLVM, ARM64 and the JVM. Node and Bun ran the binary worker example and printed 42 and 22 on separate lines. Reassembling and lifting the two Wasm examples reproduced the worker results and the UTF-8 socket messages `hé` and `okay`.
- The JS regression tests cover all seven text targets, altered binary tags, rejected worker host calls and isolated Wasm execution. The ordinary Swift, D, Nim, Pascal and Ada programs produced the same output in focused native runs. The Dart implementation uses isolates and asynchronous socket operations, with native execution left to CI.

The machine worker route requires closed integer computations. Calls into the host, mutation of shared data and general callback environments are outside this route. The compiled Wasm reader accepts the supported dispatch layout with up to 32 entries under its existing 64-level limit on control nesting.

## Binary collection imports

The host and text reader supported integer maps, stacks and queues. The binary reader used a separate list of imports that omitted them. With `examples/programs/binary/wasm-collections.wasm`, the original reader stopped at byte 61 on `env.map_create`. Both readers now derive the scalar collection signatures from the shared operation definitions. A key snapshot still needs a separate array representation.

Run `bun test js/tests/wasm-binary.test.js` and `cargo test --test wasm_shared_memory`. The fixture passes 4,294,967,296 through a map, stack and queue. Its source sits beside the binary. The negative case replaces a key conversion with a padded integer constant of the same byte length. Both readers must reject the numeric key even though WebAssembly represents both kinds of value as i64.

## Independent Rosetta inputs

The priority set has 149 independent WAT programs and 149 matching binaries, up from 41 of each. The recipe writer now supports short-circuit Boolean logic and dense integer arrays. Each constructor creates a new map with decimal index keys. The existing cases cover signed division and remainder, ordered comparisons, while loops, Unicode scalar operations and integer formatting. Text locals start with empty text because zero is an invalid host text handle.

Run `node experiments/issue-89/wasm-candidates.mjs 250 401 402 424 889 11503` to screen six cases. The probe limits each trial module to 150,000 combined loop iterations and function entries. A larger budget exhausted the 180 MiB JavaScript heap during screening. Only deterministic cases with matching actual WebAssembly and translated output are selected by `node experiments/issue-89/build-wasm-inputs.mjs`. WABT assembles each input independently.

The 151 tests in `js/tests/rosetta-wasm.test.js` check uniqueness, changed inputs and each page separately. For every selected page, they assemble and validate the WAT, check the binary bytes, execute the module and compare both translated programs with the expected output. The strict inventory lists 789 of 1,793 pinned pages per WebAssembly format. Additional inputs in a draft do not make it a complete contract.

## Reading assembled references

Run `node experiments/issue-89/wasm-readback.mjs` to translate the 48 reference programs to WAT, assemble those with WABT and check the JavaScript engine's translation from binary WebAssembly to JavaScript. This probe checks equivalence after reading the binary. The native tests above check execution. The probe exits with a failure if any reference fails. To run a subset, append task names such as `factorial ackermann-function towers-of-hanoi`.

Initially 21 of 48 passed. The generated factorial has a conditional branch over an early return. The reader treated every return as the end of the function. Both readers now handle returns at the end of a guarded arm, checking the declared result type, the next instruction and the branch target. The fixture `wasm-early-return.wasm` also exercises integer absolute value. The reader originally rejected its import at byte 89, then rejected the return at byte 123. The native and translated programs now print 120. The reference probe reached 30 of 48.

Division and remainder caused two more refusals because the dispatcher forced intermediate variables into arithmetic expressions with a live accumulator. In a third case the temporary split a short-circuit condition in two. The dispatcher now keeps these operators in the expression, just like addition, and still rejects a local write with another value live. The native and translated `wasm-dispatched-arithmetic.wasm` fixture both print 18. The probe reached 33 of 48, including `perfect-numbers sum-digits-of-an-integer sum-multiples-of-3-and-5`. The other 15 require array storage, array imports, real bit conversions or wider branch support.

The leap-year function branches past several enclosing blocks when testing divisibility by 4, 100 and 400. Its first nonlocal branch failed at byte 155. Both readers now use direct labels for this forward-only control flow and still validate the depth against the remaining blocks. To reproduce the test input, run `node_modules/.bin/wat2wasm examples/programs/translated/leap-year/leap-year.wat -o examples/programs/binary/wasm-forward-branches.wasm`. The native binary and the translated JavaScript agreed on all 17 years, including 1900. The malformed branch test rejects a target outside the available frames. All 44 binary tests passed in Node and Bun. The readback probe reached 34 of 48. Array storage, array imports and real bit conversions account for the remaining 14.

### Array storage and floating point

In `loops-foreach`, byte 172 encodes a shift used to multiply an element index by eight. Four other programs return arrays of text handles from the host for map keys, Unicode characters, command line arguments or file lines. Both readers now check the heap declaration, data placement, function signatures and full allocator body before lifting the corresponding address computations. A raw access to this heap or a changed stride fails the check. This brought the JavaScript probe to 46 of 48.

The last two programs use binary64 values stored in i64 slots. The readers track these values separately and require matching conversions. They preserve fractional array elements and recognize private unary functions using this convention. The temperature conversion also needed f64 division. The JavaScript probe now passes all 48 references.

Run `bun test js/tests/wasm-binary.test.js` or `node --test js/tests/wasm-binary.test.js`. The 94 tests passed under both runners. They include all 48 assembled reference round trips, compare the last 14 against native WebAssembly and check malformed variants of the allocator, stride and real conversion. The tests reassemble four fixtures shared with `cargo test --test wasm_shared_memory`. These checks cover the writer's array layout and the tested private function convention. They do not establish general support for arbitrary WebAssembly memory layouts or applications of bit casts.

### Checking independent inputs in both engines

The assembled references exercise the translator's own writer. To check independent inputs as well, run `WASM_RUST_TRANSLATOR=target/debug/universal-translator bun test js/tests/rosetta-wasm.test.js`. The CI job supplies the tested CLI before uploading it. Previously the 149 independent text and binary pairs exercised only the JavaScript reader. The new workflow assertion in `js/tests/rust-gates.test.js` failed on that configuration.

Both engines now receive the same WAT and the same validated bytes. Each checks its own translation. The JavaScript reader also compares the Rust output against the input. Execution is compared with the pinned outcome, sharing an observation only for identical programs and fixtures on the same page. All 151 tests passed with the CLI built by the [hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52067820091/job/160996181608). The Node run without the optional CLI also passed.

### Linear memory, calls and text arrays in priority inputs

The independent stack compiler builds WebAssembly blocks and branches from
the same control flow as the other machine profiles. It calls the public
array allocator and host functions. The assembler supplies the binary
without using either translator. Of the 377 machine pages, 147 already had
a structured WebAssembly fixture. We retained those and the two other
structured fixtures byte for byte, then added 230 pairs. Both WebAssembly
formats now have inputs on 1,019 pinned pages, including the 640 common
pages. This changes input coverage only.

The first screen of the 230 candidates passed 153. On page 1216 the
reader stopped at the shift at byte 147. An integer array argument had
become a plain integer because the binary lacked the WAT type comment.
Private signatures now use a stack-neutral marker and a count of ordered
slot and type pairs. Slot zero denotes the result. Tags 1 through 4
denote text, integer arrays, text arrays and real arrays. Text-only
functions keep their original encoding. The binary readers check slot
order, types, use sites, calls and returns. They reject invalid tags.
The tests also change a valid integer array declaration to a text array
while retaining a valid module and check that the result type fails.

On page 1396 the first text element store could not use a numeric array.
A text handle for the empty string now supplies the initial element.
Page 7194 exposed a separate distinction between opaque byte buffers
and mutable file byte arrays. On page 10079 a temporary for a function
call split a loop condition. The dispatcher keeps calls in evaluation
order with their operands. It rejects a store across a live operand.

A single 512-instruction budget rejected flat sequences of literal
stores in these programs. Both readers allow 16,384 steps per function,
with 512 steps for an uninterrupted expression. They recognize the
numbered table of a dispatcher iteratively and still bound other nested
control structures at 64. The focused checks cover both long literals
and rejection of an overlong expression.

Run the following commands from the repository root. Set
`ROSETTA_VERBOSE=1` with explicit page numbers to inspect instructions.
The JavaScript suite exercised all 379 pairs with WABT, native WebAssembly
and translated JavaScript. Run with the built Rust CLI for both engines.

```sh
node experiments/issue-89/wasm-stack-candidates.mjs 1216 1396 7194 10079 10359 20085
node experiments/issue-89/build-wasm-inputs.mjs
bun test js/tests/{wasm-signatures,wasm-byte-arrays,wasm-binary}.test.js
WASM_RUST_TRANSLATOR=target/debug/universal-translator bun test js/tests/rosetta-wasm.test.js
```
