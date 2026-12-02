# Architecture: an ontology as the basis of the meta language

This document records the architecture decisions of
[issue 18](https://github.com/link-foundation/universal-translator/issues/18)
and how they are implemented in
[PR 19](https://github.com/link-foundation/universal-translator/pull/19). The
[research](RESEARCH.md) lists the prior art each decision rests on.

## The problem

Before this change, the meta language was defined by the code that produced
it: each reader created node kinds and fields as object literals, each writer
consumed the ones it knew, and a writer that met a node it did not know
copied words through or wrote something that looked right but was not. The
issue calls this a fake partial solution. There was no single place that said
what a node kind is, what its fields hold, or what a target can and cannot
write.

## Decision 1: the ontology is data, and every term is defined by links

`data/ontology/concepts.lino` defines every term the meta language uses: the
relations of the file itself (`is`, `carries`, `field`, `operands`,
`yields`, `element`, `means`, `surface`, `with`, `without`), the node kinds
and the fields they carry, the sorts a field holds, the types, the operators
with their operand sorts and result types, the derived concepts recognized
from a shape of nodes, and the capabilities a target supports or declines.

A term is defined by its links, never by prose: the `is` link of each term
reaches the root term `concept`, the fields of a node kind are themselves
terms whose values are sorts, and a derived concept names the terms it
`means`. `gloss` is optional prose for readers and never load-bearing. The
root term is defined by itself (`concept: is: concept`), which the issue
allows and which makes the definition closed.

The validator in both engines (`validateOntology` in
`js/src/meta/ontology.js`, the loader in `rust/src/meta/ontology.rs`)
reports every entry that breaks a rule: a term without exactly one parent,
a parent that does not reach `concept`, a key that is neither a relation nor
a carried field, a field without its sort, a value that is not a defined
term. The tests run the validator and also check that every term the example
programs use is defined (`covers every term the example programs use`), so a
reader cannot create a node kind the ontology does not know.

The file is embedded in the JavaScript package by
`scripts/build-ontology-sources.mjs` (checked in CI with `--check`), and
read from the repository by Rust with `include_str!`, so both engines share
one vocabulary.

## Decision 2: the support contract is data, and a translation is refused with its reason

`data/ontology/support.lino` declares, per capability, the targets whose
writer does not express it and the reason, for example:

```
real-number:
  machine: 'Machine targets lower 64-bit integers only; real arithmetic has no lowering yet'
  bash: 'Bash arithmetic works with integers only'
text-building:
  rust: 'The writer spells every text as &str, while a text built at run time is an owned String'
```

A target is a language id, a group (`machine`, `all`) or a way of
translating (`common-library`); the groups and the ways are declared in code
(`defineSupportGroup`, `supportWays`) and validated with the file. A way is
checked on the program before the route is taken, and it applies even when
the program is written back into the language it was read from: the common
library has no write for a real, so `temperature-conversion` is refused
under `--common-library` for every target, JavaScript included, instead of
the library layer failing on a value it cannot write. The
capabilities a program needs are derived from the typed meta program by
`termsOf`, which walks the nodes and names the capability each term implies
(a real literal or a real-typed expression implies `real-number`; a text in
a variable implies `text-variable`; a concatenation outside a print implies
`text-building`; a member nothing resolved implies `unknown-member`). The
capability rules (the kinds, refinements, exclusions and evidence of every
`capability` term) are read from the ontology once and kept, since the
first version scanned the whole ontology for every node and tripled the
translation time of the Bun suite past its budget.

`unsupportedConcepts(source, from, to)` returns the list of `{ concept,
reason }` the target declines for a program; `translate` throws
`<target> does not support <concept>: <reason>` for the first one.
`unsupportedConceptsOfMeta(meta, to, { from })` answers the same question
for a program already read, so the golden writer and the tests read each
example once and ask about every target: reading was four fifths of the
cost of listing the declined pairs, and the Deno suite ran past its budget
while every test file read every program once per target. Words can
describe any program and a language can write back what it read, so the
check runs for every other target only. This is the refuse policy the
research recommends over degrade-with-a-marker or opaque pass-through: the
declared reason is the evidence the rest of the system can act on, and the
tests, the golden writer and the native check all consume the same list.

The native check itself ran past its budget once for a reason of its own:
it deals the (task, target) pairs to one worker process per CPU by the
position of the pair, and with 40 targets on a 4-CPU runner a target always
fell to the same worker, so one worker compiled every Kotlin, Scala and C#
program alone for the last three minutes while the other three sat idle.
The deal now starts one worker further along for each task (`shardOf` in
`examples/programs/verify-native.mjs`), and a test checks that every target
reaches every worker. The step then takes 390 s of its 540 s budget, 17 s
less than before, since the Kotlin and Scala compilers had been using
several cores on their lone worker all along: attributing each pair to its
worker shows that one compiler process per program for Kotlin (9.7 s a
pair), Scala (6.4 s), C# (3.7 s), Groovy (3.2 s) and Visual Basic (3.0 s)
takes 831 of the 1240 worker seconds, and neither JIT flags for `kotlinc`
nor a cheaper `dotnet` path shorten them. Compiling the programs of a
target together, or splitting the job by target cost, is #34.

## Decision 3: the shared files are the parity contract between the engines

The JavaScript and Rust engines read the same data files: the ontology, the
support declarations, the example programs, the goldens under
`examples/programs/translated/`, and the natural texts under
`examples/programs/natural/`. The JavaScript writer
(`examples/programs/write-translations.mjs`) generates the goldens for every
(task, target) pair that is not declined; the tests of both engines compare
their own output with the goldens, read each golden back and compare the
meta program with the one read from the JavaScript source, and the Rust
tests of the ontology repeat the JavaScript ones case for case. The research
records that links-notation keeps ten bindings aligned the same way; the
inventory-hash check and the self-translation of the engine are
[issue 33](https://github.com/link-foundation/universal-translator/issues/33)
and
[issue 32](https://github.com/link-foundation/universal-translator/issues/32).

## Decision 4: round trips are the test of understanding

A translation is right when the written program reads back to the same meta
program, in every language, and when the natural text of a program reads
back to the same typed meta program. The experiments
`issue-18-roundtrip-diffs.mjs` and `issue-18-natural-typed-roundtrip.mjs`
report every difference per language for every task. Three defects they
found are fixed in both engines:

- Ruby and PHP read `""` as an empty interpolation; the parsers now read an
  empty text.
- Go wrote `result + text` as `fmt.Sprintf("%s%s", result, text)` and read it
  back as a call; the reading rules now read a `formatCall` through the
  percent format, as they do for the concatenation call.
- The natural writers spelled a whole real as `9`, which read back as an
  integer and turned a real division into an integer one; they now spell
  `9.0`, and the natural tests read texts back through the typed pipeline.

A review of the diff found three more, fixed in both engines with a test
each:

- Reading a renamed reserved word back (`resultValue` to `result`) also
  renamed a programmer's own `intValue` to `int`, since Nim's reserved list
  holds the built-in types and procedures the writer avoids. The reader
  keeps a name whose stem is a reserved word a program may declare
  (`declarableReserved`).
- A `printf`-style format with a placeholder the meta language does not
  express (`%x`, `%5d`, `%.2f`), or with fewer values than placeholders,
  was read as a text that dropped the value or the precision; such a call
  now stays a call.
- The JavaScript natural writer spelled a real of `1e21` as `1e+21.0`, and
  neither natural reader read an exponent. Rust spelled the same real as
  `1000000000000000000000` and `1e-7` as `0.0000001` wherever it spells a
  number (the meta notation included), where JavaScript spells `1e+21` and
  `1e-7`, so the two engines disagreed on the meta text of such a program and
  the Rust natural text read back as a whole number. Both writers now spell
  `1e+21`, both readers read `1e+21` and `1e-7` as reals, and a unit test
  holds `format_number` to the spelling of JavaScript.

## Decision 5: reals and texts print one way

The native check compares the standard output of every target, so a value
must print the same everywhere. A real prints in the shortest round-trip
form (`3.75`, `98.6`), and a whole real prints as the source language prints
it. Fortran, Pascal, Ada and Lean have no such form of their own (seventeen
digits in Fortran, `3.7500000000000000E+000` in Pascal, the exponent form of
`Float'Image` in Ada, `3.750000` in Lean), and declined `real-printing` when
this study was written. Since
[issue 23](https://github.com/link-foundation/universal-translator/issues/23)
their writer emits a routine of the target's own that prints this form
(`data/runtime/real-printing.json`) whenever a program prints a real, and
their reader drops the routine again, so the translation reads back to the
same program. The common library still declines `real-printing`: it has no
write for a real.

## How a Rosetta Code task is added

1. Write the task as `examples/programs/<task>.js`, printing its result.
2. Run `node experiments/issue-18-probe-candidates.mjs` to see, per target,
   whether the program is written, declined by a declaration or fails.
3. For each failure, either teach the writer and the reader (both engines),
   or declare the capability and the reason in `support.lino`.
4. Run `node examples/programs/write-translations.mjs` and
   `node examples/programs/write-natural.mjs` to write the goldens, and
   `node examples/programs/verify-native.mjs --tasks=<task>` to run them.
5. Add the task to `docs/case-studies/issue-1/rosetta-coverage.lino`.

A task whose concept the ontology lacks adds the term first, with its fields
and sorts, and the validator reports what is missing until the definition is
closed.

## Measured state

| Measure                                           | Value      |
| ------------------------------------------------- | ---------- |
| Terms in `concepts.lino`                          | 184        |
| Capabilities in `support.lino`                    | 8          |
| Groups and ways in `support.lino`                 | 2 / 1      |
| Example programs                                  | 24         |
| Grammar languages / machine targets               | 33 / 7     |
| Declined (task, target) pairs, each with a reason | 23         |
| Rosetta categories covered                        | 11 of 15   |
| Follow-up issues with blockers                    | #20 to #33 |
