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

The shared question grammar now accepts Spanish, French and German questions
about CPUs, GPUs and named fields. For example, translate
`¿Qué procesador tiene tu equipo?` to Python with `questionApi` set to
`web`, then translate the result back to Spanish.

> Una función que devuelve el valor de machine.cpu. Recibe una URL, comprueba la respuesta HTTP y lee el campo del documento JSON.

Both readers compare the complete explanation against the registered
bindings for that selector. Translating the sentence back to Python
reconstructs the web function. A changed explanation fails the lookup.
The original short sentence still requests automatic selection.

## Checks

Run `node --test --test-concurrency=1 js/tests/lookup-questions.test.js js/tests/question-graph.test.js`.
All 16 tests passed. They include the existing controlled Python and
JavaScript execution fixtures. The grammar test now checks every registered
native and service function through English, Spanish, German and French.
The paired lookup tests cover 21 combinations of localized device questions
and bindings, reject changed explanations, and preserve the case of
`user.idNumber` in three JSONPath translations.

The source embedding check, ESLint, Prettier and Rust formatting passed.
The Rust integration test in `rust/tests/lookup_questions.rs` awaits execution.

## Remaining limits

The new questions use fixed wording and a two-identifier selector.
Other non-English languages still render only a short description and can
lose the selected interface. The fixtures do not establish availability of
device APIs on a given host or prove optimality of every implementation.
Discovery and evaluation of new APIs remain separate work under H66.2.
