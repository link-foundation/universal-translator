# @link-foundation/universal-translator

Translate programs between languages through a typed meta language, with
matching JavaScript and Rust implementations. The translator is built from
grammar and rule tables, not from per-program templates. It reads JavaScript,
TypeScript, Python, Ruby, Lua, PHP, C, C++, C#, Java, Go, Rust, Kotlin,
Swift, Perl, Dart, Scala, Julia, R, Groovy, Objective-C, Nim, D, Pascal,
Fortran, Ada, Visual Basic .NET, Bash, MATLAB/Octave, Zig, Lean 4, Rocq and
GameMaker Language (33 languages), and writes any of them. It can also lower a program to x86-64
assembly (NASM or GNU as, AT&T), ARM64 assembly, CIL (ILAsm), JVM bytecode
(Jasmin), LLVM IR or WebAssembly text. These machine targets appear in
`languages()` flagged `machine: true`, after the programming languages.

## Translate a program

```sh
npm ci
node bin/universal-translator.js translate javascript python examples/programs/factorial.js
node bin/universal-translator.js translate python rust - < program.py
node bin/universal-translator.js translate javascript nasm examples/programs/fizz-buzz.js
node bin/universal-translator.js meta go examples/programs/hand-written/sum-of-squares.go
node bin/universal-translator.js languages
cargo run --locked -- translate-grammar javascript kotlin examples/programs/factorial.js
```

Both CLIs read a file, or standard input when you omit the file or pass `-`.
The JavaScript package supports Node.js 20 and later, Bun and Deno.

The [Tree-sitter grammar data](data/grammars/README.md) includes complete syntax
definitions and production coverage reports for JavaScript, Python, and Rust.
It also documents how to generate parsers and use them for lossless concrete
source round trips.

```sh
node bin/universal-translator.js translate wasm python examples/programs/binary/wasm-stack.wasm
cargo run --locked -- translate wasm javascript examples/programs/binary/wasm-stack.wasm
```

The binary reader accepts a straight-line WebAssembly 1.0 subset with signed
`i64` arithmetic, functions, locals, and the `env.print_integer` and
`env.print_newline` host imports. It requires an exported `main` function.
The JavaScript API accepts bytes with `translateWasm(bytes, target)` and
`toMetaWasm(bytes)` on a translator instance. The Rust methods are
`translate_wasm(bytes, target, options)` and `to_meta_wasm(bytes)`.
Translations for this subset use integers representable by the target and
assume valid, nontrapping operations. See the
[binary case study](docs/case-studies/issue-16/WASM-BINARY.md) for coverage.

Use `translate jvm-class python examples/programs/binary/StackArithmetic.class`
in either CLI to read a compiled JVM class. The supported Java 8 through 21
class file subset has a straight-line `main` with integer arithmetic, locals
and `System.out` printing. The API methods are `translateJvmClass` and
`toMetaJvmClass` in JavaScript, and `translate_jvm_class` and
`to_meta_jvm_class` in Rust. See the [JVM class file case study](docs/case-studies/issue-16/JVM-CLASS.md).

Each translation runs these stages:

1. A lexer and a table-driven parser read the source language.
2. Understanding rules turn the syntax tree into a meta program.
3. Type inference gives every value a type.
4. Meaning rules and any configured meta→meta layers rewrite the program.
5. Context rules adapt it to the target language.
6. An emitter writes the target syntax. For the machine targets, the program
   is first lowered to a stack machine.

Pick a mode with `--mode`:

- `context-dependent` (the default) adapts names, comments and terms such as
  "function" or "method" to the target language.
- `literal` keeps names and comment text as written.
- `same-effect` keeps only what the program does and may restructure it.

The meta language has integers, text, booleans and integer arrays. Arrays
are indexed from 0 in the meta language, and languages that count from 1
shift every index. In C an array is a local variable-length array, so its
length is `sizeof a / sizeof a[0]`. The sieve, bubble sort and sum and
product examples use arrays. The case study lists the other compromises.

`createTranslator({ layers })` takes rule layers that can be replaced or
decorated. The common library in `common-library/` only hides differences
between standard libraries, such as printing. `--common-library` translates
every print into a call to it.

The supported translations of the programs in `examples/programs` are in
`examples/programs/translated`. Both engines check their output against these
files. `node examples/programs/verify-native.mjs` runs each translation with
its native toolchain, and CI runs it with `--require-all`. The input and file
examples run in temporary directories with fixed stdin, arguments and input
files. The verifier compares standard output and the exact bytes written to
the declared output files. GameMaker Language has no runtime outside the
GameMaker IDE, so its translations are checked by reading them back into the
same meta program.

JavaScript, TypeScript, Python, Ruby, Rust, Lean, and Rocq use the accompanying
common-library files to read stdin and read or write UTF-8 files. Reading lines
removes LF and CRLF terminators, and reading stdin at EOF returns an empty
string. Whole-file reads preserve line endings and writes replace the file.
Run WebAssembly text with WABT and
`node examples/programs/run-wasm.mjs program.wat [arguments...]`.
The runner supplies stdin, files, and arguments through WebAssembly host imports.
Native Linux assembly and LLVM IR translations link with
`common-library/machine_host_io.c` using the System V x86-64 or AArch64 ABI.
The [native verifier](examples/programs/verify-native.mjs) provides the matching
assembler and linker commands, including loading the runtime with `lli`.
CIL and Jasmin JVM translations run with `common-library/MachineHostIO.cs`
and `common-library/MachineHostIO.java`, respectively. The native verifier
compiles the matching library and places it alongside the generated program.
Rocq programs that use host I/O run through OCaml extraction. See the
[Rocq execution instructions](common-library/README.md#rocq-host-io).

## Translate a statement or a function on its own

A fragment is a whole program, one or more function definitions, or one or
more statements. `parseFragment` tries the source in that order and
returns its kind. `translateFragment` writes the same kind of fragment
in the target, without a main function, a class or imports.

```js
import {
  parseFragment,
  translateFragment,
} from '@link-foundation/universal-translator';

parseFragment('x = x + 1;', 'javascript').kind; // 'statements'
translateFragment('x = x + 1;', 'javascript', 'pascal'); // 'x := x + 1;\n'
translateFragment('def square(n):\n    return n * n\n', 'python', 'rust');
// 'fn square(n: i64) -> i64 {\n    return n * n;\n}\n'
```

```sh
echo 'x = x + 1;' | node bin/universal-translator.js translate javascript pascal --fragment
```

The Rust crate has `parse_fragment` and `translate_fragment`, as free
functions and as methods of `Translator`, and its command line has the same
`--fragment` flag. A fragment must be complete. A function ends with its
closing, a block statement with its end, and a single line statement is a
whole statement. Otherwise the error says what is missing and where, for
example `The fragment is not complete: it ends before its closing (line 2)`.

Every fragment in `examples/programs/fragments` is translated into every
language under `examples/programs/fragments/translated`. Both test suites
check these files and read each of them back into the same JavaScript.

Limits:

- Variables that the fragment uses but does not declare stay undeclared.
  Pascal, Fortran and Ada only declare the variables that the fragment
  declares itself, and keep the spelling of the others as written. In Zig
  such a variable is printed with `{any}`.
- In Python, Ruby and other languages without declarations, `x = 5` is read
  as a declaration.
- In a natural language, a fragment is one or more sentences derived by the
  language's link definitions.
- Machine targets (NASM, GNU as, ARM64, CIL, JVM, LLVM IR, WebAssembly text) hold whole programs only. A statement or
  function on its own is rejected.
- Perl and Bash have no booleans, so `true` and `false` come back as 1 and 0.
- Classes are not part of the meta language yet.

## Translate to and from controlled natural languages

Controlled versions of 30 natural languages are languages like any other.
They are English, Chinese, Hindi, Spanish, French, Arabic, Bengali,
Portuguese, Russian, Urdu, Indonesian, German, Japanese, Marathi, Telugu,
Turkish, Tamil, Vietnamese, Korean, Italian, Persian, Swahili, Tagalog,
Thai, Polish, Ukrainian, Hausa, Gujarati, Punjabi and Dutch. Each one is
described as data in `data/natural/<id>.lino`: explicit literals, typed
captures, sequences, choices, and references for statements and operators,
and a small lexicon for program names. References can be recursive; the
writer uses a finite canonical derivation that the reader also accepts.
Production meanings and capture sorts are defined by the shared ontology.
See [defining a natural language](docs/natural-definitions.md) for the format,
a recursive example, and compatibility with existing rule APIs.

```sh
node bin/universal-translator.js translate javascript russian examples/programs/fizz-buzz.js
node bin/universal-translator.js translate english rust examples/programs/natural/factorial/factorial.english.txt
node bin/universal-translator.js translate nasm minimal-english examples/programs/translated/factorial/factorial.asm
node bin/universal-translator.js check-words english-e-prime examples/programs/natural/leap-year/leap-year.english-e-prime.txt
```

```text
Для каждого число от 1 до 100 повторять это:
  Если число по модулю 15 равно 0, сделать это:
    Написать «FizzBuzz» и закончить строку.
```

Profiles extend a language and add the rules of a controlled language
standard. `checkText` and `check-words` enforce those rules:

| Profile                   | Standard                                     | Rules that are checked                                |
| ------------------------- | -------------------------------------------- | ----------------------------------------------------- |
| `english` (`cnl-default`) | Balanced intersection of the standards below | One-to-one single-word lexicon; every text reads back |
| `english-asd-ste100`      | ASD-STE100 Simplified Technical English      | At most 20 words, imperative starts, word list        |
| `english-ace`             | Attempto Controlled English                  | Sentences start with ACE's determiners and keywords   |
| `english-gellish`         | Gellish Formal English                       | Templates use each listed Gellish relation phrase     |
| `dutch-gellish`           | Gellish Formeel Nederlands                   | Templates use each listed Gellish relation phrase     |
| `english-sbvr`            | SBVR Structured English                      | Sentences start with SBVR keywords                    |
| `english-plain-language`  | Plain language (ISO 24495-1)                 | At most 25 words, 20 on average; no "shall"           |
| `english-e-prime`         | E-Prime                                      | No form of "to be"                                    |
| `english-basic-english`   | Basic English (Ogden's 850 words)            | At most 25 words; template words from Ogden's list    |
| `english-special-english` | VOA Special English / Learning English       | Template words from its word list, short sentences    |
| `english-globish`         | Globish                                      | At most 20 words; template words from Globish list    |
| `minimal-english`         | Minimal English (NSM)                        | Template words are semantic primes or molecules       |
| `minimal-french`          | Minimal French (NSM)                         | Template words are semantic primes or molecules       |
| `minimal-polish`          | Minimal Polish (NSM)                         | Template words are semantic primes or molecules       |

The 65 semantic primes of Natural Semantic Metalanguage are listed in
`data/natural/semantic-primes.lino` with their English, French, Polish,
Russian and Spanish exponents. Every example program is written in every
language and profile in `examples/programs/natural`. The tests read each
text back to the same meaning, check it against the rules of its standard
and translate it to every programming language. The Rust implementation
(`rust/src/natural/`) reads the same data, writes the same texts byte for
byte and has the same `languages` and `check-words` commands.

`node scripts/check-requirements.mjs` checks every requirement of issue 1
against `docs/case-studies/issue-1/requirements.lino`, and CI fails while any
of them is neither done nor reported as blocked.

See the [runnable examples](examples/translation/README.md) and the
[issue 1 case study](docs/case-studies/issue-1/README.md).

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

`POST /translate` takes `{source, from, to, fragment?, mode?, commonLibrary?,
commentLanguage?, commentFrom?, identifierLanguage?, identifierFrom?, layout?, braces?, indent?,
allOrNothing?, rules?}` and answers `{output, complete, errors, coverage?,
lineMap?, regionMap?, detected?}`, or `{error}` with status 400. Regular expression rules
are refused unless the server is created with
`createTranslationServer({ allowRegexRules: true })`.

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

A rule file is indented Links Notation. Each stage groups its rules in
order. Each `rule:` contains a dictionary of fields. A natural language
definition can nest sequences, literals and captures.
`readRules` and `formatRules` (in Rust, `custom_rules::read_rules` and
`format_rules`) convert between the text and the object above. The readers
also accept one-line rules such as `(find n) (replace count)` and JSON
rule files.

[examples/rules/russian-at-most.lino](examples/rules/russian-at-most.lino)
shows all four stages.

```
source:
  rule:
    find: ничего
    replace: Ничего
    language: russian
templates:
  russian:
    less-or-equal:
      sequence:
        capture: left
        literal: ' самое большее '
        capture: right
names:
  rule:
    find: n
    replace: count
output:
  rule:
    find: pass
    replace: 'pass  # ничего'
    language: python
  rule:
    find: '(\d+)'
    replace: '[$1]'
    regex: true
    language: javascript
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

For a collection of text programs, both CLIs support
`translate-checked-batch [file|-]`. Send a JSON array such as
`[{"from":"python","to":"go","source":"print(3)\n"}]`. Each item uses
literal mode and the same equivalence check. Read every result in order.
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
[issue 14 case study](docs/case-studies/issue-14/README.md).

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

The meta view shows a program in its general form. Printing a line and
taking the length of an array are no special parts of the meta language:
they are calls to procedures of its standard library (`print-line`,
`print`, `length`), each of which every target spells in its own way
(`console.log`, `print`, `printf`, `len`, `.length`, ...). `generalize`
and `specialize` move a meta program between this general form and the
concepts the emitters work on, and `fromMeta` accepts either form:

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
[issue 6 case study](docs/case-studies/issue-6/README.md).

The web demo detects the source language by default, lists the untranslated
parts and edits the same rules visually. `node scripts/rosetta-code.mjs all`
measures coverage over every Rosetta Code task; see the
[issue 8 case study](docs/case-studies/issue-8/README.md). Pull requests build the
image and smoke test both the CLI and the API inside it.

See [Unicode scalar text operations](docs/unicode-text.md) for portable text
length, indexing, slicing, iteration and comparison.

### External grammar workspaces

The [grammar workspace](docs/grammar-workspace.md) imports nine grammar formats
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
The [dependency instructions](vendor/meta-language-grammar/README.md) describe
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

## Features

- **Multi-runtime support**: Works with Bun, Node.js, and Deno
- **Universal testing**: Uses [test-anywhere](https://github.com/link-foundation/test-anywhere) for cross-runtime tests
- **Automated releases**: Changesets-based versioning with GitHub Actions
- **Optional Docker Hub publishing**: Docker images can be published after the matching npm version is visible
- **Universal app example**: React UI for the package API with GitHub Pages, Electron, and Capacitor build paths
- **Code quality**: ESLint + Prettier with pre-commit hooks via Husky
- **Package manager agnostic**: Works with bun, npm, yarn, pnpm, and deno
- **Broken link checks**: Automated link validation with [lychee](https://github.com/lycheeverse/lychee-action) and Web Archive fallback suggestions

## Quick Start

### Installation

```bash
npm install @link-foundation/universal-translator
npx @link-foundation/universal-translator --version
npx @link-foundation/universal-translator add 2 3
```

To check the version in this checkout, run `node bin/universal-translator.js --version`.

### Development

```bash
# Install dependencies
bun install

# Run tests
bun test --timeout 30000

# Or with other runtimes:
npm test
deno test -A --parallel

# Lint code
bun run lint

# Format code
bun run format

# Check all (lint + format + file size)
bun run check

# Build the universal React example app
npm install --prefix examples/universal-app
npm run example:web:build
npm run example:desktop:package

# Try the CLI locally
node bin/universal-translator.js add 2 3
```

## Project Structure

```
.
├── .changeset/           # Changeset configuration
├── .github/workflows/    # GitHub Actions CI/CD
├── .husky/               # Git hooks (pre-commit)
├── data/                 # Shared Links Notation data
├── examples/             # Usage examples
│   └── universal-app/    # React + GitHub Pages + Electron + Capacitor app
├── js/
│   ├── src/              # JavaScript library and TypeScript declarations
│   │   ├── meta/         # Shared meta language: tree, types, truth, Links Notation
│   │   ├── formal/       # Programming languages and machine code (parse, emit, lower, lift)
│   │   ├── natural/      # Human languages and controlled languages (read, write)
│   │   ├── translation/  # Source-preserving documents and referent ranking
│   │   └── translator.js # The pipeline that connects the three layers
│   └── tests/            # JavaScript and repository tooling tests
├── rust/
│   ├── src/              # Rust library and CLI, with the same meta/, formal/,
│   │                     # natural/ and translator.rs layout as js/src
│   └── tests/            # Rust integration tests
├── scripts/              # Build and release scripts
├── eslint.config.js      # ESLint configuration
├── .prettierrc           # Prettier configuration
├── bunfig.toml           # Bun configuration
├── Cargo.toml            # Rust package manifest
├── deno.json             # Deno configuration
└── package.json          # Node.js package manifest
```

## Design Choices

### Multi-Runtime Support

This template is designed to work seamlessly with all major JavaScript runtimes:

- **Bun**: Primary runtime with highest performance, uses native test support (`bun test`)
- **Node.js**: Alternative runtime, uses built-in test runner (`node --test`)
- **Deno**: Secure runtime with built-in TypeScript support (`deno test`)

The [test-anywhere](https://github.com/link-foundation/test-anywhere) framework provides a unified testing API that works identically across all runtimes.

### Package Manager Agnostic

While `package.json` is the source of truth for dependencies, the template supports:

- **bun**: Primary choice, uses `bun.lockb`
- **npm**: Uses `package-lock.json`
- **yarn**: Uses `yarn.lock`
- **pnpm**: Uses `pnpm-lock.yaml`
- **deno**: Uses `deno.json` for configuration

Note: `package-lock.json` is not committed by default to allow any package manager.

### Universal App Example

`examples/universal-app` is a Vite React demo of the translator: pick any of
the programming or natural languages on both sides, paste a statement, a
function or a whole program, and read its translation (or the reason it does
not parse). The `web-e2e` job drives it in Chromium with
`examples/universal-app/e2e/translate.e2e.mjs`.

![Web demo](docs/screenshots/web-demo.png)

The same static build is used by:

- GitHub Pages (`npm run example:web:build`)
- Electron desktop packaging (`npm run example:desktop:package`)
- Capacitor Android/iOS sync (`npm run example:mobile:sync`)

The example app has its own `package.json` and lockfile so template users can
opt into the frontend stack without adding React, Electron, or Capacitor to the
library package itself.

See [examples/universal-app/README.md](examples/universal-app/README.md) for
local web, desktop, Android, and iOS testing instructions.

### Code Quality

- **ESLint**: Configured with recommended rules + Prettier integration
- **Prettier**: Consistent code formatting
- **Husky + lint-staged**: Pre-commit hooks ensure code quality
- **File size limit**: Files must stay under 1500 lines for maintainability (enforced via ESLint and CI)

### Release Workflow

The release workflow uses [Changesets](https://github.com/changesets/changesets) for version management:

1. **Creating a changeset**: Run `bun run changeset` to document changes
2. **PR validation**: CI checks for valid changeset in each PR
3. **Automated versioning**: Merging to `main` triggers version bump
4. **npm publishing**: Automated via OIDC trusted publishing (no tokens needed)
5. **Optional Docker Hub publishing**: When configured, waits for the exact npm version and tags the Docker image with that version
6. **GitHub releases**: Auto-created with formatted release notes

#### First release and trusted publisher

The npm package name is `@link-foundation/universal-translator`. The repository must match the
package's `repository.url`: `https://github.com/link-foundation/universal-translator`.
The existing `.github/workflows/release.yml` is the publishing workflow for both
automated and manual releases; both publishing jobs grant `id-token: write`
and install npm with trusted publishing support.

To bootstrap an unpublished package with the existing token fallback, configure
repository secret `NPM_TOKEN` with a granular token that can create and publish
this public package (including bypass 2FA permission). The workflow passes it as
`NODE_AUTH_TOKEN`. Merge this PR and allow the pending changesets to produce the
first version through the normal release process.

In the npm package settings, attach a GitHub Actions trusted publisher with:

| Field                | Value                  |
| -------------------- | ---------------------- |
| Organization or user | `link-foundation`      |
| Repository           | `universal-translator` |
| Workflow filename    | `release.yml`          |
| Environment          | Leave empty            |
| Permission           | Allow `npm publish`    |

Follow the [npm trusted publishing instructions](https://docs.npmjs.com/trusted-publishers/)
for account setup. After attaching the publisher, remove the bootstrap token and
verify that Release Preflight reports a successful package-specific OIDC exchange.
The preflight reports missing permissions on PRs and fails explicitly on `main`
until publishing is configured.

Verify the released artifact from a clean directory:

```bash
npm view @link-foundation/universal-translator version
npx --yes @link-foundation/universal-translator --version
```

The release workflow also installs the exact published version and tests its
library and CLI entry points. See [release verification](docs/issue-2-release.md)
for the implementation checklist and remaining account-level setup.

#### Manual Releases

Two manual release modes are available via GitHub Actions:

- **Instant release**: Immediately bump version and publish
- **Changeset PR**: Create a PR with changeset for review

### CI/CD Pipeline

GitHub Actions runs on Ubuntu. A JavaScript-only test change selects Bun, a
Rust-only change selects Rust, and shared translator inputs select both
implementations and their dependent checks. Plain Markdown, archived case
study logs, and placeholder files skip automatic workflows. Files that tests
read as fixtures and release changesets have explicit exceptions.
For a mixed pull request, a docs-only follow-up skips validation when the
previous revision passed the same workflow against the same base.

Pushes to pull requests run the fast checks and the selected Bun suite.
Marking a pull request ready runs that revision's selected Rust, native
translation, container, example-app, and CodeQL checks and Bun coverage.
To repeat the full tier after a new commit, convert the pull request to a
draft and mark it ready again.
Node remains in CI for tools such as npm, publishing, and syntax checking.
The Node and Deno test commands and the local Safari experiment are still
available to contributors.

Use `gh workflow run release.yml --ref <branch> -f release_mode=checks`
to run the release quality gates without publishing. For prose changes,
`-f release_mode=docs` runs documentation validation, and
`gh workflow run links.yml --ref <branch>` checks links explicitly. The
example-app, security, and workflow-audit workflows also support manual runs.
The [issue #59 case study](docs/case-studies/issue-59/README.md) lists the
inputs for each workflow and explains GitHub's automatic filter limits.

On main, the release workflow checks publish credentials before heavy release
work, versions the tested revision, and lets npm and Docker publishing proceed
once their prerequisites pass.

#### Reasonable Timeouts

Fast checks have 5–10 minute job backstops, Bun has 20 minutes, and publishing
has 65 minutes. Long steps have their own budget, and the pipeline gate reports
unexplained cancellations as failures. See [CI timeout budgets](docs/CI-TIMEOUT-BUDGETS.md).

CI runs Bun with a 30-second per-test cap and keeps the separate suite budget.
Ready and main runs require at least 94% line coverage and 95% function
coverage across the JavaScript library and CLI. `npm run test:coverage`
includes a 91% branch floor for local runs.

See [BEST-PRACTICES.md](docs/BEST-PRACTICES.md) for detailed explanations of each practice.

#### Robust Changeset Handling

The CI/CD pipeline is designed to handle concurrent PRs gracefully:

- **PR Validation**: Only validates changesets **added by the current PR**, not pre-existing ones from other merged PRs. This prevents false failures when multiple PRs merge before a release cycle completes.

- **Release-time Merging**: If multiple changesets exist when releasing, they are automatically merged into a single changeset with:
  - The highest version bump type (major > minor > patch)
  - All descriptions preserved in chronological order

This design decouples PR validation from the need to pull changes from the default branch, reducing conflicts and ensuring that even if CI/CD fails, all unpublished changesets will still get published when the error is resolved.

### Deploying the example app

The `example-app.yml` workflow publishes a downloadable web build on pull
requests and deploys the app to GitHub Pages on matching pushes to `main`.
After an automatic or instant release, the release workflow rebuilds the
site from its tag. The footer links to that exact release. Both deployment
paths verify the public entry point against the uploaded build and fail
the workflow if required delivery is skipped or verification fails.
See the [deployment investigation](dev/log/issues/69/pulls/70/README.md).

For a new repository, open **Settings → Pages** and set **Source = GitHub
Actions**. When the site is missing or misconfigured, the main workflow
still uploads the web build and reports the setting to change in the
**Configure GitHub Pages** step. Re-run the failed jobs after updating it.

### Auto-regenerated preview screenshots

The same `example-app.yml` workflow contains a `preview-regen` job that boots
the built example app in a headless Chromium via
[`browser-commander`](https://www.npmjs.com/package/browser-commander) +
Playwright and writes fresh screenshots to
`docs/screenshots/example-app/example-app-{locale}-{theme}.png` on every
push to `main` (and on `workflow_dispatch`). Any drift is committed back to
`main` so README/site images never go stale between releases. Screenshot-only
pushes do not match this workflow's path filter, while a protected-branch
fallback PR remains eligible for its required checks. The job runs in the
official Playwright container with the browser already installed, avoiding CI
stalls from live Chromium downloads.

The same script is available locally:

```bash
npm install --prefix examples/universal-app
npm run example:web:preview-images
# Verbose probe of <html data-theme>, <html lang>, and PNG signatures:
PREVIEW_VERBOSE=1 npm run example:web:preview-images
```

The matrix defaults to `{en, ru} × {light, dark}`. The app follows the
browser language and color scheme until the user chooses an override.

### Broken Link Checker

The link checker workflow (`.github/workflows/links.yml`) validates all links in Markdown and HTML files:

1. **Detection**: Uses [lychee](https://github.com/lycheeverse/lychee-action) to scan all `*.md` and `*.html` files
2. **Web Archive fallback**: For any broken links found, automatically checks the [Wayback Machine](https://web.archive.org) for archived versions
3. **Actionable suggestions**: Reports one of three outcomes for each broken link:
   - **Archived**: Suggests the Web Archive URL as a replacement
   - **Not archived**: Clearly reports the link is unrecoverable
4. **Scheduled checks**: Runs weekly to catch links that break over time (even if no files changed)
5. **Issue creation**: On scheduled runs, creates a GitHub Issue with the full broken links report

Add regex patterns to `.lycheeignore` to exclude URLs from checks (e.g., local dev URLs, example.com, known rate-limited sites).

## Configuration

### Package Identity

`package.json` and `package-lock.json` use `@link-foundation/universal-translator`. The installed
command is `universal-translator`, provided by `bin/universal-translator.js`.
Release scripts derive the package name from `package.json` at runtime.

### Protected-Branch Release Pull Requests

If `main` requires pull requests and the `Pipeline Status` check, the release
and instant-release jobs can use their built-in `GITHUB_TOKEN` to open a release
PR. Enable **Allow GitHub Actions to create and approve pull requests** in
repository Actions settings. The helper verifies that the version commit is a
direct child of the validated workflow SHA and contains only package metadata
and consumed changesets. It then creates a successful `Pipeline Status` check
on that exact commit, linked to the validating run, waits for every required
check, and merges the PR only after they pass. The release jobs alone receive
`checks: write`. Set `RELEASE_METADATA_PATHS` to a comma-separated list of
additional exact metadata paths for other package layouts.

An optional `RELEASE_PR_TOKEN` secret keeps the existing dedicated-token path
and takes precedence when set. Give that actor Contents and Pull requests write
access and Checks read access. The manual changeset-PR and generated-preview
paths still require the dedicated token. A short-lived GitHub App installation
token can be wired to the same inputs instead of a PAT.

### Optional Docker Hub Publishing

Docker publishing is disabled by default. To enable it for a project that ships
a Docker image, add a `Dockerfile` and configure these GitHub Actions settings:

| Setting              | Type               | Description                                                                           |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------- |
| `DOCKERHUB_IMAGE`    | Variable           | Docker Hub image name, for example `namespace/image`. This enables Docker publishing. |
| `DOCKERHUB_USERNAME` | Variable           | Docker Hub username used by `docker/login-action`.                                    |
| `DOCKERHUB_TOKEN`    | Secret             | Docker Hub access token used for registry authentication.                             |
| `DOCKER_CONTEXT`     | Variable, optional | Docker build context. Defaults to `.`.                                                |
| `DOCKERFILE`         | Variable, optional | Dockerfile path. Defaults to `./Dockerfile`.                                          |

When enabled, the release workflow waits until the exact published npm version
is visible in the npm registry, then publishes Docker Hub tags for `latest` and
that same version. The Docker build also receives `NPM_PACKAGE_VERSION` as a
build argument so Dockerfiles can install the matching published package.

### ESLint Rules

Customize ESLint in `eslint.config.js`. Current configuration:

- ES Modules support
- Prettier integration
- No console restrictions (common in CLI tools)
- Strict equality enforcement
- Async/await best practices
- **Strict unused variables rule**: No exceptions - all unused variables, arguments, and caught errors must be removed (no `_` prefix exceptions)

### Prettier Options

Configured in `.prettierrc`:

- Single quotes
- Semicolons
- 2-space indentation
- 80-character line width
- ES5 trailing commas
- LF line endings

## Scripts Reference

| Script                               | Description                                           |
| ------------------------------------ | ----------------------------------------------------- |
| `bun test --timeout 30000`           | Run tests with Bun and a 30s per-test cap             |
| `npm test`                           | Run tests with Node.js and a 30s per-test cap         |
| `bun run lint`                       | Check code with ESLint                                |
| `bun run lint:fix`                   | Fix ESLint issues automatically                       |
| `bun run format`                     | Format code with Prettier                             |
| `bun run format:check`               | Check formatting without changing files               |
| `bun run check`                      | Run all checks (lint + format)                        |
| `npm run example:web:dev`            | Start the universal app Vite dev server               |
| `npm run example:web:build`          | Build the universal app static web bundle             |
| `npm run example:web:preview-images` | Regenerate preview screenshots via browser-commander  |
| `npm run example:desktop:package`    | Package the Electron desktop app locally              |
| `npm run example:mobile:sync`        | Build and sync the app bundle into Capacitor projects |
| `bun run changeset`                  | Create a new changeset                                |

## Contributing

See [CONTRIBUTING.md](docs/CONTRIBUTING.md) for detailed contribution guidelines.

Quick steps:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes
4. Create a changeset: `bun run changeset`
5. Commit your changes (pre-commit hooks will run automatically)
6. Push and create a Pull Request

## Best Practices

This template implements CI/CD best practices for AI-driven development. See [BEST-PRACTICES.md](docs/BEST-PRACTICES.md) for details on:

- File size limits for AI readability
- Automated formatting and linting
- Multi-runtime and cross-platform testing
- Changeset-based versioning
- Concurrency control for CI/CD pipelines

## License

[Unlicense](LICENSE) - Public Domain

The [parity contract](docs/parity.md) inventories both engines and their shared tests.
Use `universal-translator sync --json` to report changed modules, missing files and known engine gaps.
