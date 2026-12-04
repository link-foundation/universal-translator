# Rosetta Code task contracts

The file name is the MediaWiki page ID from the [pinned task catalog](../../docs/case-studies/issue-57/data/task-catalog.jsonl). Each JSON file records the task revision, an independently written `source` in JavaScript, and `runs` containing expected `stdout`. A run can also have `input` for standard input, `args` for command-line arguments, `files` for input files, and `written` for expected file contents.

`binaries` maps `wasm` and `jvm-class` to arrays of Base64-encoded inputs, one per run. Use the same task observations for both binary readers and the textual targets. The _Empty program_ WebAssembly fixture exports an empty `main` and its JVM fixture was compiled with `javac --release 8 -g:none` from `public class Main { public static void main(String[] args) {} }`.

Run `node scripts/check-rosetta.mjs inventory` to find incomplete contracts. `node scripts/check-rosetta.mjs verify target/debug/universal-translator` checks behavior and runs each engine's own ontology equivalence checker when all contracts are present. See the [case study](../../docs/case-studies/issue-57/README.md) for the current gaps and reproductions.

Run `node scripts/check-rosetta.mjs probe 96 python` to diagnose one task and target. Append the path to the Rust CLI to probe both engines. A probe reports missing binary fixtures alongside any translation, ontology or runtime errors. The full CI gate always uses the complete inventory.
