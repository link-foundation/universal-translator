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
| SHA-256 checked Tree-sitter JSON | 35 | 1,749 | 1,055 | 4,786 |
| Pinned native Links inputs before corrections | 8 | 531 | 541 | 366 |
| Checked-in GML, CIL, JVM and WAT grammars | 4 | 181 | 626 | 196 |
| Newly composed scalar grammars | 6 | 112 | 2 | 0 |

The existing JavaScript, Python and Rust mappings cover all 496 production
names in their pinned Tree-sitter inputs. The GAS and ARM64 views of
the same assembly grammar account for 23 names each. All six scalar
adapters have a reviewed role for every rule. The Agda import symbol
and Elixir module wrapper are surface syntax. A token, statement or
expression association can encompass multiple possible node kinds.
For example, the optional tail of a product allows a single operand,
so treating every product as binary would overstate the evidence.

The second review adds [grouped associations](../../../../../../data/grammars/catalog/mapping.lino)
to the [individual declarations](../../../../../../data/grammars/catalog-mappings.lino).
It accounts for 3,636 more names than the first pass. The measurement now
has 20 entries with no unclassified names. The other 33 still have 5,348
unclassified names, down from 8,984. TypeScript, Lua, R, Groovy, GML,
WAT and the native JavaScript, TypeScript and Rust samples gained complete
role coverage. These totals include lexical roles such as 384 SQL keyword
tokens, broad categories such as expression, and language-specific syntax
such as CIL assembler directives. They measure classification only.
Catalog import checks actual executable rules for non-Tree-sitter sources,
so its counts can differ from the pre-correction and checked-in samples.
Classifying an LLVM return instruction does not demonstrate execution
of generated code.

The importer writes reusable Links mappings. The scalar workspace test
uses each exported mapping to identify Print productions in concrete
parses and checks byte-for-byte source reconstruction. Rust has an
equivalent native mapping reader and a regression test for invalid
relations. Tree-sitter inputs use the original parser production names,
including the upstream generator aliases for C#, VB and assembly.

The ECMAScript comparison covers all 36 JavaScript concept associations
in TypeScript. Seven definitions differ in their grammar JSON and needed
separate review, including typed imports and variable declarators. The
native JavaScript and TypeScript inputs expose 35 corresponding rules each.
The HTML comment scanner is external. Native Rust records four renamed
rules including `struct_item` as `structure_item`. Its floating point
literal scanner is also external. The tests resolve these aliases using
the vendored source names, and check the claims against the independent
mapping files. No association is inferred during import from a spelling.

The PR check compared all 35 current Tree-sitter pins with the catalog
at `8317155e4`. It found no newly unclassified names. A simulated loss
of the SQL binary expression association failed with `sql: binary_expression`.
The check also tests a new external and a simultaneous decline in the
total number of unclassified rules. The baseline comes from a sparse
checkout of the PR base and requires no execution of its code.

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

The nine focused tests passed on Node, Bun and Deno (manual modules,
runtime checks only). The Node suite including workspace, notices and
Tree-sitter data passed 40 tests. The scalar replay exercised 46 accepted
programs, including handwritten functions, Unicode, booleans, nested calls,
comparisons, six branches, six counting loops and four while loops. It
compared meta trees with and without the grammar decorator and reconstructed
each input. Two further handwritten grammar probes pin Agda and Elixir
spelling. The 34 rejected texts include malformed operators, trailing input,
range endpoints, an invalid step and a malformed lambda binder. The
semantic comparisons use the existing reader and do not establish
independent compiler acceptance.

The [workflow](../../../../../../.github/workflows/grammars.yml) runs the
full catalog round trip on hosted runners. Only the lightweight inspection,
focused tests and workflow policy checks ran locally in this pass. Full
catalog conversion on the new head still requires a hosted run. A future
change should review each newly unmapped production against its source,
add explicit mappings and test independent positive and negative programs
with a native compiler or interpreter before claiming semantic parity.
