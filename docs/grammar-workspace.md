# Executable grammar workspaces

`createGrammarWorkspace` imports external grammar syntax into the Meta Language
grammar IR. JavaScript and Rust use the same upstream revision and fixtures.
This API is an extension to the replaceable translation stages; the bundled
language readers continue to provide the default semantic readers.

Run the complete example with:

```sh
node examples/grammars/import-and-translate.mjs
```

It imports a small EBNF dialect, maps its productions to `SourceProgram` and
`Print`, translates through the ordinary pipeline, updates the grammar and
checks that the old and new inputs are accepted or rejected as intended.

## Import, update and select

```js
import { createGrammarWorkspace } from '@link-foundation/universal-translator/grammar';

const grammars = createGrammarWorkspace();
grammars.import({
  id: 'greeting',
  language: 'greeting',
  edition: '1',
  format: 'ebnf',
  source: 'start = "hello" ;',
  revision: 'upstream-commit-or-release',
  url: 'https://example.org/grammar',
});
const result = grammars.parse('hello', { language: 'greeting', edition: '1' });
```

The supported formats are `bnf`, `ebnf`, `abnf`, `gbnf`, `antlr`, `lark`, `pest`,
`tree-sitter-json`, `native` and `links`. The upstream interchange format identifiers are exposed
as `grammarEngine.grammarImportFormats` and `grammarExportFormats`; the workspace
also accepts `links` through `parseGrammarLinks` and `renderGrammarLinks`. Links
retains grammar declarations, rule concepts and source names in both runtimes. Do not run
an untrusted tree-sitter `grammar.js`; supply its generated JSON instead.
The `/grammar` package entry works in browsers without importing the package's
Node HTTP server. The same grammar exports are also available from the root.

Each source has a stable id and optional revision, URL and precedence.
`update(id, patch)` imports and validates before replacing that source. Failed
updates leave the last imported grammar usable. `refresh(id, loader)` awaits an
injected loader returning source text or a descriptor patch. Network access and
credentials remain the caller's responsibility. Imports are resolved by source
id again at parse time, so dependency updates affect their callers.

`merge()` groups sources by language and edition. It shares rules only when
their normalized definitions satisfy recursive structural bisimulation, with
stable canonical identities for unchanged groups. Similar names or equal
sample results alone do not establish equivalence. Different languages and
editions remain separate. Pass `{ sourceId: 'greeting' }` to parse with an
individual source instead of a merged group. The merge result records separate
groups, decisions, alternatives and unresolved required equivalences.

`export(format, selection)` converts the selected grammar. If the target emitter
reports semantic loss, this API rejects the conversion. For example, a named
capture has no faithful plain EBNF representation. Supply an explicit
`beforeExport` lowering transform when the application has a faithful encoding;
the workspace never silently discards the capture. Native export retains the
feature vocabulary.

## Concrete syntax and semantic readers

Every `parse` result has the executor's nested `tree` and a lossless `syntax`
record, including rejected input. Concrete leaves cover every source byte;
trivia, production views, errors and grammar provenance remain inspectable.
`reconstructConcrete(result.syntax)` reproduces the exact Unicode source,
including CRLF and whitespace. All grammar ranges are UTF-8 byte offsets.
Invalid, overlapping or out-of-parent ranges from a transform are rejected.

`read(source, selection, lower)` requires a successful parse and calls the
semantic reader. The reader must return a `SourceProgram` with an `items`
array. Its context provides `node(kind, fields, production)` to attach original
source ownership using the production's UTF-8 range. `decorateParser(readers,
selection)` installs these readers through `createTranslator({ decorate: {
parse: ... } })`, keyed by existing language ids. Other readers still delegate
to the previous parser stage. Importing a grammar establishes syntax, while the
reader establishes its operators, effects and other meaning.

The Rust API is `grammar_workspace::{GrammarSource, GrammarWorkspace,
GrammarHooks, GrammarReader, FeatureParseOptions, source_node}`. Its workspace
uses `import`, `update`, `merge`, `parse`, `export`, `read` and
`decorate_parser`. `GrammarReading` exposes the executor outcome and the common
concrete record separately. Rust strings already require valid UTF-8; JavaScript
rejects unpaired UTF-16 surrogates rather than replacing them silently.

## Transforms, limits and provenance

JavaScript supports functions or ordered function lists for `beforeImport`,
`afterImport`, `beforeCompile`, `afterParse`, `beforeExport` and `afterExport`.
Rust exposes the same ordered lists in `GrammarHooks`. Import transforms rerun
on every update. Original source and transformed imported source are retained
separately. Tracing is off by default; supply `trace` to inspect stage events.

Defaults bound nesting to 256, steps to 1,000,000, memo entries to 100,000 and
the executor's memory accounting to 200,000 units. JavaScript accepts overrides
in `selection.limits`; Rust accepts `FeatureParseOptions`. These are executor
budgets, not a claim of fixed process memory. Limit rejections retain the input
and an explicit reason in the concrete record.

The JavaScript grammar and CLI dependencies are pinned to the Meta Language
1.0.0 source in `vendor/meta-language-grammar/SOURCE.json`. The Rust CLI uses
the published `meta-language = 1.1.0` crate. The updater records the portable
SHA-256 patch for browser merge fingerprints, portable notice links and the
JavaScript literal and helper patches. Verify the recorded digests with

```sh
node scripts/update-meta-grammar.mjs --check
```

The updater accepts a full upstream commit SHA, reapplies the explicit patches
and records original and patched file digests. Review any new dependency imports
before accepting an update. This adapter does not yet import every production
of every requested programming language or supply every semantic reader. The
shared nine-format fixture and both runtime suites verify the implemented API;
the larger coverage requirements remain in the issue inventory.

## Bulk external grammar conversion

```sh
node scripts/import-grammar-catalog.mjs data/grammars/catalog.json .cache/grammar-catalog
```

The reviewed catalog records exact upstream revisions and SHA-256 digests for
generator JSON, node types, scanners and license notices. Downloads and
conversions run serially, with a 16 MiB limit per artifact. Existing files are
reused only after their digests match. The importer continues after a source
fails, writes each source's provenance and diagnostics, and writes `report.json`.
It removes any earlier executable output before attempting that source again.

Tree-sitter generator data round-trips through the existing data Links adapter.
In Rust, `grammar_workspace::tree_sitter::import_tree_sitter_data` accepts the
two JSON documents and returns the pair of Links Notation texts. Its
`read_tree_sitter_data` method exports the JSON again in production order.
Use `tree_sitter_coverage` with a mapping document to inspect the resolved
mapping and the coverage report. `read_syntax` accepts a trusted local
`.wasm` or `.wasm.gz` parser path, optional mapping and source text.
Pass the resulting tree to `tree_sitter::write_syntax` to recover the source.
These operations use the Node.js companion, including its conversion from
UTF-16 indices to byte offsets. Keep the parser path under local control.

The pinned upstream `importTreeSitterNative` then lowers patterns, precedence,
aliases, fields, keywords and conflicts to executable Meta Language Links.
Its complete unsupported/approximation report is retained. Scanner C remains
archived source: it requires a reviewed native scanner port. An unsupported
production produces a failing draft rule and an `incomplete` report, never a
successful coverage claim. ANTLR uses the existing interchange importer; its
rule notes, unresolved references and original source remain inspectable.

The catalog also includes six separately pinned native alternatives for C, Go,
Java, JavaScript, TypeScript and Rust. These reuse Meta Language's existing
grammar and scanner ports at their recorded upstream revisions, preserving
original licenses, notices and source/patch/scanner provenance. Their revisions
can differ from the generator JSON entries. Select the intended source ID when
loading alternatives for one language; importing an alternative does not verify
language editions or behavioral equivalence with another revision.

Run `node --max-old-space-size=256 examples/grammar/native-scanners.mjs` for nine
bounded syntax checks, including semicolon insertion, template interpolation,
mapped types, raw string delimiters and nested comments. The example verifies
acceptance, rejection and exact source reconstruction. Both engine suites use
the same fixtures. Syntax checks do not establish semantic translation support.

Both workspaces can import `executable.lino` with `format: 'links'`, apply their
ordinary transforms, merge, parse, and export it. The catalog command verifies
that re-reading this output preserves the normalized grammar. It exits with
status 1 for failed/incomplete conversions or unresolved catalog entries.
Even a `converted` grammar has `semanticLowering: 'unverified'`: language
editions, ontology readers, target emitters and native Rosetta task behavior
still need independent verification. The bulk report does not satisfy or bypass
the strict task conformance gate.

`experiments/issue-57-session/build-grammar-catalog.mjs` records the curation
procedure against the pinned parser registry. It fetches generated artifacts
without executing upstream grammar JavaScript or installation hooks. Review
its output before changing the catalog. See the [case study](case-studies/issue-57/bulk-grammar-conversion.md)
for the measured source gaps and conversion results.
