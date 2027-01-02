# H66.1 Answering functions and localized explanations

[Issue 66](https://github.com/link-foundation/universal-translator/issues/66)
in the [history archive](history/index.md) asks for CPU and GPU questions,
the simplest available answer in the target environment, and a description
of the function on return. It includes functions with arguments, projections
over supplied data, and operating system, driver, firmware, program and web APIs.

Previously, a Python function reading `machine.cpu` from a supplied record
or URL produced the same Spanish sentence as the local CPU reader.
Reading the sentence selected the default Python function, which takes no
arguments and reads Linux processor data. This changed both the inputs and
the data source.

The shared question grammar now accepts CPU, GPU and named-field questions
in all 31 base languages. For example, translate
`¿Qué procesador tiene tu equipo?` to Python with `questionApi` set to
`web`, then translate the result back to Spanish.

> Una función que devuelve el valor de machine.cpu. Recibe una URL, comprueba la respuesta HTTP y lee el campo del documento JSON.

Both readers compare the complete explanation against the registered
bindings for that selector. Translating the sentence back to Python
reconstructs the web function. A changed explanation fails the lookup.
The original short sentence still requests automatic selection.

For example, the Japanese question `お使いのパソコンのCPUは何ですか？`
can produce a JavaScript function with no arguments. The explanation
names the operation that retrieves the first logical processor model.

> machine.cpu の値を返す関数。 引数はありません。データの取得元は Node.js os.cpus()[0]?.model です。

The reader extracts the selector with the language’s sentence grammar,
so punctuation and word order can differ. It compares the entire
explanation before accepting the binding. The 27 additional languages
use localized sentences with source expressions drawn from the same
graph as the emitted code. For example, the runtime version comes from
`platform.python_version()` in Python and `process.version` in Node.js.
Existing Spanish, German and French explanations keep their full wording.

## Nested answers and H66.2 discovery

The original two-slot grammar could extract `device.battery` from
`device.battery.level` and lose the field the question asked about.
Both compilers now expand a named grammar step once per intermediate
key. The reader checks all occurrences of the same key, including
function names, repeated Links patterns and TypeScript parameter types.
A changed intermediate key invalidates the lookup. Each path has two
to eight identifiers and steps cannot recursively repeat. Two-key
callbacks receive the dotted parent and final field name. For nested
SQL, the assumed schema is a JSON column for the first key in a
table named `data`. See [the conventions](../../../../../../docs/questions.md).

The discovery API and Rust CLI’s Node companion accept a source
language for known questions and preserve mixed dotted and quoted
bracket accesses in evidence. The test supplies a French question and
two examples. A proposal using an accessor is rejected without invoking
it. A second, high-vote proposal gives the right answer only on the
first example. The lower-ranked `device["battery"].level` passes both
examples and round-trips through the generated Python. The same test
verifies a Japanese question directly against the examples without
public search. This is an offline verification experiment.

## Checks

Run the following commands from the checkout.

```sh
node --test --test-concurrency=1 js/tests/lookup-questions.test.js js/tests/question-graph.test.js js/tests/question-discovery.test.js
bun --smol test js/tests/lookup-questions.test.js js/tests/question-graph.test.js js/tests/question-discovery.test.js
node scripts/build-question-sources.mjs --check
```

All 31 tests passed under Node and Bun. They include controlled Python
and JavaScript execution fixtures.

- The grammar tests read CPU, GPU and mixed-case field questions in
  all 30 non-English languages. They also check the English device
  variants and reject missing translations and malformed source rules.
- All 26 native and service implementations round-trip through each of
  the 31 base languages, for 806 comparisons against the original code.
- The profile check covers 14 examples in each of the 73 registered
  natural profiles, for 1,022 round trips. Each must preserve both the
  original function or projection and its English explanation. The
  examples cover seven query dialects, local CPU and GPU calls, a
  supplied model, a program getter and a URL, including a mixed-case
  field. Comparing the English explanations catches lost query dialects
  even when both project the same field.
- An eight-identifier question retains the complete JSONPath through
  all 47 programming targets and 73 natural profiles. The model, web
  and program TypeScript functions survive another 219 localized
  explanation round trips. Independent Python and JavaScript fixtures
  execute nested model and getter functions and return 91 and 19.
- The projection checks compare exact JSONPath, yq, XPath, GraphQL,
  LINQ and SQL text. Malformed braces, inconsistent identifiers, unsafe
  intermediate keys and a ninth path component are rejected.

The source embedding check, ESLint, Prettier and Rust formatting passed.
The grammar has 1,422 lines and its generated JavaScript module has three.
The paired Rust tests await execution.

## Remaining limits

Questions use controlled wording and a single bounded object path. Profile
variants share their base language’s phrases. The tests verify exact
round trips and data sources. They do not measure fluency or coverage of paraphrases.
No independent native-speaker review was performed. The fixtures do
not establish availability of device APIs on a given host or prove
optimality of every implementation. Nested SQL initially called
`JSON_VALUE`, unavailable in SQLite. The generated `json_extract` query
ran against an in-memory SQLite table and kept the integer 91, the
string `007` and a null distinct. No live searches or new library
installations were performed. General API discovery and ranking remain
open under H66.2.
