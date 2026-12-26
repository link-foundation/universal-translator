# Grammar evidence for issue 89

The [original catalog work](../../../../../../docs/case-studies/issue-57/scanner-state.md)
recorded conversions for 47 individual sources. Six were alternative inputs
for languages already in that set. That left 41 distinct profile IDs.
After the scalar additions the catalog contains 53 entries for 47 distinct
programming, query and machine profiles. Counting sources alone had hidden
six missing profiles. The catalog test now compares the sets of profile IDs.

## Production review

[Issue 31](https://github.com/link-foundation/universal-translator/issues/31)
asks for explicit production coverage. The [measurement](grammar-rules.tsv)
counts names within each source, so languages with multiple versions occur
more than once. A named external repeated in the rule table counts once.

| Inspected inputs | Entries | Concept associations | Language-specific syntax | Unmapped |
| --- | ---: | ---: | ---: | ---: |
| SHA-256 checked Tree-sitter JSON | 35 | 287 | 377 | 6,926 |
| Pinned native Links inputs before corrections | 8 | 49 | 0 | 1,389 |
| Checked-in GML, CIL, JVM and WAT grammars | 4 | 8 | 0 | 995 |
| Newly composed scalar grammars | 6 | 50 | 0 | 59 |

The existing JavaScript, Python and Rust mappings cover all 496 production
names in their pinned Tree-sitter inputs. Other entries have partial,
explicit [mappings](../../../../../../data/grammars/catalog-mappings.lino).
For example, the CIL mapping currently recognizes a comment. It gives
no evidence about execution of an instruction. No rule receives credit
solely for resembling another language's spelling. The 9,369 unmapped
production names are a review backlog. Catalog import checks mappings
against actual converted rules for non-Tree-sitter inputs, so its counts
can differ from the pre-correction and checked-in samples above.

For controlled natural languages, 73 profiles each have 106 schema slots.
The compiled profiles expose 7,595 active forms, including shared derivations
and note syntax. All required forms were present. Of 143 missing optional
forms, 61 are `for-each`, 41 are `increase` and 41 are `decrease`. The
writer can lower these to counting loops or assignments. These counts
measure availability of a schema form in a controlled profile. They do
not measure unconstrained prose, linguistic quality or Gherkin dialect
support from [issue 87](https://github.com/link-foundation/universal-translator/issues/87).

## Where the new grammar data comes from

The [compiler manifest](../../../../../../data/grammars/scalar/keyword-sources.json)
identifies exact revisions, file digests and licenses. The static readers
extract 249 lexical entries across the following six tables.

| Source | Entries | Input |
| --- | ---: | --- |
| [Agda](https://github.com/agda/agda/blob/153f16c7496d2ea88f27288d1cb63a9c88b31ac3/src/full/Agda/Syntax/Parser/Lexer.x) | 46 | Lexer keyword actions |
| [Blood](https://github.com/anomalyco/blood/blob/b3ebca22b9fb68690d0e086d212c880662d2ac09/compiler/syntax/parse/token/kinds.blood) | 28 | Keyword token declarations excluding contextual `view` |
| [Crystal](https://github.com/crystal-lang/crystal/blob/c2974e50b78770b42eba3bc8989dec78c2aa9073/src/compiler/crystal/syntax/token.cr) | 62 | Keyword enum, including potential keywords |
| [Elixir](https://github.com/elixir-lang/elixir/blob/3e5c396f9fba18a9d7fc9d1871951a2fe1062c8d/lib/elixir/src/elixir_tokenizer.erl) | 15 | Tokenizer clauses |
| [Kova](https://github.com/kovalang-org/kova/blob/02a96db37f2ae367be080dff5baa1c7a18dcbebb/src/lexer/lexer.kova) | 42 | Reserved words array |
| [Rattle](https://github.com/ever-guild/rattle/blob/70ffde11b37c0419d8bc7d354b384b1a0f097456/rattle/compiler/syntax/src/keyword.rt) | 56 | Compiler keyword table requested in [issue 88](https://github.com/link-foundation/universal-translator/issues/88) |

The importer reads declarations without running downloaded code. A complete
identifier check keeps a prefix such as `return` from splitting `return0`.
The conservative ASCII adapter can exclude valid contextual names. Lexical
data alone cannot determine language layout, type rules or expression
semantics. The syntax layers are local EBNF subsets. They use the existing
Meta Language grammar engine for conversion, equivalence checking, explicit
Links substitutions and executable grammar round trips. The [workspace
guide](../../../../../../docs/grammar-workspace.md) describes the commands
and the distinction between lexical and semantic checks.

## Replay and repeatability

Run from the repository root after installing locked dependencies.

```sh
node scripts/update-scalar-keywords.mjs --check
node scripts/build-natural-sources.mjs --check
node experiments/issue-89/grammar-rules.mjs > grammar-rules.tsv
node --test js/tests/grammar-compositions.test.js js/tests/grammar-production-coverage.test.js
```

The lightweight inspection above fetched and verified all 35 pinned
Tree-sitter grammar files, checked the eight vendored native digests and
composed six scalar grammars. It read the other four checked-in grammars.
A separate check reproduced the compiler lists and notice bundle. The
embedded natural sources matched all 76 data files.

The seven focused tests passed on Node, Bun and Deno (manual modules,
runtime checks only). The Node suite including workspace, notices and
Tree-sitter data passed 38 tests. The scalar replay exercised 37 accepted
programs, including handwritten functions, Unicode, booleans, nested calls,
five conditional branches and four pairs of loops. It compared meta trees
with and without the grammar decorator and reconstructed each input. The
27 rejected texts include malformed operators, trailing input and mismatched
range endpoints. Agda has no imperative branches in this subset. Elixir
has no imperative loops. The comparison uses the existing semantic reader
and does not establish independent compiler acceptance.

The [workflow](../../../../../../.github/workflows/grammars.yml) runs the
full catalog round trip on hosted runners. Only the lightweight inspection,
focused tests and workflow policy checks ran locally in this pass. Full
catalog conversion on the new head still requires a hosted run. A future
change should review each newly unmapped production against its source,
add explicit mappings and test independent positive and negative programs
with a native compiler or interpreter before claiming semantic parity.
