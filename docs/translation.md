# Translating programs and fragments

[Quick start](../README.md#quick-start) · [Programs](translation.md) · [API](api.md) · [Maintenance](maintainers.md)

Translate programs between languages through a typed meta language, with
matching JavaScript and Rust implementations. The translator is built from
grammar and rule tables, not from per-program templates. It reads JavaScript,
TypeScript, Python, Ruby, Lua, PHP, C, C++, C#, Java, Go, Rust, Kotlin,
Swift, Perl, Dart, Scala, Julia, R, Groovy, Objective-C, Nim, D, Pascal,
Fortran, Ada, Visual Basic .NET, Bash, MATLAB/Octave, Zig, Lean 4, Rocq and
GameMaker Language, and writes any of them. It can also lower a program to x86-64
assembly (NASM or GNU as, AT&T), ARM64 assembly, CIL (ILAsm), JVM bytecode
(Jasmin), LLVM IR or WebAssembly text. These machine targets appear in
`languages()` flagged `machine: true`, after the programming languages.

See [additional language profiles](scalar-languages.md) for Elixir, Crystal, Agda, Rattle, Blood, Kova and Hebrew. Run `node bin/universal-translator.js languages` to see the full registry.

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

The [Tree-sitter grammar data](../data/grammars/README.md) includes complete syntax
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
[binary case study](case-studies/issue-16/WASM-BINARY.md) for coverage.

Use `translate jvm-class python examples/programs/binary/StackArithmetic.class`
in either CLI to read a compiled JVM class. The supported Java 8 through 21
class file subset has a straight-line `main` with integer arithmetic, locals
and `System.out` printing. The API methods are `translateJvmClass` and
`toMetaJvmClass` in JavaScript, and `translate_jvm_class` and
`to_meta_jvm_class` in Rust. See the [JVM class file case study](case-studies/issue-16/JVM-CLASS.md).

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
Link with `-pthread -lm` for threading and real-valued powers.
The [native verifier](../examples/programs/verify-native.mjs) provides the matching
assembler and linker commands, including loading the runtime with `lli`.
CIL and Jasmin JVM translations run with `common-library/MachineHostIO.cs`
and `common-library/MachineHostIO.java`, respectively. Compile the host with
`CommonLibrary.cs` or `CommonLibrary.java` from the same directory. The native verifier
compiles the matching library and places it alongside the generated program.
Rocq programs that use host I/O run through OCaml extraction. See the
[Rocq execution instructions](../common-library/README.md#rocq-host-io).

## Translate a regex validator

```sh
printf '%s\n' 'const pattern = /^[A-Za-z0-9_-]+$/u;' |
  node bin/universal-translator.js translate typescript elixir - --all-or-nothing
```

This emits `pattern = ~r/\A[A-Za-z0-9_-]+\z/u`. The absolute end anchor
rejects a trailing newline. Inside a function, `pattern.test(value)` becomes
a boolean match. You can use a local constant, a module constant or an
inline literal.

The portable subset accepts one printable ASCII character or positive
character class, optional `^` and `$` anchors, an optional repetition
(`?`, `*`, `+`, `{n}`, `{n,}` or `{n,m}`) and the optional `u` flag.
Counts are limited to 65,535. Other constructs, including escapes, groups
and stateful flags, report the literal and source line. A target without
regex syntax can represent the validator as a function of one text value.
See the [behavior checks](../dev/log/issues/89/pulls/91/regex.md).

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

SQLite expression fragments go in the projection of a surrounding query.
For example, `numbers[index]` becomes
`json_extract("numbers", printf('$[%d]', "index"))`. Supply arrays as JSON.
For Unicode scalar length, indexing, slicing, comparison, UTF-16 length or
interpolation, load [sqlite_io.c](../common-library/sqlite_io.c) through
`sqlite3_ut_io_init`. The native runner loads it automatically. Bind free
columns to the expected types. Interpolation accepts text and integers.
[Native comparisons](../experiments/issue-99/sql-expressions.mjs) include
a string containing an embedded NUL.

A free function also needs a binding. For example, `factorial(n)` projects
as `ut_call('factorial', "n")`. Register `ut_call` in the host application
with an explicit set of functions. Each takes up to 126 scalar arguments.
The [Node example](../examples/queries/sql-bindings.mjs) keeps case and
distinguishes a function named `abs` from the built-in absolute value.
It rejects unregistered names and mismatched arity. Run it with
`node examples/queries/sql-bindings.mjs` on Node 24 or later.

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

Controlled versions of natural languages are languages like any other.
They are English, Chinese, Hindi, Spanish, French, Arabic, Bengali,
Portuguese, Russian, Urdu, Indonesian, German, Japanese, Marathi, Telugu,
Turkish, Tamil, Vietnamese, Korean, Italian, Persian, Swahili, Tagalog,
Thai, Polish, Ukrainian, Hausa, Gujarati, Punjabi, Dutch and Hebrew, among others. Each one is
described as data in `data/natural/<id>.lino`: explicit literals, typed
captures, sequences, choices, and references for statements and operators,
and a small lexicon for program names. References can be recursive; the
writer uses a finite canonical derivation that the reader also accepts.
Production meanings and capture sorts are defined by the shared ontology.
See [defining a natural language](natural-definitions.md) for the format,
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

See the [runnable examples](../examples/translation/README.md) and the
[issue 1 case study](case-studies/issue-1/README.md).
