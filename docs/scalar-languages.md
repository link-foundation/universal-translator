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

[Six independent examples](../examples/scalar/functions.lino) each define an addition function and print the result of a call. Both implementations check the meaning against the same JavaScript program. The examples below link to syntax references.

| Profile                                                                                                                                     | Supported forms                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Agda](https://github.com/agda/agda-stdlib/blob/HEAD/src/IO.agda)                                                                           | `agda` reads equations and function application by juxtaposition. The writer emits natural-number signatures, pure equations and `run` with `putStrLn` or `putStr`. |
| [Blood](https://github.com/anomalyco/blood/blob/HEAD/skills/blood/SKILL.md)                                                                 | `blood` supports a namespace, typed functions with a final expression, and `std.sys.Stdio.write_out` under the host provider.                                       |
| [Crystal](https://crystal-lang.org/reference/latest/syntax_and_semantics/type_restrictions.html)                                            | `crystal` accepts integer type restrictions on function arguments and results. Its writer uses inferred types, `def`, `end` and `puts`.                             |
| [Elixir](https://hexdocs.pm/elixir/Kernel.html#def/2)                                                                                       | `elixir` reads module definitions, block functions, single-line definitions with `do:`, and calls to `IO.puts` and `IO.write`.                                      |
| [Kova](https://github.com/kovalang-org/kova/blob/HEAD/docs/io.md)                                                                           | `kova` supports typed parameters and results, `return`, and `try stdout::print` with an explicit I/O capability.                                                    |
| [Rattle](https://github.com/ever-guild/rattle/blob/70ffde11b37c0419d8bc7d354b384b1a0f097456/rattle/tests/first_programs/grades/src/main.rt) | `rattle` uses the Rust-style subset with `fn`, typed parameters, explicit returns or final expressions, and `println!`.                                             |

Use `scalarLanguageIds` in JavaScript or `SCALAR_LANGUAGE_IDS` in Rust to enumerate these profiles. The portable subset covers scalar functions, variables, integer addition and multiplication, nested calls, and output of text, booleans or integers. The pure Agda subset uses successive scoped `let` bindings, one result expression per function and natural numbers. Division and remainder require a positive literal divisor for the standard library’s nonzero proof. Nested conditional output and half-open counting loops use `if_then_else_` and `flip IO.List.mapM′` to sequence actions. Blood, Crystal, Kova and Rattle also read and write branches, while loops, half-open counting loops, break and continue. Elixir carries rebound names in tuples across branches and loops. It uses `Enum.reduce_while` for while loops and `for …, reduce:` for counting and collection loops that update outer variables. A function-local `catch` handles tagged early returns. The capability report still flags break and continue.

Agda programs with mutable data use typed IO actions. Named lists can grow by appending an element of the same type (integer, text or real). Small real literals such as `1.25e-8` use the equivalent decimal spelling `0.0000000125`. To diagnose an unsupported action in the JavaScript writer, set `UT_TRACE_AGDA=1`. Run `node experiments/issue-99/agda.mjs --type-check` with Agda and its standard library installed to check the generated modules. Set `AGDA_STDLIB` to the library directory if needed.

The five imperative profiles also translate local integer and binary64 arrays, including indexed reads, replacement, filled arrays and iteration. Crystal uses `Array.new` and `.each`. Elixir uses `List.duplicate`, `Enum.fetch!` and `List.replace_at`. [Kova](https://github.com/kovalang-org/kova/blob/02a96db37f2ae367be080dff5baa1c7a18dcbebb/docs/collections.md) uses typed lists. [Blood](https://github.com/anomalyco/blood/blob/b3ebca22b9fb68690d0e086d212c880662d2ac09/skills/blood/references/language.md) uses vectors with mutable `let` bindings. [Rattle](https://github.com/ever-guild/rattle/blob/70ffde11b37c0419d8bc7d354b384b1a0f097456/rattle/tests/first_programs/prime_explorer/src/main.rt) follows its Rust dialect's vector syntax. All five profiles support local array growth, read-only numeric array parameters and [numeric array results](../examples/programs/collections/numeric-array-results.js). Elixir rebinds the list returned by `List.insert_at(list, -1, value)`. Blood and Rattle use `.push` and Kova uses `->push`. Crystal uses `.push` and also supports updates through array parameters.

These five profiles also support [maps, stacks and queues](../common-library/README.md#maps-stacks-and-queues) using embedded runtime functions. Collection elements must have a consistent type. The class examples store integer fields in maps and dispatch by a class tag. Blood and Kova use explicit mutable borrows for operations that change an instance. The writer follows calls transitively to distinguish methods requiring mutable access from methods that only read their receiver.

For the [worker and TCP examples](../examples/programs/objects-and-concurrency/), Elixir uses tasks and `:gen_tcp`, Crystal uses fibers with result channels and blocking socket methods, and Rattle calls the Rust common library. Blood threads the required capabilities through callers and moves handles into join and close operations. Kova propagates I/O capabilities and mutable socket borrows. A [Kova task group](https://github.com/kovalang-org/kova/blob/02a96db37f2ae367be080dff5baa1c7a18dcbebb/docs/concurrency.md) waits at its closing brace. The Kova writer batches adjacent main-scope declarations launching pure integer workers, either directly or through a zero-argument wrapper. A later join reads the completed result. Nested launches and workers requiring I/O are outside that lowering.

The shared syntax table preserves each target’s loop conventions. Crystal writes `(first...limit).each do |i|`, Kova uses `for i in first..<limit`, and Blood and Rattle use `for i in first..limit`. The upper endpoint is excluded. Kova also uses `for condition` for a while loop. See the [Kova control flow rules](https://github.com/kovalang-org/kova/blob/HEAD/docs/control-flow.md) and [Blood language reference](https://github.com/anomalyco/blood/blob/HEAD/skills/blood/references/language.md).

The name writer reads [pinned compiler keywords](../data/grammars/scalar/keyword-sources.json). Run `node scripts/build-scalar-keywords.mjs` after refreshing them to embed the same words for browser use. A local named `next` becomes `next_` in Crystal and retains its original meaning when read back.

Use `translator.unsupportedConcepts(source, from, to)` to check a program before translating it. The tests exercise parsing, source reconstruction and semantic round trips. Running the output still requires the target toolchain and any referenced libraries.

## Regex predicates

Elixir reads and writes the [portable validator subset](translation.md#translate-a-regex-validator)
using `~r/.../` and `Regex.match?`. The other scalar profiles can express
the same test with comparisons and counters. The generated function takes
one text argument and returns a boolean.

## Hebrew

The `hebrew` and `minimal-hebrew` profiles use controlled sentences, with the latter using a smaller vocabulary based on semantic primes. Both keep quoted text, including its original spelling. For example, each of these sentences prints שלום followed by a line break.

| Profile                                                       | Sentence                         |
| ------------------------------------------------------------- | -------------------------------- |
| [Hebrew grammar](../data/natural/hebrew.lino)                 | הדפס «שלום» ואז עבור לשורה חדשה. |
| [Minimal Hebrew grammar](../data/natural/minimal-hebrew.lino) | אמור «שלום» בשורה אחת.           |

The [natural program examples](../examples/programs/natural/) include both forms for each covered task. They are checked against the same meta programs as the other controlled languages.

## Coverage accounting

The Rosetta inventory includes all eight new profile IDs. Independent Rosetta contracts retain their original [controlled profile order](../examples/rosetta/priority/controlled-profiles.lino) and programming profiles. A missing source for a new profile appears as an inventory gap. Previously required inputs, revisions and binary fixtures remain mandatory.
