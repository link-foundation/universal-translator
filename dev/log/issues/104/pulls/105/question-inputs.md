# H66.1 and UT-16.12 · Inputs selected before code generation

[Issue 66](https://github.com/link-foundation/universal-translator/issues/66),
preserved in the [thread archive](history/threads.jsonl.gz), describes a
question as a function accepting zero or more arguments. It asks to
expand the explanation in the natural language and support different
data models, query dialects and APIs. The [earlier checks](questions.md)
started with generated functions. This pass starts with the question
or projection and asks for an explanation first.

## Reproduction

```js
import { translateQuestion } from './js/src/index.js';

const sentence = translateQuestion('Which CPU your machine has?', 'french', {
  api: 'web',
});
console.log(sentence);
console.log(translateQuestion(sentence, 'python', { from: 'french' }));
```

Previously the French output stopped after
“Une fonction qui renvoie la valeur de machine.cpu.” for all three
argument kinds. Reading that sentence regenerated a zero-argument CPU
reader. With the change, the next sentence depends on the selected API.

| API | Second sentence | Python signature |
| --- | --- | --- |
| model | Elle lit le modèle fourni. | `answer_machine_cpu(data)` |
| program | Elle reçoit un objet API et appelle sa méthode de lecture sans argument. | `answer_machine_cpu(api)` |
| web | Elle reçoit une URL, vérifie le statut HTTP et lit le champ du document JSON. | `answer_machine_cpu(url)` |

The [JavaScript](../../../../../../js/src/questions/lookup.js) and
[Rust](../../../../../../rust/src/questions.rs) writers resolve an explicit
API before rendering the sentence from the existing question graph.
When no API is requested they retain the source binding. A matching
concrete implementation takes precedence. For an explicit native
interface without a code target, the writers use the first matching
catalog entry, then the first target identifier in lexical order.
For example, the CPU example uses Node.js by default when explicitly
asked for an OS explanation. A supplied Python CPU reader keeps its
Linux explanation. This choice follows catalog order and does not
estimate which packages are available on a particular machine.

A projection can supply a selector for a new binding. For example,
translate `$.account.owner.userID` from JSON to Spanish with `api: 'web'`
and the explanation reads back as a Python function taking a URL.
In the other direction a bare projection cannot represent a required
web request or getter call. Explicit requests for those APIs now
return a missing-binding diagnostic. Model and automatic projection
output remain available.

## Verification

```sh
bun --smol test js/tests/lookup-questions.test.js
```

All 17 [JavaScript tests](../../../../../../js/tests/lookup-questions.test.js)
passed. Two selectors × three APIs × 73 natural profiles × three
programming targets gave 1,314 reconstructed functions compared to
direct generation. The inputs cover a hardware question and a nested,
case-sensitive field. Seven projection dialects were rebound to web
access through Spanish. In a separate execution check, Japanese
explanations produced JavaScript functions returning 11 from a record,
17 from a method and 23 from a stubbed JSON response. No network
request or hardware discovery was required.

ESLint, Prettier and rustfmt passed. The [Rust regression cases](../../../../../../rust/tests/lookup_questions.rs)
were added without a local Rust build. This change covers single
projections. Scoped filters, joins, multiple computed fields and
external discovery under H66.2 remain outside these checks.
