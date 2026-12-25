# Additional language profiles

Choose the input profile explicitly when a snippet belongs to more than one language. A short Crystal program can look like Ruby, and Rattle shares syntax with Rust.

## Translating a function

The six programming profiles share the main translator's typed meta representation. The reader keeps the original tokens for source reconstruction. The writer uses the target's own syntax for functions, arguments, bindings and output.

```js
import { createTranslator } from './js/src/index.js';

const translator = createTranslator();
const source = 'def double(n), do: n * 2\nIO.puts(double(21))';
const meta = translator.toMeta(source, 'elixir');
console.log(translator.fromMeta(meta, 'crystal', { from: 'elixir' }));
```

[Six independent examples](../examples/scalar/functions.json) each define an addition function and print the result of a call. Both implementations check the meaning against the same JavaScript program. The examples below link to syntax references.

| Profile                                                                                                 | Supported forms                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Agda](https://github.com/agda/agda-stdlib/blob/HEAD/src/IO.agda)                                       | `agda` reads equations and function application by juxtaposition. The writer emits natural-number signatures, pure equations and `run` with `putStrLn` or `putStr`. |
| [Blood](https://github.com/anomalyco/blood/blob/HEAD/skills/blood/SKILL.md)                             | `blood` supports a namespace, typed functions with a final expression, and `std.sys.Stdio.write_out` under the host provider.                                       |
| [Crystal](https://crystal-lang.org/reference/latest/syntax_and_semantics/type_restrictions.html)        | `crystal` accepts integer type restrictions on function arguments and results. Its writer uses inferred types, `def`, `end` and `puts`.                             |
| [Elixir](https://hexdocs.pm/elixir/Kernel.html#def/2)                                                   | `elixir` reads module definitions, block functions, single-line definitions with `do:`, and calls to `IO.puts` and `IO.write`.                                      |
| [Kova](https://github.com/kovalang-org/kova/blob/HEAD/docs/io.md)                                       | `kova` supports typed parameters and results, `return`, and `try stdout::print` with an explicit I/O capability.                                                    |
| [Rattle](https://github.com/anthropics/rattle/blob/HEAD/rattle/tests/first_programs/grades/src/main.rt) | `rattle` uses the Rust-style subset with `fn`, typed parameters, explicit returns or final expressions, and `println!`.                                             |

Use `scalarLanguageIds` in JavaScript or `SCALAR_LANGUAGE_IDS` in Rust to enumerate these profiles. The portable subset covers scalar functions, variables, integer addition and multiplication, nested calls, and output of text, booleans or integers. Agda requires immutable bindings and a single result expression per function. It uses natural numbers and rejects negative values. Collections, real-number operations, control flow, arbitrary effects, and the common library are outside the shared subset.

Use `translator.unsupportedConcepts(source, from, to)` to check a program before translating it. The tests exercise parsing, source reconstruction and semantic round trips. Running the output still requires the target toolchain and any referenced libraries.

## Hebrew

The `hebrew` and `minimal-hebrew` profiles use controlled sentences, with the latter using a smaller vocabulary based on semantic primes. Both keep quoted text, including its original spelling. For example, each of these sentences prints שלום followed by a line break.

| Profile                                                       | Sentence                         |
| ------------------------------------------------------------- | -------------------------------- |
| [Hebrew grammar](../data/natural/hebrew.lino)                 | הדפס «שלום» ואז עבור לשורה חדשה. |
| [Minimal Hebrew grammar](../data/natural/minimal-hebrew.lino) | אמור «שלום» בשורה אחת.           |

The [natural program examples](../examples/programs/natural/) include both forms for each covered task. They are checked against the same meta programs as the other controlled languages.

## Coverage accounting

The Rosetta inventory includes all eight new profile IDs. Independent Rosetta contracts retain their original [controlled profile order](../examples/rosetta/priority/controlled-profiles.json) and programming profiles. A missing source for a new profile appears as an inventory gap. Previously required inputs, revisions and binary fixtures remain mandatory.
