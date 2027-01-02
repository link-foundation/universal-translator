# Translate a question into a function or query

In the editor choose English on the left and Python on the right. Enter
`Which CPU your machine has?` or `Which GPU your machine has?`. Swap the
languages and translate the generated function back into English to see
which interface it calls, which inputs it expects and what it returns.

From a checkout, try these commands.

```sh
echo 'Which CPU your machine has?' | node bin/universal-translator.js translate english python -
echo 'What is account.name?' | node bin/universal-translator.js translate english jsonpath -
```

Translation produces source text. The generated CPU or GPU function reads the
machine where **you call the function**. Translating a question never runs
a hardware probe.

## Choose a binding

```js
import {
  createTranslator,
  translateQuestion,
} from '@link-foundation/universal-translator';

const translator = createTranslator();
const question = 'Which CPU your machine has?';
const code = translator.translate(question, 'english', 'javascript');
console.log(translator.translate(code, 'javascript', 'english'));
console.log(
  translator.translate(question, 'english', 'python', {
    questionApi: 'model',
  })
);
console.log(
  translateQuestion('What is account.name?', 'python', {
    api: 'web',
  })
);
```

Use `--question-api model` on either CLI, or send `"questionApi": "model"`
to either translation server. The same choice applies to whole programs,
fragments and partial translations. In Rust, pass
`Options::default().with_question_api("model")?` to
`Translator::translate_with` or use
`universal_translator::questions::translate(question, "english", "python", Some("model"))`.

| API       | Function inputs and dependencies                                                                                                                                                                                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auto`    | Prefer the built-in system implementation for the target, then a model lookup.                                                                                                                                                                                                                                 |
| `model`   | Read a supplied record, map, callback or host getter. For example, Python reads `data["machine"]["cpu"]`.                                                                                                                                                                                                      |
| `os`      | Node.js and TypeScript use [os.cpus()](https://nodejs.org/api/os.html#oscpus) for the first logical CPU model. Python, Bash, Ruby and Rust read [Linux procfs](https://www.kernel.org/doc/html/latest/filesystems/proc.html). Python, JavaScript and TypeScript also support `What is your operating system?`. |
| `bios`    | `What is the BIOS version of your machine?` reads the [Linux firmware attribute](https://github.com/torvalds/linux/blob/master/drivers/firmware/dmi-id.c) from Python, Bash, JavaScript or TypeScript.                                                                                                         |
| `driver`  | Python, JavaScript, TypeScript and Bash request GPU names from [nvidia-smi](https://docs.nvidia.com/deploy/nvidia-smi/). This requires the NVIDIA utility and driver. Use a model for other devices.                                                                                                           |
| `program` | `What is the program version?` asks the Node.js or Python runtime. TypeScript uses the same Node.js APIs and declares the supplied getter type. Other selectors call a getter such as `api.account.name()` on an argument you supply.                                                                          |
| `web`     | JavaScript, TypeScript and Python accept a trusted URL argument, retrieve JSON and return the selected field.                                                                                                                                                                                                  |

Explicit API requests fail if the target has no corresponding implementation.
The default model bindings for static languages may be methods to place
inside a class or module. A two-argument lookup callback receives the dotted
parent path and the final field name. For example, a Rust callback for
`account.owner.name` receives `"account.owner"` and `"name"`. Assembly, bytecode and some scalar languages expect
a host getter named `get_machine_cpu` for `machine.cpu`, with the return type
shown in the generated code. For WebAssembly the host returns an i32 handle.
Bash expects an associative array called `data` with dotted keys.

## Describe your own model

Use `What is account.name?` or `What is the name of the account?`. Bind
application-specific wording with
`translateQuestion('Who owns this?', 'python', { path: 'account.owner' })`.
A projection has **two to eight identifiers** separated by dots. Each starts
with an ASCII letter followed by up to 63 ASCII letters or digits. Use
field aliases for unsupported names and reserved words. The reader rejects
`constructor` and `prototype` anywhere in the path. A dot always descends
into another object. Keys containing literal dots, numeric array indices,
wildcards, filters and escaped keys are outside this grammar.

For example, `What is the name of the owner of the account?` and
`What is account.owner.name?` produce the same function. Use the dotted
form to preserve capitalization, as in `What is account.owner.userID?`.
The English “of” form uses lowercase names.

```python
def answer_account_owner_name(data):
    return data["account"]["owner"]["name"]
```

With `questionApi` set to `program`, the Python function instead calls
`api.account.owner.name()`. With `web`, it reads successive keys of the JSON
object retrieved from the supplied URL. The reserved device bindings apply
only to their exact paths. For example, `account.machine.cpu` still reads
the supplied model by default.

All natural profiles accept a localized field question. Try
`¿Cuál es el valor de account.owner.name?` or
`account.owner.name の値は何ですか？`. Translating generated code back to
the same profile explains its data source. Translate the full explanation
to preserve the binding. Choose a compatible target language edition
for the emitted function.

The ordinary translator and the question API both accept these query
dialects. They read and write a single projection. SQL also has a broader
relational grammar.

| Target             | Result for `What is account.name?`                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `json`, `jsonpath` | [JSONPath](https://www.rfc-editor.org/rfc/rfc9535.html) `$.account.name`                                                                                               |
| `yaml`, `yq`       | [yq traversal](https://mikefarah.gitbook.io/yq/operators/traverse-read) `.account.name`                                                                                |
| `xml`, `xpath`     | [XPath](https://www.w3.org/TR/xpath-31/) `/account/name/text()`                                                                                                        |
| `sql`              | `SELECT "name" FROM "account";`                                                                                                                                        |
| `linq`             | [LINQ](https://learn.microsoft.com/en-us/dotnet/csharp/linq/get-started/query-expression-basics) `from item in account select item.name`                               |
| `graphql`          | [GraphQL](https://graphql.org/learn/queries/) `query { account { name } }`                                                                                             |
| `links`, `lino`    | [link-cli read substitution](https://github.com/link-foundation/link-cli/blob/main/docs/HOW-IT-WORKS.md) `((($id: account_name $value)) (($id: account_name $value)))` |

For Links, the named source link represents the field and the target link
represents its value. Identical restriction and substitution preserve the
matched triples. SQL and LINQ return one projection per row. JSONPath and
XPath use their native match semantics.

For a nested path, JSONPath uses dot notation such as
`$.account.owner.name`. The query reader expects this exact dot notation.
GraphQL produces `query { account { owner { name } } }` and LINQ produces
`from item in account select item.owner.name`. A nested SQL lookup assumes
a table named `data` with a JSON column named after the first identifier
and a scalar result. It requires a dialect with `json_extract` and
double-quoted identifiers.

```sql
SELECT json_extract("account", '$.owner.name') FROM "data";
```

Two-part SQL lookups retain the table and column convention in the table
above. For Links, each intermediate identifier contributes another
underscore-separated component to the source link name.

## Discover a missing binding

For a question with unknown wording, let the JavaScript discovery API
propose field names from documentation and test them against known answers.
This example works offline.

```js
import {
  discoverQuestion,
  translateLive,
} from '@link-foundation/universal-translator';

const source = 'How full is the battery?';
const discovery = {
  evidence: [
    { text: 'Battery level uses battery.remaining', votes: 70 },
    { text: 'Battery level uses battery.level', votes: 25 },
  ],
  examples: [{ data: { battery: { level: 80, remaining: 75 } }, expected: 80 }],
};
const result = await discoverQuestion(source, 'python', discovery);
console.log(result.path, result.code, result.attempts);
const live = await translateLive({ source, to: 'python' }, { discovery });
console.log(live.right, live.discovery);
```

Set `from` on the discovery options or the CLI request for a known
non-English question. English is the default. Discovery also recognizes
property access in supplied evidence, including `device["battery"].level`
and `device['battery']['level']`. Quoted keys obey the same identifier
limits as dotted names. This evidence syntax is separate from the
JSONPath query grammar. Example data must supply nested objects with own
data properties at each step. Verification skips getters.

The higher-voted proposal fails this example. The second proposal passes.
The translator records the winning path as a `Question` with aspect
`lookup` and a named subject in the meta program. Pass the returned `meta`
to `fromMeta` to emit another target. To reuse a verified binding in Rust,
translate `What is battery.level?` with the selected API.

Both CLIs accept a trusted JSON request with model examples. In Rust,
`universal_translator::live::discover_json` accepts the same input. The Rust
command and function use the installed Node.js companion. You can also run
`sync` through either CLI to check the engine inventory.

```sh
node bin/universal-translator.js discover - <<'JSON'
{
  "source": "How full is the battery?",
  "to": "python",
  "examples": [{ "data": { "battery": { "level": 80 } }, "expected": 80 }],
  "evidence": [{ "text": "Use battery.level" }]
}
JSON
```

Keep discovery separate from untrusted HTTP input.

- The verifier tries local knowledge and supplied evidence first. To search
  public sources on a miss, set `publicSearch: 'battery level javascript'`
  on the discovery options. Only those explicit terms go to
  [GitHub issue search](https://docs.github.com/en/rest/search/search#search-issues-and-pull-requests),
  [Stack Overflow question search](https://api.stackexchange.com/docs/advanced-search)
  and the npm registry. The [answer lookup](https://api.stackexchange.com/docs/answers-on-questions)
  receives public question IDs. Keep private details out of the search terms.
- Following [Formal AI's evidence model](https://github.com/link-assistant/formal-ai/blob/main/rust/src/knowledge.rs),
  the reader extracts property accesses and known API signatures from short
  passages, ranks by shared terms, votes and acceptance, then removes duplicate
  paths. Search returns at most five entries per provider. Each request has
  a six-second timeout and a 512 KiB response limit.
- Each candidate must survive a target read-back. The model experiment
  projects own data properties from each example and compares primitive
  answers exactly. This checks the selected field independently of the
  document. It does not compile the target language.
- For native or application APIs, supply an independent
  `verify: async ({ path, code, meta }) => boolean` experiment against a
  controlled fixture. The verifier must return `true`. No retrieved snippet
  is evaluated. The built-in emitter supplies all code. The returned
  `attempts` and `errors` report failed checks and provider failures. If
  nothing passes, the exception exposes the same diagnostics.
- The second argument of `translateLive` is trusted application configuration.
  It accepts discovery for whole English questions and leaves execution off.
  Live discovery checks that the worker output still matches the verified
  code. A client cannot enable search or attach a verifier in a request
  body. Synchronous translation stays offline.

## How both engines interpret the question graph

The [indented Links Notation graph](../data/translation/questions.lino)
contains the vocabulary, grammar, bindings, projections and explanations.
Each definition belongs to a [meta-language concept](../data/ontology/concepts.lino).
A reference names another definition. Only literals, line breaks and typed
slots terminate expansion.

A colon gives a link a document-wide identity. In the following extract
`model-field:` defines one term. The reader and writer repeat `name-step`
once per intermediate key, between zero and six times. Steps cannot contain
another repeat. The same step index must name the same field throughout a
function’s signature and body.

```text
name-step: (literal _) model-name
model-field: model-name (repeat name-step) (literal _) field-name
answer: (literal answer_) model-field
host-getter: (literal get_) model-field
```

Each `(literal _)` application is anonymous. Its first reference selects
the literal operation. The same convention applies to `slot model`,
`syntax-choice which what`, `path machine.cpu` and `python python-model`.
Language IDs and relation names can occur many times without acquiring a
new identity. Keep the colon for the root and unique production, variant
and native binding definitions. The generator and both readers check this
on the raw links before interpreting relation heads as local fields.

For example, the JavaScript and TypeScript web functions share the same
`web-body` block. Its `web-result` return expression references the JSON
decoder and `member`. Following `member` reaches `selector`, which reads the
model name, any intermediate properties and the final field name. JSONPath reuses that member access.
A change to the projection therefore reaches both functions and the query.
The reverse reader follows the same definitions and checks every occurrence
of an identifier. A changed function goes through ordinary parsing.

The `variants` section composes English questions with `syntax-choice`
and `syntax-sequence`. A choice contributes alternative spellings.
A sequence joins them in order. For example, `processor-label` and
`adapter-label` both combine with `ending`. The two grammars yield 304
phrasings from a small vocabulary. New word choices can extend recognition
without changing either engine.

After editing the graph, run these checks from the repository root.

```sh
node scripts/build-question-sources.mjs
node scripts/build-question-sources.mjs --check
node --test js/tests/question-graph.test.js
```

The first command formats the graph, checks that reparsing preserves every
link, and embeds it for browsers. Rust includes the same file directly.
Both readers reject unknown concepts, missing links, circular expansions,
ambiguous readings and invalid slots. The graph describes the supported
lookup expressions. Its lexical leaves still specify each language's
punctuation, keywords and API spellings.

## Reproduce the verification

From a checkout with Node and Python 3, run
`node experiments/issue-81/verify-questions.mjs`. The experiment compares
SQL and Python projections on an in-memory fixture, then independently
checks the generated version function against the running Node interpreter.
Add `--public` to replace the bundled evidence with a search for
`process.version javascript`. Add `--skip-stack` to respect a Stack Exchange
backoff window. Results and provider availability can change between runs.
