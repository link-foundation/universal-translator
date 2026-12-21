# Tree-sitter grammar data

## Licensing

Original grammar rules, mappings and changes by Universal Translator
contributors are released under the repository's [Unlicense](LICENSE).
The [third-party notices](NOTICE) group identical terms by source. Each
label identifies the grammar and notice in the source registry. Include
these attributions when distributing the imported material.

The [catalog](catalog.json) pins inputs and license artifacts. The importer
writes those artifacts, including any secondary notices, beside each generated
grammar. Its `conversion.json` identifies the source terms and the separate
`translator.LICENSE` for original contributions. For WebAssembly text, the
notice is in the source header. The [native index](native/sources.json)
records the Tree-sitter inputs of the vendored meta-language rules, including
the notice shared by TypeScript and TSX. Regenerate that index and the notices
with `node experiments/issue-57-session/grammar-notices.mjs` after updating
the vendored revision.

## Verified source cache

Ordinary tests read the converted Links documents offline. Keep the upstream
originals outside version control. The bulk importer uses its output directory
as a cache. For individual conversions and Tree-sitter builds, set
`GRAMMAR_CACHE` to that directory or use the default `.cache/grammars`
relative to the working directory. Inputs are stored under the language ID.
A missing or corrupt input triggers an HTTPS download. Each input must match
its pinned SHA-256 digest and fit within 16 MiB before use.

Run this comparison to populate the cache for GameMaker, Jasmin, ILAsm and
the three external C scanners. It checks the generated Links byte for byte
and verifies the upstream vocabulary and action counts. A populated cache
can repeat the comparison offline.

```sh
VERIFY_GRAMMAR_SOURCES=1 node --test --test-concurrency=1 \
  --test-name-pattern='GameMaker|Jasmin CUP|ILAsm Bison|round-trips both pinned' \
  js/tests/grammar-catalog.test.js js/tests/tree-sitter-data.test.js
```

## Composing imported grammars

Use `workspace.compose(document, { language, edition })` in JavaScript or
`workspace.compose(document, language, edition)` in Rust. Both use the
meta-language merger to identify equivalent rules first. A substitution
then names a production by its source ID and original rule name. For
example, import `start = item, "!" ; item = "a" ;` as EBNF source `base`
and `<item> ::= "b"` as BNF source `extension` in the same language.

```lino
grammar-substitutions:
  start base start
  extend base item extension item
```

The [shared example](../grammar-substitutions.lino) accepts `a!` and `b!`.
An `extend` keeps the original expression first in an ordered choice.
Use `replace` instead to redirect the rule and accept only `b!`. The result
is a separate grammar. Render it with `renderGrammarLinks` or
`render_grammar_links` and import it as Links to parse and recover the
concrete source. Exporting an original source ID still uses its own rules.

The workspace rejects unknown or parameterized productions, redirects across
editions, duplicate edits to one canonical rule, cycles among substitutions
and conflicts in scanner or matching declarations. Grammar recursion itself
is unaffected. An extension applies to all aliases of the canonical rule.

## Executable grammar documents

The workspace writes the same two-space indentation as a meta program.
Each grammar has one named root. It lets both Links Notation parsers keep
ordered children together, including nested expressions, captures and scanner
actions. For example, this grammar recognizes a greeting followed by a space
and a name.

```lino
grammar-document:
  grammar
    start greeting
    matching peg
  rule greeting normal
    seq
      literal hello
      literal %20
      ref name
  rule name normal
    repeat1
      range a z
```

JavaScript's `grammarEngine.parseGrammarLinks` and Rust's
`grammar_workspace::parse_grammar_links` accept this document and the
original parenthesized Meta Language interchange. Both use the upstream
grammar interpreter and its UTF-8 percent encoding for terminals. A nested
group followed by a bare atom stays inline to preserve the original order.
The metadata in [the shared example](../grammar-links.lino) records concepts
and original rule names for reverse conversion.

Run `node experiments/issue-57-session/nest-grammars.mjs --check` to verify
canonical spelling and semantic round trips. Running without `--check`
regenerates the pinned documents. The bulk importer uses this format for
every `executable.lino` and preserves original inputs separately.

## Generator data

JavaScript, Python, and Rust each have four Links Notation documents.

- `grammar.lino` includes every upstream rule in source order. The first is
  the start rule. The document also carries precedence, conflicts, aliases,
  extras, reserved words, inline rules, supertypes, and external tokens.
- `node-types.lino` records the upstream `node-types.json`, including anonymous
  nodes, aliases, fields, child multiplicity, and supertypes.
- `mapping.lino` links productions to [`concepts.lino`](../ontology/concepts.lino)
  through `means`, or declares that the reader preserves the production as
  language-specific syntax through `surface`. Every production in the three
  pinned grammars has an explicit relation. The `means` links associate syntax
  with terms. Semantic lowering interprets the node's children, fields, and
  context.
- `coverage.lino` lists all rules and named external symbols by category.
  `unmapped` lists the productions where a link has yet to be declared. An
  external symbol with its own rule appears once. Anonymous external literals
  remain in the grammar but are outside the production count.

| Grammar    | Concept | Surface | Unmapped | Total |
| ---------- | ------: | ------: | -------: | ----: |
| JavaScript |      36 |     111 |        0 |   147 |
| Python     |      44 |     112 |        0 |   156 |
| Rust       |      39 |     154 |        0 |   193 |

[`sources.json`](sources.json) records the exact upstream revisions, the MIT
licenses, and SHA-256 digests of the source files. The JSON digests use
`JSON.stringify(JSON.parse(source))` to ignore indentation. The [notices](NOTICE)
retain the upstream attributions. The build retrieves `scanner.c` from the
pinned repository revision via the verified source cache. Tree-sitter
requires these scanners for features such as JavaScript automatic semicolon
insertion, Python indentation, and Rust raw strings.

## Import, inspect, and regenerate

Run these commands from a checkout with `npm ci` completed.

```sh
node scripts/tree-sitter-grammar.mjs import grammar.json node-types.json /tmp/grammar-data
node scripts/tree-sitter-grammar.mjs export data/grammars/python /tmp/python-json
node scripts/tree-sitter-grammar.mjs coverage data/grammars/python
```

After updating a mapping, regenerate its `coverage.lino` by redirecting the
coverage command to that file. Import and export preserve rule order, nested
properties, array order, and JSON value types. Tree-sitter validates generator
semantics when it compiles the reconstructed `grammar.json`.

With Tree-sitter CLI 0.27.0 on `PATH`, build WebAssembly parsers from the three
grammar files and their scanners. Set `TREE_SITTER_BIN` to use a specific
executable. The CLI installs its WebAssembly toolchain on first use.

```sh
for language in javascript python rust; do
  node scripts/tree-sitter-grammar.mjs build "$language" "/tmp/full-grammars/$language" || break
done
TREE_SITTER_GENERATED_DIR=/tmp/full-grammars node --test js/tests/tree-sitter-data.test.js
```

The build leaves the regenerated C parser and node metadata in `src/` under the
output directory. CLI 0.27.0 expands the inlined Python `_compound_statement`
and `_simple_statement` and Rust `_declaration_statement` in its generated node
metadata. It also exposes Python's `as_pattern_target` alias. Use `export` to
recover exactly the metadata stored by the pinned upstream grammar revisions.

## Read and write concrete syntax

Use the published `web-tree-sitter` runtime with the functions from
`@link-foundation/universal-translator/grammar`. The three source arguments
below are the contents of the grammar, node-types, and mapping files. `wasm`
contains the bytes of the generated parser.

When using the vendored Meta Language runtime in the same process, import
`Language` and `Parser` from `web-tree-sitter/debug` to load a separate runtime
instance with the published UTF-16 string offsets.

```js
import { Language, Parser } from 'web-tree-sitter';
import {
  createTreeSitterSyntax,
  readTreeSitterData,
  readTreeSitterMapping,
} from '@link-foundation/universal-translator/grammar';

const { grammar } = readTreeSitterData(grammarSource, nodeTypesSource);
const mapping = readTreeSitterMapping(grammar, mappingSource);
await Parser.init();
const parser = new Parser();
try {
  parser.setLanguage(await Language.load(wasm));
  const syntax = createTreeSitterSyntax(grammar, parser, mapping);
  const tree = syntax.read(source);
  const restored = syntax.write(tree);
  console.log(restored === source, tree.errors);
} finally {
  parser.delete();
}
```

The generated reader labels concrete productions and records UTF-8 byte ranges.
The concrete writer preserves tokens, trivia, and text retained during error
recovery. The existing semantic translators remain the default entry points
for cross-language translation.

## Dart templates and comments

The [Dart grammar](dart/grammar.lino) uses [Links expressions](../../scripts/dart-tree-sitter-grammar.mjs)
for all seven external tokens in the pinned Tree-sitter grammar. Immediate
tokens preserve spaces and comment markers within quoted text. The nested
comment rule replaces the non-recursive fallback so that a single closing
marker cannot end two nested comments. Run the catalog command below and
compare `dart/executable.lino` with `data/grammars/dart/grammar.lino`.
Both engine suites use the [same cases](dart/string-samples.json).
`bun experiments/issue-57-session/dart-strings.mjs` compares them with
the Dart formatter without executing the sample programs.

## Lua long brackets

The [Lua grammar](lua/grammar.lino) comes from the pinned Tree-sitter JSON
and [six external token rules](../../scripts/lua-tree-sitter-grammar.mjs).
The opener records its width. Only the first closing bracket with the same
width ends the token. This also handles levels above 255, where the pinned
scanner wraps its counter. [Upstream change](https://github.com/tree-sitter-grammars/tree-sitter-lua/pull/83)

Run the catalog command below and compare `lua/executable.lino` with
`data/grammars/lua/grammar.lino`. JavaScript and Rust read the same
[bracket samples](lua/bracket-samples.json). The optional `level` replaces
`@` in a sample with that many equals signs. Run
`LUA=lua5.4 bun experiments/issue-57-session/lua-brackets.mjs` to compare
parsing and concrete reconstruction with the Lua compiler. Semantic
translation from the imported grammar still needs independent verification.

## GameMaker syntax

The [GameMaker files](gml) include the converted Links grammar and both notices
for its GameMaker and ECMAScript authors. The importer checks the audited
revision before stripping 82 AST construction regions, then requires
identical productions with and without those regions. The PEG.js grammar
reads UTF-16 code units. In this revision every wildcard occurs inside a
delimiter-guarded run or an end-of-input check. Neither half of a surrogate
pair is a delimiter. Identifier classes exclude both halves. This preserves
recognition on well-formed Unicode input including supplementary characters
in comments and strings. The AST construction and translation to the
shared ontology still need independent verification.

The [substitution rules](gml/substitutions.lino) bind the
[newer dialect](gml/modern.lino) to the imported block, expression,
identifier and whitespace rules. It reserves `function` and adds named
function declarations, array literals and interpolated strings. The
original PEG.js importer retains the older dialect. Both engines test the
same [syntax cases](gml/syntax-samples.json). The optional comparison
uses OpenGML in AST mode and a Peggy parser with the upstream JavaScript
actions removed. It records dialect differences separately.

```sh
bun test js/tests/grammar-catalog.test.js -t GameMaker
OGM=/path/to/ogm node experiments/issue-57-session/gml-syntax-oracle.mjs
node experiments/issue-57-session/verify-gml-grammar.mjs /tmp/grammar-catalog
```

## WebAssembly text syntax draft

The [`wat`](wat) directory holds the native Links output of the ANTLR parser
and lexer pinned in the catalog. The catalog selects the `module` entry rule
explicitly. The first rule in the upstream parser grammar reads a single
value. The shared samples exercise module syntax, comments, and rejection of
trailing input in both engines. ANTLR token matching and semantic lowering
still need independent coverage beyond these samples.

The catalog compiles the original ANTLR artifacts and corrects `COMMENT` in
the Links output. The replacement accepts final line comments without a
newline, handles nested block comments recursively, and preserves token
boundaries around adjacent modules. WABT 1.0.39 agrees with the corrected Links
grammar on the six comment fixtures. [Upstream ANTLR lexer report](https://github.com/antlr/grammars-v4/issues/5279)

To regenerate the Links document, run
`node scripts/import-grammar-catalog.mjs data/grammars/catalog.json /tmp/grammar-catalog`
and copy `/tmp/grammar-catalog/wat/executable.lino`. The command exits with an
incomplete status while any catalog entry has open work.

## GNU assembly dialects

The [GNU assembler samples](gnu-asm/samples.json) exercise the shared
Tree-sitter assembly grammar with separate Links extensions for AT&T x86-64
and AArch64. Both accept symbol, size and section directives. The x86-64
rules cover indexed addresses and PLT references. The AArch64 rules distinguish
immediates from whole-line annotations and cover shifted indexes, literal
pools and address relocations. The grammar recognizes syntax. Opcode and
operand validation still belongs to the assembler.

Run `bun experiments/issue-57-session/gnu-assembly.mjs` with Clang installed
to compare the positive and negative samples against both assemblers. The
JavaScript and Rust workspace tests import the checked-in Links documents,
export them again and check the same samples for exact byte reconstruction.
Regenerate both files from the catalog's `gas` and `arm64` entries using
`scripts/import-grammar-catalog.mjs`. Each file comes from the respective
`executable.lino` output. See the [assembly grammar notice](NOTICE).

## Julia strings, commands and comments

[The Julia fixture](julia) stores the nested grammar and node type data
for the revision in [the catalog](catalog.json), together with its
[MIT notice](NOTICE). The scanner reads five zero-width adjacency
tests, nested comments, and interpolating and raw contents. The adapter
splits the two end tokens by delimiter width at each use, retaining the
context when an interpolation contains another string. Explicit
[substitutions](julia/substitutions.lino) guard the short openers against
falling back from an unfinished long opener.

Run `bun test js/tests/grammar-catalog.test.js -t Julia`. The 29 cases
compare concrete source bytes and the spans of comments, content,
escapes, interpolations and prefixed literals. With tree-sitter 0.27.0
and tree-sitter-julia 0.23.1 installed,
`python3 experiments/issue-57-session/julia-scanner-oracle.py` verifies
the same expectations with the independent parser. To compare the raw
and composed imports, run
`node experiments/issue-57-session/verify-scanner.mjs julia CACHE/julia/grammar.json`
with the directory produced by `scripts/import-grammar-catalog.mjs`.

## D lexical rules

[The D fixture](d) includes the nested grammar, node types and [MIT
notice](NOTICE) for the catalog revision of gdamore/tree-sitter-d.
The upstream scanner is copyright 2024 Garrett D'Amore. Seven consuming
external symbols have [Links rules](d/scanner.lino). The adapter checks
that the eighth symbol remains an unused recovery flag. The scanner
tracks identifier and punctuation delimiters in parser state and uses
recursive rules for paired delimiters. [Substitutions](d/substitutions.lino)
replace the expanded comment pattern with recursive nesting. Parser
resource limits still apply.

Run `bun test js/tests/grammar-catalog.test.js -t 'D numbers'` to verify
acceptance, UTF-8 spans and concrete reconstruction. Run
`node experiments/issue-57-session/verify-scanner.mjs d CACHE/d/grammar.json`
to compare with the raw import. Set `ROSETTA_VERBOSE=1` for spans.

For a separate check of the original C scanner, build the small ASCII
callback fixture with the cached, hash-verified scanner.

```sh
cc -I CACHE/d -I experiments/issue-57-session/d-probe \
  experiments/issue-57-session/d-scanner-reference.c -o /tmp/d-reference
/tmp/d-reference
```

The probe compares the original scanner's byte boundaries for binary
digits, the identity operator and empty quoted delimiters. It does not
exercise the full Tree-sitter parser.

## Python layout and strings

[Python's scanner](python/scanner.lino) stores indentation and delimiter
stacks in meta-language operations. Layout checks look past blank lines
and comments without consuming them. The scanner records columns with
eight-column tab stops and a second count with one column per tab to
detect ambiguous indentation. It uses the whitespace before an explicit
line continuation. The complete-program adapter requires nonempty
suites and compares each sibling's indentation with the stack.
[String and comment rules](python/substitutions.lino) use the upstream
[MIT-licensed grammar](NOTICE). The comment substitution keeps
the carriage return of CRLF outside the comment.

Use the catalog cache to reproduce the conversion and comparison.

```sh
bun test js/tests/grammar-catalog.test.js -t 'Python indentation'
node experiments/issue-57-session/verify-scanner.mjs python CACHE/python/grammar.json
python3 experiments/issue-57-session/python-scanner-oracle.py
python3 experiments/issue-57-session/python-tree-sitter-oracle.py
```

The first oracle compiles the samples with CPython 3.14 or newer. It
expects rejection of the legacy backtick expression. The second uses
`tree-sitter==0.27.0` and `tree-sitter-python==0.25.0` and records parser
acceptance and byte spans. See [the comparison](../../docs/case-studies/issue-57/bulk-grammar-conversion.md#python-layout-and-strings)
for deliberate differences.

## R layout and strings

The [R scanner](r/scanner.lino) stores delimiter scopes on a stack. Inside
parentheses and subscript brackets a newline can be trivia. Braces allow
newlines before `else` and empty statements between separators. Each raw
string records its opening quote, closing bracket and exact dash count.
The [substitution](r/substitutions.lino) keeps comment bytes separate from
the line ending. The grammar and node types come from the pinned
[MIT-licensed source](NOTICE). The source data retains the original
recovery rules. For complete programs the importer requires separators
between expressions, including adjacent raw strings.

With the offline catalog in `CACHE` run the Links cases, R's parser and
the isolated upstream scanner in order.

```sh
node experiments/issue-57-session/verify-scanner.mjs r CACHE/r/grammar.json
node experiments/issue-57-session/r-scanner-oracle.mjs
cc -I CACHE/r -I experiments/issue-57-session/r-probe \
  experiments/issue-57-session/r-scanner-reference.c -o /tmp/r-reference
/tmp/r-reference
```

The native R check parses each program from a byte connection without
executing it. Compare the [acceptance and delimiter evidence](../../docs/case-studies/issue-57/bulk-grammar-conversion.md#r-layout-and-strings).

## C# strings and declarations

The [C# scanner](csharp/scanner.lino) stores string style, quote count
and dollar count on stacks so a nested interpolation restores its
parent's delimiter widths. The [substitution](csharp/substitutions.lino)
keeps C# comment boundaries at Unicode line terminators. The importer
uses grammar productions for optional semicolons, modified lambda
parameters and a conditional directive before an else clause. The
pinned grammar and node types retain their [MIT notice](NOTICE).

Compare the 60 samples with Roslyn using the installed .NET SDK.
Both commands parse without executing the examples.

```sh
node experiments/issue-57-session/verify-scanner.mjs csharp CACHE/csharp/grammar.json
bash experiments/issue-57-session/csharp-scanner-oracle.sh
```

## PHP boundaries and interpolation

PHP uses different word rules for ordinary identifiers, class names,
variables and names within interpolated strings. The [scanner](php/scanner.lino)
keeps the active heredoc and nowdoc names on a stack. The [substitution
rules](php/substitutions.lino) bind the [markup rules](php/tags.lino)
so an opening PHP tag inside markup always starts a program. Keep the
[MIT notice](NOTICE) with the original grammar and node types.

Compare the composed grammar with the PHP syntax checker. The second
command passes each sample to PHP on standard input with execution disabled.

```sh
node experiments/issue-57-session/verify-scanner.mjs php CACHE/php/grammar.json
node experiments/issue-57-session/php-scanner-oracle.mjs
```

## Jasmin assembly

The [JVM catalog entry](catalog.json) pins the Java CUP grammar, two
vocabulary tables and the scanner sources. The [converted grammar](jvm/grammar.lino)
retains the [Jasmin notice](NOTICE).
The importer reads the tables as data. It never evaluates Java initializers
or CUP actions. The [scanner](jvm/scanner.lino) and
[substitutions](jvm/substitutions.lino) bind the terminal names, check
limits and handle a missing final newline. The parser reports the original
action offsets for separate semantic verification.

To check against the same upstream build, use the Jasmin jar from
[8c74d99](https://github.com/davidar/jasmin/tree/8c74d999dbbf0c064d13083beda09bd3eb4ec2d0)
with SHA-256 `090016d6d934c357e406d889a18a04a22d01e6424024c3ce147ede425e192335`.
Use the catalog output directory in place of `CACHE`.

```sh
bun test js/tests/grammar-catalog.test.js -t Jasmin
javac -cp jasmin.jar -d CACHE experiments/issue-57-session/JasminSyntax.java
node experiments/issue-57-session/jasmin-oracle.mjs CACHE/jvm/executable.lino jasmin.jar CACHE
```

## Free-form Fortran

The [Fortran snapshot](fortran) retains the grammar, node types and
[pinned license](NOTICE). The [scanner](fortran/scanner.lino)
keeps newlines between statements, consumes continuation lines and
compares a DO label with the innermost matching loop. A shared terminal
statement can finish more than one loop. The literal rules check the
radix of BOZ digits and the length of a Hollerith constant. The accepted
dialect includes suffix BOZ literals and Hollerith constants in PRINT.

From the repository root, use the same source cache for all comparisons.
The optional Python comparison uses tree-sitter 0.27.0 and
tree-sitter-fortran 0.6.0. The native check uses gfortran.

```sh
node experiments/issue-57-session/verify-scanner.mjs fortran CACHE/fortran/grammar.json
node experiments/issue-57-session/fortran-scanner-oracle.mjs
python3 experiments/issue-57-session/fortran-tree-sitter-oracle.py
cc -I CACHE/fortran -I experiments/issue-57-session/r-probe experiments/issue-57-session/fortran-scanner-reference.c -o CACHE/fortran-scan
CACHE/fortran-scan
```

See the [comparison and known differences](../../docs/case-studies/issue-57/bulk-grammar-conversion.md#free-form-fortran).

## MATLAB

The [MATLAB grammar](matlab) keeps the pinned MIT notice. The
[scanner](matlab/scanner.lino) and [layout](matlab/layout.lino) distinguish
commands, matrix column boundaries, operators, strings and transpose.
Use the same cache as the catalog importer for the generator input.
The optional comparison uses tree-sitter 0.27.0 and tree-sitter-matlab 1.3.4.

```sh
node experiments/issue-57-session/verify-scanner.mjs matlab CACHE/matlab/grammar.json
python3 experiments/issue-57-session/matlab-tree-sitter-oracle.py
```

See the [comparison and known differences](../../docs/case-studies/issue-57/bulk-grammar-conversion.md#matlab).

## Common Intermediate Language

The [ILAsm files](cil) retain the .NET runtime MIT license. The converter
reads the Bison grammar, keyword and opcode tables as data. It composes
the [scanner](cil/scanner.lino) with [substitutions](cil/substitutions.lino)
for lexical context and typedefs. Both translators use the
[reserved word list](../runtime/cil-words.json) from those tables.

The two optional native comparisons use Microsoft.NETCore.ILAsm 8.0.0.
Set `ILASM` to the assembler path if it isn't on PATH. The literal probe
reads compiled bytes without executing the assembly.

```sh
bun test js/tests/grammar-catalog.test.js -t ILAsm
bun test js/tests/machine-dialects.test.js -t 'quotes ILAsm'
node experiments/issue-57-session/verify-cil.mjs
node experiments/issue-57-session/cil-words.mjs | diff - data/runtime/cil-words.json
node experiments/issue-57-session/cil-oracle.mjs
python3 experiments/issue-57-session/cil-literal-oracle.py
```

See the [ILAsm analysis](../../docs/case-studies/issue-57/bulk-grammar-conversion.md#ilasm).
