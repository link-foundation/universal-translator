# Keeping implementations in sync

`universal-translator sync` reports which modules have changed since a reviewed
parity inventory. It reads files and SHA-256 fingerprints without building either
engine. Run it from a repository checkout:

```sh
universal-translator sync
universal-translator sync --root /path/to/repository --manifest parity.lino --json
```

Exit status is 0 for an unchanged inventory and 1 for changed, missing or unlisted
files, invalid configuration, or an inventory checksum mismatch. The JSON report
contains `clean`, `modules`, `drift`, `gaps`, and `apiGaps`. Each drift entry names
the module, engine, file and status. Declared gaps stay visible even when the
reviewed baseline is unchanged. The text summary counts API gaps; JSON lists each
one. Hashes identify unreviewed changes; behavioral equivalence is checked by the
shared tests.

## Language and edition coverage

When adding a target, include every registered edition in the
[reference contract](../data/conformance/reference.json). The JavaScript
and Rust ontology tests translate each reference program, read the result
back and compare its meaning. Keep the original example when fixing a
regression. The PR check compares the tracked source with the base branch
so a simpler replacement cannot hide a regression.

For a change under `js/src`, `rust/src`, `data` or `common-library`, add a
small example to [portable programs](../data/conformance/portable.json)
that exercises the change across all profiles. The check compares new
programs against both the portable and reference suites on the base branch.
Copying a program between suites, reformatting it or changing its comments
does not add coverage. A distinct new reference with full coverage or
closing the last support gap in an existing reference also qualifies.
Run the following from the repository root, with the PR base fetched.

```sh
BASE_SHA=$(git rev-parse origin/main) node scripts/check-language-parity.mjs
node --test js/tests/language-parity.test.js js/tests/parity-guard.test.js
node experiments/issue-89/references.mjs
```

The last command writes a JSON object of translation failures to stdout.
An empty object means every reference passed in JavaScript. Use the
[native runner](../examples/programs/verify-native.mjs) to check execution
separately. A round trip alone can miss a compiler error or a runtime
difference that both readers interpret the same way.

## Release checks for unfinished work

The independent `language-parity` job checks the same whole programs as the
ontology diagnostics, including idiomatic sources, collections, C and C++
library calls and queries. Each registered profile must emit a nonempty
translation whose parsed meaning matches the source. A correctly reported
refusal still counts as a failed translation. The job groups failures by
source program, reason and affected target profiles.

```sh
node scripts/check-program-parity.mjs
node scripts/check-active-requirements.mjs --parity
```

The second check runs even after translation failures. On pull requests,
default-branch pushes and manual checks it fails on every unfinished group,
including publication and investigation. It also rejects missing groups,
invalid archives and unsupported completion claims. See [open requirements](REQUIREMENTS.md)
and the [Rosetta inventory](../examples/rosetta/README.md).

Pipeline Status requires the parity and Rosetta jobs independently of
publication. The dedicated Rattle dispatch checks the pinned language
programs and proof verdicts with both the JavaScript and Rust translators.
It builds the Rust CLI from the selected revision. The full native dispatch
reuses its tested Rust binary after checking the source tree.
Automatic and instant publication require lint, credential preflight, a
built and exercised Docker image, and the release smoke job. That job
checks the public library, packed npm installation, CLI pipes, HTTP API,
editor worker, web build and version integrity. Run
`node scripts/smoke-test-release.mjs` after `npm ci` to repeat the offline
product probes. The full Bun, Rust and cross-language suites still report
to Pipeline Status. Check the inventory for known gaps before relying on a
particular translation.

## Universal Translator's inventory

[parity.lino](../parity.lino) defines the engines, watched trees and checksummed
inventory shards in [data/parity](../data/parity). Each nested Links Notation record owns one
logical module, rule set, golden, or capability/target support declaration.
The generator groups records by kind and source tree before splitting at
module boundaries. Each shard stays within 1,500 lines. An edit to one tree
keeps unrelated shards stable. The same schema reads inline and sharded modules.

Within each document only the root (`parity:` or `modules:`) defines a
named link. Every nested relation starts with a reference. For example,
`implementations` can appear in many API entries because each occurrence
is the head of a separate anonymous link. Adding a colon would redefine
that name throughout the document. The inventory tests inspect the raw
parser tree for this mistake before the compatibility reader runs.

Each module id links to its files by engine and to its API by normalized
name. An implementation refers back to its file path and records the symbol
kind, original name and line number. Repeated paths retain overloads. For
example, a pair of implementations in an API entry can read as follows.

```lino
modules:
  parser
    files
      javascript
        js/src/parser.js
          sha256 '<64 hex digits>'
      rust
        rust/src/parser.rs
          sha256 '<64 hex digits>'
    api
      readline
        implementations
          javascript
            js/src/parser.js function readLine 12
          rust
            rust/src/parser.rs function read_line 24
```

Code modules retain SHA-256 fingerprints of their JavaScript and Rust files.
The inventory includes the CLI, the common library's ES module, CommonJS and
TypeScript files, their Rust implementation, and the engines under `js/src`
and `rust/src`. The generated ontology and natural-language sources share
groups with the Rust modules that embed the same files using `include_str!`.
The parity test checks every embedded path. Both CLIs run the same
`sync` inspector. Rust uses the Node.js companion for this command,
verified question discovery and the web Tree-sitter runtime. Module
pairing covers these shared implementations as well as native ports.
`apiGaps` still records names declared in only one engine, including
language-specific types, internal helpers and differently named adapters.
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

The inventory tracks JSON, Links Notation, EBNF and keyword files under
`data/`. These include ontology, natural language, translation, grammar,
definition and runtime contracts. It also tracks every file under
`examples/rules/`, `examples/programs/translated/`, `examples/programs/natural/`,
and `examples/programs/fragments/translated/`. Generated inventory shards are
checksummed directly by the manifest to avoid self-reference. Every support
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
On PRs and main, the programs job runs
`bun experiments/issue-57-session/audit-self-translation.mjs`. It reports
refusals as failures and uploads the per-file JSONL as `self-translation`,
even when another requirement fails. The [forward and reverse results](../dev/log/issues/104/pulls/105/self-translation.md)
also distinguish seven exact regenerations from partial file translations.
Publication uses the separate smoke and release checks.

## Other repositories

The installed CLI accepts any engine names and repository layout. For
links-notation, map a logical parser to its bindings and track its shared fixtures.
For meta-language, map a logical grammar module to its implementations and track
its conformance data. Neither requires Universal Translator's source layout or
a compiler. The CLI has no network access or external-tool dependency.

A minimal `parity.lino` uses inline modules; replace the example fingerprints with
SHA-256 hashes of the corresponding file bytes:

```lino
parity:
  version 1
  engines javascript rust python
  trees
    js/src
      engine javascript
      extensions .js
    rust/src
      engine rust
      extensions .rs
  modules
    parser
      files
        javascript
          js/src/parser.js
            sha256 '<64 hex digits>'
        rust
          rust/src/parser.rs
            sha256 '<64 hex digits>'
    syntax-fixtures
      files
        shared
          parity/syntax.lino
            sha256 '<64 hex digits>'
```

This explicitly reports the missing Python parser. `shared` records apply to all
engines. Optional `api` rows use the same schema as this repository. Large
repositories can move the entire `modules` branch into a separate file
with `modules:` as its named root.
Reference the file and its SHA-256 digest under the manifest's `parity:` link.

```lino
parity:
  version 1
  engines javascript rust python
  inventory
    parity/inventory.lino
      sha256 '<64 hex digits>'
```

The CLI looks for `parity.lino` first and falls back to `parity.json` in
older repositories. Legacy named fields, JSON manifests and JSON Lines shards
remain readable. The `--json` flag controls the report format independently.

Inline and sharded modules may coexist; ids must be unique. All paths are
relative to `--root`, including `--manifest`. Paths escaping the repository and
symlinks in watched trees are rejected.

The repository owns refresh policy: this command intentionally provides no
blind accept option. Run each binding's conformance tests before updating its
baseline. Add a watched tree for each implementation and fixture directory so
new files cannot go unnoticed.
