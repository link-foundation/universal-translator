# Using the translator

[Quick start](../README.md#quick-start) · [Programs](translation.md) · [API](api.md) · [Maintenance](maintainers.md)

## Library, CLI, HTTP API and Docker

The same translator is available four ways:

```js
import {
  createTranslator,
  createTranslationServer,
} from '@link-foundation/universal-translator';

createTranslator().translate('console.log("Hi");', 'javascript', 'python');
createTranslationServer().listen(8080); // GET /languages, POST /translate
```

```bash
universal-translator translate javascript python app.js
universal-translator serve --port 8080   # or PORT=8080, or PORT: 8080 in .lenv
curl -d '{"source":"console.log(\"Hi\");","from":"javascript","to":"rust"}' \
  -H 'content-type: application/json' http://localhost:8080/translate
docker build -t universal-translator .
docker run --rm -p 8080:8080 universal-translator          # the HTTP API
docker run --rm -i universal-translator translate javascript go - < app.js
```

`POST /translate` takes `{source, from, to, fragment?, mode?, commonLibrary?, questionApi?,
commentLanguage?, commentFrom?, identifierLanguage?, identifierFrom?, layout?, braces?, indent?,
allOrNothing?, rules?}` and answers `{output, complete, errors, coverage?,
lineMap?, regionMap?, detected?}`, or `{error}` with status 400. Regular expression rules
are refused unless the server is created with
`createTranslationServer({ allowRegexRules: true })`.
Use [`questionApi`](questions.md) to select how the generated function answers a question.
Partial translations return both maps, with empty arrays when there are no
matching locations. Setting `allOrNothing` to `true` omits both maps and coverage.

The Rust command line has the same `serve [--port <port>] [--host <host>]`
command (`std::net` and a minimal HTTP/1.1, one request per connection, no web
framework). It reads `PORT`, `HOST` and `.lenv` like the JavaScript one,
prints `Listening on http://<host>:<port>`, and returns the same JSON for
`/languages` and `/translate` as the JavaScript server, apart from the parser's
message for malformed JSON. See `universal_translator::server` and the
comparisons in `rust/tests/serve.rs`.

### Live translation, execution and simplification

Send the contents of the pane you edited. For example, to edit the Python on
the right, translate it to JavaScript on the left and run both programs, use
the same JSON with the CLI, HTTP service or Docker image.

```bash
edit='{"source":"print(6 * 7)","from":"javascript","to":"python","reverse":true}'
echo "$edit" | universal-translator live -
curl -H 'content-type: application/json' -d "$edit" http://localhost:8080/live
echo "$edit" | docker run --rm -i universal-translator live -
echo 'print(42)' | universal-translator execute python - --backend javascript --timeout-ms 10000
echo 'print(42)' | universal-translator meta python - --nested
echo 'WHERE ok AND true' | universal-translator simplify sql -
```

```js
import { translateLive } from '@link-foundation/universal-translator';

const pair = await translateLive({
  source: '// Leap year in JavaScript',
  to: 'perl',
  execute: false,
  selection: { side: 'left', start: 16, end: 26 },
});
// pair.right starts with "# Leap year in Perl"
// pair.selection.ranges is [{ start: 15, end: 19 }]
```

`POST /live` accepts the translation options above. `from` and `to` always name
the left and right panes. Their defaults are `auto` and `python`. Use
`reverse: true` for a right edit or a left language change. When reversing
with automatic detection, supply the last detected `autoLanguage` (defaults
to `javascript`). Fragment handling and execution are on by default.

The response contains `left`, `right`, the translated `output`, diagnostics,
two `views` with indented meta text, and two execution `results` in pane order.
`execute: false` gives an empty results array. The optional `selection` uses
half-open UTF-8 byte offsets and maps to ranges in the opposite pane.
`lineMap` and `regionMap` always go left to right. Line numbers in the maps
and selection are zero-based.

| HTTP POST    | JavaScript library                                           | CLI input and result                                                                                                                       |
| ------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `/live`      | `await translateLive(request)`                               | `live` reads a JSON request and prints the pair as JSON.                                                                                   |
| `/execute`   | `await executeProgram({ source, from, backend, timeoutMs })` | `execute <from>` reads one program and prints its result as JSON.                                                                          |
| `/simplify`  | `simplify(source, language)`                                 | `simplify sql` or `simplify graphql` reads a query and prints the simplified text. HTTP takes `{source, language}` and returns `{output}`. |
| `/rules`     | `await editRules({ rules })`                                 | `rules` reads JSON with a rule object or Links Notation string and returns JSON with the checked rules and their Links Notation `output`.  |
| `/standards` | `await editStandards(request)`                               | `standards` reads a JSON vocabulary or word request and returns JSON with the edited standard.                                             |

Each command reads a file or stdin. With Docker, pass the same command after
the image name or use the HTTP server. The Rust CLI and server use Node.js and
the installed JavaScript package for these five operations. For a separate
installation, set `UNIVERSAL_TRANSLATOR_JS_ROOT` to the package directory
containing `bin` and `js/src`. Rust library callers can use `live_json`,
`execute_json`, `simplify_json`, `rules_json` and `standards_json` in
`universal_translator::live`. Native translation and `meta` work independently.

The default `backend`, `meta`, tries WebAssembly and falls back to QuickJS.
Set `wasm` or `javascript` to request just that backend. Each run returns
the generated `code`, console `output`, elapsed milliseconds and any `error`.
The optional `image` is a data URL for supported Canvas 2D drawings or printed
SVG. Each translation or run has a separate `timeoutMs` (100 to 300000,
default 10000). The server accepts two concurrent live requests. Additional
requests receive HTTP 503. Library callers can pass `{ signal }` as a second
argument to cancel a worker request.

Use `{"language":"python"}` to read a vocabulary. Add `"name":"Short"` and
`"entries":[{"concept":"functionKeyword","words":["fn"]}]` to save a variant.
Pass the returned `id` as a language and the returned `standards` array or
Links Notation `output` as `standards` on later requests. Send `remove` with
the id to delete a variant. Requests leave the server catalogue unchanged.
For word definitions, send `{"words":true,"word":"twice","definition":"two times"}`.
Reuse the returned `output` as `standard`. Omitting `definition` looks up a word
using the bundled dictionary and optional `definitions` cache. Set `online: true`
to allow Wikidata requests.

### Partial translation, detection and rules

Translation is partial by default. Whatever reads is translated, and every
part that does not is kept as a comment with its error:

```bash
universal-translator translate auto javascript app.py   # detect the source
universal-translator translate python go app.py --all-or-nothing
universal-translator coverage python app.py   # lines:, readLines:, coverage:, errors:, parts:
universal-translator detect app.py            # the likeliest languages first, one per line
universal-translator detect app.py --json     # either report as JSON
universal-translator translate russian python a.txt --rules examples/rules/russian-at-most.lino
```

```js
import {
  createTranslator,
  detectLanguage,
  translatePartial,
} from '@link-foundation/universal-translator';

translatePartial(
  'x = 1\nwith open(f) as g:\n    y = 2\n',
  'python',
  'javascript'
);
// { text, complete: false, errors: [{ line: 2, endLine: 2, message }], coverage }
detectLanguage('fn main() {}\n')[0].id; // 'rust'

// Rules as data, one list per stage of the pipeline:
createTranslator({
  rules: {
    source: [{ find: 'ничего', replace: 'Ничего', language: 'russian' }],
    templates: {
      russian: { 'less-or-equal': ['{left} самое большее {right}'] },
    },
    names: [{ find: 'n', replace: 'count' }],
    output: [{ find: '(\\d+)', replace: '[$1]', regex: true }],
  },
});
```

### Rules on Meta nodes

**JavaScript compatibility.** No npm release through `0.33.0` supports indented
`rule` groups or the `parsed`, `generalized` and `adapted` stages. The first
planned release with both features is `0.34.0`. The npm build of `0.33.0`
(`gitHead` `213ac4d74c876752a3f387d3bfddfeb1c6020de4`) exposes only
`source`, `templates`, `names` and `output` in `ruleStages`. Its reader fails
on the first indented group with `The source rule 1 has no field "rule"`.
[Revision `9fd92c08`](https://github.com/link-foundation/universal-translator/commit/9fd92c08d2b88882d49e3c09527e6947b8697655)
also reports `0.33.0` in `package.json` and supports both features.

The [staged Meta example](../examples/rules/meta-stages.lino) rewrites
`say("greeting");` to `print("hi", end="")` in Python. Run it with

```sh
echo 'say("greeting");' | universal-translator translate javascript python - --rules examples/rules/meta-stages.lino
```

To check an installed JavaScript package, save the linked example as
`meta-stages.lino` in the working directory and run this ES module.

```js
import { readFileSync } from 'node:fs';
import {
  createTranslator,
  readRules,
} from '@link-foundation/universal-translator';

const rules = readRules(readFileSync('meta-stages.lino', 'utf8'));
const translator = createTranslator().withRules(rules);
console.log(translator.translate('say("greeting");', 'javascript', 'python'));
// print("hi", end="")
```

Use `source` for input text and `output` for emitted text. Between those
boundaries, three stages select [Meta forms](source-layout.md#follow-a-program-through-the-translator).

| Stage         | Nodes visited                                       | Optional language filter |
| ------------- | --------------------------------------------------- | ------------------------ |
| `parsed`      | Source concepts before understanding                | Input                    |
| `generalized` | Shared operations after inference                   | Input                    |
| `adapted`     | Target concepts after adaptation and before writing | Output                   |

For example, this changes calls named `notify` while leaving quoted strings,
comments and similarly named functions alone.

```text
parsed:
  rule
    concept Call
    field callee
    find notify
    replace console.log
    language javascript
```

Each rule needs a concept, a declared `word` field, and nonempty literal
`find` and `replace` values. Rules run children first and in list order
at each node. They match the entire value and preserve the original
concrete syntax. Regular expressions are confined to the two text stages.
An optional language selects the exact profile ID. Validate changes to
names and operations against the target's semantics before deploying rules.

A rule file is indented Links Notation. Each stage groups its rules in
order. Each anonymous link starts with the reference `rule` and groups its fields. A natural language
definition can nest sequences, literals and captures.
`readRules` and `formatRules` (in Rust, `custom_rules::read_rules` and
`format_rules`) convert between the text and the object above. The readers
also accept one-line rules such as `(find n) (replace count)` and JSON
rule files.

[examples/rules/russian-at-most.lino](../examples/rules/russian-at-most.lino)
combines source substitutions, controlled prose, name changes and output substitutions.

```
source:
  rule
    find ничего
    replace Ничего
    language russian
templates:
  russian
    less-or-equal
      sequence
        capture left
        literal ' самое большее '
        capture right
names:
  rule
    find n
    replace count
output:
  rule
    find pass
    replace 'pass  # ничего'
    language python
  rule
    find '(\d+)'
    replace '[$1]'
    regex true
    language javascript
```

`POST /translate` takes `rules` as this text or as the object.

### Checking that two programs are equivalent

`check-equivalence` reads a source and its translation into meta programs
and compares them line by line. Comments, blank lines, imports, declared
types and mutability are left out, because they do not change what a
program does. Without a translation it checks what the translator writes.
When the programs differ it prints the first differing lines of the meta
programs and exits with status 1.

Use `translate --check-equivalence` to translate a complete program and
check it in one invocation. This option writes only the checked translation
to standard output. It fails on incomplete input or a difference in the
recovered meta program, and cannot be combined with fragments or candidates.

Both CLIs accept collections of complete text programs. Use
`translate-batch [file|-]` for the same translation as `translate --all-or-nothing`
with default options. Use `translate-checked-batch [file|-]` for literal mode
with the equivalence check. Send a JSON array such as
`[{"from":"python","to":"go","source":"print(3)\n"}]`. Read every result in order.
Each contains either `translation` or `error`. A valid batch exits successfully
even when an individual program fails. Malformed input fails the command.

```bash
universal-translator check-equivalence javascript python sum.js sum.py
# equivalent: true
# metaLines: 7
universal-translator check-equivalence javascript rust sum.js   # checks the translation
universal-translator translate javascript rust sum.js --mode literal --check-equivalence
universal-translator check-equivalence javascript python sum.js changed.py
# equivalent: false
# metaLines: 7
# differences:
#   (line 5) (source 'number 3') (target 'number 4')
# The python translation does not do what the javascript source does
```

```js
import {
  checkEquivalence,
  createTranslator,
} from '@link-foundation/universal-translator';

checkEquivalence(createTranslator(), {
  source,
  from: 'javascript',
  to: 'python',
  translation, // optional: the translator writes one when it is left out
});
// { equivalent, translation, metaLines, differences: [{ line, source, target }] }
```

In Rust this is
`check_equivalence(&Translator::new(), (source, from), (Some(translation), to), Options::default())`,
which returns an `Equivalence { equivalent, translation, meta_lines, differences }`.
Every committed translation in `examples/programs/translated` is equivalent
to its JavaScript source (`experiments/issue-14/equivalence-matrix.mjs`; the tests are
`js/tests/equivalence.test.js` and `rust/tests/equivalence.rs`).

### Layout: the source's whitespace, by default

Partial translation (the default of the command line, the server and the
web demo) keeps the concrete layout of the source wherever the target has
the same tokens: the spaces inside a line, the step of indentation, the
blank lines, the blank lines around the code and the line ends. It also
returns `lineMap`, the 0-based `[source line, target line]` pairs that the
web demo uses to keep both editors in step. `regionMap` (`region_map` in Rust)
adds pairs of `{source: {start, end}, target: {start, end}}`, using half-open
UTF-8 byte offsets in the original input and final output. Several pairs can
share an endpoint when a construct expands or contracts. Semantic subregions
distinguish expressions and statements on the same line; readers that cannot
resolve a smaller region retain their recorded line ownership. The editor
uses these regions for inline colours and precise linked selections.
`--layout target` (`layout:
'target'`) writes the layout of the target's emitter instead:

```bash
printf '\nconsole.log( "Hello World!");\n\nconsole.log(1+ 2);\n' > hello.js
universal-translator translate javascript python hello.js
# (blank line)
# print( "Hello World!")
# (blank line)
# print(1+ 2)
universal-translator translate javascript python hello.js --layout target
```

Spaces that would join two tokens (`u "x"`), make a call a grouping
(`f (x)`), or sit next to `.`, `:` and the like are left as the target
writes them, and Bash keeps its own spacing. `examples/layout/` holds the
examples both implementations are checked against; see the
[issue 14 case study](case-studies/issue-14/README.md).

### Brace placement and indent width

`--braces same-line|next-line` and `--indent <n|tab>` (`braces` and
`indent` in the library and in `POST /translate`; `Options::style` in
Rust) write the target in a style of its own. Each opening brace goes on
the line of its statement or on a line of its own (with `}`, `else` and `{`
on lines of their own), and each block is indented by 1 to 16 spaces or a
tab. Translating a program into its own language restyles it:

```bash
universal-translator translate javascript csharp sign.js --braces next-line
universal-translator translate javascript javascript sign.js --indent 2
```

Go keeps the brace on the line of its statement, as its grammar needs.

### Language versions, comment languages and the meta view

A target may name a version of a language (`python@2`, `english-british`,
`minimal-russian`). Comments are kept with their spacing, as in a concrete
syntax tree, and may be translated to another natural language on their
own. When `--comment-from` is left out, the comment language is detected:

```bash
universal-translator translate javascript python@2 app.js --comment-language russian
universal-translator translate python python app.py --comment-language german  # comments only
universal-translator meta python app.py   # the meta language as an indented tree
universal-translator meta python app.py --json   # the same program as JSON
```

A version changes how a program is written, and a language reads the
programs of all its versions; it changes how a program is read only where
two versions disagree (`print(x)` ends the line in Swift 2 and later, not
in `swift@1`). Besides `python@2` and `python@3.5` (no f-strings),
`javascript@es5` writes `var`, `+` joins, a signed truncation helper and a fill loop
instead of `let`, `const`, template strings, `Math.trunc` and
`Array(n).fill`; `php@5` writes `(int) (a / b)` and `array(...)` instead of
`intdiv` and `[...]`; `csharp@5` joins text with `Convert.ToString` and `+`
instead of `$"..."`; `scala@2.9` joins text with `String.valueOf` and `+`
instead of `s"..."`; `lua@5.1` divides with `math.floor(a / b)`;
`java@1.4` counts over the indexes of an array instead of a for-each loop;
and `swift@1` writes `println(x)` and `print(x)` instead of `print(x)` and
`print(x, terminator: "")`. Ask for `universal-translator languages` or
`versionsOf(id)` to list the versions of a language, and an unknown version
is an error (`php has no version "4"`).

The Hello World Collection (http://helloworldcollection.de) is a test corpus:
`node scripts/hello-world-collection.mjs --fetch` downloads the page (after
asking `robots.txt`), caches it under
`docs/case-studies/issue-14/data/hello-world-collection/`, extracts the
program of every language id and records in
`docs/case-studies/issue-14/hello-world-coverage.lino` which programs read
into the meta language and why the others do not.

The meta view is indented Links Notation: one line per node with its kind,
its main value and its other plain fields as `(name value)` links, and its
child nodes nested below it with no field labels and no block markers. A
field that follows a block, such as the `else` branch, is introduced by one
plain word (`otherwise`):

```
program
  function twice (blank-after true) (return-type integer)
    parameter n (type integer)
    if
      binary greater (type boolean)
        name n (type integer)
        number 1 (type integer)
      return
        binary multiply (type integer)
          name n (type integer)
          number 2 (type integer)
      otherwise
        return
          number 0 (type integer)
  call print-line (library standard)
    call twice (type integer)
      number 3 (type integer)
```

The generalized Meta view uses standard library calls for writing output
(`print-line`, `print`, `print-error-line`, `print-error`), taking an array's
`length` and performing operations such as `absolute-value`, `decode-utf8`
and `map-get`. A call must name the standard library and have the declared
number of arguments to specialize. A user function with the same spelling
stays a user call. Collection members share one concept and retain their
individual operation names. `generalize` and `specialize` convert the tree
in either direction. `fromMeta` accepts either form.

```js
import { generalize, specialize } from '@link-foundation/universal-translator';

const meta = translator.toMeta(
  'numbers = [1, 2]\nprint(len(numbers))\n',
  'python'
);
const general = generalize(meta);
// Evaluate { Call print-line (library standard) [Call length (library standard) [numbers]] }
translator.fromMeta(general, 'c'); // printf("%d\n", (int) (sizeof numbers / sizeof numbers[0]));
specialize(general); // the same program as toMeta wrote it
```

The `meta` command also reads comments and strings with the grammars
they are written in (`--shallow` leaves them as plain text;
`nestGrammars` / `nest_grammars` do the same in code). A comment is read
as prose of the natural language most of its words belong to: its
sentences, its words and the concepts, semantic primes or program words
they stand for. Code quoted between backticks, and a string that one of
the programming languages reads whole, is read as a nested program. A
text longer than twelve words is written once in the `texts` of the
program and referred to by id from every comment and string that holds
it. `unnest` gives back the plain program, and `fromMeta` accepts the
nested form too:

```
program
  paragraph text-1 (text 'This program reads a list of numbers, adds them and prints the sum of all of them')
    prose english
      sentence
        word This (part prime) (prime this)
        word program (concept program) (part noun)
        word reads (concept read) (part verb)
        ...
  comment 'Prints `x + 1`'
    prose english
      sentence
        word Prints (concept print) (part verb)
        code javascript
          program
            evaluate
              binary add (type integer)
                name x
                number 1 (type integer)
  declaration x (mutable false) (type integer)
    number 1 (type integer)
  call print-line (library standard)
    binary add (type integer)
      name x (type integer)
      number 1 (type integer)
  comment (reference text-1)
```

```js
import {
  createTranslator,
  formatMeta,
  translateComments,
  versionsOf,
  naturalLanguageVersions,
} from '@link-foundation/universal-translator';

const translator = createTranslator();
translator.translate('// number\nlet x = 1;\n', 'javascript', 'python@2', {
  commentLanguage: 'russian',
}); // '# число\nx = 1\n'
translateComments('# number\nx = 1\n', 'python', { to: 'russian' });
formatMeta(translator.toMeta('x = 1\n', 'python'));
versionsOf('python'); // [{ version: '3', default: true }, { version: '2' }]
naturalLanguageVersions('english'); // regions, standards and minimal-english
```

Every natural language has a `minimal-<id>` version restricted to the 65
semantic primes of Natural Semantic Metalanguage. `createStandard`,
`defineWord` and `wikidataLookup` build a standard of at most 1024 words
whose other words are defined recursively through it. The Rust crate has
`universal_translator::natural::standards` with the same standards and
`define_word`; its Wikidata lookup never fetches (the standard library has no
HTTPS), it answers from a definition cache in the file format of
`scripts/precache-definitions.mjs` (`data/definitions/wikidata-english.lino`,
shipped with the crate as `precached_definitions("english")`), so definitions
the JavaScript side fetched once work offline in both. The web demo edits
standards and settings, and switches between the languages on both sides.
The Rust crate has the same versions, comment languages and
`--comment-language`/`--comment-from` flags. See the
[issue 6 case study](case-studies/issue-6/README.md).

The web demo detects the source language by default, lists the untranslated
parts and edits the same rules visually. `node scripts/rosetta-code.mjs all`
measures coverage over every Rosetta Code task; see the
[issue 8 case study](case-studies/issue-8/README.md). Pull requests build the
image and smoke test both the CLI and the API inside it.

See [Unicode scalar text operations](unicode-text.md) for portable text
length, indexing, slicing, iteration and comparison.

### External grammar workspaces

The [grammar workspace](grammar-workspace.md) imports nine grammar formats
into an executable shared IR, preserves concrete source trees and provenance,
and supports updates, dependency resolution, merges, editions and transforms
in JavaScript and Rust. Custom semantic readers join the existing translation
stages. The browser-safe JavaScript entry is
`@link-foundation/universal-translator/grammar`; a runnable example is
`node examples/grammars/import-and-translate.mjs`.

Both CLIs use Meta Language for grammar-backed CSTs and checked program
translation between JavaScript, Rust, Lean and Rocq. The npm artifact includes
the pinned JavaScript engine and its grammars.

A source checkout downloads the pinned JavaScript dependency during `npm ci`.
Only its lock and compatibility patches are tracked. If install scripts are
disabled, run `node scripts/update-meta-grammar.mjs` before using grammar APIs.
The [dependency instructions](../vendor/meta-language-grammar/README.md) describe
digest verification, offline package use, and updating the pin.

```bash
universal-translator encode-cst JavaScript examples/programs/hello-world.js > hello.lino
universal-translator decode-cst hello.lino > hello.js
universal-translator translate-program cst rust hello.lino > hello.rs
```

The JavaScript CLI accepts `UNIVERSAL_TRANSLATOR_META_LANGUAGE` to use an
explicit compatible module file. The checked program command rejects syntax
errors and constructs outside the portable language subset. Run
`node examples/translation/verify-portable-programs.mjs --native-logic` with
Node, Rust, Lean and Rocq installed to execute examples in all four languages.

### Decorators

Every stage of the pipeline is a replaceable function, and every stage can
also be wrapped. A decorator receives the inner implementation of a stage
and returns the wrapped one, so it can trace calls, rewrite the input or the
output, cache or fall back. The stages are `parse`, `infer`, `lift`,
`readMachine`, `readNatural`, `emit`, `emitMachineCode` and `writeNatural`.
Decorators of one stage compose in the order they are added: the first is
innermost, the last sees the input first and the output last.

```js
import { createTranslator } from '@link-foundation/universal-translator';

const translator = createTranslator({
  decorate: {
    // trace every program that is emitted
    emit: (next) => (meta, to) => {
      console.error(`emit ${to}`);
      return next(meta, to);
    },
  },
})
  // rewrite the output of the emitter
  .decorate('emit', (next) => (meta, to) => next(meta, to).toUpperCase());

translator.translate('console.log("Hi");\n', 'javascript', 'python');
// 'PRINT("HI")\n', after "emit python" on stderr
```

`translator.decorate(stage, decorator)` and
`translator.decorate({ stage: decorator | [decorators] })` return a new
translator, and `withRules` keeps the decorators. The Rust crate has the
same API: `Translator::new().decorate_emit(|next| Arc::new(move |meta, to|
next(meta, to).map(|text| text.to_uppercase())))`, with one `decorate_*`
method per stage and the stage types in `universal_translator::stages`.
