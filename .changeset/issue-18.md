---
'@link-foundation/universal-translator': minor
---

Define the ontology of the meta language as data (`data/ontology/concepts.lino`): every node kind, field, type, operator and capability is a term formally defined by links to other terms, with a validator in both engines. Declare per target the capabilities a writer does not express (`data/ontology/support.lino`), list them with `unsupportedConcepts`, and refuse such a translation with the declared reason, never writing code that looks right but is not. Add the Rosetta Code tasks on real numbers (`temperature-conversion`) and text building (`repeat-a-string`) to the example programs, spell whole reals as `9.0` in the natural languages so they read back as reals, read `""` in Ruby and PHP and `fmt.Sprintf` in Go back to the same meaning, and record the architecture study of issue 18 under `docs/case-studies/issue-18`.
