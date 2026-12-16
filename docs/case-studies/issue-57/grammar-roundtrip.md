# Replaying grammar imports through Links

The grammar package entry exposes `roundTripGrammars(descriptors, source, limits)`.
Give each independent description of the same language a unique source ID.
For example, the following uses the checked-in fixtures from the repository root.

```js
import { readFileSync } from 'node:fs';
import {
  roundTripGrammars,
  reconstructConcrete,
} from './js/src/grammar/index.js';

const fixtures = JSON.parse(
  readFileSync('data/grammar-interchange.json', 'utf8')
);
const descriptors = fixtures.map(({ format, source }) => ({
  id: format,
  language: 'greeting',
  format,
  source,
}));
const { links, syntax } = roundTripGrammars(descriptors, 'hello мир');
console.log(links.get('antlr'));
console.log(reconstructConcrete(syntax));
```

Each importer produces a grammar that is serialized to Links and loaded in
a fresh workspace. The second parser consumes the first CST's reconstructed
text. Both executions must accept it and agree on leaves, production spans
and diagnostics. The fixture set includes Pest (PEG), ANTLR and Tree-sitter
JSON. For PEG.js use the existing `importPegjsGrammar` converter in
`scripts/pegjs-grammar.mjs`, inspect its lowering diagnostics and supply
its `links` text as a descriptor with format `links`.

The merged stream splits at the union of UTF-8 leaf boundaries. Each
fragment takes its display kind and type from the first grammar.
`fragment.leaves[i]` indexes the original token or trivia in
`syntax.readings[i].children`. Each production's `reading` selects its
original tree and grammar provenance. This preserves competing analyses.
Use workspace `merge()` separately for rule reconciliation.

Run `node experiments/issue-57-session/grammar-roundtrip.mjs` for the
dependency-free byte and trivia checks. The JavaScript suite includes
`js/tests/grammar-roundtrip.test.js` for the full import path.
The check establishes agreement on supplied examples only. It does not
infer a grammar from arbitrary programs, recover original grammar-file
formatting from Links, or establish semantic equivalence across languages.

## Rust and JavaScript agreement

Both entry points require one language and edition per call. Omitted
editions default to the empty string. The merged CST records the edition,
and each original reading keeps the source ID, revision and URL.

Rust callers use `grammar_workspace::round_trip_grammars(&sources, text, &limits)`
with a slice of `GrammarSource` and `FeatureParseOptions`. The returned
`GrammarRoundTrip` stores the merged `syntax`, serialized `links` and
`readings` side by side so the original executor outcomes stay accessible.
A fragment's leaf index for reading `i` refers to
`result.readings[i].syntax.nodes("children")`. The Rust integration tests in
`rust/tests/grammar_workspace.rs` use the same nine interchange fixtures.
