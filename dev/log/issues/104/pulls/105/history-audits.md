# Inventory and grouped issue audits

## H33.1 · Parity inventory

[Issue 33](https://github.com/link-foundation/universal-translator/issues/33)
asked for an inventory and a consumer tool while self-translation remains
incomplete. [PR 48](https://github.com/link-foundation/universal-translator/pull/48)
introduced the implementation. The [CI workflow](../../../../../../.github/workflows/release.yml)
checks regenerated contents and invokes the CLI. Matching file hashes
establishes which revision was reviewed. An API name shared by two
ports still needs behavioral tests.

The generator watched only JSON and Links Notation under `data`. This
missed nine EBNF fragments used by the [grammar generator](../../../../../../scripts/update-scalar-grammars.mjs)
and six keyword files read by [Rust](../../../../../../rust/src/meta/scalar_keywords.rs)
and the [JavaScript generator](../../../../../../scripts/build-scalar-keywords.mjs).
The new [inventory test](../../../../../../js/tests/parity-inventory.test.js)
enumerates those inputs independently of the manifest extension list.
It also regenerates declarations, rejects duplicate source ownership and
duplicate declaration locations, verifies shard structure and checks the
Rust include paths against the JavaScript catalogs.

In an isolated export of `d72ea5856` with the new generator and test,
regeneration produced 5,292 records. The prior 5,277 records omitted
those 15 inputs. The 334 implementation groups contained 417 JavaScript
and declaration files and 367 Rust files, with 2,460 and 2,170 unique
declaration locations respectively. The shared records comprised 4,488
goldens, 323 rule sets and 147 support declarations. All eight inventory
tests passed. The regenerated tree reported zero file differences and
zero missing engine groups. Its 2,962 API gaps include unmatched symbol
names and engine-specific helpers. They remain visible in JSON output.

To reproduce, run these commands in a disposable checkout. Append a
newline to `data/grammars/scalar/rattle.ebnf`, then repeat the final
command. Restore the file and repeat with `rattle.keywords`. Each probe
returned 1 and identified precisely one changed shared rule set.

```sh
bun --smol scripts/build-parity-inventory.mjs
bun --smol test js/tests/parity-inventory.test.js
bun --smol bin/universal-translator.js sync
```

The [paired test index](../../../../../../docs/parity.md#universal-translators-inventory)
identifies both readers for ontology, support declarations and goldens.
In addition, the [JavaScript](../../../../../../js/tests/equivalence.test.js)
and [Rust](../../../../../../rust/tests/equivalence.rs) equivalence tests
resolve the same translated task filenames. The natural suites discover
the same natural task directories. [PR 48's CI](https://github.com/link-foundation/universal-translator/actions/runs/47341789695)
records cross-engine execution on that revision. This local audit
inspected the Rust tests without compiling Rust.

### Consumer repositories

Use [Links Notation at 700f548](https://github.com/link-foundation/links-notation/tree/700f548404720f8b8ed3abbbcedbfcc1f4498989)
and [Meta Language at 41896ee](https://github.com/link-foundation/meta-language/tree/41896ee307959860ecb094352273203f17f68d7c).
The [consumer probe](../../../../../../experiments/issue-104/history-sync.mjs)
needs only `js/src/index.js` and the public Rust library file in each tree.
It stages temporary copies, creates consumer-owned manifests and invokes
the sync command handler. Neither project's code is executed.

```sh
node experiments/issue-104/history-sync.mjs ../links-notation ../meta-language
```

The [captured results](history-sync.txt) include source hashes. Both
started clean with exit 0. Appending a newline to just the staged Rust
file returned 1 with the expected project, engine and nested path. This
tests consumer layouts and diagnostics. Each project would need to choose
its own module pairings for repository-wide adoption.

## H81.1 · Scope of PR 82

[Issue 81](https://github.com/link-foundation/universal-translator/issues/81)
grouped [seven children](../../../81/pulls/82/issue-81-subs.json).
[PR 82](https://github.com/link-foundation/universal-translator/pull/82)
closed the parent, all seven and issue 85. The parent and issue 85 had
no comments. Four children had one comment each. The PR had twelve
conversation entries, including three follow-up requests, plus a review
with one inline finding. Use the [thread archive](history/README.md) to
replay each by number. The [original study](../../../81/pulls/82/README.md)
records the timeline, debug traces, CI failures and remediation.

| Child | Reconciliation with the merge and current checks |
| --- | --- |
| [66](../../../66/pulls/82/README.md) | CPU, GPU and program queries became parameterized functions or model lookups with reverse explanations. Public search and ranked trials were tested. Unknown APIs still require bindings. Keep H66.1 and H66.2 for wider device, firmware, library and Formal AI evidence. |
| [75](../../../75/pulls/82/README.md) | The [comment](https://github.com/link-foundation/universal-translator/issues/75#issuecomment-7986974940) supplied details absent from the body. The last Docs tab, short README, manual installation and test instructions are covered by H75.1. |
| [76](../../../76/pulls/82/README.md) | Elixir and Crystal expanded to Hebrew, Rattle, Agda and group ordering in the [comment](https://github.com/link-foundation/universal-translator/issues/76#issuecomment-7997872596). H76.1 covers the scalar subset. The original Rattle profile shared Rust forms, so H88.1 still needs independent compiler and language evidence. |
| [77](../../../77/pulls/82/README.md) | Blood and [Kova](https://github.com/link-foundation/universal-translator/issues/77#issuecomment-8068083204) became part of the shared four-pane, locked-target pages. The merge reported 78 pages, including discoverable static examples. H77.1 covers rendering. Actual search engine indexing was outside the tests. |
| [78](../../../78/pulls/82/README.md) | A C++17 harness provided host-specific declarations and verified recursive path resolution, callbacks, pointer updates and negative cases. The [comment](https://github.com/link-foundation/universal-translator/issues/78#issuecomment-7999010173) acknowledged the report without extending scope. See H78.1. |
| [79](../../../79/pulls/82/README.md) | Script main, malformed Python recovery, Rust imports, pointer and array mutation, fragment sampling, grouped and sequential layouts, CST, optional AST and two screenshot transcriptions have reproductions. H79.2 covers layout and images. Keep H79.1 for every statement and expression and argument effects across the demo set. |
| [80](../../../80/pulls/82/README.md) | Font size, labels, settings, touch editing, page movement and linked panes were checked with emulation. See H80.1. The [UI drawer](https://github.com/link-foundation/ui/issues/355) and [Monaco hit target](https://github.com/microsoft/monaco-editor/issues/5682) have upstream reports. Physical iOS input was unverified at merge. |
| [85](../../../85/pulls/82/README.md) | The later addition exercised duplicate definitions in two records, shared references, grammar escapes and diagnostic severity with the [upstream checker](https://github.com/link-foundation/links-notation/pull/520). The [inline finding](https://github.com/link-foundation/universal-translator/pull/82#discussion_r5061597426) concerned replacing only the first encoded space. The fix replaced all matching records while preserving prose. |

The [first PR request](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077518609)
led to nested parity shards and a recursive question graph. The
[second](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077977517)
distinguished repeated references from globally named definitions.
The [third](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8095766705)
expanded the landing-page checks to every target and called for dependency
updates and full parity. The [second review](../../../81/pulls/82/README.md#repository-review-on-december-26)
documents npm, Deno and Cargo lock changes, action updates, upstream
reports and compatibility fixes. The merge cannot prove all features
were equivalent across languages. H50.1 and H89.1 retain those broader
requirements. The [recovery record](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8096487171)
also precludes claiming an uninterrupted session.

The original exclusion concerned *expanding Rosetta Code coverage*.
Comparing merge `8317155e` with first parent `a0254249` found 1,206
numbered JSON contracts and no changes to them. The only changes under
`examples/rosetta` were four priority profile files. This preserved the
task set while allowing the picker and profile format to change.
Subsequent requests for expansion are tracked separately under UT-57.1.

```sh
git ls-tree --name-only 8317155e examples/rosetta/ | grep -Ec '^examples/rosetta/[0-9]+\.json$'
git diff --name-only 8317155e^1 8317155e -- examples/rosetta/
bun --smol test js/tests/questions.test.js js/tests/lookup-questions.test.js js/tests/link-definitions.test.js js/tests/pointer-examples.test.js
```

The focused replay passed 32 tests in four files. This completes the
scope reconciliation. The wider behavioral and historical evidence gaps
above remain separate open checks.
