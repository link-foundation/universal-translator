# H31.1 · Tree-sitter import and concrete syntax

[Issue 31](https://github.com/link-foundation/universal-translator/issues/31)
is archived in [threads.jsonl.gz](history/threads.jsonl.gz) with no comments.
The three requested grammars are Tree-sitter inputs. This work imports no
ANTLR material.

## Upstream checks

For each release, the SHA-256 of each compact JSON document
(`JSON.stringify(JSON.parse(source))` for `src/grammar.json` and
`src/node-types.json`) and the raw hashes of `src/scanner.c` and `LICENSE`
matched [sources.json](../../../../../../data/grammars/sources.json).
The [notice bundle](../../../../../../data/grammars/NOTICE) preserves the
three MIT permission and copyright notices. Retain them when redistributing
the imports. Each coverage report accounted for every rule and named
external exactly once.

| Input | MIT copyright | Concept | Surface | Unmapped |
| --- | --- | ---: | ---: | ---: |
| [JavaScript 0.25.0](https://registry.npmjs.org/tree-sitter-javascript/-/tree-sitter-javascript-0.25.0.tgz) | 2014 Max Brunsfeld | 36 | 111 | 0 |
| [Python 0.25.0](https://registry.npmjs.org/tree-sitter-python/-/tree-sitter-python-0.25.0.tgz) | 2016 Max Brunsfeld | 44 | 112 | 0 |
| [Rust 0.24.2](https://static.crates.io/crates/tree-sitter-rust/tree-sitter-rust-0.24.2.crate) | 2017 Maxim Sokolov | 39 | 154 | 0 |

## Regression and verification

Replaying the handwritten concrete syntax fixtures exposed two differences
that byte-for-byte reconstruction alone missed. Python included the CR in
`# π\r\n`, extending the comment to byte 5 instead of 4. Rust emitted
two delimiter tokens with the nested block comment body treated as layout.
The adapter now emits one trivia token per mapped plain comment and keeps
CRLF together in layout. Its Comment production spans the same bytes.
Named children and recovery nodes retain their original traversal.

With Node 26.15.1, the commands below passed 10 importer and generated
reader/writer tests, one vendored Python check and one handwritten reader
check. The generated directory contained `<language>/<language>.wasm`
from the two npm packages above and the [Rust release](https://github.com/tree-sitter/tree-sitter-rust/releases/download/v0.24.2/tree-sitter-rust.wasm).
These were upstream prebuilt parsers. Local regeneration from exported Links
was outside this check. See the [build instructions](../../../../../../data/grammars/README.md#import-inspect-and-regenerate)
to run the same tests with locally generated parsers.

```sh
TREE_SITTER_GENERATED_DIR=/tmp/ut-104-logs/parsers node --test --test-isolation=none \
  --test-name-pattern='full Tree-sitter grammar data|round-trips Unicode' js/tests/tree-sitter-data.test.js
node --test --test-isolation=none --test-name-pattern='round-trips Unicode' js/tests/tree-sitter-data.test.js
node --test --test-isolation=none --test-name-pattern='partitions every byte' js/tests/concrete-syntax.test.js
```
