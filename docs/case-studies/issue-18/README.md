# Issue 18: architecture redesign and Rosetta Code coverage

Issue: <https://github.com/link-foundation/universal-translator/issues/18>
Work branch and review: <https://github.com/link-foundation/universal-translator/pull/19>

The issue asks for a real plan and a full architecture redesign: an ontology
in which every term is formally defined by links to other terms, an
architecture that grows to every Rosetta Code task, robust support for the
example programs in every language, and separate issues for everything that
is not essential to this pull request. This case study records the evidence,
the requirements, the architecture decisions and the plan.

## Documents

- [Requirements inventory](REQUIREMENTS.md): every requirement of the issue,
  the inherited open requirements, what implements and verifies each one, and
  the follow-up issue that carries the rest.
- [Architecture](ARCHITECTURE.md): the ontology as data, the support contract,
  the refusal rule, the parity contract between the engines, and how a new
  Rosetta Code task is added.
- [Plan](PLAN.md): the order of work in this pull request, the verification
  policy, and the follow-up issues with their blockers.
- [Research](RESEARCH.md): prior art for intermediate representations,
  ontology frameworks, grammar interchange, Rosetta Code datasets,
  multi-language repository synchronization and self-translation, with
  sources.

## Evidence collected

The [data directory](data/) holds the issue (`issue-18.json`), every issue of
the repository (`issues.json`, nine issues) and every pull request
(`prs.json`, ten pull requests) as fetched with the GitHub API. The issue had
no comments and no sub-issues. The earlier requirements live in
[the issue 1 inventory](../issue-1/requirements.lino), checked by
`scripts/check-requirements.mjs`, and in
[the open requirements](../../REQUIREMENTS.md).

## Outcome in this pull request

- The ontology of the meta language is data: `data/ontology/concepts.lino`
  defines 184 terms, each by an `is` link that reaches the root term
  `concept`, and `validateOntology` (JavaScript) and the Rust loader report
  any term that is not defined. The test
  `defines every term by links to other terms` runs in both engines.
- The support contract is data: `data/ontology/support.lino` declares, per
  target, group or way of translating (the common library route), the
  capabilities a writer does not express and why.
  `unsupportedConcepts(source, from, to, options)` lists what `translate`
  would refuse, `unsupportedConceptsOfMeta(meta, to, options)` the same for
  a program read once; `translate` refuses with the declared reason.
- Two Rosetta Code tasks are new example programs: `temperature-conversion`
  (real numbers) and `repeat-a-string` (text held in a variable and built in
  a loop). The coverage tracker now counts 11 of 15 algorithm categories
  (73%); the remaining four are blocked with the follow-up issue named.
- Every example program is translated into every grammar language and machine
  target whose declared support covers it, read back to the same meta
  program, and run natively; the 27 declined pairs are refused with their
  reason in both engines.
- Three round-trip defects found by the new natural and formal round-trip
  experiments are fixed in both engines: `""` in Ruby and PHP, `fmt.Sprintf`
  in Go, and whole reals in the natural languages.
- Fourteen follow-up issues (#20 to #33) carry the non-essential work with
  explicit blockers.

## Experiments

The scripts under [`experiments/`](../../../experiments/) prefixed
`issue-18-` reproduce the evidence: declined pairs, node kinds and their
fields, raw and typed natural round trips, meta round-trip differences per
language, candidate Rosetta programs per target, and the words the ontology
counts as unknown members.

```sh
node experiments/issue-18-declined-pairs.mjs
node experiments/issue-18-natural-typed-roundtrip.mjs
node experiments/issue-18-unknown-members.mjs examples/programs/repeat-a-string.js
```
