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

The host representation supports homogeneous scalar collection elements and text map keys. The demo supplies only its fixture data. General host filesystem and process access remain unavailable in live execution. The binary WebAssembly reader still declines the new collection, scalar-array and absolute-value imports. Their tested reverse translation path uses WAT. The focused native checks above did not execute x86, CIL or JVM outputs. Rust verification is tracked separately in the pull request.

## Worker and socket follow-up

The seven machine writers now pass named, zero-argument integer workers to a host via a checked dispatch function. The reader validates the branches, callable signatures and tags before reconstructing references. The binary Wasm reader recognizes the paired empty blocks and early returns in that dispatcher. To regenerate the binary fixture, run `wat2wasm examples/programs/translated/concurrent-computing/concurrent-computing.wat -o examples/programs/binary/wasm-workers.wasm`.

- The CLI starts each Wasm worker in a separate worker thread with private memory and no access to host calls. The browser demo computes the same closed callback eagerly in its sandbox and retains the integer until join. Browser execution verifies the values and provides no parallelism for these callbacks.
- Wasm TCP operations use in-memory loopback endpoints scoped to one run. Native POSIX and JVM runners use actual sockets. Both programs ran on LLVM, ARM64 and the JVM. Node and Bun ran the binary worker example and printed 42 and 22 on separate lines. Reassembling and lifting the two Wasm examples reproduced the worker results and the UTF-8 socket messages `hé` and `okay`.
- The JS regression tests cover all seven text targets, altered binary tags, rejected worker host calls and isolated Wasm execution. The ordinary Swift, D, Nim, Pascal and Ada programs produced the same output in focused native runs. The Dart implementation uses isolates and asynchronous socket operations, with native execution left to CI.

The machine worker route requires closed integer computations. Calls into the host, mutation of shared data and general callback environments are outside this route. The compiled Wasm reader accepts the supported dispatch layout with up to 32 entries under its existing 64-level limit on control nesting.

## Independent Rosetta inputs

The priority set now has 41 independent WAT programs and 41 matching binaries, up from 17 of each. The recipe writer supports signed division and remainder, ordered comparisons, while loops, Unicode scalar operations and integer formatting. It initializes text locals with empty text before control flow because a zero integer is not a valid host text handle.

Run `node experiments/issue-89/wasm-candidates.mjs 250 401 402 424` to screen four cases. The probe limits the trial module to one million combined loop iterations and function entries. It checks the actual WebAssembly output and the JavaScript lifted from each input format. Only reviewed deterministic pages are selected by `node experiments/issue-89/build-wasm-inputs.mjs`. The binary comes from WABT and contains the computation.

Both Node and Bun passed `js/tests/rosetta-wasm.test.js`. The test assembles, validates and executes every selected program, checks the binary bytes and checks both readers. It also executes both translated results for four pages. The strict inventory still lists just 681 of 1,793 pinned pages per WebAssembly format. Additional inputs in a draft do not make it a complete contract.
