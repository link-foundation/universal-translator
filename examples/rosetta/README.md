# Rosetta Code task contracts

The file name is the MediaWiki page ID from the [pinned task catalog](../../docs/case-studies/issue-57/data/task-catalog.jsonl). Each JSON file records the task revision, an independently written `source` in JavaScript, and `runs` containing expected `stdout`. A run can also have `input` for standard input, `args` for command-line arguments, `files` for input files, and `written` for expected file contents.

`sources` maps each other language or edition identifier to a separately written solution. Each engine must read it, preserve its ontology in a translation to JavaScript, and reproduce the expected observations. Executable reference sources also run in their native toolchains with the same observations.

`binaries` maps `wasm` and `jvm-class` to arrays of Base64-encoded inputs, one per run. WebAssembly modules export `main` and use the repository's WebAssembly host. JVM fixtures contain the entry point class `Main`. The verifier runs the original bytes with their native runtimes before checking each engine's translation against the same observations. The _Empty program_ WebAssembly fixture exports an empty `main` and its JVM fixture was compiled with `javac --release 8 -g:none` from `public class Main { public static void main(String[] args) {} }`.

Run `node scripts/check-rosetta.mjs inventory` to find incomplete contracts. `node scripts/check-rosetta.mjs verify target/debug/universal-translator` checks behavior and runs each engine's own ontology equivalence checker when all contracts are present. See the [case study](../../docs/case-studies/issue-57/README.md) for the current gaps and reproductions.

Run `node scripts/check-rosetta.mjs probe 96 python` to diagnose one task and target. Append the path to the Rust CLI to probe both engines. A probe reports missing textual and binary fixtures alongside any translation, ontology or runtime errors. The full CI gate always uses the complete inventory.

## 100 doors binary fixtures

Build the two inputs in `564.json` using Clang and its WebAssembly linker, and a JDK with Java 8 bytecode support. The C program uses the repository's WebAssembly print host. Both programs independently toggle doors and print the open ones. [WebAssembly source](100-doors/doors.c) · [JVM source](100-doors/Main.java)

```sh
mkdir -p .cache/rosetta-100-doors
clang --target=wasm32 -Os -nostdlib -Wl,--no-entry -Wl,--strip-all \
  examples/rosetta/100-doors/doors.c -o .cache/rosetta-100-doors/doors.wasm
javac --release 8 -g:none -d .cache/rosetta-100-doors examples/rosetta/100-doors/Main.java
node experiments/issue-57-100-doors.mjs --native-binaries
node scripts/check-rosetta.mjs probe 564 python
```

The experiment runs the pinned binary bytes in Node's WebAssembly runtime and in Java. The probe passes those bytes through the translator's binary readers. The WebAssembly reader validates the private table declaration and stops at the linear memory section. The JVM reader stops at array allocation. The probe also checks the independently written Python solution. Native Python prints the expected squares, and the translator reports an unsupported third `range` argument.
