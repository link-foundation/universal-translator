# Changelog

## 0.31.3

### Patch Changes

- fb43079: Auto-detect Russian assignments such as `Икс равно 1000111222333444555 плюс 1` and preserve the exact integer in the generated Python.

## 0.31.2

### Patch Changes

- 86ed8a3: Preserve large decimal integers when translating controlled English to Python. Keep the digits exact in the shared representation and when reading the generated Python back.

## 0.31.1

### Patch Changes

- ec799c9: Scope automated validation to the files each check uses, run JavaScript tests with Bun and Rust tests on Linux, and make release versioning resilient to a moving main branch.

## 0.31.0

### Minor Changes

- Verify that an explicitly selected Lean source translates recursive `Nat` matches into standalone Rust functions in context-dependent fragment mode.

  Auto-detect and translate Lean definitions that match a natural-number parameter on zero and its successor. Preserve the predecessor binding and recursive calls when emitting Rust fragments.

  Replace shipped sentence macros with ontology-grounded link definitions. Read recursive and mutually recursive phrases, validate production captures, compose shared operation and query syntax from data, and save custom rule wordings as explicit links. Preserve legacy template APIs and add Rust profile compilation.

  Fetch and verify the pinned Meta Language dependency during installation and packaging instead of committing its source copy. Keep compatibility patches and original/patched digests reproducible, and include the prepared runtime in published packages for offline use.

## 0.30.0

### Minor Changes

- Split native verification by compiler cost while preserving every target and common-library check.

  Update the example application's DOMPurify dependency to a patched release, optimize grammar dependencies in Rust development builds, and budget Rust test compilation separately from execution.

  Add a reusable `universal-translator sync` command that reports repository module drift against a hashed parity inventory, and enforce the shared JavaScript/Rust parity contract in CI.

  Declare why the Rust writer rejects exception handling and document the per-file JavaScript-to-Rust self-translation audit. Regenerate the shared introspection aspects from the JavaScript module in CI.

## 0.29.0

### Minor Changes

- 5201016: Import full Tree-sitter grammar and node type data into Links Notation for JavaScript, Python, and Rust. Report how each production maps to the ontology and use generated parsers for lossless concrete source round trips.

## 0.28.1

### Patch Changes

- 77d3172: Report unsupported query forms, records, native entry-point parameters, and native constructs consistently in JavaScript and Rust.

## 0.28.0

### Minor Changes

- 8b50eac: Resolve standard library members through shared ontology entries. Translate numeric absolute value and preserve the distinction between Unicode scalar and UTF-16 code unit lengths. Include source member spellings in support diagnostics.

## 0.27.0

### Minor Changes

- 23bfc0f: Translate records with instance methods between JavaScript and Python, including polymorphic dispatch. Add portable common-library thread and TCP socket operations for Python and Rust, with declared refusals for unsupported targets and four natively verified Rosetta examples.

## 0.26.0

### Minor Changes

- 9631ea8: Translate standard input, UTF-8 file reads and writes, and command-line arguments across JavaScript, TypeScript, Python 3, Ruby, Rust, Lean, Rocq, and all seven machine dialects. The Rosetta examples now check standard output and exact bytes written to a file.

## 0.25.0

### Minor Changes

- 95cc9be: Add portable Unicode scalar length, indexing, slicing, iteration and comparison to both translation engines. Target support reports operation-specific refusals. Add six native-verified Rosetta Code examples.

## 0.24.0

### Minor Changes

- 5e4c6c1: Translate and read back double-precision arithmetic and real arrays in NASM, GAS, ARM64, WebAssembly text, LLVM IR, CIL, JVM assembly, and Rocq. Preserve real array element types across the source grammar languages and print real values in their shortest round-trip form on the new targets.

## 0.23.0

### Minor Changes

- 40ff973: Support runtime text construction and read-back in C, Objective-C, Free Pascal, Fortran, Ada, and Zig.

## 0.22.0

### Minor Changes

- d7a2043: Translate record field writes, growable-array appends, and common-library maps, stacks, and queues through the shared meta language. Report unsupported writers through the ontology and verify four Rosetta Code collection examples natively.

## 0.21.0

### Minor Changes

- 24c0d97: Add callable signatures, functions passed and returned as values, and lexical closures in the JavaScript and Rust translators. Include four Rosetta Code examples with native verification and shared translations.

## 0.20.0

### Minor Changes

- 219e3f9: Print a real as the shortest text that reads back as the same real in Fortran, Pascal, Ada and Lean, as JavaScript prints it (`3.75`, `-40`, `98.6`, `1e+21`, `1e-7`). The writer emits a routine of the target's own (`real_text`, `RealText`, `Real_Text`, `realText`, kept in `data/runtime/real-printing.json`) only when a program prints a real, names it as no name of the program is written, and the reader drops it again, so a translation reads back to the same program; a routine that is redefined or called outside a printed text is refused. The four `real-printing` lines leave `data/ontology/support.lino`, `temperature-conversion` is translated into the four targets and run natively, and `examples/printing/reals` holds sample programs whose translations are compiled and compared with the output of JavaScript. Also read a Fortran `d` exponent (`1.5d-7`), a Lean `Float` as a real, a Pascal comment after a `forward` heading, and write an Ada real literal with an exponent as `1.0e+21`. The Rust engine now reads an embedded library with the symbols of the language itself (the tick of an Ada attribute), and spells a whole real past 2^53 with the shortest digits that read back (`123456789012345680000`), as the JavaScript engine does.

## 0.19.0

### Minor Changes

- 4e93975: Write a text built at run time as an owned `String` in Rust. Both engines infer, per scope, the variables that hold a built text and the functions that return one, and spell them with `String::new()`, `String::from`, `.clone()`, `push_str` and `format!`, with `&` where a function takes a `&str`; a text that is never built stays a `&str`. The Rust reader takes these spellings, `&text` and `&mut text` back to the same meta program. Rust no longer declines `text-building` in `data/ontology/support.lino`, so `repeat-a-string` is written in Rust and checked with `rustc` like every other golden.

## 0.18.0

### Minor Changes

- ee67c70: Define the ontology of the meta language as data (`data/ontology/concepts.lino`): every node kind, field, type, operator and capability is a term formally defined by links to other terms, with a validator in both engines. Declare per target the capabilities a writer does not express (`data/ontology/support.lino`), list them with `unsupportedConcepts`, and refuse such a translation with the declared reason, never writing code that looks right but is not. Add the Rosetta Code tasks on real numbers (`temperature-conversion`) and text building (`repeat-a-string`) to the example programs, spell whole reals as `9.0` in the natural languages so they read back as reals, read `""` in Ruby and PHP and `fmt.Sprintf` in Go back to the same meaning, and record the architecture study of issue 18 under `docs/case-studies/issue-18`.

## 0.17.0

### Minor Changes

- dda22e5: Name every child field in the meta view and preserve expression statements, distinguishing conditions, actions, operands, and arguments in JavaScript and Rust.

  Keep annotated block metadata and consistent child ordering in both readable meta views, including queries, documentation, messages and extension fields.

  Preserve comment-only source bytes through natural, machine and partial translation, align code independently of comment wording, and recognize native machine quotes and nested WebAssembly comments.

  Read nested formal comments according to each language's grammar, retain their complete concrete spans, and honour Rocq strings inside comments with a shared iterative scanner.

  Preserve source text when correcting its language and add a contextual issue report link. Keep comment spacing and multiline line mappings, parse complete exponentiation in interpolation, infer mutable array contents independently of bindings, and rank isolated ambiguous names by parse success and language popularity.

  Apply shared grammatical-case rules when reading and writing controlled Russian expressions, and add the missing sequence and iteration comment vocabulary across all 30 natural languages.

  Read fluent member calls continued on another line and preserve the receiver of calls on computed values.

  Preserve Java method and parameter annotations, named and nested generic types, and Python `Annotated` metadata through translation.

  Parse try/throw/catch boundaries, retain typed C++ exception values when emitting Python or JavaScript, preserve nested rethrows and finally blocks, and carry program return values to the process exit status.

  Retain lossless concrete tokens, trivia and grammar production ranges by default when parsing formal languages, using UTF-8 byte offsets in JavaScript and Rust.

  Carry semantic source locations through transformations and emitters so expanded Bash calls and translated natural-language sentences retain many-to-many line mappings.

  Keep statement ownership through stack-machine lowering and the complete instruction expansions of all seven machine-code writers.

  Read Portable Object Compiler messages and blocks compositionally, model command-line cursors and Objpak string sets, and translate the original collection program through Python, JavaScript, Rust, Objective-C and controlled natural grammars. Preserve hash iteration, aliases, insertion return values and live iteration; return an explicit successful status from generated C89 main functions.

  Preserve boolean Objective-C conditions after type inference, read BOOL parameters and C-family void parameter markers, and select compatible boolean runtime headers for both POC and GNU Objective-C.

  Enclose complete Perl print arguments so grouped arithmetic and trailing text retain their execution and round-trip semantics.

  Recognize token-equivalent Rocq runtime headers with native layout and comments, retain their source ranges, and count actual header lines in diagnostics.

  Retain the output effect of PHP whitespace outside opening and closing tags, consume the native closing-tag newline, and distinguish valid opening separators from literal lookalikes.

  Read PHP markup, repeated code sections and short echoes with shared block scope, retain code mode when comments contain closing tags, and preserve separate concrete output/code regions.

  Respect SQL NOT precedence and preserve nested comparison and negation operands in Python output.

  Preserve nullable SQL numeric values with three-valued logic, null-safe IS predicates, WHERE truth and verified Python/JavaScript/TypeScript/C# helpers; retain their concrete source and original Unicode ranges across multiple embedded libraries.

  Preserve numerator and denominator grouping inside integer-division wrappers in both engines.

  Distinguish floor division and divisor-signed modulo from truncation and dividend-signed remainder, lower missing integer operations through verified shared algorithms, and preserve their structure through all seven machine formats.

  Sequence effectful Python scalar operands in C, C++, and Objective-C and retain explicit sequencing when reading C-family programs.

  Compose English controlled grammar from reusable phrase rules and accept alternative wording for recursively nested introspection questions in both engines.

  Read a bounded straight-line WebAssembly 1.0 binary subset through both CLIs and libraries, retaining local snapshots, call order, and integer rounding in verified JavaScript and Python translations.

  Use counted Rosetta task presence for ambiguous code-language ties and bilingual corpus frequencies for the Russian “world” and “peace” readings.

  Preserve literal C and C++ library headers in same-language output, deduplicate generated header imports and initialize unqualified C++ strings before native stream extraction.

  Preserve literal tuple indices in C++ `std::get<I>(...)` calls.

  Allow controlled-language productions to bind a referenced phrase’s slots to new roles, and share the indexed element phrase between array reads and writes in all shipped profiles.

## 0.16.0

### Minor Changes

- d39bc09: Issue 14: concrete syntax by default, nested grammars, a general meta language and deeper natural language.

  ### Source layout by default

  Translations keep the layout of their source (issue 14).
  - Partial translation between programming languages (the default of both CLIs, the server and the web demo) keeps the spaces inside lines, the indentation step, the blank lines, the blank lines around the code and the line ends of the source wherever the target has the same tokens, and returns `lineMap` (Rust: `line_map`), the `[source line, target line]` pairs of the translation. `--layout target` (`layout: 'target'`, `TextLayout::Target`) writes the emitter's layout instead.
  - `POST /translate` takes `layout` and answers `lineMap`.

  ### Natural vocabulary, free prose translation and identifier languages

  A shared natural vocabulary, free prose translation and identifier languages (issue 14).
  - `data/natural/vocabulary.lino` lists 179 concepts with their part of speech and their forms in every natural language, most frequent first; `data/natural/grammar.lino` gives each language its word order and inflections. Comments and prose are translated through these meanings, and a word means first the concept it is the main word of (Russian "в" is "in" before "inside").
  - Between two natural languages, a sentence that no controlled template reads is prose: it is translated freely, not marked, and listed in `prose` (`[{ line, endLine }]`; Rust: `(line, end_line)` pairs). «Как хорошо покакать?» gives "How good to poop?", «Привет мир» gives "Hello world", and `// Привет мир` gives `// Hello world`.
  - Detection reads the known words of each natural language, so «Привет» and «Как хорошо покакать?» are detected as Russian.
  - `--identifier-language <language>` and `--identifier-from <language>` (`identifierLanguage` and `identifierFrom`; Rust: `Options::with_identifier_language`) translate the names a program declares (functions, parameters, variables). Library names stay as they are. When the code language stays, the change is made in place, keeping every other character. Each name is spelled in the naming convention of the target (`суммаКвадратов`, `сумма_квадратов`) and transliterated for targets whose names are ASCII only (`summa_kvadratov` in C). Two names never become one.
  - The lexers read names in any script (`let итог = 1;`).

  ### Nested grammars

  Nested grammars in the meta language. `nestGrammars` / `nest_grammars`
  read every comment and string of a meta program with the grammar it is
  written in. Prose becomes `Prose { language, sentences: [Sentence { words,
question? }] }`. Each `Word` carries the vocabulary concept, semantic
  prime or program word it stands for and its part of speech. Code quoted
  between backticks, and strings that a programming language reads whole,
  become `Code { language, program }`. Comment lists (`comments`,
  `mainComments`) become comment nodes. A text longer than twelve words is
  kept once in the program's `texts` (`Paragraph { id, text, reading }`)
  and referenced by id from each comment and string holding it. `unnest`
  restores the plain program, and `fromMeta` / `from_meta` accept the
  nested form. The `meta` command of both CLIs prints the nested program;
  `--shallow` prints the plain one. `readProse` / `read_prose` read a
  single text.

  ### General meta language

  The meta language has a standard library: printing a line, printing
  without a newline and taking the length of an array are calls to the
  library procedures `print-line`, `print` and `length`
  (`Call { callee, library: 'standard', arguments }`). They are no longer
  special parts of the language. The meta view (`formatMeta`, the `meta`
  command of both CLIs) shows a program in this general form. It writes a
  statement that only evaluates a call as the call itself
  (`call print-line (library standard)`). `generalize` and `specialize`
  (Rust: `meta::library`) move a program between the general form and the
  concepts the emitters use. `fromMeta` / `from_meta` accept a program in
  either form and fill in missing empty lists and types.

  ### Prose grammar: verb forms and cases

  The free translation of comments and prose has better grammar. A verb form
  keeps its slot: the languages that name their forms in
  `data/natural/grammar.lino` (`verb-forms: lemma present`) write the present
  form for a present form, so `Prints the sum` is `Печатает сумму` and no
  longer `Печатать сумма`, and a finite form is never written as an
  infinitive. The object of a verb takes the accusative in Russian,
  Ukrainian and Polish (`object-endings`, `object-forms`), and in German and
  Spanish for `someone` (`Greets someone` is `Приветствует кого-то`,
  `Grüßt jemanden`, `Saluda a alguien`). In Russian, Ukrainian and Polish
  `of` between two nouns is left out before a name the dictionary does not
  know (`of-genitive`): `Returns the factorial of n` is
  `Возвращает факториал n`. The vocabulary has many more everyday words
  (greet, return, compute, calculate, count, add, sort, swap, move, increase,
  decrease, divide, multiply, repeat, store, convert, compare, array,
  element, digit, square, prime number) in twelve languages, and the rows of
  a few verbs are put in the order lemma, present, past. The JavaScript and
  Rust twins agree.

  ### Everyday English wordings

  English reads everyday wordings of algorithm sentences (`Let n be 0`, `Set n to 1`, `Print n`, `Display n`, `Show n`, `Return n`, `While …, do this`, `For each … do this`) and still writes the canonical ones.

  Arithmetic may be written with symbols (`Set n to n + 1`, `2 * 3 + 1`, `n % 4`) in every natural language that already accepts `<` and `=`. A heading written without its colon (`while n is less than 3, do this`) opens a block when the lines after it are indented deeper.

  ### Everyday wordings in every natural language, increase and decrease

  Every natural language reads `increase` and `decrease` sentences (`Increase n by 1`, `Add 1 to n`, `Decrease n by 1`, `Subtract 1 from n`, `Увеличить n на 1`, `Erhöhe n um 1`, `Augmenter n de 1`, `把 n 增加 1`, `n を 1 増やす` and so on in all 31 languages) as the assignment `n = n + 1` or `n = n - 1`. Russian, Ukrainian, German, French, Spanish, Italian, Portuguese, Polish and Dutch read everyday wordings of declare, assign and print as English does (`Пусть n равно 0`, `Установить n в 1`, `Напечатать n`, `Пока …, сделать это`, `Нехай n дорівнює 0`, `Setze n auf 1`, `Gib n aus`, `Afficher n`, `Mostrar n`, `Stampa n`, `Wyświetl n`, `Toon n`). Translation still writes the canonical wording. Controlled standards do not inherit these wordings, so they keep to their vocabulary.

  ### Machine dialects

  List the machine targets (NASM, CIL, JVM) in `languages()` with `machine: true`, and add GNU as (AT&T) x86-64, ARM64 assembly, LLVM IR and WebAssembly text as machine targets that are written and read back in both the JavaScript and Rust translators.

  ### Rust serve

  The Rust command line has a `serve` command that answers the same JSON as the JavaScript server, and the Rust crate reads the Wikidata definition cache of the word standards in the same file format.

  ### Equivalence check

  `check-equivalence <from> <to> [file|-] [translation]` (and `checkEquivalence` / `check_equivalence` in the libraries) reads a source and its translation into meta programs and compares them without comments, imports, blank lines, declared types and mutability. It lists the first lines where the two differ and exits with 1 when they do, in both the JavaScript and Rust command lines. The web app lists the machine targets (NASM, GNU as, ARM64, LLVM IR, WebAssembly text, CIL, JVM) in an "Assembly and intermediate" group of their own.

  ### For-each loops and more Rosetta tasks

  The meta language has a for-each loop, `ForEach { variable, array, body }`, read from `for…of`, `for x in a`, `foreach` and the like, and written natively in 21 languages; every other language (machine code and the natural languages without a for-each sentence included) writes it as a counting loop over a fresh index that reads back as the same for-each loop. Four more Rosetta Code tasks (`loops-foreach`, `greatest-element-of-a-list`, `sum-multiples-of-3-and-5`, `linear-search`) are translated into every language.

  ### Decorators, language versions and the Hello World Collection

  Every stage of the translation pipeline (parser, readers and emitters) can be wrapped with decorators, in JavaScript with `createTranslator({ decorate })` and `translator.decorate`, and in Rust with `Translator::decorate_*`. Programming languages gain versions with real differences in the written program: `javascript@es5` (no `let`, `const`, template strings or `for…of`), `php@5` and `csharp@5`. The Hello World Collection can be downloaded with `scripts/hello-world-collection.mjs`, and every extracted program is read into the meta language and measured in a coverage file. 33 of its 34 programs read: Fortran reads `write (unit, format, advance='no')`, labelled `format` statements, fixed-form `C` and `*` comments, a final `stop`, `new_line('a')` and the `//` operator; PHP stops at `?>`; Lua and Groovy call with one text argument without parentheses (`print "x"`, `println "x"`); Scala reads `object Main extends App`; Visual Basic reads a `Class` after `Imports System.Console`; Zig reads the `%%io.stdout.printf` of versions before 0.1. The Objective-C program is Portable Object Compiler code that clang rejects, and is marked blocked.

  ### Ranking and imprecision

  Where prose admits several readings, each candidate translation is scored by the frequency of its readings (Zipf priors) and by how much survives the round trip, as relative-meta-logic truth values. The scores are combined by their product with the share of lines translated, and the most probable candidate is kept. New: `translateCandidates` / `Translator::translate_candidates`, `rankProse` / `rank_prose`, and `translate <from> <to> --candidates`. The meta program records `(imprecision ambiguous|untranslated|truncated|rounded)`, `(alternatives n)` and `(probability p)`; `meta` shows them and emitters ignore them.

  ### Language detection

  Detection also finds machine code: NASM, GNU as, ARM64, CIL, JVM bytecode, LLVM IR and WebAssembly text are candidates, read whole by their own readers. Objective-C is told from C by its `#import`. Every committed factorial golden is detected as its own language.

  A word that starts with an underscore (`_`, `_x`, Perl's `@_`) is one word to the natural-language tokenizer. Before this fix such a word was read as an empty word that never moved on, so detecting the language of a Perl program ran out of memory.

  ### JavaScript arrow functions and static classes

  JavaScript and TypeScript functions written as arrow functions (`const add = (a, b) => a + b;`, `const twice = n => { ... };`) are read as named functions; an expression body returns its value, and TypeScript parameter and return types are kept. A class of static methods is read as plain functions, and a call such as `Program.square(3)` calls the function by its own name in every language. Classes of objects need objects in the meta language and are not read yet.

  ### Brace placement and indent width

  `--braces same-line|next-line` and `--indent <n|tab>` (`braces` and `indent`; Rust: `Options::style`, a `Style { braces, indent }`) write a translation in the style asked for: C# and Java with each opening brace on a line of its own and `}`, `else` and `{` on lines of their own, JavaScript indented by two spaces, Rust by a tab. A program translated into its own language is restyled the same way, the `lineMap` follows the moved lines, and `POST /translate` takes both fields. Go keeps its braces on the line of their statement, which its grammar needs.
  - The `lineMap` of a partial translation maps a closing brace to the brace that closes its own block, also when the target closes more blocks after it (the class around a C# or Java program).

  ### Language versions

  Lua has versions besides Python: `lua@5.1` divides integers with `math.floor(a / b)`, because Lua 5.1 and 5.2 have no `//` operator. `php@5` divides with `(int) ($a / $b)` (no `intdiv`), and `csharp@5` joins text with `System.Convert.ToString(...) + ...` (no `$"..."` strings). `python@3.5` joins text with `+` and `str()` (no f-strings before 3.6), `scala@2.9` joins text with `+` and `String.valueOf()` (no `s"..."` before 2.10), `java@1.4` counts over the indexes of an array (no for-each before Java 5), and `swift@1` writes `println(x)` and `print(x)` (no `terminator:` before Swift 2) and reads them back. Swift reads labelled arguments, so `print(x, terminator: "")` keeps the line open, and a non-empty `terminator:`, `separator:`, `end=` or `sep=` is printed with the values instead of being dropped. Text joined from conversions, as in `str(n) + str(n)`, reads as text rather than as a sum. Each language reads all of its versions, and every committed task written in an older version keeps its meaning.

  ### Smaller fixes
  - Lua's `..` joins text, numbers included, and binds looser than `+` and `-`: `half(4) .. half(2)` is no longer read as a sum, and `"a" .. 1 + 2` is `"a3"`.
  - `"" + year` in Java and similar languages keeps the type of `year`. The interpolation is text, not the name.
  - The LLVM IR reader matches text constants in linear time.
  - The Rust documentation builds without warnings again (`cargo doc` with `-D warnings`).
  - The Hello World Collection extractor strips HTML tags until none is left (a CodeQL finding).

  ### Real numbers

  Real numbers in the meta language: literals such as `1.5`, `2.0` and `1e3` have the type real, and true division (`realDivide`) is distinct from integer division (`divide`). Targets write real types (`double`, `f64`, `float64`, `Double`…), convert integer operands where needed, and print reals with `%g`.

  ### Python type hints

  Python type hints on parameters, results and assignments (`def square(n: int) -> int:`, `total: int = 0`) are read in both runtimes: `int`, `str`, `bool`, `None` and `list[int]` give the meta types integer, text, boolean, nothing and array, every other hint is left to type inference, and a hinted program translates as its unhinted twin does.

  ### Programming words in comments

  Comments read the words programmers write in them. The vocabulary has 74 more concepts (console, screen, output, input, integer, string, character, maximum, average, key, object, class, type, table, largest, even, odd, true, false, else, search, iterate, enter, initialize, subtract, reverse, copy, insert, update, save, split, generate and more) in the twelve languages its programming words are written in. The verbs it had gain the imperative and perfective forms of Russian, Ukrainian and Polish, so `// Вывести привет мир`, `// Выведи привет мир` and `// Сложить два числа` become `// Print hello world` and `// Add two numbers`. A concept is written with the word that is also a program word (`count`, `swap`), not with a later form (`counts`).

  ### More of the TIOBE top 50

  GameMaker Language (`gml`, number 42 in the TIOBE index of November 2026) is written and read back in both the JavaScript and Rust translators, with its own common library (`common-library/common_library.gml`). GameMaker runs GML only inside its IDE and game runner, so `verify-native.mjs` reports GML as skipped with that reason, and its translations are checked by reading them back into the same meta program.

  28 of the top 50 are now covered: Python, C, Java, C++, C#, JavaScript, R, Visual Basic (.NET), Go, Rust, PHP, Fortran, Perl, MATLAB, assembly language (the machine targets), Swift, Delphi/Object Pascal (through the Pascal profile), Dart, Julia, Ada, Objective-C, Ruby, Lua, Kotlin, D, Scala, TypeScript and GML. The other 22 are not supported yet:
  - Scratch, Ladder Logic and LabVIEW are graphical: their programs are blocks, rungs and wired diagrams, not text a parser can read or an emitter can write.
  - SQL and XSLT are declarative: standard SQL has no functions, loops or output statements, and XSLT has no assignable variables, so the examples would need an encoding of their own, like the Rocq runtime.
  - Transact-SQL functions cannot print and it has no arrays; PL/SQL needs an Oracle database to run. PL/SQL could be written like Ada (`DBMS_OUTPUT.PUT_LINE`), but it is not done.
  - ABAP, SAS, Xojo and (Visual) FoxPro run only in commercial or discontinued environments, so their translations could not be checked natively.
  - VBScript and Classic Visual Basic run only on Windows. A classic Visual Basic dialect is possible (no `Return`, so `Name = value: Exit Function`; `And` and `Or` that do not short-circuit; no `+=`; one `Dim` per procedure; `ByVal` parameters), but it is not done.
  - OCaml, Caml, ML, Lisp, Haskell, Clojure, Prolog, COBOL and Solidity each need a dialect module in both runtimes: functional and logic languages need a state encoding (as Lean and Rocq have), COBOL needs its division layout, and Solidity has no standard output outside a test framework. None of them is done yet.

## 0.15.0

### Minor Changes

- 4bfaf9a: Rules as indented Links Notation, a plainer meta view and a polished web demo.
  - `formatMeta` (and `meta` in both CLIs) writes one line per node with its children nested under it: no field labels such as `condition:` or `value:`, no `block`/`statements` lines, and `otherwise` before the second branch. `--json` keeps the full structure.
  - `coverage` and `detect` in both CLIs print indented Links Notation (`coverage: 0.75`, `(id python) (natural false) ...` one language per line); `--json` prints JSON.
  - The JavaScript CLI waits for standard input that is not ready yet (`EAGAIN` in a shell pipe) and stops quietly when the reader closes the pipe (`EPIPE`).
  - Rules are indented Links Notation (`readRules`, `formatRules`; `read_rules`, `format_rules` in Rust). The CLIs' `--rules` and the server take it; JSON is still read.
  - The web demo:
    - keeps the title, the pickers and the inputs in place whatever the text, and gives both panes the same height;
    - has an optional Monaco editor, and colours both panes from the meta language of their text;
    - has a word wrap switch, a Rules tab with rules as Links Notation, and "How it works" below the translator;
    - stores rules, standards and word standards as Links Notation (JSON saved earlier is still read);
    - applies skins in the dark scheme too, with their corners, opacity and blur;
    - writes what it does to the console with `?debug`.

## 0.14.1

### Patch Changes

- 6897d89: CI reports every failure and warning, and no longer passes or fails for the wrong reason.
  - Errors thrown for an unreadable request body or custom rule keep the original error as their `cause`.
  - The example app preview images are rendered on pull requests too, and the main-branch writer runs with the shell and tools it needs.
  - ESLint 10 runs on every file; any warning fails in changed files, and on main every warning fails.
  - Rustdoc and Cargo warnings fail the Rust checks.
  - Every tracked JavaScript file is syntax checked, including untyped `.js` modules on Node 20 and 22, where `node --check` misses their errors, and a change to any non-documentation file runs the checks.
  - The pipeline status gate compares fork pull requests with their pull head, and step budgets no longer stop commands that finish in time.
  - The versioning dry run skips pull requests without a changeset instead of hiding the lint results.
  - Release scripts load `command-stream` and `lino-arguments` from the lockfile, so the offline versioning dry run works, and versioning no longer runs `npm install`.
  - The example app no longer installs deprecated packages, and its moderate `minimatch` and `fast-uri` advisories are fixed.
  - The Security run lists every npm advisory and live deprecation, and fails on CodeQL findings that were not reviewed and dismissed, naming the file and line of each. Dependency review lists OpenSSF Scorecards without warning on low ones.
  - The desktop example app loads every skin again: its theme files are bundled instead of read with `node:fs/promises`, which is empty in the browser build. The example app build is split below the chunk size limit and fails on any build warning.

## 0.14.0

### Minor Changes

- 24783f9: Language versions, standards of one's own, a comment language and concrete syntax trees by default.
  - `formatMeta` shows the meta program as Links Notation, so the meta language of any text can be seen.
  - Every language has a single entry with versions:
    - programming languages have major versions (`python@2`);
    - natural languages have regional spellings (British English, chosen from the browser languages), smaller vocabularies down to the semantic primes, and controlled standards.
  - The 65 semantic primes are given for every supported natural language, as a `minimal-<language>` version of each.
  - Every word of a language's vocabulary can be changed and saved as a version of one's own (`languageVocabulary`, `vocabularyChanges`, `writeLanguageVersion`, `loadLanguageVersion`). Every changed word takes effect.
  - Word standards hold up to 1024 words. New words are defined through the words a standard already has, recursively, with Wikidata lookups through a cache and an offline pre-cache (`createStandard`, `defineWord`, `wikidataLookup`).
  - Comments can be translated into another natural language apart from the code (`commentLanguage`).
  - Whitespace and comments are kept as written:
    - the spaces inside comments;
    - empty lines between statements and between functions, or the lack of them;
    - trailing comments;
    - comments that close an indented block.
  - The web demo:
    - shows the meta language of both texts;
    - translates the right text into a newly chosen left language instead of failing;
    - generates random Program, Function and Statement examples;
    - has a Standards tab and a settings panel built on link-foundation/ui with themes, skins and seven interface languages.
  - Comment languages and language versions work with partial translation, the source language `auto`, `--all-or-nothing` and rules as data. A comment language that does not exist is refused before reading, and reading a version such as `python@2` uses the rules of its language.
  - The Rust crate has the same language versions, natural language versions, comment languages and `--comment-language`/`--comment-from` flags.

## 0.13.0

### Minor Changes

- 7a40a39: Better translation quality (issue #8):
  - Natural languages read more comparison wordings, for example `меньше или равно`, `больше либо равно`, `at most`, `<=` and `≤`. Python `pass` reads as "do nothing".
  - Translation is partial by default. Untranslated parts are marked with their errors, and `--all-or-nothing` (`allOrNothing` in the server) keeps the old behaviour. The new `parsePartial` and `coverage` count the lines a text reads.
  - `detectLanguage` and the `auto` source language find the source language. The CLI also has a `detect` command.
  - Translation rules can be given as data at every stage (`source`, `templates`, `names`, `output`), through `createTranslator({ rules })`, `--rules file.json` or the server.
  - The web demo auto-detects the source language, lists untranslated parts and has a visual rules editor.
  - `scripts/rosetta-code.mjs` measures coverage over every Rosetta Code task.
  - A cut text no longer makes a dialect reader loop forever.

## 0.12.0

### Minor Changes

- 1424214: Add a grammar- and rule-based translator between programming, machine and controlled natural languages in JavaScript and Rust.
  - Source is parsed with language descriptions kept as data, turned into a typed meta language, rewritten by ordered rule layers and emitted for the target language.
  - 32 languages: JavaScript, TypeScript, Python, Ruby, Lua, PHP, C, C++, C#, Java, Go, Rust, Kotlin, Swift, Perl, Dart, Scala, Julia, R, Groovy, Objective-C, Nim, D, Pascal, Fortran, Ada, Visual Basic .NET, Bash, MATLAB/Octave, Zig, Lean 4 and Rocq. Languages with a program layout of their own (Pascal, Fortran, Ada, Visual Basic, Bash, MATLAB/Octave, Zig, Lean, Rocq) are dialects of the shared parser and emitter. The JavaScript and Rust implementations both cover all 32.
  - Lean 4 and Rocq programs are pure: a Lean program runs in `IO` with mutable locals, and a Rocq program is a set of Fixpoints over a small runtime of actions that write output, stop early and loop, evaluated by `Eval vm_compute`.
  - Three modes: context-dependent (the default, which adapts comments), literal and same-effect.
  - Every stage and rule list can be replaced, extended or decorated. Project-specific layers such as `commentGlossary` translate comments within the same language.
  - NASM x86-64 assembly, CIL and JVM bytecode are written through a named stack machine and read back by lifting them to the meta language, so machine code translates to every language and to each other.
  - A common library in `common-library/` (one implementation per language) smooths over output differences. `--common-library` translates prints into its calls, and such programs read back as plain prints.
  - Rosetta Code tasks (Fibonacci, Ackermann, Towers of Hanoi, leap year, digit sums, hailstone, 99 bottles, primality) are translated and run natively. Reserved words are renamed per language, C gets `stdbool.h`, `and` inside `or` is parenthesized, integer division is never folded into `/=`, R returns with `return(invisible())`, C-style loops that do not count upward become while loops, and functions that return 0/1 truth values (Perl, machine code) are read back as booleans.
  - The command line adds `translate`, `meta`, `languages` and `--trace`.
  - Ranking of natural-language referents and lossless Links Notation source documents are included.
  - Controlled versions of the 30 most spoken natural languages, described as data in `data/natural/*.lino`, are read and written like programming languages: words → meta → any programming or machine language, and back.
  - Profiles for ASD-STE100, Attempto Controlled English, Gellish (English and Dutch), SBVR Structured English, plain language (ISO 24495-1), E-Prime, Basic English, Special English, Globish and Minimal English, French and Polish built on the 65 semantic primes of Natural Semantic Metalanguage. `checkText` and the `check-words` command enforce each standard's rules.
  - Every example program is written in every natural language and profile under `examples/programs/natural`, and both implementations check those texts.
  - `parseFragment` and `translateFragment` (`parse_fragment` and `translate_fragment` in Rust, `--fragment` on the command line) read and write a single statement, function definitions or a whole program on its own. A fragment must be complete, and an incomplete one is rejected with the line where it ends.
  - `scripts/check-requirements.mjs` fails CI while a requirement of issue 1 is neither done nor reported as blocked.
  - `universal-translator serve` starts an HTTP API (`GET /languages`, `POST /translate`) configured through lino-arguments (`--port`, `PORT` or `.lenv`). `createTranslationServer` exposes the same server in the library, and a Docker image runs it.
  - The example app is a translator demo for every programming and natural language, checked end to end in a browser.
  - Sources are split into `meta`, `formal` and `natural` layers in both implementations.

## 0.11.32

### Patch Changes

- Run repository-wide workflow audits on all relevant inputs, report unavailable tests with explicit reasons, and exercise fixture coverage under parallel Deno testing. Give npm propagation a 25.5-minute verification window, keep runtime-owned lockfiles quiet, validate lock/config/install-script policies, and avoid duplicate publish output.

  Pin Changesets release formatting to Prettier and validate versioning on pull requests without publishing credentials. Reject unchanged moves of pending changesets while accepting new replacement fragments, and check both paths of code moves.

  Make version and changeset validation fail on unavailable Git comparisons, verify npm trusted publishing with a package-specific OIDC exchange, repair release badge detection and commit quoting, and recover missing GitHub releases without another version bump. Correct process survivor reporting, remove a busy-looping test fixture, pin CI scanners and hosted runner images, and exclude experimental and example code from CodeQL.

  Publish under the `@link-foundation` npm scope because the unscoped name is rejected as too similar to an existing package.

  Retry transient HTTP link failures with bounded backoff and authenticated GitHub contents fallback, and pin the Bun CI runtime to the supported 1.x line. Refresh vulnerable development dependencies so pipeline security checks can pass.

  Publish as `@link-foundation/universal-translator` with the matching CLI command, repository metadata, and release verification.

## 0.11.31

### Patch Changes

- Fix every open CI correctness and resilience issue in the pipeline: scope the
  Docker buildx cache, retry transient fetch and download failures, make the
  budget wrapper escalate to SIGKILL, add a terminal status gate to every
  workflow with supersede detection, verify the husky install, make the jscpd
  gate analyse real files, guard the package manager declaration, turn on
  command-stream errexit, gate staged formatting before release commits, add
  release-preflight credential checks, and sweep zizmor/actionlint/persisted
  credentials/link-recheck fixes across the workflows.

  Allow protected releases to use the built-in GitHub Actions token after
  metadata-only attestation, wait through npm registry propagation without
  republishing, and skip deleted changesets during staged formatting checks.

  Make protected-branch release fallbacks wait for real pull-request checks with
  a dedicated automation token, and pin every Linux CI job to Ubuntu 24.04.

  Harden CI verdicts, Docker manifest publication, timeout cleanup, broken-link
  rechecks, and contributor-authored workflow logs, and refresh vulnerable
  transitive development dependencies.

## 0.11.30

### Patch Changes

- 8b129f9: Recognise npm's E409 "Cannot publish over previously staged version" wording as an already-published conflict in `publish-retry`, so a release that reached the registry verifies instead of failing the job.

## 0.11.29

### Patch Changes

- 0cd60b8: Bound the use-m CDN fetch with a per-attempt deadline and a retry, and report a load failure from the script that needs it.

  `loadUse()` fetched `https://unpkg.com/use-m/use.js` with a bare `fetch()`, so a CDN blip surfaced as `TypeError: fetch failed` — a message naming neither the CDN nor the URL — and a connection that was accepted but never answered was bounded only by undici's 300 s `headersTimeout`. Each attempt now carries a 15 s deadline enforced by an `AbortController`, a failed attempt is retried up to three times with exponential backoff (51 s worst case), and the final error names the URL, the attempt count and the underlying reason, keeping the original failure as its `cause`.

  The seven release scripts that loaded these modules at module scope now go through `scripts/bootstrap-dependencies.mjs`, which prints a GitHub `::error::` annotation and writes the fallback outputs the workflow reads — `published=false` for `publish-to-npm.mjs`, `version_committed=false` for `version-and-commit.mjs` — so a CDN outage no longer leaves a job with an empty `GITHUB_OUTPUT` and a loader stack.

## 0.11.28

### Patch Changes

- Configure the release and merge-simulation commit author as `41898282+github-actions[bot]@users.noreply.github.com` in `scripts/version-and-commit.mjs` and `scripts/simulate-fresh-merge.sh`, so those commits are attributed to the `github-actions[bot]` account and no longer require an extra approval under rulesets with `require_extra_approval_for_unattributed_changes`.

  Add a scheduled fail-closed high-severity audit for every committed npm lock.

  Ignore successful redirects when checking Lychee reports for broken links.

  Lint the workflows themselves: a new `workflows` check runs `actionlint` (from the Docker image that bundles shellcheck) and `zizmor`, and the findings they reported are fixed — the manifest digest list is built as an array, the packaging retry logs its attempt number, the npm wait passes the release version through the environment, and third-party actions are pinned to commit hashes.

  Fail the web archive check on lychee errors that have no http(s) URL

  `scripts/check-web-archive.mjs` only extracted `http(s)` links from the lychee
  report, so errors such as a missing local file or an unresolvable root-relative
  link were silently dropped. When those were the only errors the script printed
  "No broken URLs found" and set `all_archived=true`, masking a failing lychee
  run. The parser now matches the status marker instead of the URL and splits the
  results into archivable URLs and links the Wayback Machine cannot answer; the
  latter are annotated as errors and force `all_archived=false` with exit code 1.
  Adds regression tests over a captured lychee report fixture.

  Compare change detection paths package-relative so the ignore list (`examples/`, `.changeset/`, `experiments/`, `dev/log/`, `docs/case-studies/`) also matches in the multi-language layout, and stop reporting other languages' files as JavaScript code changes.

  Publish Docker images for both amd64 and arm64 using native runners and a multi-architecture manifest.

  Suppress the reviewed DEP0005 warning from the Docker manifest artifact download step.

  Land the release version bump through a pull request when a repository ruleset declines the direct push to `main`, and stop reporting a GH013 rule violation as a lost push race.

  Give long CI steps their own execution budget so an overrun reports `failure` instead of `cancelled`.

  Fail broken-link checks until archived replacements are applied to dead links.

  Load `command-stream` and `lino-arguments` through a shared use-m interop shim so the release scripts work on Node 24.

  Node 22.12+ adds a synthetic `module.exports` named export to CommonJS namespaces whose names cannot be inferred, which stops use-m from unwrapping the callable default. Destructuring `$` off the result therefore yields `undefined` and every release script fails with `TypeError: $ is not a function` on the Node 24 runners the workflows request. `scripts/use-module.mjs` normalises the namespace, reports the HTTP status when `use.js` cannot be fetched, names the observed keys when no callable export is found, and traces the resolved shape under `CI_SCRIPTS_DEBUG=1`.

  Report why `scripts/wait-for-npm.mjs` could not confirm a release. The check
  queries the npm registry over HTTP and returns `{ available, status, httpStatus,
url, error }`, so an HTTP 404 ("not published") is distinguished from an
  unanswered probe (5xx, rate limit, proxy, DNS). Every attempt logs its outcome,
  and an unanswered probe no longer claims the version "did not become available
  on npm" — it says the publish status is unknown and points at the registry URL
  to check. The step also exposes an `npm_check_status` output.

## 0.11.27

### Patch Changes

- 53519f1: Report release pipeline timeout cancellations as visible failures on the default branch.

## 0.11.26

### Patch Changes

- 328d858: Add CodeQL analysis for JavaScript and GitHub Actions plus high-severity dependency review for pull requests.

## 0.11.25

### Patch Changes

- 8af8547: Require successful lint and test quality gates before manual releases can publish.

## 0.11.24

### Patch Changes

- dd8a969: Reject unsupported keys in generated workflow concurrency blocks.

## 0.11.23

### Patch Changes

- e73716a: Harden workflow inputs, checkout configuration, and deployment concurrency.

## 0.11.22

### Patch Changes

- d0b42fa: Keep excluded-directory changes from activating change-gated CI jobs on pull
  requests and direct pushes.

## 0.11.21

### Patch Changes

- 5bf9619: Quote the fresh merge base ref to prevent shell word splitting.

## 0.11.20

### Patch Changes

- dfd681f: Report ESLint warnings only on lines changed relative to the base branch, so unchanged findings such as `local/no-changelog-comments` stop repeating on every run. Errors are still reported for all files.

## 0.11.19

### Patch Changes

- 8608672: Split publish and verification failure domains in `publish-to-npm.mjs`: verification now polls the npm registry with exponential backoff, and a verification miss no longer re-runs `changeset publish`.

## 0.11.18

### Patch Changes

- 6b3289a: Build the Dockerfile on pull requests via a new `docker-build` job, so a broken image fails the pull request instead of only surfacing after the package is published. The build uses `push: false` with `load: true` (works for fork pull requests, which have no registry credentials) and the GHA layer cache. Repositories without a Dockerfile skip the job automatically.

## 0.11.17

### Patch Changes

- ebaa52a: Add a least-privilege top-level `permissions: contents: read` block to `release.yml` and `links.yml` so jobs no longer inherit the repository default `GITHUB_TOKEN` scope, with write access escalated only on the publishing jobs.

## 0.11.16

### Patch Changes

- 1349837: Suppress the Git default-branch hint during release workflow checkout.

## 0.11.15

### Patch Changes

- f04c820: Quiet release logs by checking npm package versions through the registry HTTP API and removing deprecated setup-node `always-auth` config before publish-job npm commands run.

## 0.11.14

### Patch Changes

- 63b31c3: Harden generated preview-image pushes against main branch non-fast-forward races.

## 0.11.13

### Patch Changes

- Add a warning-level ESLint rule for changelog-style comments and strings.

  Detect code changes from real merge commits pushed to main with the first-parent
  merge diff while preserving pull request synthetic merge behavior.

## 0.11.12

### Patch Changes

- 89fb151: Ignore stray Markdown files when checking for pending changesets.

## 0.11.11

### Patch Changes

- d2e3932: Require exact changelog version headers when extracting GitHub release notes.
- e7356e9: Fail release-time changeset merging when any pending changeset is malformed.

## 0.11.10

### Patch Changes

- 9915756: Auto-detect single-language versus `js/` monorepo layouts when naming GitHub
  releases, namespace multi-language JavaScript tags as `js_v<version>`, and
  normalize prefixed tags before linking npm version badges.

## 0.11.9

### Patch Changes

- 49a8205: Add a post-publish smoke test that installs the just-published npm package in a clean project and verifies its entry points.

## 0.11.8

### Patch Changes

- 391530e: Skip the slow CI test matrix for pull requests that only touch non-code files.

## 0.11.7

### Patch Changes

- 674f9ce: Fix npm release path for brand-new packages (issue #77):
  - `publish-to-npm.mjs` now classifies authentication / registry-configuration
    failures (404/401/403, `access token expired`, `ENEEDAUTH`, etc.) as
    non-retryable and fails fast with actionable guidance instead of retrying
    `MAX_RETRIES` times and hiding the real cause behind a generic error.
  - The `release` and `instant-release` publish steps now pass an optional
    `NODE_AUTH_TOKEN` sourced from `secrets.NPM_TOKEN`, providing a first-publish
    bootstrap path. OIDC trusted publishing remains the steady-state mechanism;
    the token is only needed for the very first release of a new package.

## 0.11.6

### Patch Changes

- 8ca3e32: Harden the `publish-dockerhub` buildx boot against transient Docker Hub registry outages. A new reusable `setup-buildx-resilient` composite action pre-pulls the pinned `moby/buildkit` image with retries and a `mirror.gcr.io` pull-through fallback, then boots buildx with the driver image pinned to the locally cached copy so a `registry-1.docker.io` blip no longer fails the publish job (issue #75).

## 0.11.5

### Patch Changes

- 312a2fe: Add a `concurrency` block to the Broken Link Checker workflow (`links.yml`) so redundant runs are cancelled on new commits, consistent with the other workflows in the template.

## 0.11.4

### Patch Changes

- 35696cc: Cap generated GitHub release notes before creating releases so oversized changelog
  entries link to the full tagged changelog instead of failing GitHub API
  validation.

## 0.11.3

### Patch Changes

- a8e4030: Run the preview screenshot regeneration workflow inside the official Playwright container to avoid stalled Chromium downloads in CI, and keep the desktop packaging job on Node 20 while verifying package output before artifact upload.

## 0.11.2

### Patch Changes

- aeec4cb: Enforce the 1500-line architecture limit across all JavaScript (`.js`, `.mjs`, `.cjs`) and Markdown (`.md`) files in the `check-file-line-limits` CI gate, lower the documentation limit from 2500 to 1500, and exempt case-study generated-data files explicitly.

## 0.11.1

### Patch Changes

- 8cd0d70: Correct CI workflow concurrency and preview failure artifact handling in the template.

## 0.11.0

### Minor Changes

- e7025ed: Add a release-time `preview-regen` job to `example-app.yml` and a
  `scripts/update-preview-images.mjs` driver that boot the universal example app
  in a headless Chromium via `browser-commander` + Playwright, capture a
  locale × theme matrix of screenshots into `docs/screenshots/example-app/`, and
  commit any drift back to `main` with `[skip ci]`. Adds the matching
  `npm run example:web:preview-images` script.

## 0.10.2

### Patch Changes

- f044604: Document the one-time **Settings → Pages → Source = GitHub Actions** prerequisite for the example app deployment, and note it in a comment above the `pages-deploy` job.

## 0.10.1

### Patch Changes

- ede9f84: Publish the template as the real link-foundation example package and add the globally installable CLI entry point.

## 0.10.0

### Minor Changes

- 5a81a7f: Add a universal React example app with GitHub Pages, Electron desktop, and Capacitor mobile build paths.

## 0.9.0

### Minor Changes

- f23283c: Add an optional Docker Hub publishing path that waits for the exact npm
  package version before tagging Docker images.

## 0.8.6

### Patch Changes

- acccf75: Format GitHub release names as human-readable `[Language] x.y.z` titles while keeping prefixed tag names unchanged.

## 0.8.5

### Patch Changes

- Fail GitHub release creation on unexpected gh api errors and clearly skip releases that already exist.

  Enforce npm and Node.js minimum versions for trusted publishing setup and resolve a supported npm 11 tarball for fallback installs.

## 0.8.4

### Patch Changes

- 031f7cd: Add explicit CI job timeouts and per-test runner timeout limits.

## 0.8.3

### Patch Changes

- bdaa4b7: Derive release script package names from package.json instead of template placeholders.

## 0.8.2

### Patch Changes

- d179bb7: Add warning annotations for files approaching the CI file line limit.

## 0.8.1

### Patch Changes

- f0c69af: Normalize language-prefixed release tags before building npm shields.io badge URLs.

## 0.8.0

### Minor Changes

- 3e45a9c: Add `--tag-prefix` option to release scripts for multi-language repos

  The `create-github-release.mjs` and `format-github-release.mjs` scripts now accept a `--tag-prefix` CLI parameter (defaulting to `v`) that allows users to customize the git tag prefix. This enables use in multi-language repositories where different language packages need distinct tag prefixes (e.g., `js-v1.0.0` vs `rust-v1.0.0`).

## 0.7.3

### Patch Changes

- ae2cc9a: Add self-healing release mechanism that checks npm registry for unpublished versions

## 0.7.2

### Patch Changes

- 9126e16: fix: npm upgrade fallbacks and Node.js 24.x upgrade for CI/CD
  - Upgrade Node.js from 20.x to 24.x in all workflow files (avoids broken npm in Node.js 22.22.2)
  - Add 4-strategy fallback chain to setup-npm.mjs (standard, curl tarball, npx, corepack)
  - Update GitHub Actions to latest versions (checkout v6, setup-node v6, create-pull-request v8)
  - Add case study documentation for issue #33

## 0.7.1

### Patch Changes

- 6916409: Use per-commit diff instead of full-PR diff for CI change detection

## 0.7.0

### Minor Changes

- 983789a: Add CI/CD best practices from hive-mind: fast-fail job ordering, test compilation, file line limits check, secrets detection, documentation validation, extracted fresh merge simulation script, and proper cancellation propagation

## 0.6.0

### Minor Changes

- 8961862: Add automated broken link checker with Web Archive fallback suggestions
  - Add `.github/workflows/links.yml` with lychee-action for link checking in Markdown and HTML files
  - Add `scripts/check-web-archive.mjs` to check broken links against the Wayback Machine API
  - Add `.lycheeignore` for excluding known false-positive URLs (localhost, example.com, etc.)
  - Update `README.md` to document the broken link checker feature
  - Scheduled weekly check (Mondays at 09:00 UTC) to catch links that break over time
  - On PRs, broken links with no Web Archive fallback will fail the check
  - For broken links that have archived versions, provides actionable replacement suggestions
  - On scheduled runs, automatically creates a GitHub Issue with the full broken links report

  Fixes #27

## 0.5.1

### Patch Changes

- e398190: Add comprehensive best practices comparison and improve CI concurrency
  - Add DETAILED-COMPARISON.md with side-by-side analysis of ALL scripts, workflows, and configurations
  - Implement cancel-in-progress for main branch concurrency (hive-mind Issue #1274 fix)
  - Fix max-lines documentation (1500, not 1000)
  - Reference detailed comparison from BEST-PRACTICES.md

## 0.5.0

### Minor Changes

- 66211b5: Add fresh merge simulation to CI/CD to prevent stale merge preview issues
  - Add "Simulate fresh merge with base branch" step to lint and test jobs
  - This ensures PR CI validates the actual merge result, not a stale snapshot
  - Prevents CI failures on main branch after merging PRs that sat open for days
  - Add case study documentation for issue #23 with root cause analysis
  - Add ignore patterns for case study data files in ESLint and Prettier

  See docs/case-studies/issue-23 for detailed analysis of the stale merge preview problem.

  Fixes #23

## 0.4.0

### Minor Changes

- e6c2691: Add multi-language repository support for CI/CD scripts
  - Add `scripts/js-paths.mjs` utility for automatic JavaScript package root detection
  - Support both `./package.json` (single-language) and `./js/package.json` (multi-language repos)
  - Add `--legacy-peer-deps` flag to npm install commands in release scripts to fix ERESOLVE errors
  - Save and restore working directory after `cd` commands to fix `command-stream` library's `process.chdir()` behavior
  - Add case study documentation with root cause analysis in `docs/case-studies/issue-21/`

## 0.3.0

### Minor Changes

- 80d9c84: Add CI check to prevent manual version modification in package.json
  - Added `check-version.mjs` script that detects manual version changes in PRs
  - Added `check-changesets.mjs` script to check for pending changesets (converted from inline shell)
  - Added `version-check` job to release.yml workflow
  - Automated release PRs (changeset-release/_ and changeset-manual-release-_) are automatically skipped

## 0.2.2

### Patch Changes

- 9a12139: Fix CI/CD check differences between pull request and push events

  Changes:
  - Add `detect-changes` job with cross-platform `detect-code-changes.mjs` script
  - Make lint job independent of changeset-check (runs based on file changes only)
  - Allow docs-only PRs without changeset requirement
  - Handle changeset-check 'skipped' state in dependent jobs
  - Exclude `.changeset/`, `docs/`, `experiments/`, `examples/` folders and markdown files from code changes detection

## 0.2.1

### Patch Changes

- 55aef41: Make Bun the primary runtime choice throughout the template
  - Update all shebangs from `#!/usr/bin/env node` to `#!/usr/bin/env bun` in scripts, experiments, and case studies
  - Update README.md to prioritize Bun in all sections (features, development, runtime support, package managers, scripts reference)
  - Update examples to list Bun first
  - Bun now described as "Primary runtime with highest performance" and "Primary choice" for package management
  - Maintains full compatibility with Node.js and Deno

## 0.2.0

### Minor Changes

- d3f7fcd: Improve changeset CI/CD robustness for concurrent PRs
  - Update validate-changeset.mjs to only check changesets ADDED by the current PR (not pre-existing ones)
  - Add merge-changesets.mjs script to combine multiple pending changesets during release
  - Merged changesets use highest version bump type (major > minor > patch) and combine descriptions chronologically
  - Update release workflow to pass SHA environment variables and add merge step
  - Add comprehensive case study documentation for the CI/CD improvement
  - This prevents PR failures when multiple PRs merge before a release cycle completes

## 0.1.4

### Patch Changes

- e9703b9: Add ESLint complexity rules with reasonable thresholds

## 0.1.3

### Patch Changes

- 0198aaa: Add case study documentation comparing best practices from effect-template

  This changeset adds comprehensive documentation analyzing best practices from
  ProverCoderAI/effect-template repository, identifying gaps in our current setup,
  and providing prioritized recommendations for improvements.

  Key findings include missing best practices like code duplication detection (jscpd),
  ESLint complexity rules, VS Code settings, and test coverage thresholds.

## 0.1.2

### Patch Changes

- 2ea9b78: Enforce strict no-unused-vars ESLint rule without exceptions. All unused variables, arguments, and caught errors must now be removed or used. The `_` prefix no longer suppresses unused variable warnings.

## 0.1.1

### Patch Changes

- 042e877: Fix GitHub release formatting to support Major/Minor/Patch changes

  The release formatting script now correctly handles all changeset types (Major, Minor, Patch) instead of only Patch changes. This ensures that:
  - Section headers are removed from release notes
  - PR detection works for all release types
  - NPM badges are added correctly

## 0.1.0

### Minor Changes

- 65d76dc: Initial template setup with complete AI-driven development pipeline

  Features:
  - Multi-runtime support for Node.js, Bun, and Deno
  - Universal testing with test-anywhere framework
  - Automated release workflow with changesets
  - GitHub Actions CI/CD pipeline with 9 test combinations
  - Code quality tools: ESLint + Prettier with Husky pre-commit hooks
  - Package manager agnostic design

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
