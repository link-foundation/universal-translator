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

## Composing and overriding catalog sources

A catalog entry with `format: "composition"` combines separately pinned inputs
in a fresh workspace. Each component uses a workspace import format, a unique
ID, and either one source filename or ordered parts. All components inherit
the entry's language, edition and license. A component with its own license
can name another artifact. For example, the following fields combine two
grammar formats and require the two rules for a terminator to agree.

```json
{
  "format": "composition",
  "components": [
    { "id": "base", "format": "ebnf", "source": "base.ebnf" },
    { "id": "patch", "format": "bnf", "source": "extra.bnf" }
  ],
  "requiredEquivalences": [["base:suffix", "patch:end"]],
  "substitutions": "overrides.lino"
}
```

Pin both grammars, the override document and license files in the entry's
`artifacts` array. Use the original source IDs and rule names in the document.

```lino
grammar-substitutions:
  start base start
  replace base name patch name
```

Use `extend` to try the old expression before the new one. The importer
records shared rules, competing definitions, license filenames and unresolved
equivalences in `conversion.json`. Different definitions stay separate until
an explicit override selects one. Missing required equivalences, conflicting
declarations, duplicate IDs, invalid redirects and mixed editions fail that
entry and leave no stale executable. Other conversions continue.

## Checking profile coverage offline

The catalog includes the six [scalar profiles](scalar-languages.md) as
`scalar-subset` compositions. These original adapters pair EBNF productions for
the translator's program forms with a shared Meta Language lexicon. Pinned
Links substitutions bind identifiers and escaped strings and extend atoms
with unsigned integers. Agda uses separate application rules. The grammar
recognizes quoted interpolation as text and leaves expression interpretation
to the existing semantic reader. The syntax checks cover a subset of programs
and do not validate typing, layout, or full upstream language editions.

After editing [the scalar inputs](../data/grammars/scalar), regenerate their
content revisions and SHA-256 pins. Review the catalog diff before committing.

```sh
node scripts/update-scalar-grammars.mjs
node --test js/tests/grammar-compositions.test.js
```

The test compares the catalog with every programming, query and machine
language ID and checks source revision paths and artifact metadata. For each
scalar profile it converts the bundled inputs offline, reloads the executable
Links, reconstructs accepted and rejected inputs byte for byte, and compares
the translator's meta output with and without the grammar parser decorator.
The fixtures include [independent function examples](../examples/scalar/functions.lino),
Unicode output, booleans, bindings, nested calls, comparisons, conditional
branches and bounded traversal in all six profiles. Blood, Crystal, Elixir,
Kova and Rattle also cover while loops. The Elixir grammar recognizes the
state tuple passed through both branches of an `if` and through
`Enum.reduce_while`. The semantic reader checks that the names match. Each profile spells the exclusive end
differently. Blood and Rattle use `..`, Crystal uses `...` and Kova uses
`..<`. Elixir subtracts one from the stop and sets a positive step with
`//1`. Agda drops the first entries of `upTo` and visits the remaining
list. Negative examples check malformed operators, steps and binders.
Adding a scalar profile requires a grammar, mappings for its rules, a
matching example and regenerated pins. The catalog test
does not download and execute all external grammars. Use the full bulk command
above when changing upstream sources.

### Refreshing compiler keyword rules

[The source manifest](../data/grammars/scalar/keyword-sources.json) pins
the actual Agda, Blood, Crystal, Elixir, Kova and Rattle compiler or tokenizer
sources, plus their licenses. The importer reads static declarations as text.
It never runs the compiler source. Generated lists under
`data/grammars/scalar` make ordinary conversions offline. Each composition
checks the entire identifier against its word list. A longer identifier such
as `return0` remains valid. The lexer keeps Blood's contextual `view` available
as a name. Entries outside the scalar identifier alphabet remain in the
inventory for review. These are rules for bare names in the supported subset.
Escaped identifiers and every context-sensitive member spelling need separate
language rules.

To compare against pinned upstream files, run the following command. Inputs
are cached in `.cache/grammar-keywords` or the directory in `KEYWORD_CACHE`.

```sh
node scripts/update-scalar-keywords.mjs --check
```

After reviewing an upstream revision and its hashes, update the manifest, run
the same command without `--check`, inspect the word lists and
[notices](../data/grammars/scalar/NOTICE), then run the scalar catalog
regenerator and tests above. Each generated lexicon component records the
revision and SHA-256 of the compiler source in `source.json`.

## Reviewing production coverage

Each conversion emits `production-mapping.lino`, `production-coverage.lino` and counts in
`conversion.json`. The `source` basis counts Tree-sitter productions and
named externals once, before scanner transformations. The `executable`
basis counts rules after conversion and composition for other formats.
A `means` entry associates a production with an ontology concept.
A `syntax` entry names a [grammatical role](../data/grammars/syntax-roles.json)
such as a proof tactic or a preprocessing directive. A `surface` entry
identifies language-specific syntax. Unreviewed rules
remain in `unmapped`, including every rule from a custom catalog entry
whose descriptor differs from the published one. The catalog importer
writes the partial coverage report and fails a published conversion if
any name is unclassified. Custom imports can still inspect partial mappings.

JavaScript, Python and Rust reuse the standalone `mapping.lino` documents.
For other sources, add reviewed production relations under their catalog
IDs in [catalog-mappings.lino](../data/grammars/catalog-mappings.lino).
The [grouped supplement](../data/grammars/catalog/mapping.lino) lets
one role cover a list of explicitly named productions in the same source.
For instance, `LoopControl break_statement continue_statement` expands
into two individual associations. In the [additional groups](../data/grammars/syntax/mapping.lino),
`syntax-database-write insert update` expands into two `syntax database-write`
relations. The importer checks all documents together and rejects duplicate
names even across groups. Keep the `syntax-` prefix for grammatical roles.
An unprefixed term must be an ontology concept or the reserved `surface` marker.

Use a source-basis mapping with `readTreeSitterMapping` in JavaScript or
`Documents::read_syntax` in Rust. The upstream generator names `c_sharp`,
`vbnet` and `asm` accept their corresponding catalog language IDs.
For executable-basis mappings, import the accompanying `executable.lino`
into a grammar workspace. Pass the text of `production-mapping.lino` as
`mapping` in `workspace.parse(source, { sourceId, mapping })` or call
`workspace.parse_mapped(source, source_id, mapping, options)` in Rust.
Inspect `syntax.productions` for `concept`, `syntaxRole`, `surface` and byte ranges.
Only one of the three classification fields can occur on a given span.
An embedded grammar has a separate namespace. Parent roles stop at the
embedding boundary.

### Editing a mapped production

For example, after importing the native C `executable.lino` with ID
`native-c`, load its `production-mapping.lino` as `mapping`. To migrate
a header path without rewriting mentions in comments, use

```js
const edited = workspace.rewriteSyntax(source, {
  sourceId: 'native-c',
  mapping,
  role: 'preprocessing',
  from: '#include "v1.h"\n',
  to: '#include "public/v2.h"\n',
});
```

The Rust equivalent is
`workspace.rewrite_syntax(source, "native-c", mapping, "preprocessing", from, to)`.
Use the mapping for the final grammar after applying overrides. For example,
a SQL fragment can add `<>` to the `comparison` rule before replacing
`!=` with `<>` under the `operator` role. A grammar that accepts only
`!=` rejects this replacement.

Both implementations match whole UTF-8 production spans, leaving surrounding
trivia intact. A newline consumed as an include token is part of the span.
They reject a missing match, overlapping matches, an incomplete parse or
a replacement that fails to parse as the same rule at the new boundaries.
Changing a header can affect program behavior. The check only establishes
that the edited text retains the requested grammatical role.

### Maintaining mappings

Follow the existing indentation and run `node scripts/indent-definitions.mjs`.
Unknown rules, duplicate fields and invalid concepts fail conversion.
The mapping describes a rule's role. A translator still needs to lower
individual syntax trees and preserve their meaning. For example, a
`product` can have one operand, so its role is `expression`. Only a
product with an operator warrants a `Binary` node. A `quoted` token may
contain interpolation, which the semantic reader checks separately.

The scalar test requires every composed rule to have a reviewed role.
ECMAScript and Rust tests compare alternate inputs with their standalone
concept associations, using recorded native aliases when names differ.
For Tree-sitter updates, PR checks compare individual unclassified names
with the base catalog, including named externals. A newly unmapped name
fails even if the total decreases. Replacing a concept with a syntax or
surface role also fails. To reproduce, supply the base checkout's
grammar directory and the current conversion cache.

```sh
node scripts/check-grammar-coverage.mjs ../base/data/grammars .cache/grammar-catalog
```

Unchanged inputs reuse the SHA-256 checked cache. For a changed pin the
command also fetches the earlier grammar into `base-sources`. It reads
the base manifests and mappings as data.

For controlled languages, verify the embedded definitions first.

```sh
node scripts/build-natural-sources.mjs --check
node scripts/natural-grammar-coverage.mjs .cache/natural-coverage
```

The report covers active schema forms after profile inheritance and
derivation, including the separate note syntax. The JSON summary lists
absent optional forms separately. Missing required forms and capture
mismatches fail the check. Profiles without explicit `increase`, `decrease`
or `for-each` wording read a technical operation using their own evaluation
sentence. For instance, minimal French reads `Faire «__increase__» (x) (2).`.
Writers continue to use ordinary assignments and counting loops in these
profiles.
The [grammar workflow](../.github/workflows/grammars.yml) checks upstream
pins and both reports on relevant main pushes, PR synchronizations, PRs
marked ready for review and manual runs. The artifact includes conversion
summaries and production coverage. See the [coverage study](../dev/log/issues/89/pulls/91/grammars.md)
for limitations.
