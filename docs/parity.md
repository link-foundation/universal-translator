# Keeping implementations in sync

`universal-translator sync` reports which modules have changed since a reviewed
parity inventory. It reads files and SHA-256 fingerprints without building either
engine. Run it from a repository checkout:

```sh
universal-translator sync
universal-translator sync --root /path/to/repository --manifest parity.json --json
```

Exit status is 0 for an unchanged inventory and 1 for changed, missing or unlisted
files, invalid configuration, or an inventory checksum mismatch. The JSON report
contains `clean`, `modules`, `drift`, `gaps`, and `apiGaps`. Each drift entry names
the module, engine, file and status. Declared gaps stay visible even when the
reviewed baseline is unchanged. The text summary counts API gaps; JSON lists each
one. Hashes identify unreviewed changes; behavioral equivalence is checked by the
shared tests.

## Universal Translator's inventory

[parity.json](../parity.json) defines the engines, watched trees and checksummed
inventory shards in [data/parity](../data/parity). Each JSON Lines record owns one
logical module, rule set, golden, or capability/target support declaration.
Shards have at most 1,000 records to keep files within the repository line limit.

Code modules retain SHA-256 fingerprints of their JavaScript and Rust files.
The inventory includes the CLI, the common library's ES module, CommonJS and
TypeScript files, their Rust implementation, and the engines under `js/src`
and `rust/src`. The generated ontology and natural-language sources share
groups with the Rust modules that embed the same files using `include_str!`.
The parity test checks every embedded path.
Split and combined ports use the existing
[module map](../experiments/issue-32/module-paths.mjs); connected components own
each implementation file once. `api` lists exported JavaScript bindings, public
TypeScript members and Rust public functions (including crate-visible helpers
and implicit trait methods), with declaration names, files and line numbers. Reexport routes
are recorded separately from owned declarations. TypeScript declaration files
belong to the same module as their JavaScript implementations. Unqualified camel
case and snake case names are paired mechanically within a mapped module, while
the original qualified names remain in each declaration. Multiple overloads retain their
individual locations. A missing engine entry is an explicit API gap, including
runtime-specific interfaces. A name match is an inventory pairing, not proof
that two functions have identical behavior. All exported values are included so
exported rule arrays and callable values remain visible.

Every JSON and Links Notation file under `data/` (including ontology, natural,
translation, grammar, definition and runtime contracts), and every file under
`examples/rules/`, `examples/programs/translated/`, `examples/programs/natural/`,
and fragment goldens is tracked. Generated JSON Lines inventory shards are
excluded from that tree to avoid self-reference. Every support
capability/target pair is a separate record with its reason and source file.
New declarations and files are found by regeneration, so updating a hash alone
cannot hide an omitted public function.

To reproduce a drift, edit one implementation and run `sync --json`: that engine,
module and path appear as `changed`. Delete a file for `missing`, or add one to a
watched tree for `unlisted`. Restore the edit after inspecting the report.

After an intentional change, review both implementations and their shared tests,
then refresh and commit the inventory with the code:

```sh
node scripts/build-parity-inventory.mjs
node scripts/build-parity-inventory.mjs --check
node bin/universal-translator.js sync --json
node --test --test-timeout=30000 js/tests/sync.test.js js/tests/parity-inventory.test.js
```

CI checks exact regenerated contents and inventory checksums, and runs both
engines against the same committed contract:

| Contract                                 | JavaScript tests                                  | Rust tests                                                |
| ---------------------------------------- | ------------------------------------------------- | --------------------------------------------------------- |
| Ontology and support reasons             | `js/tests/ontology.test.js`                       | `rust/tests/ontology.rs`                                  |
| Formal golden translations               | `js/tests/grammar.test.js`, machine dialect tests | `rust/tests/grammar.rs`, `rust/tests/machine_dialects.rs` |
| Natural golden translations and readback | `js/tests/natural.test.js`                        | `rust/tests/natural.rs`                                   |
| Derived module byte equality             | `js/tests/self-translation.test.js`               | Registered Rust modules consumed by the Rust engine       |

These suites already discover the committed golden files and compare actual
translation output. The new inventory complements their behavioral checks and
reports drift in modules that are still maintained separately. The [self-translation audit](case-studies/issue-57/self-translation.md)
checks whether the translator can convert whole modules and read them back.

## Other repositories

The installed CLI accepts any engine names and repository layout. For
links-notation, map a logical parser to its bindings and track its shared fixtures.
For meta-language, map a logical grammar module to its implementations and track
its conformance data. Neither requires Universal Translator's source layout or
a compiler. The CLI has no network access or external-tool dependency.

A minimal `parity.json` uses inline modules; replace the example fingerprints with
SHA-256 hashes of the corresponding file bytes:

```json
{
  "version": 1,
  "engines": ["javascript", "rust", "python"],
  "trees": [
    { "path": "js/src", "engine": "javascript", "extensions": [".js"] },
    { "path": "rust/src", "engine": "rust", "extensions": [".rs"] }
  ],
  "modules": [
    {
      "id": "parser",
      "files": {
        "javascript": [
          { "path": "js/src/parser.js", "sha256": "<64 hex digits>" }
        ],
        "rust": [{ "path": "rust/src/parser.rs", "sha256": "<64 hex digits>" }]
      }
    },
    {
      "id": "syntax-fixtures",
      "files": {
        "shared": [
          { "path": "parity/syntax.json", "sha256": "<64 hex digits>" }
        ]
      }
    }
  ]
}
```

This explicitly reports the missing Python parser. `shared` records apply to all
engines. Optional `api` rows use the same schema as this repository. Large
repositories can replace `modules` with `inventory`, an array of
`{ "path": "parity/inventory.jsonl", "sha256": "<64 hex digits>" }` records.
Inline and sharded modules may coexist; ids must be unique. All paths are
relative to `--root`, including `--manifest`. Paths escaping the repository and
symlinks in watched trees are rejected.

The repository owns refresh policy: this command intentionally provides no
blind accept option. Run each binding's conformance tests before updating its
baseline. Add a watched tree for each implementation and fixture directory so
new files cannot go unnoticed.
