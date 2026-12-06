# Python text repetition

The Python reader previously treated `print('ha' * 5)` as integer multiplication.
The emitted JavaScript printed `NaN`; native Python printed `hahahahaha`.
The archived [before log](data/2026-12-05-continuation/text-repetition-before.log.gz)
records six failing behavioral cases and the passing numeric control.

Both implementations now infer a text result for Python multiplication of text
by an integer or Boolean. A meaning rule lowers it to an ordinary typed function
using the existing counting loop and concatenation nodes. An integer count of
zero or less produces empty text. A Boolean count selects the original text or
empty text. Nested expressions and inferred function results retain their text
types. This representation uses the existing recursive ontology for functions,
calls, loops, branches and text construction.

Separate argument orders preserve Python's left-to-right evaluation, including
when the count occurs before the text. Operands are passed once, and generated
function and local names avoid existing bindings and call names. The bounded
fixtures exercise effects in both operands, Unicode, empty and negative counts,
Boolean counts, nesting, collisions and an ordinary numeric multiplication.

The shared [cases](../../../data/text-repetition-cases.json) drive the
[JavaScript behavioral regression](../../../js/tests/text-repetition.test.js)
and [Rust meaning regression](../../../rust/tests/text_repetition.rs). The former
checks the original Python output and JavaScript output after translation through
Python, Rust, C++ and English. The latter checks typed meaning after read-back
through the same targets. The independent
[Python example](../../../examples/programs/independent/repeat-a-string.py)
also enters the existing hosted native checks in both engines.

```sh
node --test --test-timeout=30000 js/tests/text-repetition.test.js
bun test js/tests/text-repetition.test.js
node --max-old-space-size=256 experiments/issue-57-session/text-repetition.mjs
node examples/programs/verify-native.mjs --tasks=repeat-a-string --jobs=1 javascript python c cpp
```

The seven JavaScript regressions pass in Node and Bun. The focused native example
passes eight source/target pairs. The finite probe passes all 28 observations
across Python, JavaScript, C and C++. Hosted verification of the new Rust regression
and complete native groups is pending. These finite cases do not establish the
complete Rosetta task matrix: independent sources for every target, binary
fixtures, all editions and task-specific observations are still required.

The [task contract](../../../examples/rosetta/2710.json) pins the JavaScript and
Python sources and includes independently built WebAssembly and JVM programs
that construct and print the repeated text. Their original bytes pass native
execution. The binary readers still reject the WebAssembly global section
and the additional JVM method. [Build commands and focused probe](../../../examples/rosetta/README.md#repeat-a-string-binary-fixtures)
