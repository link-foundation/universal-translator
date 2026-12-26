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
